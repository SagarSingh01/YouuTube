import mongoose from "mongoose";

const downloadSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, index: true },
    video: { type: mongoose.Schema.Types.ObjectId, ref: "videoFile", required: true },
    requestedAt: { type: Date, default: Date.now, index: true },
    status: { type: String, enum: ["authorized", "downloading", "completed", "failed"], default: "authorized", index: true },
    plan: { type: String, enum: ["Free", "Bronze", "Silver", "Gold"], required: true },
    fileSize: { type: Number, required: true },
    ipAddress: { type: String, default: "" },
    userAgent: { type: String, default: "" },
    browser: { type: String, default: "Unknown" },
    device: { type: String, default: "Unknown" },
    countsTowardQuota: { type: Boolean, default: true },
    dayKey: { type: String, required: true },
}, { timestamps: true });

downloadSchema.index({ user: 1, requestedAt: -1 });
const downloadModel = mongoose.models.download || mongoose.model("download", downloadSchema);
export default downloadModel;
