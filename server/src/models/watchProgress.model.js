import mongoose from "mongoose";

const watchProgressSchema = new mongoose.Schema({
    viewer: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    video: { type: mongoose.Schema.Types.ObjectId, ref: "videoFile", required: true },
    position: { type: Number, default: 0, min: 0 },
    duration: { type: Number, default: 0, min: 0 },
    completionThreshold: { type: Number, default: 0.9, min: 0.5, max: 1 },
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
}, { timestamps: true });

watchProgressSchema.index({ viewer: 1, video: 1 }, { unique: true });

export default mongoose.models.watchProgress || mongoose.model("watchProgress", watchProgressSchema);
