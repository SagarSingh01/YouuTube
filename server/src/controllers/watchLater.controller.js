import mongoose from "mongoose";
import watchlater from "../models/watchLater.model.js";
import video from "../models/video.model.js";
import { presentVideosForViewer } from "../services/videoPresentation.js";

export async function toggleWatchLater(req, res) {
    const { videoId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(videoId)) return res.status(400).json({ message: "Invalid video." });
    try {
        const available = await video.exists({ _id: videoId, status: "active" });
        if (!available) return res.status(404).json({ message: "Video not found." });
        const membership = { viewer: req.account._id, videoid: videoId };
        const removed = await watchlater.findOneAndDelete(membership);
        if (removed) return res.status(200).json({ watchlater: false, message: "Removed from Watch Later." });
        try {
            await watchlater.create(membership);
            return res.status(201).json({ watchlater: true, message: "Added to Watch Later." });
        } catch (error) {
            if (error?.code === 11000) return res.status(200).json({ watchlater: true, message: "Already in Watch Later." });
            throw error;
        }
    } catch (error) {
        console.error("Watch Later update failed:", error.message);
        return res.status(500).json({ message: "Unable to update Watch Later." });
    }
}

export async function getWatchLater(req, res) {
    try {
        const items = await watchlater.find({ viewer: req.account._id })
            .populate({ path: "videoid", match: { status: "active" }, model: "videoFile" })
            .sort({ createdAt: -1 }).lean();
        const present = await presentVideosForViewer(items.filter((item) => item.videoid).map((item) => item.videoid), req.account._id);
        const byId = new Map(present.map((item) => [String(item._id), item]));
        return res.status(200).json(items.map((item) => ({ ...item, videoid: byId.get(String(item.videoid?._id)) || null })).filter((item) => item.videoid));
    } catch (error) {
        console.error("Watch Later list failed:", error.message);
        return res.status(500).json({ message: "Unable to load Watch Later." });
    }
}
