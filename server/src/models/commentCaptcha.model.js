import mongoose from "mongoose";

const commentCaptchaSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, index: true },
    answer: { type: String, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
}, { timestamps: true });

export default mongoose.models.commentCaptcha || mongoose.model("commentCaptcha", commentCaptchaSchema);
