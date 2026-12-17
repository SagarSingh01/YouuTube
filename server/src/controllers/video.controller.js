import mongoose from "mongoose";
import { mkdir, open, rename, stat, unlink } from "fs/promises";
import { createReadStream } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import videoModel, { VIDEO_CATEGORIES } from "../models/video.model.js";
import channelModel from "../models/channel.model.js";
import userModel from "../models/user.model.js";
import { activeMembership } from "../services/membershipAccess.js";
import { isAssetSignatureValid, signedMediaPath } from "../services/mediaAccess.js";
import { hasPlanAccess, PLAN_RANK } from "../services/membershipPlans.js";
import { uploadDirectory } from "../lib/storagePaths.js";
import { deleteImageKitFile, fetchImageKitAsset, imageKitConfigured, isImageKitAssetUrl, pipeRemoteAsset, publicImageKitPlaybackUrl, uploadImageKitFile } from "../services/imageKitStorage.js";
import { storedVideoExists } from "../services/videoPresentation.js";

const uploadRoot = uploadDirectory;

async function moveUpload(file, folder) {
    if (!file) return "";
    const extension = path.extname(path.basename(file.originalname)).toLowerCase();
    const filename = `${randomUUID()}${extension}`;
    const destination = path.join(uploadRoot, folder, filename);
    await mkdir(path.dirname(destination), { recursive: true });
    await rename(file.path, destination);
    return `/uploads/${folder}/${filename}`;
}

async function cleanTemporaryUploads(files = []) {
    await Promise.all(files.filter(Boolean).map((file) => unlink(file.path).catch(() => {})));
}

async function fileStartsWith(filePath, signature) {
    const handle = await open(filePath, "r");
    try {
        const bytes = Buffer.alloc(signature.length);
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
        return bytesRead >= signature.length && bytes.equals(signature);
    } finally { await handle.close(); }
}

async function fileHasFtyp(filePath) {
    const handle = await open(filePath, "r");
    try {
        const bytes = Buffer.alloc(12);
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
        return bytesRead >= 8 && bytes.toString("ascii", 4, 8) === "ftyp";
    } finally { await handle.close(); }
}

async function isSupportedMedia(file, kind) {
    if (kind === "video") {
        if (file.mimetype === "video/webm" || file.mimetype === "video/x-matroska") return fileStartsWith(file.path, Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
        if (file.mimetype === "video/mp4" || file.mimetype === "video/quicktime") return fileHasFtyp(file.path);
    }
    if (file.mimetype === "image/png") return fileStartsWith(file.path, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    if (file.mimetype === "image/jpeg") return fileStartsWith(file.path, Buffer.from([0xff, 0xd8, 0xff]));
    if (file.mimetype === "image/webp") {
        const handle = await open(file.path, "r");
        try { const bytes = Buffer.alloc(12); const { bytesRead } = await handle.read(bytes, 0, 12, 0); return bytesRead === 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"; }
        finally { await handle.close(); }
    }
    return false;
}

export async function uploadVideo(req, res) {
    const videoFile = req.files?.video?.[0];
    const thumbnailFile = req.files?.thumbnail?.[0];
    const title = String(req.body.videoTitle || "").trim();
    const description = String(req.body.description || "").trim();
    const category = String(req.body.category || "People & Blogs");
    const visibility = String(req.body.visibility || "public");
    const requestedMinimumPlan = String(req.body.minimumPlan || (req.body.isPremium === "true" ? "Bronze" : "Free"));
    const tags = String(req.body.tags || "").split(",").map((tag) => tag.trim().slice(0, 30)).filter(Boolean).slice(0, 15);
    let savedVideoPath = "";
    let savedThumbnailPath = "";
    let savedVideoStorageId = "";
    let savedThumbnailStorageId = "";

    try {
        if (!videoFile) {
            await cleanTemporaryUploads([thumbnailFile]);
            return res.status(400).json({ message: "Choose a video file to upload." });
        }
        if (!(await isSupportedMedia(videoFile, "video"))) {
            await cleanTemporaryUploads([videoFile, thumbnailFile]);
            return res.status(400).json({ message: "This video file is not valid. Try an MP4, WebM, MOV, or MKV video." });
        }
        if (thumbnailFile && !(await isSupportedMedia(thumbnailFile, "thumbnail"))) {
            await cleanTemporaryUploads([videoFile, thumbnailFile]);
            return res.status(400).json({ message: "This thumbnail image is not valid. Try JPG, PNG, or WebP." });
        }
        if (!title || title.length > 150) {
            await cleanTemporaryUploads([videoFile, thumbnailFile]);
            return res.status(400).json({ message: "Add a title between 1 and 150 characters." });
        }
        if (description.length > 5000) {
            await cleanTemporaryUploads([videoFile, thumbnailFile]);
            return res.status(400).json({ message: "Descriptions can be up to 5,000 characters." });
        }
        if (thumbnailFile && thumbnailFile.size > 10 * 1024 * 1024) {
            await cleanTemporaryUploads([videoFile, thumbnailFile]);
            return res.status(400).json({ message: "Thumbnail images must be 10 MB or smaller." });
        }
        if (!VIDEO_CATEGORIES.includes(category)) {
            await cleanTemporaryUploads([videoFile, thumbnailFile]);
            return res.status(400).json({ message: "Choose a valid video category." });
        }
        if (!Object.hasOwn(PLAN_RANK, requestedMinimumPlan)) {
            await cleanTemporaryUploads([videoFile, thumbnailFile]);
            return res.status(400).json({ message: "Choose a valid membership access level." });
        }
        if (!["public", "unlisted", "private"].includes(visibility)) {
            await cleanTemporaryUploads([videoFile, thumbnailFile]);
            return res.status(400).json({ message: "Choose a valid visibility setting." });
        }

        const channel = await channelModel.findOne({ owner: req.account._id });
        if (!channel) {
            await cleanTemporaryUploads([videoFile, thumbnailFile]);
            return res.status(403).json({ message: "Create a channel before uploading videos." });
        }

        if (process.env.NODE_ENV === "production" && !imageKitConfigured() && !process.env.UPLOAD_DIR?.trim()) {
            await cleanTemporaryUploads([videoFile, thumbnailFile]);
            return res.status(503).json({ message: "Uploads need durable media storage. Configure IMAGEKIT_PRIVATE_KEY or mount a persistent disk and set UPLOAD_DIR on the API service." });
        }

        if (imageKitConfigured()) {
            const videoAsset = await uploadImageKitFile(videoFile, "videos");
            savedVideoPath = videoAsset.url;
            savedVideoStorageId = videoAsset.fileId;
            if (thumbnailFile) {
                const thumbnailAsset = await uploadImageKitFile(thumbnailFile, "thumbnails");
                savedThumbnailPath = thumbnailAsset.url;
                savedThumbnailStorageId = thumbnailAsset.fileId;
            }
        } else {
            savedVideoPath = await moveUpload(videoFile, "videos");
            savedThumbnailPath = thumbnailFile ? await moveUpload(thumbnailFile, "thumbnails") : "";
        }
        const video = await videoModel.create({
            videoTitle: title,
            description,
            category,
            tags,
            visibility,
            isPremium: requestedMinimumPlan !== "Free",
            minimumPlan: requestedMinimumPlan,
            fileName: path.basename(videoFile.originalname).slice(0, 180),
            fileType: videoFile.mimetype,
            filePath: savedVideoPath,
            fileStorageId: savedVideoStorageId,
            fileSize: String(videoFile.size),
            duration: Math.min(86400, Math.max(0, Number(req.body.duration) || 0)),
            thumbnailPath: savedThumbnailPath,
            thumbnailStorageId: savedThumbnailStorageId,
            videoChannel: channel.name,
            channelId: channel._id,
            uploader: req.account._id,
        });

        await cleanTemporaryUploads([videoFile, thumbnailFile]);
        const presentedVideo = video.toObject();
        delete presentedVideo.uploader;
        delete presentedVideo.channelId;
        delete presentedVideo.fileStorageId;
        delete presentedVideo.thumbnailStorageId;
        presentedVideo.filePath = publicImageKitPlaybackUrl(presentedVideo)
            || signedMediaPath(String(video._id), String(req.account._id));
        presentedVideo.isOwner = true;
        presentedVideo.mediaAvailable = true;
        presentedVideo.channel = {
            _id: String(channel._id),
            name: channel.name,
            image: channel.image || "",
            subscribers: Number(channel.subscribers) || 0,
        };
        return res.status(201).json({ message: "Video published to your channel.", video: presentedVideo });
    } catch (error) {
        await Promise.all([videoFile?.path, thumbnailFile?.path].filter(Boolean).map((file) => unlink(file).catch(() => {})));
        await Promise.all([savedVideoPath, savedThumbnailPath].filter((storedPath) => storedPath.startsWith("/uploads/")).map((storedPath) => unlink(path.join(uploadRoot, storedPath.replace(/^\/uploads\//, ""))).catch(() => {})));
        await Promise.all([savedVideoStorageId, savedThumbnailStorageId].filter(Boolean).map((fileId) => deleteImageKitFile(fileId).catch(() => {})));
        console.error("Video upload failed:", error.message);
        const status = error.statusCode === 413 ? 413 : 500;
        return res.status(status).json({ message: error.message?.includes("ImageKit") || /media (upload|storage) failed|media provider|timed out/i.test(error.message || "")
            ? "Video storage is temporarily unavailable. Your upload was not published; please try again shortly."
            : "Unable to publish this video. Please try again." });
    }
}

async function attachChannelInfo(videos, account) {
    const uploaderIds = [...new Set(videos.map((video) => String(video.uploader)).filter(Boolean))];
    const [channels, users] = await Promise.all([
        channelModel.find({ owner: { $in: uploaderIds } }).select("owner name image subscribers").lean(),
        userModel.find({ _id: { $in: uploaderIds } }).select("name channelName image").lean(),
    ]);
    const channelByOwner = new Map(channels.map((channel) => [String(channel.owner), channel]));
    const userById = new Map(users.map((user) => [String(user._id), user]));
    const membership = account?._id ? await activeMembership(account._id) : null;
    const currentPlan = membership?.plan || "Free";
    return videos.filter((video) => String(video.uploader) === String(account?._id) || hasPlanAccess(currentPlan, video.minimumPlan || (video.isPremium ? "Bronze" : "Free"))).map((video) => {
        const channel = channelByOwner.get(String(video.uploader));
        const user = userById.get(String(video.uploader));
        const publicVideo = { ...video };
        delete publicVideo.uploader;
        delete publicVideo.channelId;
        delete publicVideo.fileStorageId;
        delete publicVideo.thumbnailStorageId;
        return {
            ...publicVideo,
            isOwner: Boolean(account?._id && String(video.uploader) === String(account._id)),
            filePath: publicImageKitPlaybackUrl(video)
                || signedMediaPath(String(video._id), account?._id ? String(account._id) : ""),
            channel: {
                _id: channel?._id ? String(channel._id) : "",
                name: channel?.name || user?.channelName || video.videoChannel,
                image: channel?.image || user?.image || "",
                subscribers: Number(channel?.subscribers) || 0,
            },
        };
    });
}

async function keepPlayableVideos(videos) {
    const available = await Promise.all(videos.map(storedVideoExists));
    return videos.filter((_video, index) => available[index]);
}

export async function getAllVideo(req, res) {
    try {
        const visibility = req.account
            ? { $or: [{ visibility: "public" }, { uploader: req.account._id, visibility: { $in: ["private", "unlisted"] } }] }
            : { visibility: "public" };
        const videos = await keepPlayableVideos(await videoModel.find({ status: "active", ...visibility }).sort({ createdAt: -1 }).lean());
        return res.status(200).json({ message: "Videos fetched successfully.", videos: await attachChannelInfo(videos, req.account) });
    } catch (error) {
        console.error("Video list failed:", error.message);
        return res.status(500).json({ message: "Unable to load videos." });
    }
}

export async function getVideoSuggestions(req, res) {
    const query = String(req.query.q || "").trim().slice(0, 80);
    if (query.length < 2) return res.status(200).json({ suggestions: [] });
    try {
        const safeQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const visibility = req.account
            ? { $or: [{ visibility: "public" }, { uploader: req.account._id, visibility: { $in: ["private", "unlisted"] } }] }
            : { visibility: "public" };
        const matches = await keepPlayableVideos(await videoModel.find({
            status: "active",
            ...visibility,
            $or: [{ videoTitle: { $regex: safeQuery, $options: "i" } }, { videoChannel: { $regex: safeQuery, $options: "i" } }],
        }).sort({ views: -1, createdAt: -1 }).limit(12).lean());
        const videos = await attachChannelInfo(matches, req.account);
        return res.status(200).json({ suggestions: videos.map((video) => ({
            _id: video._id,
            videoTitle: video.videoTitle,
            videoChannel: video.videoChannel,
            thumbnailPath: video.thumbnailPath,
        })) });
    } catch (error) {
        console.error("Video suggestions failed:", error.message);
        return res.status(500).json({ message: "Unable to load search suggestions." });
    }
}

export async function getVideo(req, res) {
    const { videoId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(videoId)) return res.status(404).json({ message: "Video not found." });
    try {
        const video = await videoModel.findOne({ _id: videoId, status: "active" }).lean();
        if (!video || (video.visibility === "private" && String(video.uploader) !== String(req.account?._id))) {
            return res.status(404).json({ message: "Video not found." });
        }
        if (!(await storedVideoExists(video))) return res.status(404).json({ message: "This upload is no longer available. The channel owner needs to upload the video again." });
        const membership = req.account?._id ? await activeMembership(req.account._id) : null;
        const currentPlan = membership?.plan || "Free";
        if (!hasPlanAccess(currentPlan, video.minimumPlan || (video.isPremium ? "Bronze" : "Free")) && String(video.uploader) !== String(req.account?._id)) {
            return res.status(403).json({ message: "This video is included with a paid membership." });
        }
        return res.status(200).json({ video: (await attachChannelInfo([video], req.account))[0] });
    } catch (error) {
        console.error("Video fetch failed:", error.message);
        return res.status(500).json({ message: "Unable to load this video." });
    }
}

export async function getChannelVideos(req, res) {
    const { ownerId: channelOrOwnerId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(channelOrOwnerId)) return res.status(400).json({ message: "Invalid channel." });
    try {
        const channel = await channelModel.findOne({ $or: [{ _id: channelOrOwnerId }, { owner: channelOrOwnerId }] }).select("owner").lean();
        const channelOwnerId = channel ? String(channel.owner) : channelOrOwnerId;
        // The public channel only contains public uploads. Private and unlisted
        // videos are available from the authenticated Studio management route.
        const filter = { uploader: channelOwnerId, status: "active", visibility: "public" };
        const videos = await keepPlayableVideos(await videoModel.find(filter).sort({ createdAt: -1 }).lean());
        return res.status(200).json({ videos: await attachChannelInfo(videos, req.account) });
    } catch (error) {
        console.error("Channel videos failed:", error.message);
        return res.status(500).json({ message: "Unable to load this channel's videos." });
    }
}

function storedPath(fileUrl) {
    if (!fileUrl?.startsWith("/uploads/")) return null;
    const resolved = path.resolve(uploadRoot, fileUrl.slice("/uploads/".length));
    return resolved.startsWith(`${uploadRoot}${path.sep}`) ? resolved : null;
}

export async function streamMedia(req, res) {
    const { videoId } = req.params;
    const { expires, signature, uid = "" } = req.query;
    if (!mongoose.Types.ObjectId.isValid(videoId) || !isAssetSignatureValid("media", videoId, expires, uid, signature)) {
        return res.status(403).json({ message: "This video link has expired. Refresh the watch page to continue." });
    }
    try {
        const video = await videoModel.findOne({ _id: videoId, status: "active" }).lean();
        if (!video) return res.status(404).json({ message: "Video not found." });
        const isOwner = uid && String(video.uploader) === String(uid);
        if (video.visibility === "private" && !isOwner) return res.status(403).end();
        if (!hasPlanAccess((await activeMembership(uid))?.plan || "Free", video.minimumPlan || (video.isPremium ? "Bronze" : "Free")) && !isOwner) return res.status(403).end();
        if (isImageKitAssetUrl(video.filePath)) {
            const upstream = await fetchImageKitAsset(video.filePath, req.headers.range ? { range: req.headers.range } : {});
            if (![200, 206, 416].includes(upstream.status)) {
                await upstream.body?.cancel().catch(() => {});
                return res.status(upstream.status === 404 ? 404 : 502).end();
            }
            res.status(upstream.status);
            for (const header of ["content-type", "content-length", "content-range", "accept-ranges", "last-modified", "etag"]) {
                const value = upstream.headers.get(header);
                if (value) res.setHeader(header, value);
            }
            res.setHeader("Content-Type", video.fileType || upstream.headers.get("content-type") || "application/octet-stream");
            res.setHeader("Cache-Control", "private, no-store");
            res.setHeader("X-Content-Type-Options", "nosniff");
            if (upstream.status === 416) return res.end();
            return pipeRemoteAsset(upstream, res);
        }
        if (!video.filePath?.startsWith("/uploads/videos/")) return res.status(404).end();
        const filePath = storedPath(video.filePath);
        if (!filePath) return res.status(404).end();
        const details = await stat(filePath);
        const range = req.headers.range;
        res.setHeader("Accept-Ranges", "bytes");
        res.setHeader("Content-Type", video.fileType || "application/octet-stream");
        res.setHeader("Cache-Control", "private, no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");

        if (range) {
            const match = /^bytes=(\d*)-(\d*)$/.exec(range);
            if (!match) return res.status(416).set("Content-Range", `bytes */${details.size}`).end();
            const start = match[1] ? Number(match[1]) : Math.max(0, details.size - Number(match[2] || 0));
            const end = match[2] && match[1] ? Math.min(Number(match[2]), details.size - 1) : details.size - 1;
            if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= details.size) {
                return res.status(416).set("Content-Range", `bytes */${details.size}`).end();
            }
            res.status(206);
            res.setHeader("Content-Range", `bytes ${start}-${end}/${details.size}`);
            res.setHeader("Content-Length", String(end - start + 1));
            return createReadStream(filePath, { start, end }).on("error", (error) => {
                console.error("Video media read failed:", error.message);
                if (res.headersSent) res.destroy(error);
                else res.status(404).end();
            }).pipe(res);
        }

        res.setHeader("Content-Length", String(details.size));
        return createReadStream(filePath).on("error", (error) => {
            console.error("Video media read failed:", error.message);
            if (res.headersSent) res.destroy(error);
            else res.status(404).end();
        }).pipe(res);
    } catch (error) {
        console.error("Video stream failed:", error.message);
        if (!res.headersSent) return res.status(404).end();
        return res.destroy(error);
    }
}

export async function deleteVideo(req, res) {
    const { videoId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(videoId)) return res.status(400).json({ message: "Invalid video." });
    try {
        const video = await videoModel.findOne({ _id: videoId, status: "active" });
        if (!video) return res.status(404).json({ message: "Video not found." });
        if (String(video.uploader) !== String(req.account._id)) return res.status(403).json({ message: "Only the channel owner can delete this video." });

        video.status = "deleted";
        video.deletedAt = new Date();
        await video.save();
        await Promise.all([video.filePath, video.thumbnailPath].map(storedPath).filter(Boolean).map((file) => unlink(file).catch((error) => {
            if (error.code !== "ENOENT") console.error("Could not remove deleted video asset:", error.message);
        })));
        await Promise.all([video.fileStorageId, video.thumbnailStorageId].filter(Boolean).map((fileId) => deleteImageKitFile(fileId).catch((error) => {
            console.error("Could not remove deleted cloud asset:", error.message);
        })));
        return res.status(200).json({ message: "Video removed from your channel." });
    } catch (error) {
        console.error("Video deletion failed:", error.message);
        return res.status(500).json({ message: "Unable to delete this video." });
    }
}
