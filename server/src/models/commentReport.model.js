import mongoose from "mongoose";

const commentReportSchema = new mongoose.Schema({
    comment: { type: mongoose.Schema.Types.ObjectId, ref: "comment", required: true },
    video: { type: mongoose.Schema.Types.ObjectId, ref: "videoFile", required: true },
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    reason: { type: String, enum: ["spam", "harassment", "offensive", "misinformation", "other"], required: true },
    details: { type: String, maxlength: 500, default: "" },
    commentSnapshot: { type: String, maxlength: 2000, default: "" },
    status: { type: String, enum: ["open", "resolved"], default: "open", index: true },
    decision: { type: String, enum: ["hidden", "dismissed", "restored", ""], default: "" },
    handledBy: { type: mongoose.Schema.Types.ObjectId, ref: "user", default: null },
    handledAt: { type: Date, default: null },
}, { timestamps: true });

commentReportSchema.index({ comment: 1, reporter: 1 }, { unique: true });
commentReportSchema.index({ status: 1, createdAt: 1 });

export default mongoose.models.commentReport || mongoose.model("commentReport", commentReportSchema);
