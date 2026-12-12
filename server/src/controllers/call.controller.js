import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import callRoomModel from "../models/callRoom.model.js";

const hashKey = (key) => createHash("sha256").update(String(key)).digest("hex");

export function verifyInviteKey(key, storedHash) {
    if (!key || !storedHash) return false;
    const candidate = Buffer.from(hashKey(key), "hex");
    const expected = Buffer.from(storedHash, "hex");
    return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

export async function createCall(req, res) {
    try {
        const user = req.account;
        const inviteKey = randomBytes(24).toString("base64url");
        const room = await callRoomModel.create({ roomId: randomUUID(), host: user._id, inviteHash: hashKey(inviteKey) });
        return res.status(201).json({ roomId: room.roomId, inviteKey, maxParticipants: room.maxParticipants });
    } catch (error) {
        console.error("Call room create error:", error);
        return res.status(500).json({ message: "Unable to create a call room." });
    }
}

export async function getCall(req, res) {
    const { roomId } = req.params;
    const inviteKey = req.get("x-call-invite-key");
    try {
        const room = await callRoomModel.findOne({ roomId }).select("+inviteHash").lean();
        if (!room || !verifyInviteKey(inviteKey, room.inviteHash)) return res.status(404).json({ message: "This invite is invalid or expired." });
        if (room.ended || room.expiresAt < new Date()) return res.status(410).json({ message: "This call has ended." });
        return res.status(200).json({ room: {
            roomId: room.roomId, host: String(room.host), locked: room.locked, ended: room.ended,
            maxParticipants: room.maxParticipants, allowChat: room.allowChat, allowScreenShare: room.allowScreenShare,
            cohosts: room.cohosts.map(String), createdAt: room.createdAt,
        } });
    } catch (error) {
        console.error("Call room fetch error:", error);
        return res.status(500).json({ message: "Unable to open this call." });
    }
}

export async function joinCall(req, res) {
    const { roomId } = req.params;
    const { inviteKey } = req.body;
    try {
        const room = await callRoomModel.findOne({ roomId }).select("+inviteHash");
        const user = req.account;
        if (!room || !verifyInviteKey(inviteKey, room.inviteHash)) return res.status(404).json({ message: "This invite is invalid or expired." });
        if (!user) return res.status(404).json({ message: "Account not found." });
        const privileged = String(room.host) === String(user._id) || room.cohosts.some((id) => String(id) === String(user._id));
        if (room.ended || room.expiresAt < new Date()) return res.status(410).json({ message: "This call has ended." });
        if (room.locked && !privileged) return res.status(423).json({ message: "The host locked this call." });
        return res.status(200).json({ name: user.name || "Guest", host: String(room.host), cohost: room.cohosts.some((id) => String(id) === String(user._id)), maxParticipants: room.maxParticipants });
    } catch (error) {
        console.error("Call join error:", error);
        return res.status(500).json({ message: "Unable to join this call." });
    }
}
