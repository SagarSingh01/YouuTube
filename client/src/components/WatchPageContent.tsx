"use client";

import { useEffect, useMemo, useRef, useState } from "react";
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
    tags?: string[];
    renditions?: { label: string; url: string; fileType?: string }[];
    isOwner?: boolean;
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
    const historyRequestRef = useRef<string | null>(null);

    useEffect(() => {
        let active = true;
        const controller = new AbortController();
        const watchdog = window.setTimeout(() => controller.abort(), 18000);
        async function fetchVideos() {
            setLoading(true);
            setLoadError("");
            try {
                const [selectedResult, collectionResult] = await Promise.allSettled([
                    API.get(`/api/video/${encodeURIComponent(id)}`, { timeout: 15000, signal: controller.signal }),
                    API.get("/api/video/get", { timeout: 15000, signal: controller.signal }),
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

                const selectedError = selectedResult.status === "rejected" ? selectedResult.reason : null;
                const selectedStatus = selectedError?.response?.status;
                setVideo(null);
                setLoadError(selectedStatus === 403
                    ? "This video requires a paid membership to watch."
                    : selectedStatus === 404
                        ? "This video is no longer available."
                        : selectedError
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
        return () => { active = false; window.clearTimeout(watchdog); controller.abort(); };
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

    const relatedVideos = useMemo(() => {
        const currentVideo = video;
        const currentTags = new Set((currentVideo?.tags || []).map((tag) => tag.toLowerCase()));
        const relevance = (candidate: Video) =>
            (currentVideo?.category && candidate.category === currentVideo.category ? 3 : 0)
            + (currentVideo?.videoChannel && candidate.videoChannel === currentVideo.videoChannel ? 2 : 0)
            + (candidate.tags || []).filter((tag) => currentTags.has(tag.toLowerCase())).length;
        return videos
            .filter((item) => item._id !== (currentVideo?._id || id))
            .sort((left, right) => relevance(right) - relevance(left) || (right.views || 0) - (left.views || 0) || new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime());
    }, [id, video, videos]);

    if (loading) return <CenteredLoading message="Fetching your video…" detail="This should only take a moment." />;
    if (!video) return <CenteredNotice title={loadError || "Video not found"} detail="Check the link or choose another video from the library." />;

    return (
        <div className="min-h-screen bg-background p-3 sm:p-4 md:p-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_360px] xl:gap-7">
                <div className="min-w-0 space-y-4">
                    <VideoPlayer key={video._id} video={video} nextVideo={relatedVideos[0] || null} />
                    <Videoinfo key={video._id} video={video} />
                    <Comments videoId={video._id} collapsible />
                </div>
                <div className="min-w-0"><RelatedVideos videos={relatedVideos} /></div>
            </div>
        </div>
    );
}
