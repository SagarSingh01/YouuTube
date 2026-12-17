import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import channelModel from "../models/channel.model.js";
import commentModel from "../models/comment.model.js";
import userModel from "../models/user.model.js";
import videoModel, { VIDEO_CATEGORIES } from "../models/video.model.js";
import { open, unlink } from "node:fs/promises";
import { deleteImageKitFile, imageKitConfigured, uploadImageKitFile } from "../services/imageKitStorage.js";

const VIDEO_FIELDS = "videoTitle description category tags visibility minimumPlan isPremium thumbnailPath views like dislike duration fileSize fileType createdAt updatedAt";

async function hasValidImageSignature(file) {
    const handle = await open(file.path, "r");
    try {
        const bytes = Buffer.alloc(12);
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
        if (file.mimetype === "image/jpeg") return bytesRead >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
        if (file.mimetype === "image/png") return bytesRead >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
        return file.mimetype === "image/webp" && bytesRead === 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
    } finally { await handle.close(); }
}
async function getOwnedChannel(accountId) {
    return channelModel.findOne({ owner: accountId });
}

function publicVideo(video) {
    const value = video.toObject ? video.toObject() : video;
    delete value.uploader;
    delete value.channelId;
    delete value.fileStorageId;
    delete value.thumbnailStorageId;
    return value;
}

export async function getStudioOverview(req, res) {
    try {
        const channel = await getOwnedChannel(req.account._id);
        if (!channel) return res.status(404).json({ message: "Create a channel to open Studio." });

        const [videos, allVideoIds, totals] = await Promise.all([
            videoModel.find({ uploader: req.account._id, status: "active" })
                .select(VIDEO_FIELDS).sort({ createdAt: -1 }).limit(8).lean(),
            videoModel.distinct("_id", { uploader: req.account._id, status: "active" }),
            videoModel.aggregate([
                { $match: { uploader: channel.owner, status: "active" } },
                { $group: { _id: null, videos: { $sum: 1 }, views: { $sum: "$views" }, likes: { $sum: "$like" } } },
            ]),
        ]);
        const commentCount = allVideoIds.length
            ? await commentModel.countDocuments({ videoid: { $in: allVideoIds }, isDeleted: false, isHidden: false })
            : 0;
        const summary = totals[0] || { videos: 0, views: 0, likes: 0 };
        return res.status(200).json({
            channel: {
                _id: String(channel._id), name: channel.name, handle: channel.handle,
                description: channel.description, image: channel.image, banner: channel.banner,
                subscribers: channel.subscribers,
            },
            summary: { videos: summary.videos, views: summary.views, likes: summary.likes, comments: commentCount },
            recentVideos: videos.map(publicVideo),
            analyticsNote: "View totals are lifetime counts. This app does not yet store timestamped view events for trend charts.",
        });
    } catch (error) {
        console.error("Studio overview failed:", error.message);
        return res.status(500).json({ message: "Unable to load Studio right now." });
    }
}

export async function getStudioVideos(req, res) {
    try {
        const channel = await getOwnedChannel(req.account._id);
        if (!channel) return res.status(404).json({ message: "Create a channel to manage videos." });
        const videos = await videoModel.find({ uploader: req.account._id, status: "active" })
            .select(VIDEO_FIELDS).sort({ createdAt: -1 }).lean();
        return res.status(200).json({ videos: videos.map(publicVideo) });
    } catch (error) {
        console.error("Studio videos failed:", error.message);
        return res.status(500).json({ message: "Unable to load your videos." });
    }
}

export async function updateStudioVideo(req, res) {
    const { videoId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(videoId)) return res.status(400).json({ message: "Invalid video reference." });
    const updates = {};
    const { videoTitle, description, category, tags, visibility, minimumPlan } = req.body;

    if (videoTitle !== undefined) {
        if (typeof videoTitle !== "string" || !videoTitle.trim() || videoTitle.trim().length > 150) {
            return res.status(400).json({ message: "Video titles must contain 1 to 150 characters." });
        }
        updates.videoTitle = videoTitle.trim();
    }
    if (description !== undefined) {
        if (typeof description !== "string" || description.length > 5000) return res.status(400).json({ message: "Descriptions can be up to 5,000 characters." });
        updates.description = description.trim();
    }
    if (category !== undefined) {
        if (typeof category !== "string" || !VIDEO_CATEGORIES.includes(category)) return res.status(400).json({ message: "Choose a valid video category." });
        updates.category = category;
    }
    if (tags !== undefined) {
        const values = Array.isArray(tags) ? tags : String(tags).split(",");
        updates.tags = [...new Set(values.map((tag) => String(tag).trim().slice(0, 30)).filter(Boolean))].slice(0, 15);
    }
    if (visibility !== undefined) {
        if (!["public", "unlisted", "private"].includes(visibility)) return res.status(400).json({ message: "Choose a valid visibility setting." });
        updates.visibility = visibility;
    }
    if (minimumPlan !== undefined) {
        if (!["Free", "Bronze", "Silver", "Gold"].includes(minimumPlan)) return res.status(400).json({ message: "Choose a valid membership access level." });
        updates.minimumPlan = minimumPlan;
        updates.isPremium = minimumPlan !== "Free";
    }
    if (!Object.keys(updates).length) return res.status(400).json({ message: "Add at least one video detail to update." });

    try {
        const video = await videoModel.findOneAndUpdate(
            { _id: videoId, uploader: req.account._id, status: "active" },
            { $set: updates },
            { new: true, runValidators: true },
        ).select(VIDEO_FIELDS);
        if (!video) return res.status(404).json({ message: "Video not found in your Studio." });
        return res.status(200).json({ message: "Video details updated.", video: publicVideo(video) });
    } catch (error) {
        console.error("Studio video update failed:", error.message);
        return res.status(500).json({ message: "Unable to save these video details." });
    }
}

export async function getStudioComments(req, res) {
    const page = Math.max(1, Math.min(5000, Number.parseInt(req.query.page, 10) || 1));
    const limit = Math.max(1, Math.min(50, Number.parseInt(req.query.limit, 10) || 20));
    try {
        const channel = await getOwnedChannel(req.account._id);
        if (!channel) return res.status(404).json({ message: "Create a channel to manage comments." });
        const videoIds = await videoModel.distinct("_id", { uploader: req.account._id, status: "active" });
        const filter = { videoid: { $in: videoIds }, isDeleted: false };
        const [comments, total] = await Promise.all([
            commentModel.find(filter).populate("userid", "name image username").populate("videoid", "videoTitle")
                .sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            commentModel.countDocuments(filter),
        ]);
        const rows = await Promise.all(comments.map(async (comment) => {
            let publicId = comment.publicId;
            if (!publicId) {
                const candidate = randomUUID();
                await commentModel.updateOne({ _id: comment._id, publicId: { $exists: false } }, { $set: { publicId: candidate } });
                publicId = (await commentModel.findById(comment._id).select("publicId").lean())?.publicId || candidate;
            }
            return {
                id: publicId,
                text: comment.isHidden ? "This comment is hidden." : comment.commentbody,
                hidden: Boolean(comment.isHidden),
                editedAt: comment.editedAt || null,
                createdAt: comment.createdAt,
                isReply: Boolean(comment.parentComment),
                videoId: String(comment.videoid?._id || comment.videoid || ""),
                commenter: {
                    name: comment.userid?.name || comment.userid?.username || "YouuTube user",
                    username: comment.userid?.username || "",
                    image: comment.userid?.image || "",
                },
                videoTitle: comment.videoid?.videoTitle || "Unavailable video",
                canReply: !comment.isHidden,
            };
        }));
        return res.status(200).json({ comments: rows, page, limit, total, hasMore: page * limit < total });
    } catch (error) {
        console.error("Studio comments failed:", error.message);
        return res.status(500).json({ message: "Unable to load channel comments." });
    }
}

export async function updateStudioBranding(req, res) {
    const name = String(req.body.name || "").trim();
    const description = String(req.body.description || "").trim();
    const files = Object.values(req.files || {}).flat();
    const uploadedAssets = [];
    try {
        if (!name || name.length > 60) return res.status(400).json({ message: "Channel names must contain 1 to 60 characters." });
        if (description.length > 1000) return res.status(400).json({ message: "Channel descriptions can be up to 1,000 characters." });
        for (const file of files) {
            if (!(await hasValidImageSignature(file))) return res.status(400).json({ message: "That channel image is invalid. Choose a real JPG, PNG, or WebP file." });
        }
        if (files.length && !imageKitConfigured()) return res.status(503).json({ message: "Channel image uploads need ImageKit storage. Add IMAGEKIT_PRIVATE_KEY to the API service and retry." });
        const channel = await getOwnedChannel(req.account._id);
        if (!channel) return res.status(404).json({ message: "Create a channel before changing its branding." });

        const updates = {
            name,
            handle: name.replace(/\s+/g, "").toLowerCase(),
            description,
        };
        for (const file of files) {
            const key = file.fieldname === "channelImage" ? "image" : file.fieldname === "banner" ? "banner" : "";
            if (!key) continue;
            const asset = await uploadImageKitFile(file, "channels");
            uploadedAssets.push(asset);
            updates[key] = asset.url;
            updates[`${key}StorageId`] = asset.fileId;
        }

        const previousAssets = files.map((file) => file.fieldname === "channelImage" ? channel.imageStorageId : channel.bannerStorageId).filter(Boolean);
        const savedChannel = await channelModel.findOneAndUpdate(
            { _id: channel._id, owner: req.account._id },
            { $set: updates },
            { new: true, runValidators: true },
        );
        if (!savedChannel) throw new Error("The channel could not be found after validating its owner.");
        const owner = await userModel.findByIdAndUpdate(req.account._id, { $set: { channelName: savedChannel.name, description: savedChannel.description, channelId: savedChannel._id } }, { new: true });
        await Promise.all(previousAssets.map((fileId) => deleteImageKitFile(fileId).catch((error) => console.error("Old channel artwork cleanup failed:", error.message))));
        return res.status(200).json({
            message: "Channel branding saved.",
            channel: { _id: String(savedChannel._id), name: savedChannel.name, handle: savedChannel.handle, description: savedChannel.description, image: savedChannel.image, banner: savedChannel.banner, subscribers: savedChannel.subscribers },
            user: owner,
        });
    } catch (error) {
        await Promise.all(uploadedAssets.map((asset) => deleteImageKitFile(asset.fileId).catch(() => {})));
        console.error("Studio branding update failed:", error.message);
        return res.status(500).json({ message: "Unable to save channel branding." });
    } finally {
        await Promise.all(files.map((file) => unlink(file.path).catch(() => {})));
    }
}
