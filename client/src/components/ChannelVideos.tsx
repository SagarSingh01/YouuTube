"use client";

import { useEffect, useState } from "react";
import Videocard from "@/components/Videocard";
import { API } from "@/lib/AuthContext";
import Link from "next/link";

interface Video {
    _id: string;
    videoTitle: string;
    fileName?: string;
    fileType?: string;
    filePath: string;
    fileSize?: number | string;
    videoChannel: string;
    views: number;
    like: number;
    createdAt: string;
    isOwner?: boolean;
    visibility?: string;
    description?: string;
    category?: string;
    minimumPlan?: string;
    thumbnailPath?: string;
    channel?: { _id?: string; name?: string; image?: string; subscribers?: number };
}

export default function ChannelVideos({ channelId, isCreator = false }: { channelId: string; isCreator?: boolean }) {
    const [videos, setVideos] = useState<Video[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshKey, setRefreshKey] = useState(0);

    useEffect(() => {
        const refresh = () => setRefreshKey((key) => key + 1);
        window.addEventListener("youtube:video-uploaded", refresh);
        return () => window.removeEventListener("youtube:video-uploaded", refresh);
    }, []);

    useEffect(() => {
        let active = true;
        queueMicrotask(() => { if (active) setLoading(true); });
        API.get(`/api/video/channel/${channelId}`)
            .then((response) => {
                if (active) setVideos(Array.isArray(response.data.videos) ? response.data.videos : []);
            })
            .catch((error) => console.error("Channel videos could not be loaded:", error))
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [channelId, refreshKey]);

    if (loading) return <div className="mt-8 grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading channel videos">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="animate-pulse"><div className="aspect-video rounded-2xl bg-muted"/><div className="mt-3 h-4 w-4/5 rounded bg-muted"/><div className="mt-2 h-3 w-2/5 rounded bg-muted/70"/></div>)}
    </div>;

    if (videos.length === 0) return <div className="px-4 py-16 text-center sm:px-6">
        <div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-muted text-xl">▶</div>
        <p className="font-medium text-foreground">No videos here yet.</p>
        <p className="mt-1 text-sm text-muted-foreground">{isCreator ? "Your published videos will appear here." : "Check back when this channel has shared something new."}</p>
        {isCreator && <Link href="/studio/content" className="mt-4 inline-flex h-10 cursor-pointer items-center rounded-full bg-foreground px-5 text-sm font-medium text-background transition-colors hover:bg-foreground/85">Open Studio to upload</Link>}
    </div>;

    return <section className="mt-8">
        <div className="mb-5 flex items-end justify-between gap-3"><div><h2 className="text-lg font-semibold sm:text-xl">Videos</h2><p className="mt-1 text-xs text-muted-foreground">{videos.length} {videos.length === 1 ? "video" : "videos"}</p></div></div>
        <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((video) => <Videocard key={video._id} video={video} />)}
        </div>
    </section>;
}
