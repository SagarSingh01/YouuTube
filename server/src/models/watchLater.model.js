
import mongoose from "mongoose";

const watchLaterSchema = mongoose.Schema(
    {
        viewer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "user",
            required: true,
        },
        videoid: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "videoFile",
            required: true,
        },
    },
    {
        timestamps: true,
    }
);

watchLaterSchema.index({ viewer: 1, videoid: 1 }, { unique: true });

const watchLaterModel = mongoose.model("watchlater", watchLaterSchema);

export default watchLaterModel;
