"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Videocard from "./Videocard";
import { API } from "../lib/AuthContext";
import { Button } from "./ui/button";

interface Video {
    _id: string;
    videoTitle: string;
    videoChannel: string;
    filePath: string;
    views: number;
    like: number;
    createdAt: string;
    category?: string;
    isOwner?: boolean;
    visibility?: string;
    channel?: { _id?: string; name?: string; image?: string };
    description?: string;
    thumbnailPath?: string;
    minimumPlan?: string;
    fileName?: string;
    fileType?: string;
    fileSize?: number | string;
}

export default function Videogrid({ category = "All" }: { category?: string }) {
    const [videos, setVideos] = useState<Video[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [requestKey, setRequestKey] = useState(0);
    const controllerRef = useRef<AbortController | null>(null);

    const loadVideos = useCallback(async () => {
        setLoading(true);
        setError("");
        const controller = new AbortController();
        controllerRef.current?.abort();
        controllerRef.current = controller;
        let timedOut = false;
        const watchdog = window.setTimeout(() => { timedOut = true; controller.abort(); }, 18000);
        try {
            const response = await API.get("/api/video/get", { timeout: 12000, signal: controller.signal });
            setVideos(Array.isArray(response.data.videos) ? response.data.videos : []);
        } catch (requestError) {
            if (controller.signal.aborted && !timedOut) return;
            console.error("Videos could not be loaded:", requestError);
            setError("We couldn’t reach the video library. Check your connection and try again.");
        } finally {
            window.clearTimeout(watchdog);
            if (controllerRef.current === controller) {
                controllerRef.current = null;
                setLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        queueMicrotask(() => { void loadVideos(); });
        return () => controllerRef.current?.abort();
    }, [loadVideos, requestKey]);

    useEffect(() => {
        const onDeleted = (event: Event) => {
            const videoId = (event as CustomEvent<{ videoId?: string }>).detail?.videoId;
            if (videoId) setVideos((current) => current.filter((video) => video._id !== videoId));
        };
        window.addEventListener("youutube:video-deleted", onDeleted);
        return () => window.removeEventListener("youutube:video-deleted", onDeleted);
    }, []);

    const visibleVideos = useMemo(() => category === "All" ? videos : videos.filter((video) => video.category === category), [category, videos]);
    const gridClass = "grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3";

    return <div>
        {loading && <div className={gridClass} aria-label="Loading videos">{Array.from({ length: 8 }, (_, index) => <div key={index} className="animate-pulse"><div className="aspect-video rounded-2xl bg-muted" /><div className="mt-4 flex gap-3"><div className="size-10 rounded-full bg-muted" /><div className="flex-1 space-y-2 pt-1"><div className="h-4 w-4/5 rounded bg-muted" /><div className="h-3 w-2/5 rounded bg-muted/70" /></div></div></div>)}</div>}
        {!loading && error && <div role="alert" className="mx-auto my-16 max-w-lg rounded-3xl border border-border bg-card px-6 py-10 text-center shadow-sm"><div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-xl text-primary">↻</div><h2 className="font-semibold">The library is taking a break</h2><p className="mt-2 text-sm text-muted-foreground">{error}</p><Button className="mt-5 rounded-full" onClick={() => setRequestKey((key) => key + 1)}>Try again</Button></div>}
        {!loading && !error && visibleVideos.length > 0 && <div className={gridClass}>{visibleVideos.map((video) => <Videocard key={video._id} video={video} />)}</div>}
        {!loading && !error && visibleVideos.length === 0 && <div className="col-span-full mx-auto max-w-lg py-20 text-center"><div className="mx-auto mb-5 flex size-16 items-center justify-center rounded-2xl bg-muted text-2xl">▶</div><h2 className="text-lg font-semibold">{videos.length ? `No ${category.toLowerCase()} videos yet` : "Your video feed is empty"}</h2><p className="mt-2 text-sm text-muted-foreground">{videos.length ? "Choose another category to browse videos." : "Videos uploaded by creators will appear here."}</p></div>}
    </div>;
}
