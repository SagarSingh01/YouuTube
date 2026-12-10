"use client"

import { useEffect, useState } from "react";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Button } from "./ui/button";
import {
    Bookmark,
    BookmarkCheck,
    Download,
    MoreHorizontal,
    Share,
    ThumbsDown,
    ThumbsUp,
} from "lucide-react";
import { API, useAuth } from "@/lib/AuthContext";

interface VideoInfoProps {
    video: {
        _id: string;
        videoTitle: string;
        videoChannel: string;
        uploader: string;
        views: number;
        like: number;
        createdAt: string;
    };
}

function Videoinfo({ video }: VideoInfoProps) {
    const { user } = useAuth();

    const [likes, setLikes] = useState(Number(video.like) || 0);
    const [dislikes, setDisLikes] = useState(0);
    const [isliked, setIsLiked] = useState(false);
    const [isDisliked, setIsDisLiked] = useState(false);
    const [isLikeLoading, setIsLikeLoading] = useState(false);

    const [isSaved, setIsSaved] = useState(false);
    const [isWatchLaterLoading, setIsWatchLaterLoading] = useState(false);

    const [isSubscribed, setIsSubscribed] = useState(false);

    useEffect(() => {
        setLikes(Number(video.like) || 0);
        setIsLiked(false);
        setIsDisLiked(false);
        setIsSaved(false);

        if (!user?._id) return;

        const checkStatuses = async () => {
            try {
                const [likeResponse, watchLaterResponse] = await Promise.all([
                    API.get(`/api/like/${user._id}`),
                    API.get(`/api/watch-later/${user._id}`),
                ]);

                const likedVideos = Array.isArray(likeResponse.data)
                    ? likeResponse.data
                    : likeResponse.data.likedVideos || [];

                const savedVideos = Array.isArray(watchLaterResponse.data)
                    ? watchLaterResponse.data
                    : [];

                const alreadyLiked = likedVideos.some(
                    (item: any) =>
                        String(item.videoid?._id || item.videoid) === video._id
                );

                const alreadySaved = savedVideos.some(
                    (item: any) =>
                        String(item.videoid?._id || item.videoid) === video._id
                );

                setIsLiked(alreadyLiked);
                setIsSaved(alreadySaved);
            } catch (error) {
                console.error("Video Status Error:", error);
            }
        };

        checkStatuses();
    }, [video._id, video.like, user?._id]);

    // Like / Unlike video.
    const handleLike = async () => {
        if (!user?._id) {
            alert("Please sign in to like this video.");
            return;
        }

        if (isLikeLoading) return;

        try {
            setIsLikeLoading(true);

            const response = await API.post(`/api/like/${video._id}`, {
                userId: user._id,
            });

            const { liked, likes: updatedLikes } = response.data;

            setIsLiked(liked);

            setLikes((prev) =>
                typeof updatedLikes === "number"
                    ? updatedLikes
                    : Math.max(0, prev + (liked ? 1 : -1))
            );

            if (liked && isDisliked) {
                setIsDisLiked(false);
                setDisLikes((prev) => Math.max(0, prev - 1));
            }
        } catch (error) {
            console.error("Like Error:", error);
            alert("Unable to like this video. Please try again.");
        } finally {
            setIsLikeLoading(false);
        }
    };

    function handleDislike() {
        if (isDisliked) {
            setDisLikes((prev) => Math.max(0, prev - 1));
            setIsDisLiked(false);
        } else {
            setDisLikes((prev) => prev + 1);
            setIsDisLiked(true);

            if (isliked) {
                setLikes((prev) => Math.max(0, prev - 1));
                setIsLiked(false);
            }
        }
    }

    // Add / Remove from Watch Later.
    const handleWatchLater = async () => {
        if (!user?._id) {
            alert("Please sign in to save videos.");
            return;
        }

        if (isWatchLaterLoading) return;

        try {
            setIsWatchLaterLoading(true);

            const response = await API.post(
                `/api/watch-later/${video._id}`,
                {
                    userId: user._id,
                }
            );

            setIsSaved(response.data.watchlater);
        } catch (error) {
            console.error("Watch Later Error:", error);
            alert("Unable to update Watch Later. Please try again.");
        } finally {
            setIsWatchLaterLoading(false);
        }
    };

    const uploadedDate = new Date(video.createdAt).toLocaleDateString(
        "en-IN",
        {
            day: "numeric",
            month: "short",
            year: "numeric",
        }
    );

    return (
        <section className="w-full space-y-5">
            <h1 className="text-xl font-bold leading-snug tracking-tight text-foreground sm:text-2xl">
                {video.videoTitle}
            </h1>

            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
                {/* Channel information */}
                <div className="flex items-center justify-between gap-4 sm:justify-start">
                    <div className="flex min-w-0 items-center gap-3">
                        <Avatar className="h-11 w-11 shrink-0">
                            <AvatarFallback className="bg-muted font-semibold text-foreground">
                                {video.videoChannel?.charAt(0).toUpperCase() || "C"}
                            </AvatarFallback>
                        </Avatar>

                        <div className="min-w-0">
                            <h3 className="truncate text-sm font-bold">
                                {video.videoChannel}
                            </h3>
                            <p className="text-xs text-muted-foreground">
                                Channel
                            </p>
                        </div>
                    </div>

                    <Button
                        type="button"
                        onClick={() => setIsSubscribed((prev) => !prev)}
                        className={`h-10 cursor-pointer rounded-full px-5 font-semibold ${isSubscribed
                                ? "bg-muted text-foreground hover:bg-muted/80"
                                : "bg-foreground text-background hover:bg-foreground/90"
                            }`}
                    >
                        {isSubscribed ? "Subscribed" : "Subscribe"}
                    </Button>
                </div>

                {/* Video actions */}
                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex h-10 items-center overflow-hidden rounded-full bg-muted">
                        <button
                            type="button"
                            onClick={handleLike}
                            disabled={isLikeLoading}
                            aria-label="Like video"
                            aria-pressed={isliked}
                            className={`flex h-full cursor-pointer items-center gap-2 px-4 transition-colors hover:bg-muted/70 disabled:opacity-60 ${isliked ? "text-blue-600" : "text-foreground"
                                }`}
                        >
                            <ThumbsUp
                                className={`h-5 w-5 ${isliked ? "fill-current" : ""}`}
                            />
                            <span className="text-sm font-semibold tabular-nums">
                                {likes.toLocaleString()}
                            </span>
                        </button>

                        <div className="my-2 h-6 w-px bg-border" />

                        <button
                            type="button"
                            onClick={handleDislike}
                            aria-label="Dislike video"
                            aria-pressed={isDisliked}
                            className={`flex h-full cursor-pointer items-center gap-2 px-4 transition-colors hover:bg-muted/70 ${isDisliked ? "text-blue-600" : "text-foreground"
                                }`}
                        >
                            <ThumbsDown
                                className={`h-5 w-5 ${isDisliked ? "fill-current" : ""}`}
                            />
                            <span className="text-sm font-semibold tabular-nums">
                                {dislikes.toLocaleString()}
                            </span>
                        </button>
                    </div>

                    {/* Watch Later */}
                    <Button
                        type="button"
                        variant="secondary"
                        disabled={isWatchLaterLoading}
                        onClick={handleWatchLater}
                        aria-label={
                            isSaved
                                ? "Remove from Watch Later"
                                : "Save to Watch Later"
                        }
                        className={`h-10 cursor-pointer rounded-full px-4 ${isSaved
                                ? "bg-primary/10 text-primary hover:bg-primary/20"
                                : "bg-muted text-foreground hover:bg-muted/80"
                            }`}
                    >
                        {isSaved ? (
                            <BookmarkCheck className="mr-2 h-4 w-4" />
                        ) : (
                            <Bookmark className="mr-2 h-4 w-4" />
                        )}
                        {isSaved ? "Saved" : "Watch later"}
                    </Button>

                    <Button
                        type="button"
                        variant="secondary"
                        className="h-10 cursor-pointer rounded-full bg-muted px-4 text-foreground hover:bg-muted/80"
                        onClick={async () => {
                            try {
                                await navigator.clipboard.writeText(
                                    window.location.href
                                );
                                alert("Video link copied.");
                            } catch {
                                alert("Unable to copy the video link.");
                            }
                        }}
                    >
                        <Share className="mr-2 h-4 w-4" />
                        Share
                    </Button>

                    <Button
                        type="button"
                        variant="secondary"
                        className="h-10 cursor-pointer rounded-full bg-muted px-4 text-foreground hover:bg-muted/80"
                        onClick={() => {
                            alert("Download is not available yet.");
                        }}
                    >
                        <Download className="mr-2 h-4 w-4" />
                        Download
                    </Button>

                    <Button
                        type="button"
                        variant="secondary"
                        size="icon"
                        aria-label="More options"
                        className="h-10 w-10 cursor-pointer rounded-full bg-muted text-foreground hover:bg-muted/80"
                    >
                        <MoreHorizontal className="h-5 w-5" />
                    </Button>
                </div>
            </div>

            {/* Video information */}
            <div className="rounded-xl bg-muted p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm font-semibold">
                    <span>
                        {Number(video.views || 0).toLocaleString()} views
                    </span>
                    <span>{uploadedDate}</span>
                </div>

                <p className="text-sm leading-6 text-muted-foreground">
                    No description available.
                </p>
            </div>
        </section>
    );
}

export default Videoinfo;