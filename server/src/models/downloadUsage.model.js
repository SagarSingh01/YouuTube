import mongoose from "mongoose";

const downloadUsageSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    dayKey: { type: String, required: true },
    count: { type: Number, default: 0, min: 0 },
}, { timestamps: true });

downloadUsageSchema.index({ user: 1, dayKey: 1 }, { unique: true });
const downloadUsageModel = mongoose.models.downloadUsage || mongoose.model("downloadUsage", downloadUsageSchema);
export default downloadUsageModel;
