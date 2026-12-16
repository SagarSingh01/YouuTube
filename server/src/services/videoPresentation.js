import path from "node:path";
import { stat } from "node:fs/promises";
import { activeMembership } from "./membershipAccess.js";
import { hasPlanAccess } from "./membershipPlans.js";
import { signedMediaPath } from "./mediaAccess.js";
import channelModel from "../models/channel.model.js";
import { uploadDirectory } from "../lib/storagePaths.js";
import { publicImageKitPlaybackUrl } from "./imageKitStorage.js";

export async function storedVideoExists(video) {
    const source = video.filePath;
    if (typeof source !== "string" || !source.startsWith("/uploads/videos/")) return true;

    const storedPath = path.resolve(uploadDirectory, source.slice("/uploads/".length));
    if (!storedPath.startsWith(`${uploadDirectory}${path.sep}`)) return false;
    try { return (await stat(storedPath)).isFile(); }
    catch { return false; }
}

export async function presentVideosForViewer(videos, userId, { includeUnavailable = false } = {}) {
    const membership = userId ? await activeMembership(userId) : null;
    const plan = membership?.plan || "Free";
    const candidates = videos.map((video) => typeof video.toObject === "function" ? video.toObject() : video);
    const availability = await Promise.all(candidates.map(storedVideoExists));
    // Keep history and likes visible when an old local upload has vanished.
    const sourceIndexes = candidates.map((_video, index) => index).filter((index) => includeUnavailable || availability[index]);
    const plainVideos = sourceIndexes.map((index) => candidates[index]);
    const uploaderIds = [...new Set(plainVideos.map((video) => String(video.uploader || "")).filter(Boolean))];
    const channels = await channelModel.find({ owner: { $in: uploaderIds } }).select("owner name image subscribers").lean();
    const channelByOwner = new Map(channels.map((channel) => [String(channel.owner), channel]));
    return plainVideos.map((plain, index) => {
        const owner = userId && String(plain.uploader) === String(userId);
        const minimumPlan = plain.minimumPlan || (plain.isPremium ? "Bronze" : "Free");
        if (!owner && !hasPlanAccess(plan, minimumPlan)) return null;
        const publicVideo = { ...plain };
        const channel = channelByOwner.get(String(plain.uploader));
        delete publicVideo.uploader;
        delete publicVideo.channelId;
        delete publicVideo.fileStorageId;
        delete publicVideo.thumbnailStorageId;
        return {
            ...publicVideo,
            isOwner: Boolean(userId && String(plain.uploader) === String(userId)),
            mediaAvailable: availability[sourceIndexes[index]],
            filePath: publicImageKitPlaybackUrl(plain)
                || signedMediaPath(String(plain._id), userId ? String(userId) : ""),
            channel: channel ? { _id: String(channel._id), name: channel.name, image: channel.image, subscribers: channel.subscribers } : undefined,
        };
    }).filter(Boolean);
}
