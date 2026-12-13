"use client"
import { watchUrl } from "@/lib/urls";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, Play, Clock } from "lucide-react";
import { API, useAuth } from "@/lib/AuthContext";
import { CenteredLoading } from "@/components/CenteredStatus";

interface Video {
    _id: string;
    videoTitle: string;
    videoChannel: string;
    filePath: string;
    fileType: string;
    views: number;
    createdAt: string;
} 


interface WatchLaterItem {
    _id: string;
    videoid: Video | null;
    createdAt: string;
}

export default function WatchLaterPage() {
    const { user, loading: authLoading } = useAuth();

    const [videos, setVideos] = useState<WatchLaterItem[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (authLoading) return;
        if (!user?._id) {
            return;
        }

        const fetchWatchLater = async () => {
            try {
                setLoading(true);

                const response = await API.get("/api/watch-later/me");

                setVideos(
                    Array.isArray(response.data) ? response.data : []
                );
            } catch (error) {
                console.error("Watch Later Fetch Error:", error);
                setVideos([]);
            } finally {
                setLoading(false);
            }
        };

        fetchWatchLater();
    }, [authLoading, user?._id]);

    if (authLoading || (Boolean(user?._id) && loading)) {
        return (
            <main className="min-h-screen bg-background md:ml-56">
                <CenteredLoading message="Loading Watch Later…" detail="Fetching your saved videos." />
            </main>
        );
    }

    if (!user?._id) {
        return (
            <div className="min-h-screen bg-background p-6 md:ml-56">
                Please sign in to view your Watch Later videos.
            </div>
        );
    }

    const savedVideos = videos.filter((item) => item.videoid);

    return (
        <main className="min-h-screen bg-background p-4 md:ml-56 md:p-6">
            <div className="mb-6 flex items-center gap-3">
                <Bookmark className="h-7 w-7" />
                <div>
                    <h1 className="text-2xl font-bold">
                        Watch Later
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        {savedVideos.length} saved videos
                    </p>
                </div>
            </div>

            {savedVideos.length === 0 ? (
                <div className="flex min-h-64 flex-col items-center justify-center text-center">
                    <Clock className="mb-4 h-12 w-12 text-muted-foreground" />
                    <h2 className="text-lg font-semibold">
                        No videos saved yet
                    </h2>
                    <p className="mt-2 text-sm text-muted-foreground">
                        Save videos to watch them later.
                    </p>
                </div>
            ) : (
                <div className="space-y-4">
                    {savedVideos.map((item) => {
                        const video = item.videoid!;

                        return (
                            <Link
                                key={item._id}
                                href={watchUrl(video._id)}
                                className="group flex flex-col gap-4 rounded-xl border border-border p-3 transition-colors hover:bg-muted/50 sm:flex-row"
                            >
                                <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-lg bg-black sm:w-64">
                                    <video
                                        src={
                                            video.filePath.startsWith("http")
                                                ? video.filePath
                                                : `${process.env.NEXT_PUBLIC_BACKEND_URL}${video.filePath}`
                                        }
                                        muted
                                        playsInline
                                        preload="metadata"
                                        onLoadedMetadata={(e) => {
                                            const player = e.currentTarget;

                                            if (player.duration > 1) {
                                                player.currentTime = 1;
                                            }
                                        }}
                                        className="h-full w-full object-cover"
                                    />

                                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                                        <div className="rounded-full bg-black/60 p-3 text-white">
                                            <Play className="h-6 w-6 fill-current" />
                                        </div>
                                    </div>
                                </div>

                                <div className="min-w-0 flex-1">
                                    <h2 className="line-clamp-2 font-semibold text-foreground">
                                        {video.videoTitle}
                                    </h2>

                                    <p className="mt-2 text-sm text-muted-foreground">
                                        {video.videoChannel}
                                    </p>

                                    <p className="mt-1 text-xs text-muted-foreground">
                                        {Number(video.views || 0).toLocaleString()} views
                                    </p>

                                    <p className="mt-2 text-xs text-muted-foreground">
                                        Saved on{" "}
                                        {new Date(item.createdAt).toLocaleDateString("en-IN")}
                                    </p>
                                </div>
                            </Link>
                        );
                    })}
                </div>
            )}
        </main>
    );
}
