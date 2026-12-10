import mongoose from "mongoose";
import video from "../models/video.model.js";
import history from "../models/history.model.js";

export const handlehistory = async (req, res) => {
    const { userId } = req.body;
    const { videoId } = req.params;

    try {
        if (
            !mongoose.Types.ObjectId.isValid(userId) ||
            !mongoose.Types.ObjectId.isValid(videoId)
        ) {
            return res.status(400).json({
                message: "Invalid user ID or video ID",
            });
        }

        await history.create({
            viewer: userId,
            videoid: videoId,
        });

        await video.findByIdAndUpdate(videoId, {
            $inc: { views: 1 },
        });

        return res.status(201).json({
            message: "History saved successfully",
            history: true,
        });

    } catch (error) {
        console.error("Save History Error:", error);

        return res.status(500).json({
            message: "Unable to save history",
            error: error.message,
        });
    }
};


export const handleview = async (req, res) => {
    const { videoId } = req.params;

    try {
        if (!mongoose.Types.ObjectId.isValid(videoId)) {
            return res.status(400).json({
                message: "Invalid video ID",
            });
        }

        await video.findByIdAndUpdate(videoId, {
            $inc: { views: 1 },
        });

        return res.status(200).json({
            message: "View counted successfully",
        });

    } catch (error) {
        console.error("Handle View Error:", error);

        return res.status(500).json({
            message: "Unable to update views",
        });
    }
};


export const getallhistoryVideo = async (req, res) => {
    const { userId } = req.params;

    try {
        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({
                message: "Invalid user ID",
            });
        }

        const historyvideo = await history
            .find({ viewer: userId })
            .populate("videoid")
            .sort({ createdAt: -1 });

        return res.status(200).json(historyvideo);

    } catch (error) {
        console.error("Get History Error:", error);

        return res.status(500).json({
            message: "Unable to fetch watch history",
            error: error.message,
        });
    }
};