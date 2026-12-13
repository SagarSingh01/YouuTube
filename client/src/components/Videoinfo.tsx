"use client"

import { watchUrl } from "@/lib/urls";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Button } from "./ui/button";
import {
    Bookmark,
    BookmarkCheck,
    Download,
    Loader2,
    MoreHorizontal,
    Share,
    ThumbsDown,
    ThumbsUp,
} from "lucide-react";
import { API, useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { channelAvatarColor } from "@/lib/channelStyle";

interface VideoInfoProps {
    video: {
        _id: string;
        videoTitle: string;
        videoChannel: string;
        views: number;
        like: number;
        dislike?: number;
        description?: string;
        category?: string;
        minimumPlan?: string;
        isDemo?: boolean;
        sourceUrl?: string;
        licenseLabel?: string;
        licenseUrl?: string;
        attribution?: string;
        createdAt: string;
        channel?: { _id?: string; image?: string; subscribers?: number };
    };
}

interface VideoStatus {
    videoid?: string | { _id: string };
    reaction?: "like" | "dislike";
}

function videoStatusId(item: VideoStatus) {
    return typeof item.videoid === "string" ? item.videoid : item.videoid?._id;
}

function Videoinfo({ video }: VideoInfoProps) {
    const { user } = useAuth();

    const [likes, setLikes] = useState(Number(video.like) || 0);
    const [dislikes, setDisLikes] = useState(Number(video.dislike) || 0);
    const [isliked, setIsLiked] = useState(false);
    const [isDisliked, setIsDisLiked] = useState(false);
    const [isLikeLoading, setIsLikeLoading] = useState(false);

    const [isSaved, setIsSaved] = useState(false);
    const [isWatchLaterLoading, setIsWatchLaterLoading] = useState(false);

    const [isSubscribed, setIsSubscribed] = useState(false);
    const [subscriberCount, setSubscriberCount] = useState(Number(video.channel?.subscribers) || 0);
    const [isSubscribeLoading, setIsSubscribeLoading] = useState(false);
    const [downloadRemaining, setDownloadRemaining] = useState<number | null>(null);
    const [isDownloading, setIsDownloading] = useState(false);
    const [hasDownloaded, setHasDownloaded] = useState(false);
    const [statusOwnerId, setStatusOwnerId] = useState<string | null>(null);
    const hasViewerStatus = Boolean(user?._id && statusOwnerId === user._id);
    const showingLiked = hasViewerStatus && isliked;
    const showingDisliked = hasViewerStatus && isDisliked;
    const showingSaved = hasViewerStatus && isSaved;
    const showingSubscribed = hasViewerStatus && isSubscribed;
    const showingDownloaded = hasViewerStatus && hasDownloaded;

    useEffect(() => {
        if (!user?._id) return;

        const checkStatuses = async () => {
            try {
                const [likeResponse, watchLaterResponse, subscriptionsResponse, quotaResponse, downloadStatusResponse] = await Promise.all([
                    API.get("/api/like/mine/all"),
                    API.get("/api/watch-later/me"),
                    API.get("/api/channel/subscriptions/me"),
                    API.get("/api/downloads/quota"),
                    API.get(`/api/downloads/status/${video._id}`),
                ]);

                const likeData = likeResponse.data as VideoStatus[] | { likedVideos?: VideoStatus[] };
                const likedVideos = Array.isArray(likeData)
                    ? likeData
                    : likeData.likedVideos || [];

                const savedVideos: VideoStatus[] = Array.isArray(watchLaterResponse.data)
                    ? watchLaterResponse.data as VideoStatus[]
                    : [];

                const alreadyLiked = likedVideos.some(
                    (item) => String(videoStatusId(item)) === video._id && (!item.reaction || item.reaction === "like")
                );

                const alreadySaved = savedVideos.some(
                    (item) => String(videoStatusId(item)) === video._id
                );

                setIsLiked(alreadyLiked);
                setIsDisLiked(likedVideos.some((item) => String(videoStatusId(item)) === video._id && item.reaction === "dislike"));
                setIsSaved(alreadySaved);
                setDownloadRemaining(Number(quotaResponse.data.remaining) || 0);
                setHasDownloaded(Boolean(downloadStatusResponse.data.downloaded));
                setSubscriberCount(Number(video.channel?.subscribers) || 0);
                setStatusOwnerId(user._id);
                if (video.channel?._id) {
                    setIsSubscribed((subscriptionsResponse.data.channels || []).some(
                        (channel: { _id: string }) => String(channel._id) === video.channel?._id
                    ));
                }
            } catch (error) {
                console.error("Video Status Error:", error);
            }
        };

        checkStatuses();
    }, [video._id, video.like, video.channel?._id, video.channel?.subscribers, user]);

    async function handleSubscribe() {
        if (!user?._id) {
            window.dispatchEvent(new Event("youtube:sign-in"));
            return;
        }
        if (!video.channel?._id) return;
        if (isSubscribeLoading) return;
        try {
            setIsSubscribeLoading(true);
            const response = await API.post(`/api/channel/${video.channel._id}/subscribe`);
            setIsSubscribed(response.data.subscribed);
            if (typeof response.data.subscribers === "number") setSubscriberCount(response.data.subscribers);
            toast.success(response.data.subscribed ? `Subscribed to ${video.videoChannel}.` : `Unsubscribed from ${video.videoChannel}.`);
        } catch (error) {
            console.error("Subscription could not be updated:", error);
            toast.error("Could not update your subscription. Try again.");
        } finally {
            setIsSubscribeLoading(false);
        }
    }

    // Like / Unlike video.
    const handleReaction = async (reaction: "like" | "dislike") => {
        if (!user?._id) {
            toast.info("Sign in to like this video.");
            window.dispatchEvent(new Event("youtube:sign-in"));
            return;
        }

        if (isLikeLoading) return;

        try {
            setIsLikeLoading(true);

            const response = await API.post(`/api/like/${video._id}`, { reaction });

            setIsLiked(response.data.reaction === "like");
            setIsDisLiked(response.data.reaction === "dislike");
            setLikes(Number(response.data.likes) || 0);
            setDisLikes(Number(response.data.dislikes) || 0);
        } catch (error) {
            console.error("Like Error:", error);
            toast.error("Unable to like this video. Please try again.");
        } finally {
            setIsLikeLoading(false);
        }
    };

    // Add / Remove from Watch Later.
    const handleWatchLater = async () => {
        if (!user?._id) {
            toast.info("Sign in to save videos.");
            window.dispatchEvent(new Event("youtube:sign-in"));
            return;
        }

        if (isWatchLaterLoading) return;

        try {
            setIsWatchLaterLoading(true);

            const response = await API.post(`/api/watch-later/${video._id}`);

            setIsSaved(response.data.watchlater);
        } catch (error) {
            console.error("Watch Later Error:", error);
            toast.error("Unable to update Watch Later. Please try again.");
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
                    <div className="flex items-center justify-between gap-3 sm:justify-start">
                    <div className="flex min-w-0 items-center gap-3">
                        <Avatar className="h-11 w-11 shrink-0">
                            <AvatarImage src={video.channel?.image || ""} alt="" />
                            <AvatarFallback className={`${channelAvatarColor(video.videoChannel)} font-semibold`}>
                                {video.videoChannel?.charAt(0).toUpperCase() || "C"}
                            </AvatarFallback>
                        </Avatar>

                        <div className="min-w-0">
                            <h3 className="truncate text-sm font-bold">
                                {video.videoChannel}
                            </h3>
                            <p className="text-xs text-muted-foreground">
                                {subscriberCount.toLocaleString()} subscribers
                            </p>
                        </div>
                    </div>

                    <Button
                        type="button"
                        disabled={isSubscribeLoading}
                        onClick={handleSubscribe}
                        className={`h-10 cursor-pointer rounded-full px-5 font-semibold ${showingSubscribed
                                ? "bg-muted text-foreground hover:bg-muted/80"
                                : "bg-foreground text-background hover:bg-foreground/90"
                            }`}
                    >
                        {isSubscribeLoading ? "Updating..." : showingSubscribed ? "Subscribed" : "Subscribe"}
                    </Button>
                </div>

                {/* Video actions */}
                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex h-10 items-center overflow-hidden rounded-full bg-muted">
                        <button
                            type="button"
                            onClick={() => handleReaction("like")}
                            disabled={isLikeLoading}
                            aria-label="Like video"
                            aria-pressed={showingLiked}
                            className={`flex h-full cursor-pointer items-center gap-2 px-4 transition-colors hover:bg-muted/70 disabled:opacity-60 ${showingLiked ? "text-blue-600" : "text-foreground"
                                }`}
                        >
                            <ThumbsUp
                                className={`h-5 w-5 ${showingLiked ? "fill-current" : ""}`}
                            />
                            <span className="text-sm font-semibold tabular-nums">
                                {likes.toLocaleString()}
                            </span>
                        </button>

                        <div className="my-2 h-6 w-px bg-border" />

                        <button
                            type="button"
                            onClick={() => handleReaction("dislike")}
                            aria-label="Dislike video"
                            aria-pressed={showingDisliked}
                            className={`flex h-full cursor-pointer items-center gap-2 px-4 transition-colors hover:bg-muted/70 ${showingDisliked ? "text-blue-600" : "text-foreground"
                                }`}
                        >
                            <ThumbsDown
                                className={`h-5 w-5 ${showingDisliked ? "fill-current" : ""}`}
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
                            showingSaved
                                ? "Remove from Watch Later"
                                : "Save to Watch Later"
                        }
                        className={`h-10 cursor-pointer rounded-full px-4 ${showingSaved
                                ? "bg-primary/10 text-primary hover:bg-primary/20"
                                : "bg-muted text-foreground hover:bg-muted/80"
                            }`}
                    >
                        {showingSaved ? (
                            <BookmarkCheck className="mr-2 h-4 w-4" />
                        ) : (
                            <Bookmark className="mr-2 h-4 w-4" />
                        )}
                        {showingSaved ? "Saved" : "Watch later"}
                    </Button>

                    <Button
                        type="button"
                        variant="secondary"
                        className="h-10 cursor-pointer rounded-full bg-muted px-4 text-foreground hover:bg-muted/80"
                        onClick={async () => {
                            try {
                                await navigator.clipboard.writeText(
                                    `${window.location.origin}${watchUrl(video._id)}`
                                );
                                toast.success("Video link copied.");
                            } catch {
                                toast.error("Unable to copy the video link.");
                            }
                        }}
                    >
                        <Share className="mr-2 h-4 w-4" />
                        Share
                    </Button>

                    {!video.isDemo && <Button type="button" variant="secondary" disabled={isDownloading || showingDownloaded} className="h-10 cursor-pointer rounded-full bg-muted px-4 text-foreground hover:bg-muted/80" onClick={async () => {
                        if (!user?._id) { window.dispatchEvent(new Event("youtube:sign-in")); return; }
                        try {
                            setIsDownloading(true);
                            const response = await API.post(`/api/downloads/${video._id}`);
                            setDownloadRemaining(response.data.quota?.remaining ?? downloadRemaining);
                            setHasDownloaded(true);
                            const link = document.createElement("a");
                            link.href = `${API.defaults.baseURL}${response.data.downloadUrl}`;
                            link.click();
                            toast.success("Download started. This video can only be downloaded once.");
                        } catch (error) {
                            const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
                            toast.error(message || "Unable to prepare this download.");
                            void API.get("/api/downloads/quota").then((response) => setDownloadRemaining(response.data.remaining)).catch(() => {});
                        } finally { setIsDownloading(false); }
                    }}><>{isDownloading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}{showingDownloaded ? "Downloaded" : isDownloading ? "Preparing…" : downloadRemaining === null ? "Download" : `Download · ${downloadRemaining} left`}</></Button>}

                    <DropdownMenu>
                        <DropdownMenuTrigger render={<Button type="button" variant="secondary" size="icon" aria-label="More video options" className="h-10 w-10 cursor-pointer rounded-full bg-muted text-foreground hover:bg-muted/80" />}><MoreHorizontal className="h-5 w-5" /></DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52 rounded-xl">
                            <DropdownMenuItem onClick={async () => { try { await navigator.clipboard.writeText(`${window.location.origin}${watchUrl(video._id)}`); toast.success("Video link copied."); } catch { toast.error("Could not copy the link on this device."); } }}>Copy video link</DropdownMenuItem>
                            {video.channel?._id && <DropdownMenuItem render={<Link href={`/channel/${video.channel._id}`} />}>Open channel</DropdownMenuItem>}
                            {video.isDemo && video.sourceUrl && <DropdownMenuItem render={<a href={video.sourceUrl} target="_blank" rel="noreferrer" />}>Open original source</DropdownMenuItem>}
                            {video.isDemo && video.licenseUrl && <DropdownMenuItem render={<a href={video.licenseUrl} target="_blank" rel="noreferrer" />}>View {video.licenseLabel || "license"}</DropdownMenuItem>}
                        </DropdownMenuContent>
                    </DropdownMenu>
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

                    <p className="text-sm leading-6 text-foreground/80 whitespace-pre-wrap">{video.description?.trim() || "No description added."}</p>
                <div className="mt-3 flex flex-wrap gap-2">{video.category && <span className="inline-flex rounded-full bg-background px-3 py-1 text-xs font-medium text-muted-foreground">{video.category}</span>}{video.minimumPlan && video.minimumPlan !== "Free" && <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{video.minimumPlan} membership required</span>}</div>
                {video.isDemo && <div className="mt-4 rounded-xl border border-border bg-background/70 p-3 text-xs leading-5"><p className="font-semibold">Open media sample</p>{video.attribution && <p className="mt-1 break-words text-muted-foreground">{video.attribution}</p>}<div className="mt-1 flex flex-wrap gap-x-4">{video.sourceUrl && <a className="font-medium text-primary hover:underline" href={video.sourceUrl} target="_blank" rel="noreferrer">Original source</a>}{video.licenseUrl && <a className="font-medium text-primary hover:underline" href={video.licenseUrl} target="_blank" rel="noreferrer">{video.licenseLabel || "License"}</a>}</div></div>}
            </div>
        </section>
    );
}

export default Videoinfo;
