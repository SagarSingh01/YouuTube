import mongoose from "mongoose";

const commentAuditSchema = new mongoose.Schema({
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "user", default: null },
    comment: { type: mongoose.Schema.Types.ObjectId, ref: "comment", default: null },
    video: { type: mongoose.Schema.Types.ObjectId, ref: "videoFile", default: null },
    action: { type: String, enum: ["created", "edited", "deleted", "reaction", "report", "blocked", "moderated"], required: true },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

commentAuditSchema.index({ comment: 1, createdAt: -1 });
commentAuditSchema.index({ actor: 1, createdAt: -1 });

export default mongoose.models.commentAudit || mongoose.model("commentAudit", commentAuditSchema);
