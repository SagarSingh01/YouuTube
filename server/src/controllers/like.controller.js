import mongoose from "mongoose";
import video from "../models/video.model.js";
import like from "../models/like.model.js";
import { presentVideosForViewer } from "../services/videoPresentation.js";

async function visibleReactions(reactions, userId, options) {
    const visibleVideos = await presentVideosForViewer(reactions.filter((item) => item.videoid).map((item) => item.videoid), userId, options);
    const byId = new Map(visibleVideos.map((item) => [String(item._id), item]));
    return reactions.map((item) => ({ ...item, videoid: byId.get(String(item.videoid?._id)) || null })).filter((item) => item.videoid);
}

async function reactionSummary(videoId) {
    const item = await video.findById(videoId).select("like dislike").lean();
    return { likes: Number(item?.like || 0), dislikes: Number(item?.dislike || 0) };
}

async function changeCount(videoId, reaction, amount) {
    await video.updateOne({ _id: videoId }, { $inc: { [reaction === "like" ? "like" : "dislike"]: amount } });
}

export async function handleReaction(req, res) {
    const { videoId } = req.params;
    const reaction = req.body?.reaction;
    if (!mongoose.Types.ObjectId.isValid(videoId)) return res.status(400).json({ message: "Invalid video." });
    if (!["like", "dislike"].includes(reaction)) return res.status(400).json({ message: "Choose a like or dislike reaction." });

    try {
        const exists = await video.exists({ _id: videoId, status: "active" });
        if (!exists) return res.status(404).json({ message: "Video not found." });
        const viewer = req.account._id;
        const existing = await like.findOne({ viewer, videoid: videoId });
        let selectedReaction = reaction;

        if (existing) {
            const current = existing.reaction || "like";
            if (current === reaction) {
                const removed = await like.findOneAndDelete({ _id: existing._id });
                if (removed) await changeCount(videoId, current, -1);
                selectedReaction = null;
            } else {
                const expectedReaction = existing.reaction
                    ? { reaction: existing.reaction }
                    : { reaction: { $exists: false } };
                const changed = await like.updateOne({ _id: existing._id, ...expectedReaction }, { $set: { reaction, likedOn: new Date() } });
                if (changed.modifiedCount) {
                    await changeCount(videoId, current, -1);
                    await changeCount(videoId, reaction, 1);
                } else {
                    const latest = await like.findOne({ viewer, videoid: videoId }).select("reaction").lean();
                    selectedReaction = latest?.reaction || null;
                }
            }
        } else {
            try {
                await like.create({ viewer, videoid: videoId, reaction });
                await changeCount(videoId, reaction, 1);
            } catch (error) {
                if (error?.code !== 11000) throw error;
                const latest = await like.findOne({ viewer, videoid: videoId }).select("reaction").lean();
                selectedReaction = latest?.reaction || null;
            }
        }

        return res.status(200).json({ reaction: selectedReaction, liked: selectedReaction === "like", ...(await reactionSummary(videoId)) });
    } catch (error) {
        console.error("Video reaction failed:", error.message);
        return res.status(500).json({ message: "Unable to save your reaction." });
    }
}

export async function getMyReactions(req, res) {
    try {
        const reactions = await like.find({ viewer: req.account._id }).populate({ path: "videoid", match: { status: "active" }, model: "videoFile" }).lean();
        return res.status(200).json(await visibleReactions(reactions, req.account._id));
    } catch (error) {
        console.error("Reaction list failed:", error.message);
        return res.status(500).json({ message: "Unable to load your reactions." });
    }
}

export async function getMyLikes(req, res) {
    try {
        const reactions = await like.find({ viewer: req.account._id, $or: [{ reaction: "like" }, { reaction: { $exists: false } }] })
            .populate({ path: "videoid", match: { status: "active" }, model: "videoFile" }).lean();
        return res.status(200).json(await visibleReactions(reactions, req.account._id, { includeUnavailable: true }));
    } catch (error) {
        console.error("Liked video list failed:", error.message);
        return res.status(500).json({ message: "Unable to load your liked videos." });
    }
}

export async function getLikedVideos(req, res) {
    if (!mongoose.Types.ObjectId.isValid(req.params.userId) || String(req.params.userId) !== String(req.account._id)) {
        return res.status(403).json({ message: "You can only view your own liked videos." });
    }
    return getMyLikes(req, res);
}
