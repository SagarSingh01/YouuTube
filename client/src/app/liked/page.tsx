"use client"
import { watchUrl } from "@/lib/urls";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
    Heart,
    Search,
    Play,
    ThumbsUp,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { API, useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";
import { CenteredLoading } from "@/components/CenteredStatus";

interface Video {
    _id: string;
    videoTitle: string;
    videoChannel: string;
    filePath: string;
    fileType: string;
    mediaAvailable?: boolean;
    views: number;
    like: number;
    createdAt: string;
}

interface LikedVideoItem {
    _id: string;
    videoid: Video | null;
    likedOn?: string;
    createdAt?: string;
}

export default function Page() {
    const { user, loading: authLoading } = useAuth();

    const [likedVideos, setLikedVideos] = useState<LikedVideoItem[]>([]);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [removingId, setRemovingId] = useState<string | null>(null);

    // Fetch liked videos
    useEffect(() => {
        if (authLoading) return;
        if (!user?._id) {
            return;
        }

        const fetchLikedVideos = async () => {
            try {
                setLoading(true);

                const response = await API.get("/api/like/mine");

                const data = Array.isArray(response.data)
                    ? response.data
                    : response.data.likedVideos || [];

                setLikedVideos(data);
            } catch (error) {
                console.error("Liked Videos Fetch Error:", error);
                toast.error("Couldn't refresh your liked videos. Your saved list is still here.");
            } finally {
                setLoading(false);
            }
        };

        fetchLikedVideos();
    }, [authLoading, user?._id]);

    const viewLoading = authLoading || (Boolean(user?._id) && loading);

    // Search videos
    const filteredVideos = useMemo(() => {
        const query = search.trim().toLowerCase();

        const validVideos = likedVideos.filter((item) => item.videoid);

        if (!query) return validVideos;

        return validVideos.filter((item) => {
            const video = item.videoid!;

            return (
                video.videoTitle.toLowerCase().includes(query) ||
                video.videoChannel.toLowerCase().includes(query)
            );
        });
    }, [likedVideos, search]);

    // Remove like
    const removeVideo = async (videoId: string) => {
        if (!user?._id || removingId) return;

        try {
            setRemovingId(videoId);

            await API.post(`/api/like/${videoId}`, { reaction: "like" });

            setLikedVideos((prev) =>
                prev.filter(
                    (item) => String(item.videoid?._id) !== videoId
                )
            );
        } catch (error) {
            console.error("Remove Liked Video Error:", error);
            toast.error("Unable to remove this video. Please try again.");
        } finally {
            setRemovingId(null);
        }
    };

    const backendUrl = (
        process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:1000"
    ).replace(/\/$/, "");

    if (viewLoading) {
        return (
            <main className="min-h-screen bg-background md:ml-56">
                <CenteredLoading message="Loading liked videos…" detail="Fetching your saved likes." />
            </main>
        );
    }

    if (!user?._id) {
        return (
            <main className="min-h-screen bg-background p-6 md:ml-56">
                <h1 className="text-2xl font-bold">Liked videos</h1>
                <p className="mt-3 text-muted-foreground">
                    Please sign in to view your liked videos.
                </p>
            </main>
        );
    }

    return (
        <main className="min-h-screen bg-background text-foreground md:ml-56">
            <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">

                {/* Header */}
                <div className="mb-8 flex items-center gap-4">
                    <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                        <Heart className="size-7 fill-current" />
                    </div>

                    <div>
                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                            Liked videos
                        </h1>

                        <p className="mt-1 text-sm text-muted-foreground">
                            {likedVideos.filter((item) => item.videoid).length}{" "}
                            liked videos
                        </p>
                    </div>
                </div>

                {/* Search */}
                {likedVideos.length > 0 && (
                    <div className="mb-7 max-w-md">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />

                            <Input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search liked videos..."
                                className="h-11 rounded-xl pl-10"
                            />
                        </div>
                    </div>
                )}

                {/* Videos */}
                {filteredVideos.length > 0 ? (
                    <div className="space-y-5">
                        {filteredVideos.map((item) => {
                            const video = item.videoid!;

                            const videoUrl = video.filePath.startsWith("http")
                                ? video.filePath
                                : `${backendUrl}${video.filePath}`;

                            const likedDate = item.likedOn || item.createdAt;

                            return (
                                <article
                                    key={item._id}
                                    className="group flex flex-col gap-4 rounded-2xl border border-border p-3 transition-colors hover:bg-muted/30 sm:flex-row sm:gap-5 sm:p-4"
                                >
                                    {/* Actual video preview */}
                                    {video.mediaAvailable === false ? (
                                        <div className="flex aspect-video w-full shrink-0 items-center justify-center rounded-xl bg-muted px-4 text-center text-sm text-muted-foreground sm:w-64 lg:w-80">
                                            This upload is no longer available
                                        </div>
                                    ) : <Link
                                        href={watchUrl(video._id)}
                                        className="group relative block aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-black sm:w-64 lg:w-80"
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
                                            className="size-full object-cover"
                                        />

                                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/30">
                                            <div className="flex size-12 items-center justify-center rounded-full bg-white/90 text-black opacity-0 transition-opacity group-hover:opacity-100">
                                                <Play className="ml-0.5 size-5 fill-current" />
                                            </div>
                                        </div>
                                    </Link>}

                                    {/* Video details */}
                                    <div className="flex min-w-0 flex-1 flex-col">
                                        <div className="flex items-start justify-between gap-3">
                                            {video.mediaAvailable === false ? (
                                                <div className="min-w-0">
                                                    <h2 className="line-clamp-2 text-base font-semibold leading-snug sm:text-lg">{video.videoTitle}</h2>
                                                    <p className="mt-1 text-xs text-muted-foreground">The original upload is missing. Your like is still saved.</p>
                                                </div>
                                            ) : <Link
                                                href={watchUrl(video._id)}
                                                className="line-clamp-2 text-base font-semibold leading-snug hover:text-primary sm:text-lg"
                                            >
                                                {video.videoTitle}
                                            </Link>}

                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                disabled={removingId === video._id}
                                                onClick={() => removeVideo(video._id)}
                                                aria-label="Remove from liked videos"
                                                className="size-9 shrink-0 cursor-pointer rounded-full text-destructive hover:text-destructive"
                                            >
                                                <Heart className="size-5 fill-current" />
                                            </Button>
                                        </div>

                                        <p className="mt-2 text-xs text-muted-foreground">
                                            {Number(video.views || 0).toLocaleString()} views
                                        </p>

                                        <p className="mt-4 text-sm font-medium text-muted-foreground">
                                            {video.videoChannel}
                                        </p>

                                        <div className="mt-auto flex items-center gap-2 pt-4 text-xs text-muted-foreground">
                                            <ThumbsUp className="size-3.5" />
                                            <span>
                                                {likedDate
                                                    ? `Liked ${new Date(likedDate).toLocaleDateString("en-IN")}`
                                                    : "Liked"}
                                            </span>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                ) : (
                    <div className="flex min-h-80 flex-col items-center justify-center rounded-2xl border border-dashed border-border px-5 text-center">
                        <div className="mb-5 flex size-16 items-center justify-center rounded-2xl bg-muted">
                            {search ? (
                                <Search className="size-7 text-muted-foreground" />
                            ) : (
                                <Heart className="size-7 text-muted-foreground" />
                            )}
                        </div>

                        <h2 className="text-lg font-semibold">
                            {search
                                ? "No videos found"
                                : "No liked videos yet"}
                        </h2>

                        <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                            {search
                                ? "Try another video title or channel name."
                                : "Videos you like will appear here."}
                        </p>

                        {search && (
                            <Button
                                variant="outline"
                                onClick={() => setSearch("")}
                                className="mt-5 cursor-pointer rounded-xl"
                            >
                                Clear search
                            </Button>
                        )}
                    </div>
                )}
            </div>
        </main>
    );
}
