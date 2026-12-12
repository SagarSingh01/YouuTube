import mongoose from "mongoose";

const commentRateWindowSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    action: { type: String, enum: ["post", "translate"], required: true },
    windowStart: { type: Date, required: true },
    count: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true, expires: 0 },
});

commentRateWindowSchema.index({ user: 1, action: 1, windowStart: 1 }, { unique: true });

export default mongoose.models.commentRateWindow || mongoose.model("commentRateWindow", commentRateWindowSchema);
