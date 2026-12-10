"use client"

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
    Search,
    Trash2,
    Clock,
    History,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { API, useAuth } from "@/lib/AuthContext";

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

interface HistoryVideo {
    _id: string;
    videoid: Video | null;
    createdAt: string;
}

function Page() {
    const { user } = useAuth();

    const backendUrl =
        process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:1000";

    const [history, setHistory] = useState<HistoryVideo[]>([]);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Fetch watch history
    useEffect(() => {
        let isMounted = true;

        const fetchHistory = async () => {
            if (!user?._id) {
                setHistory([]);
                setLoading(false);
                return;
            }

            try {
                setLoading(true);
                setError("");

                const response = await API.get(
                    `/api/history/${user._id}`
                );

                if (isMounted) {
                    setHistory(
                        Array.isArray(response.data)
                            ? response.data
                            : []
                    );
                }
            } catch (error: any) {
                console.error("History Fetch Error:", error);
                console.error("Backend Response:", error.response?.data);

                if (isMounted) {
                    setError(
                        error.response?.data?.message ||
                        error.message ||
                        "Unable to load your watch history."
                    );
                }
            } finally {
                if (isMounted) {
                    setLoading(false);
                }
            }
        };

        fetchHistory();

        return () => {
            isMounted = false;
        };
    }, [user?._id]);

    // Format watch date
    const getDateLabel = (dateString: string) => {
        const watchedDate = new Date(dateString);
        const today = new Date();
        const yesterday = new Date();

        yesterday.setDate(today.getDate() - 1);

        const isSameDay = (first: Date, second: Date) =>
            first.getDate() === second.getDate() &&
            first.getMonth() === second.getMonth() &&
            first.getFullYear() === second.getFullYear();

        if (isSameDay(watchedDate, today)) return "Today";

        if (isSameDay(watchedDate, yesterday)) return "Yesterday";

        return watchedDate.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "long",
            year: "numeric",
        });
    };

    // Format watch time
    const getWatchTime = (dateString: string) => {
        return new Date(dateString).toLocaleTimeString("en-IN", {
            hour: "numeric",
            minute: "2-digit",
        });
    };

    // Search history
    const filteredHistory = useMemo(() => {
        const query = search.toLowerCase().trim();

        return history.filter((item) => {
            const video = item.videoid;

            if (!video) return false;

            return (
                video.videoTitle?.toLowerCase().includes(query) ||
                video.videoChannel?.toLowerCase().includes(query)
            );
        });
    }, [history, search]);

    // Group history by date
    const groupedHistory = useMemo(() => {
        return filteredHistory.reduce<Record<string, HistoryVideo[]>>(
            (groups, item) => {
                const date = getDateLabel(item.createdAt);

                if (!groups[date]) {
                    groups[date] = [];
                }

                groups[date].push(item);

                return groups;
            },
            {}
        );
    }, [filteredHistory]);

    // Remove video from displayed history
    const removeVideo = (historyId: string) => {
        setHistory((prev) =>
            prev.filter((item) => item._id !== historyId)
        );
    };

    // Clear displayed history
    const clearHistory = () => {
        setHistory([]);
    };

    // Build video URL
    const getVideoUrl = (filePath: string) => {
        if (!filePath) return "";

        return filePath.startsWith("http")
            ? filePath
            : `${backendUrl}${filePath}`;
    };

    return (
        <main className="min-h-screen bg-background text-foreground md:ml-64">
            <div className="mx-auto max-w-[1600px] px-5 py-8 sm:px-8 lg:px-10">

                {/* Header */}
                <header className="mb-8 flex items-center gap-4">
                    <div className="flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                        <History className="size-7" />
                    </div>

                    <div>
                        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                            Watch history
                        </h1>

                        <p className="mt-1 text-sm text-muted-foreground">
                            Videos you've watched recently
                        </p>
                    </div>
                </header>

                <div className="grid grid-cols-1 gap-12 xl:grid-cols-[minmax(0,1fr)_300px]">

                    {/* History list */}
                    <section className="min-w-0">

                        {/* Search */}
                        <div className="relative mb-8 max-w-xl">
                            <Search
                                size={18}
                                className="absolute left-4 top-1/2 -translate-y-1/2 text-muted-foreground"
                            />

                            <Input
                                type="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search watch history"
                                className="h-11 rounded-full border-border bg-muted/40 pl-11 focus-visible:bg-background"
                            />
                        </div>

                        {/* Loading */}
                        {loading && (
                            <div className="py-20 text-center text-sm text-muted-foreground">
                                Loading your watch history...
                            </div>
                        )}

                        {/* Error */}
                        {!loading && error && (
                            <div className="py-20 text-center">
                                <p className="text-sm text-destructive">
                                    {error}
                                </p>

                                <Button
                                    variant="outline"
                                    className="mt-4 cursor-pointer"
                                    onClick={() => window.location.reload()}
                                >
                                    Try again
                                </Button>
                            </div>
                        )}

                        {/* Not logged in */}
                        {!loading && !error && !user && (
                            <div className="py-20 text-center">
                                <History className="mx-auto mb-4 size-10 text-muted-foreground" />

                                <h2 className="text-lg font-semibold">
                                    Sign in to view your history
                                </h2>

                                <p className="mt-2 text-sm text-muted-foreground">
                                    Your watched videos will appear here.
                                </p>
                            </div>
                        )}

                        {/* History videos */}
                        {!loading && !error && user && (
                            <div className="space-y-10">
                                {Object.entries(groupedHistory).length > 0 ? (
                                    Object.entries(groupedHistory).map(
                                        ([date, videos]) => (
                                            <section key={date}>
                                                <h2 className="mb-5 text-base font-bold">
                                                    {date}
                                                </h2>

                                                <div className="space-y-5">
                                                    {videos.map((item) => {
                                                        const video = item.videoid;

                                                        if (!video) return null;

                                                        return (
                                                            <article
                                                                key={item._id}
                                                                className="group flex flex-col gap-3 sm:flex-row sm:gap-4"
                                                            >
                                                                {/* Video preview */}
                                                                <Link
                                                                    href={`/watch/${video._id}`}
                                                                    className="relative block aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-muted sm:w-64 lg:w-80"
                                                                >
                                                                    <video
                                                                        src={getVideoUrl(video.filePath)}
                                                                        muted
                                                                        playsInline
                                                                        preload="metadata"
                                                                        onLoadedMetadata={(e) => {
                                                                            const player = e.currentTarget;

                                                                            if (player.duration > 0) {
                                                                                player.currentTime = Math.min(
                                                                                    1,
                                                                                    player.duration / 2
                                                                                );
                                                                            }
                                                                        }}
                                                                        className="h-full w-full object-cover"
                                                                    />

                                                                    <span className="absolute bottom-2 right-2 rounded bg-black/75 px-2 py-1 text-xs font-medium text-white">
                                                                        Watch video
                                                                    </span>
                                                                </Link>

                                                                {/* Video details */}
                                                                <div className="flex min-w-0 flex-1 flex-col">
                                                                    <div className="flex items-start justify-between gap-3">
                                                                        <Link
                                                                            href={`/watch/${video._id}`}
                                                                            className="min-w-0"
                                                                        >
                                                                            <h3 className="line-clamp-2 text-sm font-semibold leading-6 transition-colors group-hover:text-muted-foreground sm:text-base">
                                                                                {video.videoTitle}
                                                                            </h3>
                                                                        </Link>

                                                                        <Button
                                                                            type="button"
                                                                            variant="ghost"
                                                                            size="icon"
                                                                            aria-label="Remove from history"
                                                                            onClick={() => removeVideo(item._id)}
                                                                            className="size-9 shrink-0 cursor-pointer rounded-full text-muted-foreground hover:text-destructive"
                                                                        >
                                                                            <Trash2 size={18} />
                                                                        </Button>
                                                                    </div>

                                                                    {/* Video metadata */}
                                                                    <p className="mt-1 text-xs text-muted-foreground">
                                                                        {Number(video.views || 0).toLocaleString()} views

                                                                        <span className="mx-1">·</span>

                                                                        Uploaded{" "}
                                                                        {new Date(video.createdAt).toLocaleDateString(
                                                                            "en-IN",
                                                                            {
                                                                                day: "numeric",
                                                                                month: "short",
                                                                                year: "numeric",
                                                                            }
                                                                        )}
                                                                    </p>

                                                                    {/* Channel */}
                                                                    <div className="mt-3 flex items-center gap-2">
                                                                        <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                                                                            {video.videoChannel?.charAt(0).toUpperCase() || "C"}
                                                                        </div>

                                                                        <span className="truncate text-xs text-muted-foreground">
                                                                            {video.videoChannel}
                                                                        </span>
                                                                    </div>

                                                                    {/* Watch time */}
                                                                    <p className="mt-auto pt-3 text-[11px] text-muted-foreground">
                                                                        Watched at{" "}
                                                                        {getWatchTime(item.createdAt)}
                                                                    </p>
                                                                </div>
                                                            </article>
                                                        );
                                                    })}
                                                </div>
                                            </section>
                                        )
                                    )
                                ) : (
                                    <div className="flex flex-col items-center justify-center py-24 text-center">
                                        <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-muted">
                                            <Clock
                                                size={25}
                                                className="text-muted-foreground"
                                            />
                                        </div>

                                        <h2 className="text-lg font-semibold">
                                            {search
                                                ? "No videos found"
                                                : "Your watch history is empty"}
                                        </h2>

                                        <p className="mt-2 text-sm text-muted-foreground">
                                            {search
                                                ? "Try searching with another title or channel."
                                                : "Videos you watch will appear here."}
                                        </p>
                                    </div>
                                )}
                            </div>
                        )}
                    </section>

                    {/* Management sidebar */}
                    <aside className="h-fit border-t pt-6 xl:sticky xl:top-8 xl:border-l xl:border-t-0 xl:pl-7 xl:pt-0">
                        <h2 className="text-base font-bold">
                            Watch history
                        </h2>

                        <p className="mt-2 text-sm leading-6 text-muted-foreground">
                            Manage your watch history.
                        </p>

                        <Button
                            type="button"
                            variant="ghost"
                            disabled={history.length === 0 || loading}
                            onClick={clearHistory}
                            className="mt-6 h-auto w-full cursor-pointer justify-start gap-3 px-3 py-3 text-left text-sm font-medium text-muted-foreground hover:text-destructive"
                        >
                            <Trash2 size={17} />
                            Clear all watch history
                        </Button>
                    </aside>
                </div>
            </div>
        </main>
    );
}

export default Page;