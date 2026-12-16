import https from "node:https";
import path from "node:path";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";

const uploadEndpoint = "https://upload.imagekit.io/api/v1/files/upload";

export function imageKitConfigured() {
    return Boolean(process.env.IMAGEKIT_PRIVATE_KEY?.trim());
}

function authOptions() {
    const privateKey = process.env.IMAGEKIT_PRIVATE_KEY?.trim();
    if (!privateKey) throw new Error("ImageKit storage is not configured.");
    return { auth: `${privateKey}:` };
}

function requestJson(url, options = {}, body) {
    return new Promise((resolve, reject) => {
        const request = https.request(url, { ...options, ...authOptions() }, (response) => {
            const chunks = [];
            response.on("data", (chunk) => chunks.push(chunk));
            response.on("error", reject);
            response.on("end", () => {
                const text = Buffer.concat(chunks).toString("utf8");
                let payload = {};
                try { payload = text ? JSON.parse(text) : {}; }
                catch { payload = { message: "The media provider returned an invalid response." }; }
                const status = Number(response.statusCode || 500);
                if (status < 200 || status >= 300) {
                    const error = new Error(payload.message || payload.help || `Media provider request failed (${status}).`);
                    error.statusCode = status;
                    reject(error);
                    return;
                }
                resolve(payload);
            });
        });
        request.setTimeout(15 * 60 * 1000, () => request.destroy(new Error("Media storage request timed out.")));
        request.on("error", reject);
        if (body) request.end(body);
        else request.end();
    });
}

export async function uploadImageKitFile(file, folder) {
    if (!imageKitConfigured()) throw new Error("ImageKit storage is not configured.");

    const boundary = `----YouuTubeMedia${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`;
    const fileName = path.basename(file.originalname || file.filename || "upload.bin").replace(/[\r\n"\\]/g, "_");
    const textFields = [
        ["fileName", fileName],
        ["folder", `/YouuTube/${folder}`],
        ["useUniqueFileName", "true"],
    ];
    const fieldParts = textFields.map(([name, value]) =>
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
    ).join("");
    const prefix = Buffer.from(
        `${fieldParts}--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${fileName}"\r\nContent-Type: ${file.mimetype || "application/octet-stream"}\r\n\r\n`,
    );
    const suffix = Buffer.from(`\r\n--${boundary}--\r\n`);
    const contentLength = prefix.length + Number(file.size) + suffix.length;

    return new Promise((resolve, reject) => {
        let settled = false;
        const fail = (error) => {
            if (settled) return;
            settled = true;
            reject(error);
        };
        const request = https.request(uploadEndpoint, {
            method: "POST",
            ...authOptions(),
            headers: {
                "Content-Type": `multipart/form-data; boundary=${boundary}`,
                "Content-Length": String(contentLength),
            },
        }, (response) => {
            const chunks = [];
            response.on("data", (chunk) => chunks.push(chunk));
            response.on("error", fail);
            response.on("end", () => {
                if (settled) return;
                const text = Buffer.concat(chunks).toString("utf8");
                let payload = {};
                try { payload = text ? JSON.parse(text) : {}; }
                catch { payload = { message: "The media provider returned an invalid response." }; }
                const status = Number(response.statusCode || 500);
                if (status < 200 || status >= 300 || !payload.url || !payload.fileId) {
                    fail(new Error(payload.message || payload.help || `Media upload failed (${status}).`));
                    return;
                }
                settled = true;
                resolve({ url: payload.url, fileId: payload.fileId, size: payload.size });
            });
        });
        request.setTimeout(15 * 60 * 1000, () => request.destroy(new Error("Media upload timed out.")));
        request.on("error", fail);
        const stream = createReadStream(file.path);
        stream.on("error", (error) => request.destroy(error));
        stream.on("end", () => request.end(suffix));
        request.write(prefix);
        stream.pipe(request, { end: false });
    });
}

export async function deleteImageKitFile(fileId) {
    if (!fileId || !imageKitConfigured()) return;
    await requestJson(`https://api.imagekit.io/v1/files/${encodeURIComponent(fileId)}`, { method: "DELETE" });
}

export function isImageKitAssetUrl(value) {
    try {
        const url = new URL(value);
        if (url.protocol !== "https:" || url.username || url.password) return false;
        const configuredEndpoint = process.env.IMAGEKIT_URL_ENDPOINT?.trim();
        const configuredHost = configuredEndpoint ? new URL(configuredEndpoint).hostname : "";
        return url.hostname === configuredHost || url.hostname === "ik.imagekit.io" || url.hostname.endsWith(".imagekit.io");
    } catch {
        return false;
    }
}

// Public Free videos can use their stable CDN URL in the player. Keep private,
// unlisted, and membership-gated assets behind the signed API media route.
export function publicImageKitPlaybackUrl(video) {
    const minimumPlan = video.minimumPlan || (video.isPremium ? "Bronze" : "Free");
    return video.visibility === "public" && minimumPlan === "Free" && isImageKitAssetUrl(video.filePath)
        ? video.filePath
        : "";
}

export async function fetchImageKitAsset(value, headers = {}) {
    if (!isImageKitAssetUrl(value)) throw new Error("The stored media URL is not an approved ImageKit URL.");
    return fetch(value, { headers, redirect: "error" });
}

export function pipeRemoteAsset(response, destination) {
    if (!response.body) throw new Error("The media provider returned an empty response.");
    Readable.fromWeb(response.body).on("error", (error) => {
        if (destination.headersSent) destination.destroy(error);
        else destination.status(502).end();
    }).pipe(destination);
}
