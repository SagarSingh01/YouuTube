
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

const watchLaterModel = mongoose.model("watchlater", watchLaterSchema);

export default watchLaterModel;