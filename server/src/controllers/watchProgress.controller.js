import mongoose from "mongoose";
import watchProgressModel from "../models/watchProgress.model.js";

export async function getWatchProgress(req, res) {
    const { videoId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(videoId)) {
        return res.status(400).json({ message: "A valid video ID is required." });
    }

    try {
        const progress = await watchProgressModel.findOne({ viewer: req.account._id, video: videoId }).lean();
        return res.status(200).json({ progress });
    } catch (error) {
        console.error("Watch progress fetch error:", error);
        return res.status(500).json({ message: "Unable to load watch progress." });
    }
}

export async function saveWatchProgress(req, res) {
    const { videoId } = req.params;
    const { position, duration, completionThreshold = 0.9 } = req.body;
    if (!mongoose.Types.ObjectId.isValid(videoId)) {
        return res.status(400).json({ message: "A valid video ID is required." });
    }

    const safeDuration = Math.max(0, Number(duration) || 0);
    const safePosition = Math.min(safeDuration, Math.max(0, Number(position) || 0));
    const threshold = Math.min(1, Math.max(0.5, Number(completionThreshold) || 0.9));
    if (!safeDuration) return res.status(400).json({ message: "A valid video duration is required." });

    try {
        const previous = await watchProgressModel.findOne({ viewer: req.account._id, video: videoId }).select("completed completedAt").lean();
        const completed = Boolean(previous?.completed || safePosition / safeDuration >= threshold);
        const progress = await watchProgressModel.findOneAndUpdate(
            { viewer: req.account._id, video: videoId },
            {
                $set: {
                    position: safePosition,
                    duration: safeDuration,
                    completionThreshold: threshold,
                    completed,
                    completedAt: completed ? previous?.completedAt || new Date() : null,
                },
            },
            { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        return res.status(200).json({ progress });
    } catch (error) {
        console.error("Watch progress save error:", error);
        return res.status(500).json({ message: "Unable to save watch progress." });
    }
}
