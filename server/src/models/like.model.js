import mongoose from "mongoose";

const likeSchema = mongoose.Schema(
    {
        viewer: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "user",
            required: true,
        },
        videoid: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "videofiles",
            required: true,
        },
        likedOn: { type: Date, default: Date.now },
    },
    {
        timestamps: true,
    }
);

const likeModel = mongoose.model("like", likeSchema);

export default likeModel