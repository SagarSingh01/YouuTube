import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

if (process.env.NODE_ENV === "production" && !process.env.MEDIA_SIGNING_SECRET) {
    throw new Error("MEDIA_SIGNING_SECRET is required in production.");
}
const signingSecret = process.env.MEDIA_SIGNING_SECRET || randomBytes(32).toString("hex");

export function assetSignature(action, resourceId, expires, userId = "") {
    return createHmac("sha256", signingSecret).update(`${action}:${resourceId}:${expires}:${userId}`).digest("hex");
}

export function isAssetSignatureValid(action, resourceId, expiresValue, userIdValue, signature) {
    const expires = Number(expiresValue);
    const userId = userIdValue || "";
    if (!Number.isSafeInteger(expires) || expires <= Math.floor(Date.now() / 1000) || expires > Math.floor(Date.now() / 1000) + 86_400) return false;
    if (!/^[a-f\d]{64}$/i.test(signature || "")) return false;
    const expected = Buffer.from(assetSignature(action, resourceId, expires, userId), "hex");
    const received = Buffer.from(signature, "hex");
    return expected.length === received.length && timingSafeEqual(expected, received);
}

export function signedMediaPath(videoId, userId = "") {
    const expires = Math.floor(Date.now() / 1000) + 6 * 60 * 60;
    const signature = assetSignature("media", videoId, expires, userId);
    const query = new URLSearchParams({ expires: String(expires), signature });
    if (userId) query.set("uid", userId);
    return `/media/${videoId}?${query.toString()}`;
}
