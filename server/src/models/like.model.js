import mongoose from "mongoose";

const likeSchema = new mongoose.Schema({
    viewer: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    videoid: { type: mongoose.Schema.Types.ObjectId, ref: "videoFile", required: true },
    reaction: { type: String, enum: ["like", "dislike"], default: "like" },
    likedOn: { type: Date, default: Date.now },
}, { timestamps: true });

likeSchema.index({ viewer: 1, videoid: 1 }, { unique: true });

const likeModel = mongoose.models.like || mongoose.model("like", likeSchema);

export default likeModel;
