import mongoose from "mongoose";
import { createReadStream } from "fs";
import { Readable } from "node:stream";
import { stat } from "fs/promises";
import path from "path";
import downloadModel from "../models/download.model.js";
import downloadClaimModel from "../models/downloadClaim.model.js";
import downloadUsageModel from "../models/downloadUsage.model.js";
import videoModel from "../models/video.model.js";
import { activeMembership } from "../services/membershipAccess.js";
import { assetSignature, isAssetSignatureValid } from "../services/mediaAccess.js";
import { hasPlanAccess, istDayKey, MEMBERSHIP_PLANS } from "../services/membershipPlans.js";
import { uploadDirectory } from "../lib/storagePaths.js";
import { fetchImageKitAsset, isImageKitAssetUrl } from "../services/imageKitStorage.js";

const uploadRoot = uploadDirectory;

function deviceInfo(userAgent = "") {
    const browser = /Edg\//.test(userAgent) ? "Edge" : /Firefox\//.test(userAgent) ? "Firefox" : /Chrome\//.test(userAgent) ? "Chrome" : /Safari\//.test(userAgent) ? "Safari" : "Unknown";
    const device = /iPad|Tablet/i.test(userAgent) ? "Tablet" : /Mobi|Android/i.test(userAgent) ? "Mobile" : userAgent ? "Desktop" : "Unknown";
    return { browser, device };
}

async function quotaFor(userId) {
    const membership = await activeMembership(userId);
    const plan = membership?.plan || "Free";
    const dayKey = istDayKey();
    const usage = await downloadUsageModel.findOne({ user: userId, dayKey }).lean();
    const limit = MEMBERSHIP_PLANS[plan].dailyDownloads;
    return { plan, limit, used: usage?.count || 0, remaining: Math.max(0, limit - (usage?.count || 0)), dayKey, membership };
}

export async function getDownloadQuota(req, res) {
    try {
        const { membership, ...quota } = await quotaFor(req.account._id);
        return res.status(200).json({ ...quota, planExpiresAt: membership?.expiresAt || null });
    } catch (error) {
        console.error("Download quota lookup failed:", error.message);
        return res.status(500).json({ message: "Unable to check your download allowance." });
    }
}

export async function getDownloadStatus(req, res) {
    const { videoId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(videoId)) return res.status(400).json({ message: "Invalid video." });
    try {
        const claim = await downloadClaimModel.findOne({ user: req.account._id, video: videoId }).select("status").lean();
        const alreadyDownloaded = claim?.status === "completed" || claim?.status === "downloading";
        return res.status(200).json({ downloaded: alreadyDownloaded, status: claim?.status || "none" });
    } catch (error) {
        console.error("Download status lookup failed:", error.message);
        return res.status(500).json({ message: "Unable to check this video's download status." });
    }
}

export async function getDownloads(req, res) {
    try {
        const [downloads, quota] = await Promise.all([
            downloadModel.find({ user: req.account._id }).sort({ requestedAt: -1 }).limit(100)
                .populate({ path: "video", match: { status: "active" }, model: "videoFile", select: "videoTitle fileName fileSize thumbnailPath" }).lean(),
            quotaFor(req.account._id),
        ]);
        const { membership, ...remainingQuota } = quota;
        const publicDownloads = downloads.filter((item) => item.video).map((item) => ({
            _id: String(item._id),
            status: item.status,
            plan: item.plan,
            fileSize: item.fileSize,
            requestedAt: item.requestedAt,
            browser: item.browser,
            device: item.device,
            video: {
                _id: String(item.video._id),
                videoTitle: item.video.videoTitle,
                fileName: item.video.fileName,
                fileSize: item.video.fileSize,
                thumbnailPath: item.video.thumbnailPath,
            },
        }));
        return res.status(200).json({ downloads: publicDownloads, quota: { ...remainingQuota, planExpiresAt: membership?.expiresAt || null } });
    } catch (error) {
        console.error("Download history lookup failed:", error.message);
        return res.status(500).json({ message: "Unable to load your downloads." });
    }
}

async function reserveDailyDownload(userId, dayKey, limit) {
    const current = await downloadUsageModel.findOne({ user: userId, dayKey });
    if (current) {
        const result = await downloadUsageModel.updateOne({ _id: current._id, count: { $lt: limit } }, { $inc: { count: 1 } });
        return result.modifiedCount ? current.count + 1 : null;
    }
    try {
        const created = await downloadUsageModel.create({ user: userId, dayKey, count: 1 });
        return created.count;
    } catch (error) {
        if (error?.code !== 11000) throw error;
        const result = await downloadUsageModel.updateOne({ user: userId, dayKey, count: { $lt: limit } }, { $inc: { count: 1 } });
        return result.modifiedCount ? (await downloadUsageModel.findOne({ user: userId, dayKey }).select("count").lean()).count : null;
    }
}

function createDownloadLink(recordId, userId) {
    const expires = Math.floor(Date.now() / 1000) + 10 * 60;
    const signature = assetSignature("download", String(recordId), expires, String(userId));
    const query = new URLSearchParams({ expires: String(expires), uid: String(userId), signature });
    return `/api/downloads/file/${recordId}?${query.toString()}`;
}

async function respondWithExistingAuthorization(res, claim, userId, limit) {
    const record = claim.download ? await downloadModel.findById(claim.download).lean() : null;
    if (!record || record.status !== "authorized") return res.status(409).json({ message: "This video is already being downloaded or was downloaded once." });
    const usage = await downloadUsageModel.findOne({ user: userId, dayKey: record.dayKey }).select("count").lean();
    const used = usage?.count || 0;
    return res.status(200).json({
        downloadUrl: createDownloadLink(record._id, userId),
        status: "authorized",
        fileSize: record.fileSize,
        plan: record.plan,
        quota: { limit, used, remaining: Math.max(0, limit - used), dayKey: record.dayKey },
        duplicate: true,
    });
}

export async function authorizeDownload(req, res) {
    const { videoId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(videoId)) return res.status(400).json({ message: "Invalid video." });
    try {
        const video = await videoModel.findOne({ _id: videoId, status: "active" }).lean();
        if (!video || (video.visibility === "private" && String(video.uploader) !== String(req.account._id))) return res.status(404).json({ message: "Video is not available for download." });
        const membership = await activeMembership(req.account._id);
        const plan = membership?.plan || "Free";
        const minimumPlan = video.minimumPlan || (video.isPremium ? "Bronze" : "Free");
        if (!hasPlanAccess(plan, minimumPlan) && String(video.uploader) !== String(req.account._id)) {
            return res.status(403).json({ message: "A paid membership is required to download this video." });
        }
        const { dailyDownloads: limit } = MEMBERSHIP_PLANS[plan];
        const userId = req.account._id;
        const now = new Date();
        let claim = await downloadClaimModel.findOne({ user: userId, video: video._id });

        if (!claim) {
            const previousCompleted = await downloadModel.findOne({ user: userId, video: video._id, status: "completed" }).sort({ requestedAt: -1 }).lean();
            if (previousCompleted) {
                try { await downloadClaimModel.create({ user: userId, video: video._id, download: previousCompleted._id, status: "completed" }); }
                catch (error) { if (error?.code !== 11000) throw error; }
                return res.status(409).json({ message: "You have already downloaded this video. Each account can download a video once." });
            }

            const previousAuthorization = await downloadModel.findOne({ user: userId, video: video._id, status: "authorized", requestedAt: { $gte: new Date(now.getTime() - 10 * 60 * 1000) } }).sort({ requestedAt: -1 }).lean();
            try {
                claim = await downloadClaimModel.create({
                    user: userId,
                    video: video._id,
                    download: previousAuthorization?._id || null,
                    status: previousAuthorization ? "authorized" : "preparing",
                    authorizationExpiresAt: previousAuthorization ? new Date(now.getTime() + 10 * 60 * 1000) : null,
                });
            } catch (error) {
                if (error?.code !== 11000) throw error;
                claim = await downloadClaimModel.findOne({ user: userId, video: video._id });
            }
        }

        if (claim?.status === "completed" || claim?.status === "downloading") {
            return res.status(409).json({ message: "You have already downloaded this video. Each account can download a video once." });
        }
        if (claim?.status === "authorized" && claim.authorizationExpiresAt > now) {
            return respondWithExistingAuthorization(res, claim, userId, limit);
        }
        if (claim?.status === "preparing" && now.getTime() - new Date(claim.updatedAt).getTime() < 5 * 60 * 1000) {
            return res.status(409).json({ message: "This download is already being prepared. Try again in a moment." });
        }

        if (claim?.status === "authorized" && claim.download) {
            const expiredRecord = await downloadModel.findById(claim.download);
            if (expiredRecord) await releaseFailedDownload(expiredRecord);
        }
        claim = await downloadClaimModel.findOneAndUpdate(
            {
                _id: claim._id,
                $or: [
                    { status: "failed" },
                    { status: "preparing", updatedAt: { $lte: new Date(now.getTime() - 5 * 60 * 1000) } },
                ],
            },
            { $set: { status: "preparing", download: null, authorizationExpiresAt: null } },
            { new: true },
        );
        if (!claim) return res.status(409).json({ message: "This video already has a download in progress." });

        const dayKey = istDayKey();
        const used = await reserveDailyDownload(userId, dayKey, limit);
        if (used === null) {
            await downloadClaimModel.updateOne({ _id: claim._id, status: "preparing" }, { $set: { status: "failed" } });
            return res.status(429).json({ message: `You have used all ${limit} new downloads for today. Your allowance resets at midnight IST.`, limit, remaining: 0 });
        }
        const userAgent = String(req.headers["user-agent"] || "").slice(0, 500);
        const details = deviceInfo(userAgent);
        let record;
        try {
            record = await downloadModel.create({
                user: userId,
                video: video._id,
                plan,
                fileSize: Number(video.fileSize) || 0,
                ipAddress: String(req.ip || req.socket.remoteAddress || "").slice(0, 100),
                userAgent,
                ...details,
                countsTowardQuota: true,
                dayKey,
            });
        } catch (error) {
            await downloadUsageModel.updateOne({ user: userId, dayKey, count: { $gt: 0 } }, { $inc: { count: -1 } });
            await downloadClaimModel.updateOne({ _id: claim._id, status: "preparing" }, { $set: { status: "failed" } });
            throw error;
        }
        const claimAuthorization = await downloadClaimModel.updateOne(
            { _id: claim._id, status: "preparing" },
            { $set: { status: "authorized", download: record._id, authorizationExpiresAt: new Date(Date.now() + 10 * 60 * 1000) } },
        );
        if (!claimAuthorization.modifiedCount) {
            await downloadModel.updateOne({ _id: record._id, status: "authorized" }, { $set: { status: "failed" } });
            await downloadUsageModel.updateOne({ user: userId, dayKey, count: { $gt: 0 } }, { $inc: { count: -1 } });
            return res.status(409).json({ message: "Another download request is already active for this video." });
        }
        return res.status(200).json({
            downloadUrl: createDownloadLink(record._id, userId),
            status: "authorized",
            fileSize: record.fileSize,
            plan,
            quota: { limit, used, remaining: Math.max(0, limit - used), dayKey },
            duplicate: false,
        });
    } catch (error) {
        console.error("Download authorization failed:", error.message);
        return res.status(500).json({ message: "Unable to prepare this download." });
    }
}

async function releaseFailedDownload(record) {
    const result = await downloadModel.updateOne({ _id: record._id, status: { $in: ["authorized", "downloading"] } }, { $set: { status: "failed" } });
    if (result.modifiedCount && record.countsTowardQuota) {
        await downloadUsageModel.updateOne({ user: record.user, dayKey: record.dayKey, count: { $gt: 0 } }, { $inc: { count: -1 } });
        await downloadClaimModel.updateOne({ download: record._id, status: { $in: ["authorized", "downloading"] } }, { $set: { status: "failed", authorizationExpiresAt: null } });
    }
}

export async function sendAuthorizedDownload(req, res) {
    const { recordId } = req.params;
    const { expires, uid = "", signature } = req.query;
    if (!mongoose.Types.ObjectId.isValid(recordId) || !isAssetSignatureValid("download", recordId, expires, uid, signature)) return res.status(403).json({ message: "This download link has expired. Start the download again." });
    let record;
    try {
        record = await downloadModel.findOne({ _id: recordId, user: uid, status: "authorized" }).populate({ path: "video", match: { status: "active" }, model: "videoFile" });
        if (!record?.video) return res.status(404).json({ message: "This video is no longer available." });
        const minimumPlan = record.video.minimumPlan || (record.video.isPremium ? "Bronze" : "Free");
        if (minimumPlan !== "Free") {
            const membership = await activeMembership(uid);
            if (String(record.video.uploader) !== uid && !hasPlanAccess(membership?.plan || "Free", minimumPlan)) return res.status(403).json({ message: "Your membership no longer includes this video." });
        }
        const claim = await downloadClaimModel.findOneAndUpdate(
            { user: uid, video: record.video._id, download: record._id, status: "authorized", authorizationExpiresAt: { $gt: new Date() } },
            { $set: { status: "downloading", authorizationExpiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000) } },
            { new: true },
        );
        if (!claim) return res.status(409).json({ message: "This download has already been used or is in progress." });
        const started = await downloadModel.updateOne({ _id: record._id, status: "authorized" }, { $set: { status: "downloading" } });
        if (!started.modifiedCount) {
            await downloadClaimModel.updateOne({ _id: claim._id, status: "downloading" }, { $set: { status: "failed", authorizationExpiresAt: null } });
            return res.status(409).json({ message: "This download has already been used or is in progress." });
        }
        record.status = "downloading";
        let mediaStream;
        let contentLength;
        if (isImageKitAssetUrl(record.video.filePath)) {
            const upstream = await fetchImageKitAsset(record.video.filePath);
            if (!upstream.ok || !upstream.body) {
                await upstream.body?.cancel().catch(() => {});
                await releaseFailedDownload(record);
                return res.status(upstream.status === 404 ? 404 : 502).json({ message: "The video file could not be reached. Try again later." });
            }
            mediaStream = Readable.fromWeb(upstream.body);
            contentLength = upstream.headers.get("content-length") || String(record.video.fileSize || "");
        } else {
            const filePath = path.resolve(uploadRoot, String(record.video.filePath).replace(/^\/uploads\//, ""));
            if (!filePath.startsWith(`${path.resolve(uploadRoot, "videos")}${path.sep}`)) {
                await releaseFailedDownload(record);
                return res.status(404).end();
            }
            const details = await stat(filePath);
            mediaStream = createReadStream(filePath);
            contentLength = String(details.size);
        }
        const basename = path.basename(record.video.fileName || "video.mp4").replace(/[\r\n"\\]/g, "_");
        res.setHeader("Content-Type", record.video.fileType || "application/octet-stream");
        if (contentLength) res.setHeader("Content-Length", contentLength);
        res.setHeader("Content-Disposition", `attachment; filename="${basename}"`);
        res.setHeader("Cache-Control", "private, no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.on("finish", () => {
            void Promise.all([
                downloadModel.updateOne({ _id: record._id, status: "downloading" }, { $set: { status: "completed" } }),
                downloadClaimModel.updateOne({ _id: claim._id, status: "downloading" }, { $set: { status: "completed", authorizationExpiresAt: null } }),
            ]);
        });
        res.on("close", () => { if (!res.writableFinished) void releaseFailedDownload(record); });
        return mediaStream.on("error", async (error) => {
            console.error("Video download stream failed:", error.message);
            await releaseFailedDownload(record);
            if (res.headersSent) res.destroy(error);
            else res.status(404).end();
        }).pipe(res);
    } catch (error) {
        console.error("Download delivery failed:", error.message);
        if (record) await releaseFailedDownload(record);
        if (!res.headersSent) return res.status(404).json({ message: "Unable to deliver this video." });
        return res.destroy(error);
    }
}
