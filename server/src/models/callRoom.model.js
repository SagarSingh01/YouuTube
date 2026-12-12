import mongoose from "mongoose";

const callRoomSchema = new mongoose.Schema({
    roomId: { type: String, required: true, unique: true, index: true },
    host: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    inviteHash: { type: String, required: true, select: false },
    locked: { type: Boolean, default: false },
    ended: { type: Boolean, default: false },
    maxParticipants: { type: Number, default: 4, min: 2, max: 4 },
    allowChat: { type: Boolean, default: true },
    allowScreenShare: { type: Boolean, default: true },
    cohosts: [{ type: mongoose.Schema.Types.ObjectId, ref: "user" }],
    expiresAt: { type: Date, default: () => new Date(Date.now() + 24 * 60 * 60 * 1000), index: { expires: 0 } },
}, { timestamps: true });

export default mongoose.models.callRoom || mongoose.model("callRoom", callRoomSchema);
