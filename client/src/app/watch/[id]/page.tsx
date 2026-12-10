"use client"

import { Suspense, use, useEffect, useRef, useState } from "react";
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
    views: number;
    uploader: string;
    createdAt: string;
    updatedAt: string;
}

interface PageProps {
    params: Promise<{ id: string }>;
}

function WatchPageContent({ params }: PageProps) {
    const { id } = use(params);
    const { user } = useAuth();

    const [videos, setVideos] = useState<Video[]>([]);
    const [video, setVideo] = useState<Video | null>(null);
    const [loading, setLoading] = useState(true);

    const historyRequestRef = useRef<string | null>(null);

    // Fetch videos
    useEffect(() => {
        const fetchVideos = async () => {
            try {
                setLoading(true);

                const res = await API.get("/api/video/get");
                const data: Video[] = res.data.videos;

                setVideos(data);

                const selectedVideo = data.find(
                    (item) => item._id === id
                );

                setVideo(selectedVideo || null);
            } catch (error) {
                console.error("Video Fetch Error:", error);
                setVideo(null);
                setVideos([]);
            } finally {
                setLoading(false);
            }
        };

        fetchVideos();
    }, [id]);

    // Save video to history
    useEffect(() => {
        if (!video || !user?._id) return;

        const requestKey = `${user._id}-${video._id}`;

        if (historyRequestRef.current === requestKey) return;

        historyRequestRef.current = requestKey;

        const saveHistory = async () => {
            try {
                await API.post(`/api/history/${video._id}`, {
                    userId: user._id,
                });
            } catch (error) {
                console.error("Save History Error:", error);
                historyRequestRef.current = null;
            }
        };

        saveHistory();
    }, [video, user?._id]);

    const relatedVideos = videos.filter(
        (item) => item._id !== id
    );

    if (loading) {
        return <div className="p-6">Loading video...</div>;
    }

    if (!video) {
        return <div className="p-6">Video not found.</div>;
    }

    return (
        <div className="min-h-screen bg-background p-4 md:ml-64 md:p-6">
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_380px]">
                <div className="min-w-0 space-y-4">
                    <VideoPlayer video={video} />
                    <Videoinfo video={video} />
                    <Comments videoId={id} />
                </div>

                <div className="min-w-0">
                    <RelatedVideos videos={relatedVideos} />
                </div>
            </div>
        </div>
    );
}

export default function Page({ params }: PageProps) {
    return (
        <Suspense fallback={<div className="p-6">Loading video...</div>}>
            <WatchPageContent params={params} />
        </Suspense>
    );
}