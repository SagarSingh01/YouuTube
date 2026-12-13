import { createHmac, randomUUID } from "node:crypto";
import { WebSocketServer, WebSocket } from "ws";
import callRoomModel from "../models/callRoom.model.js";
import userModel from "../models/user.model.js";
import { verifyInviteKey } from "../controllers/call.controller.js";
import { verifyFirebaseIdToken } from "../middleware/verifyFirebase.js";
import trustedDeviceModel from "../models/trustedDevice.model.js";
import { emailOtpRequired, requestDeviceContext } from "./loginSecurity.js";

const send = (socket, payload) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
};

function iceServersFor(userId) {
    const servers = [{ urls: "stun:stun.l.google.com:19302" }];
    const urls = String(process.env.TURN_URL || "").split(",").map((value) => value.trim()).filter(Boolean);
    const sharedSecret = process.env.TURN_SHARED_SECRET;
    if (!urls.length || !sharedSecret) return servers;

    const username = `${Math.floor(Date.now() / 1000) + 12 * 60 * 60}:${userId}`;
    const credential = createHmac("sha1", sharedSecret).update(username).digest("base64");
    servers.push({ urls, username, credential });
    return servers;
}

export function attachCallSignaling(server) {
    const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 * 1024 });
    const activeRooms = new Map();
    if (process.env.NODE_ENV === "production" && (!process.env.TURN_URL || !process.env.TURN_SHARED_SECRET)) {
        console.warn("Call TURN service is not configured. Calls may fail on networks that block direct peer connections.");
    }

    server.on("upgrade", (request, socket, head) => {
        const pathname = new URL(request.url || "/", "http://localhost").pathname;
        if (!pathname.startsWith("/ws/calls/")) {
            socket.destroy();
            return;
        }
        const roomId = decodeURIComponent(pathname.slice("/ws/calls/".length));
        wss.handleUpgrade(request, socket, head, (client) => wss.emit("connection", client, request, roomId));
    });

    wss.on("connection", (socket, _request, roomId) => {
        const authTimer = setTimeout(() => socket.close(1008, "Join verification timed out"), 8000);
        let peer = null;
        let messageWindow = Date.now();
        let messageCount = 0;

        socket.on("message", async (raw) => {
            let message;
            try { message = JSON.parse(raw.toString()); }
            catch { socket.close(1003, "Messages must be JSON"); return; }

            if (!peer) {
                if (message.type !== "join" || !message.idToken || !message.inviteKey) {
                    socket.close(1008, "Join verification required");
                    return;
                }
                try {
                    const claims = await verifyFirebaseIdToken(message.idToken);
                    if (claims.email_verified !== true || typeof claims.email !== "string") throw new Error("A verified Firebase account is required.");
                    const [room, user] = await Promise.all([
                        callRoomModel.findOne({ roomId }).select("+inviteHash"),
                        userModel.findOne({ email: claims.email.toLowerCase() }).select("name"),
                    ]);
                    if (emailOtpRequired()) {
                        const deviceId = new URL(_request.url || "/", "http://localhost").searchParams.get("deviceId") || "";
                        const deviceRequest = { ..._request, ip: _request.socket.remoteAddress, headers: { ..._request.headers, "x-device-id": deviceId } };
                        const { fingerprint } = requestDeviceContext(deviceRequest);
                        const trustedDevice = fingerprint && await trustedDeviceModel.exists({ user: user?._id, fingerprint, revokedAt: null, trustedUntil: { $gt: new Date() } });
                        if (!trustedDevice) throw new Error("Verify this device with the email code before joining calls.");
                    }
                    if (!room || !user || !verifyInviteKey(message.inviteKey, room.inviteHash) || room.ended || room.expiresAt < new Date()) {
                        socket.close(1008, "Invalid or expired call invite");
                        return;
                    }
                    const privileged = String(room.host) === String(user._id) || room.cohosts.some((id) => String(id) === String(user._id));
                    if (room.locked && !privileged) {
                        send(socket, { type: "join-rejected", reason: "The host locked this call." });
                        socket.close(1008, "Call locked");
                        return;
                    }
                    const roomPeers = activeRooms.get(roomId) || new Map();
                    if (roomPeers.size >= room.maxParticipants) {
                        send(socket, { type: "join-rejected", reason: "This call is full." });
                        socket.close(1008, "Call full");
                        return;
                    }
                    clearTimeout(authTimer);
                    peer = {
                        id: randomUUID(), userId: String(user._id), name: user.name || "Guest",
                        role: String(room.host) === String(user._id) ? "host" : room.cohosts.some((id) => String(id) === String(user._id)) ? "cohost" : "participant",
                        room, socket, muted: false, cameraOff: false, handRaised: false,
                        mutedByHost: false, screenShareBlocked: false,
                    };
                    peer.room.allowChat = Boolean(room.allowChat);
                    peer.room.allowScreenShare = Boolean(room.allowScreenShare);
                    roomPeers.set(peer.id, peer);
                    activeRooms.set(roomId, roomPeers);

                    send(socket, { type: "joined", peerId: peer.id, role: peer.role, roomId, iceServers: iceServersFor(peer.userId), allowChat: room.allowChat, allowScreenShare: room.allowScreenShare, participants: [...roomPeers.values()].filter((item) => item.id !== peer.id).map(({ id, name, role, muted, cameraOff, handRaised }) => ({ peerId: id, name, role, muted, cameraOff, handRaised })) });
                    for (const other of roomPeers.values()) {
                        if (other.id !== peer.id) send(other.socket, { type: "participant-joined", participant: { peerId: peer.id, name: peer.name, role: peer.role, muted: peer.muted, cameraOff: peer.cameraOff, handRaised: peer.handRaised } });
                    }
                } catch (error) {
                    console.error("Call signaling join error:", error);
                    socket.close(1011, "Unable to join call");
                }
                return;
            }

            if (Date.now() - messageWindow > 10_000) { messageWindow = Date.now(); messageCount = 0; }
            messageCount += 1;
            if (messageCount > 60) { socket.close(1008, "Message rate exceeded"); return; }
            const roomPeers = activeRooms.get(roomId);
            if (!roomPeers) return;
            const broadcast = (payload, except = null) => {
                for (const other of roomPeers.values()) if (other.id !== except) send(other.socket, payload);
            };
            const isModerator = peer.role === "host" || peer.role === "cohost";

            if (message.type === "signal" && typeof message.to === "string") {
                const target = roomPeers.get(message.to);
                if (target) send(target.socket, { type: "signal", from: peer.id, signal: message.signal });
            } else if (message.type === "participant-state") {
                if (typeof message.muted === "boolean" && !peer.mutedByHost) peer.muted = message.muted;
                if (typeof message.cameraOff === "boolean") peer.cameraOff = message.cameraOff;
                if (typeof message.handRaised === "boolean") peer.handRaised = message.handRaised;
                broadcast({ type: "participant-state", peerId: peer.id, muted: peer.muted, cameraOff: peer.cameraOff, handRaised: peer.handRaised });
            } else if (message.type === "chat") {
                if (!peer.room.allowChat || typeof message.text !== "string" || message.text.length > 2000) return;
                if (message.file && (typeof message.file.name !== "string" || typeof message.file.data !== "string" || message.file.data.length > 650_000)) return;
                broadcast({ type: "chat", id: randomUUID(), peerId: peer.id, name: peer.name, text: message.text.slice(0, 2000), file: message.file || null, sentAt: Date.now() });
            } else if (message.type === "host-action" && isModerator) {
                const target = typeof message.peerId === "string" ? roomPeers.get(message.peerId) : null;
                if (message.action === "lock" && peer.role === "host") {
                    const locked = Boolean(message.value);
                    await callRoomModel.updateOne({ roomId }, { $set: { locked } });
                    for (const item of roomPeers.values()) item.room.locked = locked;
                    broadcast({ type: "room-update", locked });
                } else if (message.action === "chat-permission" && peer.role === "host") {
                    const allowChat = Boolean(message.value);
                    await callRoomModel.updateOne({ roomId }, { $set: { allowChat } });
                    for (const item of roomPeers.values()) item.room.allowChat = allowChat;
                    broadcast({ type: "room-update", allowChat });
                } else if (message.action === "screen-permission" && peer.role === "host") {
                    const allowScreenShare = Boolean(message.value);
                    await callRoomModel.updateOne({ roomId }, { $set: { allowScreenShare } });
                    for (const item of roomPeers.values()) item.room.allowScreenShare = allowScreenShare;
                    broadcast({ type: "room-update", allowScreenShare });
                } else if (message.action === "promote" && peer.role === "host" && target) {
                    target.role = "cohost";
                    await callRoomModel.updateOne({ roomId }, { $addToSet: { cohosts: target.userId } });
                    broadcast({ type: "role-update", peerId: target.id, role: "cohost" });
                } else if (message.action === "mute" && target) {
                    target.mutedByHost = Boolean(message.value);
                    send(target.socket, { type: "force-mute", muted: target.mutedByHost });
                    broadcast({ type: "participant-state", peerId: target.id, muted: target.mutedByHost, cameraOff: target.cameraOff, handRaised: target.handRaised });
                } else if (message.action === "remove" && target && target.role !== "host") {
                    send(target.socket, { type: "removed", reason: "The host removed you from the call." });
                    target.socket.close(1008, "Removed by host");
                } else if (message.action === "end-room" && peer.role === "host") {
                    await callRoomModel.updateOne({ roomId }, { $set: { ended: true } });
                    broadcast({ type: "room-ended" });
                    for (const item of roomPeers.values()) item.socket.close(1000, "Call ended by host");
                }
            }
        });

        socket.on("close", () => {
            clearTimeout(authTimer);
            if (!peer) return;
            const roomPeers = activeRooms.get(roomId);
            if (!roomPeers) return;
            roomPeers.delete(peer.id);
            for (const other of roomPeers.values()) send(other.socket, { type: "participant-left", peerId: peer.id });
            if (roomPeers.size === 0) activeRooms.delete(roomId);
        });
    });

    return wss;
}
