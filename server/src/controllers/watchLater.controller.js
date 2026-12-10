import watchlater from "../models/watchLater.model.js";

export const handlewatchlater = async (req, res) => {
    try {
        const { userId } = req.body;
        const { videoId } = req.params;

        if (!userId || !videoId) {
            return res.status(400).json({
                message: "User ID and video ID are required.",
            });
        }

        const existingVideo = await watchlater.findOne({
            viewer: userId,
            videoid: videoId,
        });

        if (existingVideo) {
            await watchlater.findByIdAndDelete(existingVideo._id);

            return res.status(200).json({
                watchlater: false,
                message: "Removed from Watch Later.",
            });
        }

        await watchlater.create({
            viewer: userId,
            videoid: videoId,
        });

        return res.status(201).json({
            watchlater: true,
            message: "Added to Watch Later.",
        });
    } catch (error) {
        console.error("Watch Later Error:", error);

        return res.status(500).json({
            message: "Something went wrong.",
        });
    }
};

export const getallwatchlater = async (req, res) => {
    try {
        const { userId } = req.params;

        if (!userId) {
            return res.status(400).json({
                message: "User ID is required.",
            });
        }

        const watchlatervideo = await watchlater
            .find({ viewer: userId })
            .populate("videoid")
            .sort({ createdAt: -1 });

        return res.status(200).json(watchlatervideo);
    } catch (error) {
        console.error("Get Watch Later Error:", error);

        return res.status(500).json({
            message: "Unable to fetch Watch Later videos.",
        });
    }
};