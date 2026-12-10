import video from "../models/video.model.js";
import like from "../models/like.model.js";
import mongoose from "mongoose";

export const handlelike = async (req, res) => {
    const { userId } = req.body;
    const { videoId } = req.params;

    try {
        if (
            !mongoose.Types.ObjectId.isValid(userId) ||
            !mongoose.Types.ObjectId.isValid(videoId)
        ) {
            return res.status(400).json({
                message: "Invalid user or video ID."
            });
        }

        const existingLike = await like.findOne({
            viewer: userId,
            videoid: videoId,
        });

        if (existingLike) {
            await like.findByIdAndDelete(existingLike._id);

            await video.findByIdAndUpdate(videoId, {
                $inc: { like: -1 }
            });

            return res.status(200).json({ liked: false });
        }

        await like.create({
            viewer: userId,
            videoid: videoId
        });

        await video.findByIdAndUpdate(videoId, {
            $inc: { like: 1 }
        });

        return res.status(200).json({ liked: true });

    } catch (error) {
        console.error("Like Error:", error);

        return res.status(500).json({
            message: "Something went wrong."
        });
    }
};

export const getallLikedVideo = async (req, res) => {
    try {
        const { userId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(userId)) {
            return res.status(400).json({
                message: "Invalid user ID."
            });
        }

        const likedVideos = await like
            .find({ viewer: userId })
            .populate({
                path: "videoid",
                model: "videoFile"
            });

        return res.status(200).json(likedVideos);

    } catch (error) {
        console.error("Get Liked Videos Error:", error);

        return res.status(500).json({
            message: "Something went wrong."
        });
    }
};