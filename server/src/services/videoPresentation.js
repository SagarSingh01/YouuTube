import path from "node:path";
import { stat } from "node:fs/promises";
import { activeMembership } from "./membershipAccess.js";
import { hasPlanAccess } from "./membershipPlans.js";
import { signedMediaPath } from "./mediaAccess.js";
import channelModel from "../models/channel.model.js";
import { uploadDirectory } from "../lib/storagePaths.js";

async function storedVideoExists(video) {
    const source = video.isDemo && video.demoSourceUrl ? video.demoSourceUrl : video.filePath;
    if (typeof source !== "string" || !source.startsWith("/uploads/videos/")) return true;

    const storedPath = path.resolve(uploadDirectory, source.slice("/uploads/".length));
    if (!storedPath.startsWith(`${uploadDirectory}${path.sep}`)) return false;
    try { return (await stat(storedPath)).isFile(); }
    catch { return false; }
}

export async function presentVideosForViewer(videos, userId) {
    const membership = userId ? await activeMembership(userId) : null;
    const plan = membership?.plan || "Free";
    const candidates = videos.map((video) => typeof video.toObject === "function" ? video.toObject() : video);
    const availability = await Promise.all(candidates.map(storedVideoExists));
    const plainVideos = candidates.filter((_video, index) => availability[index]);
    const uploaderIds = [...new Set(plainVideos.map((video) => String(video.uploader || "")).filter(Boolean))];
    const channels = await channelModel.find({ owner: { $in: uploaderIds } }).select("owner name image subscribers isDemo").lean();
    const channelByOwner = new Map(channels.map((channel) => [String(channel.owner), channel]));
    return plainVideos.map((plain) => {
        const owner = userId && String(plain.uploader) === String(userId);
        const minimumPlan = plain.minimumPlan || (plain.isPremium ? "Bronze" : "Free");
        if (!owner && !hasPlanAccess(plan, minimumPlan)) return null;
        const publicVideo = { ...plain };
        const channel = channelByOwner.get(String(plain.uploader));
        delete publicVideo.uploader;
        delete publicVideo.channelId;
        return {
            ...publicVideo,
            isOwner: Boolean(userId && String(plain.uploader) === String(userId)),
            filePath: plain.isDemo ? plain.demoSourceUrl : signedMediaPath(String(plain._id), userId ? String(userId) : ""),
            channel: channel ? { _id: String(channel._id), name: channel.name, image: channel.image, subscribers: channel.subscribers, isDemo: Boolean(channel.isDemo) } : undefined,
        };
    }).filter(Boolean);
}
