import mongoose from "mongoose";

const historySchema = mongoose.Schema(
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

historySchema.index({ viewer: 1, createdAt: -1 });

const historyModel = mongoose.model("history", historySchema);

export default historyModel;
