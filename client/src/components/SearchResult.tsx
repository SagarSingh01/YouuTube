"use client"
import { watchUrl } from "@/lib/urls";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Play, Search, Video as VideoIcon } from "lucide-react";

import { API } from "@/lib/AuthContext";

interface Video {
    _id: string;
    videoTitle: string;
    videoChannel: string;
    filePath: string;
    fileType: string;
    views: number;
    like: number;
    createdAt: string;
}

interface SearchResultProps {
    query?: string;
}

export default function SearchResult({ query = "" }: SearchResultProps) {
    const [videos, setVideos] = useState<Video[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Normalize the search query safely
    const searchQuery = (query ?? "").trim().toLowerCase();

    useEffect(() => {
        const fetchVideos = async () => {
            try {
                setLoading(true);
                setError("");

                const response = await API.get("/api/video/get");
                const data = response.data.videos;

                setVideos(Array.isArray(data) ? data : []);
            } catch (error) {
                console.error("Search Videos Error:", error);
                setError("Unable to load videos. Please try again.");
            } finally {
                setLoading(false);
            }
        };

        fetchVideos();
    }, []);

    const filteredVideos = useMemo(() => {
        if (!searchQuery) return [];

        return videos.filter((video) =>
            (video.videoTitle ?? "").toLowerCase().includes(searchQuery) ||
            (video.videoChannel ?? "").toLowerCase().includes(searchQuery)
        );
    }, [videos, searchQuery]);

    const backendUrl = (
        process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:1000"
    ).replace(/\/$/, "");

    if (loading) {
        return (
            <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
                <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />

                {[1, 2, 3].map((item) => (
                    <div
                        key={item}
                        className="h-40 animate-pulse rounded-xl bg-muted"
                    />
                ))}
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex min-h-80 flex-col items-center justify-center px-4 text-center">
                <p className="font-medium text-destructive">{error}</p>

                <button
                    onClick={() => window.location.reload()}
                    className="mt-4 cursor-pointer rounded-lg border border-border px-4 py-2 text-sm"
                >
                    Try again
                </button>
            </div>
        );
    }

    if (!searchQuery) {
        return (
            <div className="flex min-h-80 flex-col items-center justify-center px-4 text-center">
                <Search className="mb-4 h-12 w-12 text-muted-foreground" />

                <h2 className="text-xl font-semibold">
                    Search videos
                </h2>

                <p className="mt-2 text-sm text-muted-foreground">
                    Enter a video title or channel name to get started.
                </p>
            </div>
        );
    }

    return (
        <div className="mx-auto max-w-7xl p-4 sm:p-6">
            <div className="mb-6">
                <h1 className="text-xl font-bold sm:text-2xl">
                    Search results
                </h1>

                <p className="mt-1 text-sm text-muted-foreground">
                    Results for &quot;{query.trim()}&quot;
                </p>
            </div>

            {filteredVideos.length > 0 ? (
                <div className="space-y-5">
                    {filteredVideos.map((video) => {
                        const videoUrl = video.filePath?.startsWith("http")
                            ? video.filePath
                            : `${backendUrl}${video.filePath || ""}`;

                        return (
                            <article
                                key={video._id}
                                className="group flex flex-col gap-4 rounded-xl p-2 transition-colors hover:bg-muted/40 sm:flex-row"
                            >
                                <Link
                                    href={watchUrl(video._id)}
                                    className="relative aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-black sm:w-64 lg:w-80"
                                >
                                    <video
                                        src={videoUrl}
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

                                    <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/30">
                                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-black opacity-0 transition-opacity group-hover:opacity-100">
                                            <Play className="ml-0.5 h-5 w-5 fill-current" />
                                        </div>
                                    </div>
                                </Link>

                                <div className="min-w-0 flex-1 py-1">
                                    <Link
                                        href={watchUrl(video._id)}
                                        className="line-clamp-2 text-base font-semibold hover:text-primary sm:text-lg"
                                    >
                                        {video.videoTitle}
                                    </Link>

                                    <p className="mt-2 text-xs text-muted-foreground">
                                        {Number(video.views || 0).toLocaleString()} views
                                        {" · "}
                                        {video.createdAt
                                            ? new Date(video.createdAt).toLocaleDateString("en-IN")
                                            : ""}
                                    </p>

                                    <p className="mt-4 text-sm font-medium text-muted-foreground">
                                        {video.videoChannel}
                                    </p>

                                    <p className="mt-3 text-sm text-muted-foreground">
                                        {Number(video.like || 0).toLocaleString()} likes
                                    </p>
                                </div>
                            </article>
                        );
                    })}
                </div>
            ) : (
                <div className="flex min-h-80 flex-col items-center justify-center text-center">
                    <VideoIcon className="mb-4 h-12 w-12 text-muted-foreground" />

                    <h2 className="text-lg font-semibold">
                        No videos found
                    </h2>

                    <p className="mt-2 text-sm text-muted-foreground">
                        Try searching with another video title or channel name.
                    </p>
                </div>
            )}
        </div>
    );
}
