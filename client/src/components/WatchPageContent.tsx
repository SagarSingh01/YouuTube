"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Comments from "@/components/Comment";
import RelatedVideos from "@/components/Relatedvideo";
import VideoPlayer from "@/components/Videoplayer";
import { API, useAuth } from "@/lib/AuthContext";
import Videoinfo from "@/components/Videoinfo";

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
    const router = useRouter();
    const [videos, setVideos] = useState<Video[]>([]);
    const [video, setVideo] = useState<Video | null>(null);
    const [loading, setLoading] = useState(true);
    const historyRequestRef = useRef<string | null>(null);

    useEffect(() => {
        let active = true;
        async function fetchVideos() {
            setLoading(true);
            try {
                const [selected, collection] = await Promise.all([
                    API.get(`/api/video/${encodeURIComponent(id)}`),
                    API.get("/api/video/get"),
                ]);
                if (!active) return;
                setVideos(Array.isArray(collection.data.videos) ? collection.data.videos : []);
                setVideo(selected.data.video || null);
            } catch (error) {
                if (!active) return;
                console.error("Video could not be loaded:", error);
                setVideo(null);
                setVideos([]);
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

    const relatedVideos = videos.filter((item) => item._id !== id);

    if (loading) return <div className="p-6 text-sm text-muted-foreground">Loading video…</div>;
    if (!video) return <div className="p-6 text-sm text-muted-foreground">This video could not be found.</div>;

    return (
        <div className="min-h-screen bg-background p-4 md:ml-56 md:p-6">
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
                <div className="min-w-0 space-y-4">
                    <VideoPlayer key={video._id} video={video} nextVideo={relatedVideos[0] || null} onPlaybackError={() => {
                        if (!video.isDemo) return;
                        window.dispatchEvent(new CustomEvent("youutube:video-deleted", { detail: { videoId: video._id } }));
                        void API.post(`/api/video/${video._id}/unavailable`).catch(() => {}).finally(() => router.replace("/"));
                    }} />
                    <Videoinfo key={video._id} video={video} />
                    <Comments videoId={id} />
                </div>
                <div className="min-w-0"><RelatedVideos videos={relatedVideos} /></div>
            </div>
        </div>
    );
}
