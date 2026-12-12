import mongoose from "mongoose";

const downloadClaimSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    video: { type: mongoose.Schema.Types.ObjectId, ref: "videoFile", required: true },
    download: { type: mongoose.Schema.Types.ObjectId, ref: "download", default: null },
    status: { type: String, enum: ["preparing", "authorized", "downloading", "completed", "failed"], required: true, default: "preparing" },
    authorizationExpiresAt: { type: Date, default: null },
}, { timestamps: true });

downloadClaimSchema.index({ user: 1, video: 1 }, { unique: true });

const downloadClaimModel = mongoose.models.downloadClaim || mongoose.model("downloadClaim", downloadClaimSchema);
export default downloadClaimModel;
