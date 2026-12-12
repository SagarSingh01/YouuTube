import mongoose from "mongoose";
import { randomUUID } from "node:crypto";

const commentHistorySchema = new mongoose.Schema({
    version: { type: Number, required: true },
    body: { type: String, required: true },
    editedBy: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    action: { type: String, enum: ["created", "edited", "deleted"], required: true },
    editedAt: { type: Date, default: Date.now },
}, { _id: false });

const commentSchema = new mongoose.Schema({
    publicId: { type: String, required: true, unique: true, sparse: true },
    userid: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, index: true },
    videoid: { type: mongoose.Schema.Types.ObjectId, ref: "videoFile", required: true, index: true },
    parentComment: { type: mongoose.Schema.Types.ObjectId, ref: "comment", default: null, index: true },
    commentbody: { type: String, required: true, trim: true, maxlength: 2000, default: "" },
    normalizedText: { type: String, default: "", index: true },
    usercommented: { type: String, default: "" },
    language: { type: String, default: "auto", maxlength: 12 },
    translations: { type: Map, of: String, default: {} },
    locationSnapshot: { type: String, default: "", maxlength: 80 },
    mentions: [{ type: mongoose.Schema.Types.ObjectId, ref: "user" }],
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: "user" }],
    dislikes: [{ type: mongoose.Schema.Types.ObjectId, ref: "user" }],
    version: { type: Number, default: 1 },
    editCount: { type: Number, default: 0 },
    editedAt: { type: Date, default: null },
    isDeleted: { type: Boolean, default: false, index: true },
    isHidden: { type: Boolean, default: false, index: true },
    history: { type: [commentHistorySchema], default: [] },
}, { timestamps: true });

commentSchema.index({ videoid: 1, createdAt: -1 });
commentSchema.index({ userid: 1, videoid: 1, normalizedText: 1, createdAt: -1 });
commentSchema.pre("validate", function () {
    if (!this.publicId) this.publicId = randomUUID();
});

export default mongoose.models.comment || mongoose.model("comment", commentSchema);
