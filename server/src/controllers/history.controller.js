import mongoose from "mongoose";
import video from "../models/video.model.js";
import history from "../models/history.model.js";
import { presentVideosForViewer } from "../services/videoPresentation.js";

export async function saveHistory(req, res) {
    const { videoId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(videoId)) return res.status(400).json({ message: "Invalid video ID." });
    try {
        const watchedVideo = await video.findOne({ _id: videoId, status: "active" });
        if (!watchedVideo) return res.status(404).json({ message: "Video not found." });
        const existing = await history.findOne({ viewer: req.account._id, videoid: watchedVideo._id }).sort({ createdAt: -1 });
        if (existing) {
            await history.deleteMany({ viewer: req.account._id, videoid: watchedVideo._id, _id: { $ne: existing._id } });
            existing.createdAt = new Date();
            await existing.save({ timestamps: false });
        } else {
            await history.create({ viewer: req.account._id, videoid: watchedVideo._id });
        }
        await video.updateOne({ _id: watchedVideo._id }, { $inc: { views: 1 } });
        return res.status(201).json({ message: "Watch history saved.", history: true });
    } catch (error) {
        console.error("Save history failed:", error.message);
        return res.status(500).json({ message: "Unable to save watch history." });
    }
}

export async function deleteHistoryItem(req, res) {
    const { historyId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(historyId)) return res.status(400).json({ message: "Invalid history item." });
    try {
        const item = await history.findOne({ _id: historyId, viewer: req.account._id }).select("videoid").lean();
        if (!item) return res.status(404).json({ message: "History item not found." });
        await history.deleteMany({ viewer: req.account._id, videoid: item.videoid });
        return res.status(200).json({ message: "Video removed from your watch history." });
    } catch (error) {
        console.error("Delete history item failed:", error.message);
        return res.status(500).json({ message: "Unable to remove this history item." });
    }
}

export async function clearHistory(req, res) {
    try {
        const result = await history.deleteMany({ viewer: req.account._id });
        return res.status(200).json({ message: "Watch history cleared.", deletedCount: result.deletedCount || 0 });
    } catch (error) {
        console.error("Clear history failed:", error.message);
        return res.status(500).json({ message: "Unable to clear your watch history." });
    }
}

export async function getHistory(req, res) {
    try {
        const items = await history.find({ viewer: req.account._id })
            .populate({ path: "videoid", match: { status: "active" }, model: "videoFile" })
            .sort({ createdAt: -1 }).lean();
        const present = await presentVideosForViewer(items.filter((item) => item.videoid).map((item) => item.videoid), req.account._id, { includeUnavailable: true });
        const byId = new Map(present.map((item) => [String(item._id), item]));
        return res.status(200).json(items.map((item) => ({ ...item, videoid: byId.get(String(item.videoid?._id)) || null })).filter((item) => item.videoid));
    } catch (error) {
        console.error("Get history failed:", error.message);
        return res.status(500).json({ message: "Unable to load watch history." });
    }
}
