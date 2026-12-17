"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { formatDistanceToNow } from "date-fns";
import { ArrowUpRight, Ellipsis, Eye, LoaderCircle, Pencil, Video, X } from "lucide-react";
import { toast } from "sonner";
import VideoUploader from "@/components/VideoUploader";
import { ActionConfirmDialog } from "@/components/ActionConfirmDialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { API } from "@/lib/AuthContext";
import { MEMBERSHIP_PLANS, VIDEO_CATEGORIES } from "@/lib/videoOptions";
import { watchUrl } from "@/lib/urls";
import { useStudio, type StudioVideo } from "@/components/studio/StudioFrame";

const emptyState: Omit<StudioVideo, "_id"> = { videoTitle: "", description: "", category: "People & Blogs", tags: [], visibility: "public", minimumPlan: "Free", views: 0, like: 0, createdAt: "" };

export default function StudioContent() {
    const { overview, refreshOverview } = useStudio();
    const [videos, setVideos] = useState<StudioVideo[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [editing, setEditing] = useState<StudioVideo | null>(null);
    const [pendingDelete, setPendingDelete] = useState<StudioVideo | null>(null);
    const [saving, setSaving] = useState(false);

    const loadVideos = useCallback(async () => {
        setError("");
        try {
            const response = await API.get("/api/studio/videos", { timeout: 15000 });
            setVideos(Array.isArray(response.data.videos) ? response.data.videos : []);
        } catch (requestError) {
            const message = (requestError as { response?: { data?: { message?: string } } }).response?.data?.message;
            setError(message || "Your videos could not be loaded. Check the API connection and retry.");
        } finally { setLoading(false); }
    }, []);

    useEffect(() => {
        queueMicrotask(() => { void loadVideos(); });
        const refresh = () => { void loadVideos(); void refreshOverview(); };
        window.addEventListener("youtube:video-uploaded", refresh);
        return () => window.removeEventListener("youtube:video-uploaded", refresh);
    }, [loadVideos, refreshOverview]);

    async function saveDetails(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!editing || saving) return;
        setSaving(true);
        try {
            const response = await API.patch(`/api/studio/videos/${editing._id}`, {
                videoTitle: editing.videoTitle,
                description: editing.description || "",
                category: editing.category || "People & Blogs",
                tags: editing.tags || [],
                visibility: editing.visibility || "public",
                minimumPlan: editing.minimumPlan || "Free",
            });
            const saved = response.data.video as StudioVideo;
            setVideos((current) => current.map((video) => video._id === saved._id ? saved : video));
            toast.success("Video details saved.");
            setEditing(null);
        } catch (requestError) {
            const message = (requestError as { response?: { data?: { message?: string } } }).response?.data?.message;
            toast.error(message || "Unable to save these details.");
        } finally { setSaving(false); }
    }

    async function deleteVideo() {
        if (!pendingDelete) return false;
        try {
            await API.delete(`/api/video/${pendingDelete._id}`);
            setVideos((current) => current.filter((video) => video._id !== pendingDelete._id));
            window.dispatchEvent(new CustomEvent("youutube:video-deleted", { detail: { videoId: pendingDelete._id } }));
            toast.success("Video removed from your channel.");
            await refreshOverview();
            setPendingDelete(null);
        } catch (requestError) {
            const message = (requestError as { response?: { data?: { message?: string } } }).response?.data?.message;
            toast.error(message || "Unable to delete this video.");
            return false;
        }
    }

    return <div className="space-y-6">
        <section><div className="mb-4"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Create</p><h2 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">Upload a video</h2><p className="mt-1 text-sm text-muted-foreground">Add the video details viewers need before you publish.</p></div><VideoUploader channelName={overview?.channel.name || "Your channel"} /></section>

        <section className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-5"><div><h2 className="font-semibold">Channel content</h2><p className="mt-1 text-xs text-muted-foreground">Edit details and visibility, or remove an upload.</p></div><span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold">{videos.length} videos</span></div>
            {loading ? <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading your videos…</div>
                : error ? <div className="px-5 py-10 text-center"><p className="text-sm text-destructive">{error}</p><Button type="button" variant="outline" className="mt-4 cursor-pointer rounded-full" onClick={() => { setLoading(true); void loadVideos(); }}>Try again</Button></div>
                    : videos.length === 0 ? <div className="px-5 py-12 text-center"><Video className="mx-auto size-8 text-muted-foreground/50" /><p className="mt-3 font-medium">No uploads yet</p><p className="mt-1 text-sm text-muted-foreground">Once published, your videos will be listed here.</p></div>
                        : <div className="divide-y divide-border">{videos.map((video) => <article key={video._id} className="flex min-w-0 flex-wrap items-center gap-3 px-4 py-3.5 sm:flex-nowrap sm:px-5">
                            <div className="relative aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-muted sm:w-36">
                                {video.thumbnailPath ? <Image src={video.thumbnailPath} alt="" fill sizes="144px" unoptimized className="object-cover" /> : <span className="grid size-full place-items-center text-muted-foreground"><Video className="size-5" /></span>}
                                {video.duration ? <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 text-[10px] font-semibold text-white">{formatDuration(video.duration)}</span> : null}
                            </div>
                            <div className="min-w-0 flex-1"><Link href={watchUrl(video._id)} className="line-clamp-2 text-sm font-semibold leading-5 hover:underline">{video.videoTitle}</Link><p className="mt-1 line-clamp-1 text-xs text-muted-foreground">{video.description || "No description"}</p><div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground"><span className="inline-flex items-center gap-1"><Eye className="size-3.5" />{Number(video.views || 0).toLocaleString()} views</span><span>{video.visibility || "public"}</span><span>{video.createdAt ? formatDistanceToNow(new Date(video.createdAt), { addSuffix: true }) : ""}</span></div></div>
                            <div className="ml-auto flex shrink-0 items-center gap-2"><Button type="button" variant="outline" size="sm" className="h-9 cursor-pointer rounded-full" onClick={() => setEditing({ ...emptyState, ...video, tags: video.tags || [] })}><Pencil className="mr-1.5 size-3.5" />Edit</Button><Button type="button" variant="ghost" size="icon" aria-label={`Delete ${video.videoTitle}`} className="size-9 cursor-pointer rounded-full text-muted-foreground hover:text-destructive" onClick={() => setPendingDelete(video)}><Ellipsis className="size-5" /></Button><Link href={watchUrl(video._id)} aria-label="Open video" className="hidden size-9 cursor-pointer items-center justify-center rounded-full hover:bg-muted sm:flex"><ArrowUpRight className="size-4" /></Link></div>
                        </article>)}</div>}
        </section>

        <Dialog open={Boolean(editing)} onOpenChange={(open) => { if (!open && !saving) setEditing(null); }}>
            <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
                <DialogHeader><DialogTitle>Edit video details</DialogTitle><DialogDescription>Changes are saved to your channel and take effect for viewers right away.</DialogDescription></DialogHeader>
                {editing && <form id="studio-video-edit" onSubmit={saveDetails} className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2 sm:col-span-2"><Label htmlFor="studio-video-title">Title</Label><Input id="studio-video-title" value={editing.videoTitle} maxLength={150} required onChange={(event) => setEditing((current) => current ? { ...current, videoTitle: event.target.value } : current)} /></div>
                    <div className="space-y-2 sm:col-span-2"><Label htmlFor="studio-video-description">Description</Label><textarea id="studio-video-description" value={editing.description || ""} maxLength={5000} rows={5} onChange={(event) => setEditing((current) => current ? { ...current, description: event.target.value } : current)} className="w-full resize-y rounded-xl border border-input bg-background px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" /></div>
                    <div className="space-y-2"><Label htmlFor="studio-video-category">Category</Label><select id="studio-video-category" value={editing.category || "People & Blogs"} onChange={(event) => setEditing((current) => current ? { ...current, category: event.target.value } : current)} className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm">{VIDEO_CATEGORIES.map((category) => <option key={category}>{category}</option>)}</select></div>
                    <div className="space-y-2"><Label htmlFor="studio-video-tags">Tags</Label><Input id="studio-video-tags" value={(editing.tags || []).join(", ")} maxLength={500} placeholder="tutorial, music, learning" onChange={(event) => setEditing((current) => current ? { ...current, tags: event.target.value.split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 15) } : current)} /></div>
                    <div className="space-y-2"><Label htmlFor="studio-video-visibility">Visibility</Label><select id="studio-video-visibility" value={editing.visibility || "public"} onChange={(event) => setEditing((current) => current ? { ...current, visibility: event.target.value as StudioVideo["visibility"] } : current)} className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"><option value="public">Public</option><option value="unlisted">Unlisted</option><option value="private">Private</option></select></div>
                    <div className="space-y-2"><Label htmlFor="studio-video-plan">Membership access</Label><select id="studio-video-plan" value={editing.minimumPlan || "Free"} onChange={(event) => setEditing((current) => current ? { ...current, minimumPlan: event.target.value } : current)} className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm">{MEMBERSHIP_PLANS.map((plan) => <option key={plan}>{plan}</option>)}</select></div>
                </form>}
                <DialogFooter><Button type="button" variant="outline" className="cursor-pointer rounded-full" onClick={() => setEditing(null)} disabled={saving}><X className="mr-1.5 size-4" />Cancel</Button><Button type="submit" form="studio-video-edit" className="cursor-pointer rounded-full" disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button></DialogFooter>
            </DialogContent>
        </Dialog>
        <ActionConfirmDialog open={Boolean(pendingDelete)} onOpenChange={(open) => { if (!open) setPendingDelete(null); }} title="Delete this video?" description={`“${pendingDelete?.videoTitle || "This video"}” will be removed from the channel and its stored media will be deleted.`} confirmLabel="Delete video" onConfirm={deleteVideo} />
    </div>;
}

function formatDuration(seconds: number) {
    const value = Math.max(0, Math.floor(seconds));
    const hours = Math.floor(value / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    const remaining = value % 60;
    return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}` : `${minutes}:${String(remaining).padStart(2, "0")}`;
}
