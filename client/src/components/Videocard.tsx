"use client";
import { watchUrl } from "@/lib/urls";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { MoreVertical, Play } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "./ui/dropdown-menu";
import { API } from "@/lib/AuthContext";
import { channelAvatarColor } from "@/lib/channelStyle";

interface Video {
    _id: string;
    videoTitle: string;
    fileName?: string;
    fileType?: string;
    filePath?: string;
    fileSize?: number | string;
    videoChannel: string;
    isOwner?: boolean;
    isDemo?: boolean;
    isPremium?: boolean;
    views: number;
    like: number;
    description?: string;
    category?: string;
    minimumPlan?: string;
    thumbnailPath?: string;
    sourceUrl?: string;
    licenseLabel?: string;
    licenseUrl?: string;
    attribution?: string;
    duration?: number;
    createdAt: string;
    channel?: { _id?: string; image?: string; name?: string };
}

interface VideocardProps {
    video: Video;
    onDeleted?: (videoId: string) => void;
}

function Videocard({ video, onDeleted }: VideocardProps) {
    const [detailsOpen, setDetailsOpen] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [previewing, setPreviewing] = useState(false);
    const [duration, setDuration] = useState(Number(video.duration) || 0);
    const uploadedDate = video.createdAt && Number.isFinite(new Date(video.createdAt).getTime())
        ? formatDistanceToNow(new Date(video.createdAt), { addSuffix: true })
        : "Recently";
    const backendUrl = (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:1000").replace(/\/$/, "");
    const sourcePath = video.filePath || "";
    const videoUrl = sourcePath.startsWith("http") ? sourcePath : `${backendUrl}${sourcePath}`;
    const thumbnailUrl = video.thumbnailPath?.startsWith("http")
        ? video.thumbnailPath
        : video.isDemo
            ? video.thumbnailPath || ""
            : video.thumbnailPath ? `${backendUrl}${video.thumbnailPath}` : "";
    const channelHref = video.channel?._id ? `/channel/${video.channel._id}` : undefined;

    function removeUnavailableSample() {
        if (!video.isDemo) return;
        void API.post(`/api/video/${video._id}/unavailable`).catch(() => {});
        onDeleted?.(video._id);
        window.dispatchEvent(new CustomEvent("youutube:video-deleted", { detail: { videoId: video._id } }));
    }

    function formatDuration(seconds: number) {
        if (!Number.isFinite(seconds) || seconds <= 0) return "";
        const total = Math.floor(seconds);
        const hours = Math.floor(total / 3600);
        const minutes = Math.floor((total % 3600) / 60);
        const remainder = total % 60;
        return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}` : `${minutes}:${String(remainder).padStart(2, "0")}`;
    }

    async function copyVideoLink() {
        try {
            await navigator.clipboard.writeText(`${window.location.origin}${watchUrl(video._id)}`);
            toast.success("Video link copied.");
        } catch {
            toast.error("Could not copy the link on this device.");
        }
    }

    async function removeVideo() {
        if (!video.isOwner || video.isDemo || deleting) return;
        setDeleting(true);
        try {
            await API.delete(`/api/video/${video._id}`);
            onDeleted?.(video._id);
            window.dispatchEvent(new CustomEvent("youutube:video-deleted", { detail: { videoId: video._id } }));
            toast.success("Video removed from your channel.");
        } catch (error) {
            const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
            toast.error(message || "Could not delete this video.");
        } finally {
            setDeleting(false);
        }
    }

    function confirmRemoveVideo() {
        if (!video.isOwner || video.isDemo || deleting) return;
        toast(`Delete “${video.videoTitle}” from your channel?`, {
            description: "This action cannot be undone.",
            action: { label: "Delete video", onClick: () => { void removeVideo(); } },
        });
    }

    return (
        <article className="group min-w-0 rounded-2xl transition-colors duration-200" onMouseEnter={() => setPreviewing(true)} onMouseLeave={() => setPreviewing(false)}>
            <Link href={watchUrl(video._id)} className="block" aria-label={`Watch ${video.videoTitle}`}>
                <div className="relative aspect-video overflow-hidden rounded-xl bg-muted shadow-sm ring-1 ring-black/5 transition-[box-shadow,transform] duration-300 group-hover:shadow-lg group-hover:ring-black/10 dark:ring-white/10 dark:group-hover:ring-white/20 sm:rounded-2xl">
                    {thumbnailUrl ? <Image src={thumbnailUrl} alt={`Thumbnail for ${video.videoTitle}`} fill unoptimized sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1536px) 33vw, 25vw" className="object-cover transition-transform duration-500 group-hover:scale-[1.035]" /> : videoUrl ? <video
                        src={videoUrl}
                        preload="metadata"
                        onLoadedMetadata={(event) => { const player = event.currentTarget; if (player.duration > 0) setDuration((current) => current || player.duration); }}
                        onError={removeUnavailableSample}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.035]"
                        muted
                    /> : <div className="flex h-full items-center justify-center bg-gradient-to-br from-primary/20 via-muted to-primary/5"><Play className="size-10 text-primary/70" /></div>}
                    {thumbnailUrl && videoUrl && previewing && <video key={video._id} src={videoUrl} autoPlay loop muted playsInline preload="none" aria-hidden="true" tabIndex={-1} onError={(event) => { event.currentTarget.style.display = "none"; }} className="pointer-events-none absolute inset-0 h-full w-full object-cover" />}
                    {!duration && thumbnailUrl && videoUrl && <video src={videoUrl} preload="metadata" muted playsInline aria-hidden="true" tabIndex={-1} onLoadedMetadata={(event) => { const seconds = event.currentTarget.duration; if (seconds > 0) setDuration(seconds); }} onError={removeUnavailableSample} className="pointer-events-none absolute size-px opacity-0" />}
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/20">
                        <span className={`flex size-12 items-center justify-center rounded-full bg-white/90 text-zinc-900 shadow-lg transition-all ${previewing ? "scale-90 opacity-0" : "scale-95 opacity-0 group-hover:scale-100 group-hover:opacity-100"}`}><Play className="ml-0.5 size-5 fill-current" /></span>
                    </div>
                    {duration > 0 && <span className="absolute bottom-2 right-2 rounded bg-black/85 px-1.5 py-0.5 text-xs font-semibold tabular-nums tracking-wide text-white">{formatDuration(duration)}</span>}
                    {video.isDemo && <span className="absolute left-2 top-2 rounded-md bg-black/65 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur">Sample</span>}
                    {video.minimumPlan && video.minimumPlan !== "Free" && <span className="absolute right-2 top-2 rounded-md bg-primary px-2 py-1 text-[10px] font-bold text-primary-foreground">{video.minimumPlan}</span>}
                </div>
            </Link>

            <div className="mt-3 flex min-h-[5.25rem] items-start gap-3 sm:mt-3.5">
                {channelHref ? <Link href={channelHref} aria-label={`${video.videoChannel} channel`} className="shrink-0">
                    <Avatar className="size-9">
                        <AvatarImage src={video.channel?.image || ""} alt="" />
                    <AvatarFallback className={`${channelAvatarColor(video.videoChannel)} text-sm font-semibold`}>{video.videoChannel?.charAt(0).toUpperCase() || "Y"}</AvatarFallback>
                    </Avatar>
                </Link> : <Avatar className="size-9 shrink-0 sm:size-10"><AvatarImage src={video.channel?.image || ""} alt="" /><AvatarFallback className={`${channelAvatarColor(video.videoChannel)} text-sm font-semibold`}>{video.videoChannel?.charAt(0).toUpperCase() || "Y"}</AvatarFallback></Avatar>}

                <div className="min-w-0 flex-1">
                    <Link href={watchUrl(video._id)} className="block">
                        <h3 className="line-clamp-2 text-sm font-semibold leading-5 tracking-[-0.01em] text-foreground transition-colors group-hover:text-primary sm:text-[15px]">{video.videoTitle}</h3>
                    </Link>
                    {channelHref ? <Link href={channelHref} className="mt-1 block truncate text-xs text-muted-foreground hover:text-foreground sm:text-[13px]">{video.videoChannel}</Link> : <p className="mt-1 truncate text-xs text-muted-foreground sm:text-[13px]">{video.videoChannel}</p>}
                    <p className="mt-1 truncate text-xs text-muted-foreground">
                        {Number(video.views || 0).toLocaleString()} views <span aria-hidden="true">·</span> {uploadedDate}
                    </p>
                </div>

                <DropdownMenu>
                    <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" aria-label={`More options for ${video.videoTitle}`} className="size-9 shrink-0 rounded-full text-muted-foreground opacity-100 hover:bg-muted hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100" />}>
                        <MoreVertical className="size-5" />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-52 rounded-xl">
                        <DropdownMenuItem onClick={() => setDetailsOpen(true)}>Video details</DropdownMenuItem>
                        {channelHref && <DropdownMenuItem render={<Link href={channelHref} />}>Open channel</DropdownMenuItem>}
                        <DropdownMenuItem onClick={() => void copyVideoLink()}>Copy video link</DropdownMenuItem>
                        {video.isOwner && !video.isDemo && <><DropdownMenuSeparator /><DropdownMenuItem variant="destructive" onClick={confirmRemoveVideo} disabled={deleting}>{deleting ? "Deleting..." : "Delete video"}</DropdownMenuItem></>}
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>

            <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
                <DialogContent className="max-h-[88dvh] overflow-y-auto rounded-2xl sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle className="pr-7 text-lg leading-snug">{video.videoTitle}</DialogTitle>
                        <DialogDescription>{video.videoChannel} · {video.category || "Video"} · {uploadedDate}</DialogDescription>
                    </DialogHeader>
                    <p className="whitespace-pre-wrap break-words text-sm leading-6 text-foreground/85">{video.description?.trim() || "No description added."}</p>
                    {video.isDemo && <div className="space-y-2 rounded-xl border border-border bg-muted/40 p-3 text-xs leading-5">
                        <p className="font-semibold text-foreground">Open media sample</p>
                        {video.attribution && <p className="break-words text-muted-foreground">{video.attribution}</p>}
                        <div className="flex flex-wrap gap-x-4 gap-y-1">{video.sourceUrl && <a href={video.sourceUrl} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">Original source</a>}{video.licenseUrl && <a href={video.licenseUrl} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">{video.licenseLabel || "License"}</a>}</div>
                    </div>}
                    <div className="flex flex-wrap gap-2 text-xs text-muted-foreground"><span>{Number(video.views || 0).toLocaleString()} views</span>{video.minimumPlan && <span>· {video.minimumPlan} access</span>}{video.isOwner && <span>· Your channel</span>}</div>
                </DialogContent>
            </Dialog>
        </article>
    );
}

export default Videocard;
