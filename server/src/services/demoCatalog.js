import { createHash } from "node:crypto";
import mongoose from "mongoose";
import channelModel from "../models/channel.model.js";
import videoModel from "../models/video.model.js";

const openChannel = {
    _id: new mongoose.Types.ObjectId("66f100000000000000000001"),
    owner: new mongoose.Types.ObjectId("66e100000000000000000001"),
    name: "NASA Open Media",
    handle: "nasaopenmedia",
    description: "English-language videos discovered from NASA's public Image and Video Library. See each video's source and media guidance in its details.",
    image: "",
    banner: "",
    isDemo: true,
};

const natureChannel = {
    _id: new mongoose.Types.ObjectId("66f100000000000000000002"),
    owner: new mongoose.Types.ObjectId("66e100000000000000000002"),
    name: "CC0 Nature Lab",
    handle: "cc0naturelab",
    description: "A short, public-domain flower video from the MDN CC0 collection.",
    image: "",
    banner: "",
    isDemo: true,
};

const staticFallback = {
    demoKey: "mdn-cc0-flower",
    videoTitle: "A little time with the flowers",
    description: "A short flower timelapse sample from MDN's CC0 video collection.",
    category: "Education",
    tags: ["nature", "flowers", "cc0", "sample"],
    fileName: "flower.mp4",
    demoSourceUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    thumbnailPath: "/demo-posters/flower.svg",
    sourceUrl: "https://interactive-examples.mdn.mozilla.net/pages/tabbed/video.html",
    licenseLabel: "CC0 1.0",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    attribution: "MDN demo media (CC0 1.0)",
    views: 68000,
    like: 1900,
    fileType: "video/mp4",
    channel: natureChannel,
};

const retiredDemoKeys = [
    "blender-big-buck-bunny",
    "blender-elephants-dream",
    "blender-sintel",
    "blender-tears-of-steel",
];

const NASA_SEARCH_TERMS = ["Earth from space", "rocket launch", "ocean science", "Mars rover", "NASA technology", "solar system"];
const NASA_MEDIA_GUIDE = "https://www.nasa.gov/nasa-brand-center/images-and-media/";

function cleanMarkup(value = "") {
    return String(value)
        .replace(/<br\s*\/?\s*>/gi, " ")
        .replace(/<[^>]*>/g, " ")
        .replace(/&amp;/gi, "&")
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&lt;/gi, "<")
        .replace(/&gt;/gi, ">")
        .replace(/\s+/g, " ")
        .trim();
}

function isEnglishTitle(title) {
    const cleanTitle = cleanMarkup(title);
    const hasEnglishSignal = /\b(?:a|an|the|and|of|in|to|for|from|with|nasa|earth|space|rocket|launch|ocean|science|mars|rover|technology|solar|system|mission|astronaut|planet|satellite|station)\b/i.test(cleanTitle);
    return cleanTitle.length > 3 && /^[\p{Script=Latin}\p{N}\p{P}\p{Z}]+$/u.test(cleanTitle) && hasEnglishSignal;
}

function categoryFor(value) {
    const title = value.toLowerCase();
    if (/earth|ocean|climate|environment|weather|forest|wildlife/.test(title)) return "Science";
    if (/mars|moon|planet|space|astronaut|solar|galaxy|telescope|orbit|rocket|launch/.test(title)) return "Science";
    if (/aircraft|engine|technology|computer|robot|instrument|satellite/.test(title)) return "Technology";
    if (/history|apollo|mission|archive|historic/.test(title)) return "Education";
    if (/news|update|briefing|interview/.test(title)) return "News";
    if (/travel|view of|flyover|landscape/.test(title)) return "Travel";
    return "Education";
}

function shuffle(items) {
    for (let index = items.length - 1; index > 0; index -= 1) {
        const randomIndex = Math.floor(Math.random() * (index + 1));
        [items[index], items[randomIndex]] = [items[randomIndex], items[index]];
    }
    return items;
}

async function nasaSearch(term) {
    const endpoint = new URL("https://images-api.nasa.gov/search");
    endpoint.search = new URLSearchParams({ q: term, media_type: "video", page_size: "18" }).toString();
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`NASA search returned HTTP ${response.status}.`);
    const data = await response.json();
    return (data.collection?.items || []).flatMap((item) => {
        const metadata = item.data?.[0];
        if (!metadata?.nasa_id || metadata.media_type !== "video" || !isEnglishTitle(metadata.title)) return [];
        return [{
            id: String(metadata.nasa_id),
            title: cleanMarkup(metadata.title),
            description: cleanMarkup(metadata.description || "NASA science and exploration video."),
            duration: Number(metadata.duration) || 0,
            center: cleanMarkup(metadata.center || "NASA"),
            pageUrl: `https://images.nasa.gov/details/${encodeURIComponent(metadata.nasa_id)}`,
            preview: item.links?.find((link) => link.rel === "preview")?.href || "",
        }];
    });
}

async function getVideoRendition(nasaId) {
    const response = await fetch(`https://images-api.nasa.gov/asset/${encodeURIComponent(nasaId)}`, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) return null;
    const data = await response.json();
    const files = (data.collection?.items || []).map((item) => String(item.href || ""));
    const variants = [
        { suffix: "large", label: "Large" },
        { suffix: "medium", label: "Medium" },
        { suffix: "small", label: "Small" },
        { suffix: "mobile", label: "Mobile" },
    ].map((variant) => ({ ...variant, url: files.find((href) => new RegExp(`~${variant.suffix}\\.mp4(?:\\?|$)`, "i").test(href)) }))
        .filter((variant) => Boolean(variant.url));
    const renditions = (await mapLimit(variants, 2, async (variant) => {
        try {
            const probe = await fetch(variant.url, { headers: { Range: "bytes=0-1" }, signal: AbortSignal.timeout(8000) });
            const contentType = probe.headers.get("content-type") || "";
            const valid = probe.ok && (contentType.includes("video/") || /\.mp4(?:\?|$)/i.test(variant.url));
            if (probe.body) await probe.body.cancel();
            return valid ? { label: variant.label, url: variant.url, fileType: "video/mp4" } : null;
        } catch {
            return null;
        }
    })).filter(Boolean);
    if (!renditions.length) return null;
    return { url: renditions[0].url, files, renditions };
}

async function mapLimit(items, limit, mapper) {
    const results = new Array(items.length);
    let cursor = 0;
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
        while (cursor < items.length) {
            const index = cursor++;
            try { results[index] = await mapper(items[index]); }
            catch { results[index] = null; }
        }
    }));
    return results;
}

async function discoverNasaVideos() {
    const searches = await Promise.allSettled(NASA_SEARCH_TERMS.map(nasaSearch));
    const candidates = new Map();
    for (const result of searches) {
        if (result.status !== "fulfilled") continue;
        for (const video of result.value) candidates.set(video.id, video);
    }
    const randomized = shuffle([...candidates.values()]).slice(0, 36);
    const resolved = await mapLimit(randomized, 6, async (candidate) => {
        const rendition = await getVideoRendition(candidate.id);
        if (!rendition) return null;
        const id = createHash("sha256").update(candidate.id).digest("hex").slice(0, 24);
        const category = categoryFor(`${candidate.title} ${candidate.description}`);
        const poster = candidate.preview || rendition.files.find((href) => /~large\.jpg(?:\?|$)/i.test(href)) || "";
        return {
            _id: new mongoose.Types.ObjectId(id),
            demoKey: `nasa-${candidate.id}`,
            videoTitle: candidate.title.slice(0, 150),
            description: candidate.description.slice(0, 4900),
            category,
            tags: ["NASA", category.toLowerCase(), "public media"],
            fileName: `${candidate.id}.mp4`,
            demoSourceUrl: rendition.url,
            renditions: rendition.renditions,
            thumbnailPath: poster,
            sourceUrl: candidate.pageUrl,
            licenseLabel: "NASA public media — check usage guidance",
            licenseUrl: NASA_MEDIA_GUIDE,
            attribution: `Source: NASA ${candidate.center}. NASA media is generally not subject to U.S. copyright; third-party material and NASA identifiers have separate restrictions.`,
            views: 0,
            like: 0,
            fileType: "video/mp4",
            fileSize: "0",
            duration: Math.max(0, Number(candidate.duration) || 0),
        };
    });

    return resolved.filter(Boolean).slice(0, 15);
}

async function refreshNasaCatalog() {
    try {
        const videos = await discoverNasaVideos();
        if (!videos.length) return;
        const activeKeys = videos.map((video) => video.demoKey);
        for (const video of videos) {
            const { _id, ...videoFields } = video;
            await videoModel.updateOne(
                { demoKey: video.demoKey },
                { $set: {
                    ...videoFields,
                    videoChannel: openChannel.name,
                    channelId: openChannel._id,
                    uploader: openChannel.owner.toString(),
                    filePath: video.demoSourceUrl,
                    visibility: "public",
                    minimumPlan: "Free",
                    isPremium: false,
                    isDemo: true,
                    status: "active",
                }, $setOnInsert: { _id } },
                { upsert: true },
            );
        }
        await videoModel.updateMany({ $and: [{ demoKey: /^nasa-/ }, { demoKey: { $nin: activeKeys } }] }, { $set: { status: "deleted" } });
        console.log(`Loaded ${videos.length} playable English NASA videos.`);
    } catch (error) {
        console.warn("NASA video discovery is temporarily unavailable; retaining the cached sample catalog.", error.message);
    }
}

export async function ensureDemoCatalog() {
    for (const channel of [openChannel, natureChannel]) {
        const { _id, ...fields } = channel;
        await channelModel.updateOne({ _id }, { $set: fields }, { upsert: true });
    }

    const { channel: fallbackChannel, ...fallbackVideo } = staticFallback;
    const fallbackId = new mongoose.Types.ObjectId("66f200000000000000000005");
    await videoModel.updateOne(
        { demoKey: fallbackVideo.demoKey },
        { $set: {
            ...fallbackVideo,
            videoChannel: fallbackChannel.name,
            channelId: fallbackChannel._id,
            uploader: fallbackChannel.owner.toString(),
            filePath: fallbackVideo.demoSourceUrl,
            fileSize: "0",
            visibility: "public",
            minimumPlan: "Free",
            isPremium: false,
            isDemo: true,
            status: "active",
        }, $setOnInsert: { _id: fallbackId } },
        { upsert: true },
    );

    // The old Google/GTV sample bucket now returns 403, so retire those records.
    await videoModel.updateMany({ demoKey: { $in: retiredDemoKeys } }, { $set: { status: "deleted" } });

    // Populate external samples in the background so video discovery cannot hold up server startup.
    void refreshNasaCatalog();
}
