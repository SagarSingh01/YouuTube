"use client";

import { useEffect, useRef, useState } from "react";
import Comments from "@/components/Comment";
import RelatedVideos from "@/components/Relatedvideo";
import VideoPlayer from "@/components/Videoplayer";
import { API, useAuth } from "@/lib/AuthContext";
import Videoinfo from "@/components/Videoinfo";
import { CenteredLoading, CenteredNotice } from "@/components/CenteredStatus";

interface Video {
    _id: string;
    videoTitle: string;
    fileName: string;
    fileType: string;
    filePath: string;
    fileSize: number | string;
    videoChannel: string;
    like: number;
    dislike?: number;
    views: number;
    description?: string;
    category?: string;
    isDemo?: boolean;
    renditions?: { label: string; url: string; fileType?: string }[];
    isOwner?: boolean;
    sourceUrl?: string;
    licenseLabel?: string;
    licenseUrl?: string;
    attribution?: string;
    minimumPlan?: string;
    channel?: { _id?: string; name?: string; image?: string; subscribers?: number };
    createdAt: string;
    updatedAt: string;
}

export default function WatchPageContent({ id }: { id: string }) {
    const { user } = useAuth();
    const [videos, setVideos] = useState<Video[]>([]);
    const [video, setVideo] = useState<Video | null>(null);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [fallbackNotice, setFallbackNotice] = useState("");
    const historyRequestRef = useRef<string | null>(null);

    useEffect(() => {
        let active = true;
        async function fetchVideos() {
            setLoading(true);
            setLoadError("");
            setFallbackNotice("");
            try {
                const [selectedResult, collectionResult] = await Promise.allSettled([
                    API.get(`/api/video/${encodeURIComponent(id)}`),
                    API.get("/api/video/get"),
                ]);
                if (!active) return;
                const availableVideos = collectionResult.status === "fulfilled" && Array.isArray(collectionResult.value.data.videos)
                    ? collectionResult.value.data.videos as Video[]
                    : [];
                setVideos(availableVideos);
                const selectedVideo = selectedResult.status === "fulfilled" ? selectedResult.value.data.video as Video | undefined : undefined;
                if (selectedVideo) {
                    setVideo(selectedVideo);
                    return;
                }

                const selectedStatus = selectedResult.status === "rejected" ? selectedResult.reason?.response?.status : 404;
                const staleLink = selectedStatus === 400 || selectedStatus === 404;
                const playableSample = staleLink ? availableVideos.find((item) => item.isDemo && item._id !== id) : undefined;
                if (playableSample) {
                    setVideo(playableSample);
                    setFallbackNotice("This link is no longer available. Here’s a public sample you can watch instead.");
                    return;
                }

                setVideo(null);
                setLoadError(selectedStatus === 403
                    ? "This video requires a paid membership to watch."
                    : selectedStatus && selectedStatus !== 404
                        ? "The video service could not load this video. Please try again shortly."
                        : "This video is no longer available.");
            } catch (error) {
                if (!active) return;
                console.error("Video could not be loaded:", error);
                setVideo(null);
                setVideos([]);
                setLoadError("The video service could not load this video. Please try again shortly.");
            } finally {
                if (active) setLoading(false);
            }
        }
        void fetchVideos();
        return () => { active = false; };
    }, [id]);

    useEffect(() => {
        if (!video || !user?._id) return;
        const requestKey = `${user._id}-${video._id}`;
        if (historyRequestRef.current === requestKey) return;
        historyRequestRef.current = requestKey;
        void API.post(`/api/history/${video._id}`).catch((error) => {
            console.error("Watch history could not be saved:", error);
            historyRequestRef.current = null;
        });
    }, [video, user?._id]);

    const relatedVideos = videos.filter((item) => item._id !== (video?._id || id));

    if (loading) return <CenteredLoading message="Fetching your video…" detail="This should only take a moment." />;
    if (!video) return <CenteredNotice title={loadError || "Video not found"} detail="Check the link or choose another video from the library." />;

    return (
        <div className="min-h-screen bg-background p-3 sm:p-4 md:p-6">
            {fallbackNotice && <div role="status" className="mb-4 rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground">{fallbackNotice}</div>}
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
                <div className="min-w-0 space-y-4">
                    <VideoPlayer key={video._id} video={video} nextVideo={relatedVideos[0] || null} />
                    <Videoinfo key={video._id} video={video} />
                    <Comments videoId={video._id} />
                </div>
                <div className="min-w-0"><RelatedVideos videos={relatedVideos} /></div>
            </div>
        </div>
    );
}
