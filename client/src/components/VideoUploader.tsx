"use client";

import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Check, FileVideo, ImagePlus, Loader2, Sparkles, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { API } from "@/lib/AuthContext";

interface VideoUploaderProps {
    channelName: string;
}

const MAX_FILE_SIZE = 500 * 1024 * 1024;
const categories = [
    "People & Blogs", "Education", "Entertainment", "Music", "Gaming", "Movies",
    "News", "Sports", "Technology", "Comedy", "Science", "Travel", "Food",
    "Fashion", "Autos & Vehicles", "Pets & Animals", "Howto & Style",
];

function readVideoDuration(file: File) {
    return new Promise<number>((resolve) => {
        const player = document.createElement("video");
        const objectUrl = URL.createObjectURL(file);
        const finish = (seconds: number) => {
            player.onloadedmetadata = null;
            player.onerror = null;
            URL.revokeObjectURL(objectUrl);
            player.removeAttribute("src");
            player.load();
            resolve(Number.isFinite(seconds) ? Math.round(seconds) : 0);
        };
        player.preload = "metadata";
        player.onloadedmetadata = () => finish(player.duration);
        player.onerror = () => finish(0);
        player.src = objectUrl;
    });
}

export default function VideoUploader({ channelName }: VideoUploaderProps) {
    const videoInput = useRef<HTMLInputElement>(null);
    const thumbnailInput = useRef<HTMLInputElement>(null);
    const [file, setFile] = useState<File | null>(null);
    const [duration, setDuration] = useState(0);
    const [thumbnail, setThumbnail] = useState<File | null>(null);
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [category, setCategory] = useState(categories[0]);
    const [tags, setTags] = useState("");
    const [visibility, setVisibility] = useState("public");
    const [minimumPlan, setMinimumPlan] = useState("Free");
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [complete, setComplete] = useState(false);

    function chooseVideo(event: ChangeEvent<HTMLInputElement>) {
        const selected = event.target.files?.[0];
        if (!selected) return;
        if (!selected.type.startsWith("video/")) {
            toast.error("Choose a video file in MP4, WebM, MOV or MKV format.");
            event.target.value = "";
            return;
        }
        if (selected.size > MAX_FILE_SIZE) {
            toast.error("Video files must be 500 MB or smaller.");
            event.target.value = "";
            return;
        }
        setFile(selected);
        setDuration(0);
        void readVideoDuration(selected).then((seconds) => {
            if (videoInput.current?.files?.[0] === selected) setDuration(seconds);
        });
        setTitle(selected.name.replace(/\.[^/.]+$/, "").slice(0, 150));
        setComplete(false);
    }

    function clearForm() {
        setFile(null);
        setDuration(0);
        setThumbnail(null);
        setTitle("");
        setDescription("");
        setTags("");
        setMinimumPlan("Free");
        setProgress(0);
        setComplete(false);
        if (videoInput.current) videoInput.current.value = "";
        if (thumbnailInput.current) thumbnailInput.current.value = "";
    }

    async function publish(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!file || !title.trim()) {
            toast.error("Choose a video and add a title before publishing.");
            return;
        }
        const payload = new FormData();
        payload.append("video", file);
        if (thumbnail) payload.append("thumbnail", thumbnail);
        payload.append("videoTitle", title.trim());
        payload.append("description", description.trim());
        payload.append("category", category);
        payload.append("tags", tags);
        payload.append("visibility", visibility);
        payload.append("minimumPlan", minimumPlan);
        payload.append("duration", String(duration));

        setUploading(true);
        setProgress(0);
        try {
            const response = await API.post("/api/video/upload", payload, {
                timeout: 5 * 60 * 1000,
                onUploadProgress: ({ loaded, total }) => {
                    if (total) setProgress(Math.round((loaded / total) * 100));
                },
            });
            toast.success(response.data.message || "Video published.");
            setComplete(true);
            setProgress(100);
            window.dispatchEvent(new Event("youtube:video-uploaded"));
        } catch (error: unknown) {
            const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
            toast.error(message || "Unable to publish this video. Please try again.");
        } finally {
            setUploading(false);
        }
    }

    return <section className="rounded-3xl border border-border bg-card p-4 shadow-sm sm:p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Creator studio</p>
                <h2 className="mt-1 text-xl font-semibold">Upload a video</h2>
                <p className="mt-1 text-sm text-muted-foreground">Give your video a title and a little context before it goes live.</p>
            </div>
            <span className="max-w-48 truncate rounded-full bg-muted px-3 py-1.5 text-xs font-medium">{channelName}</span>
        </div>

        {complete ? <div className="flex flex-col items-start gap-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/5 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600"><Check className="size-5" /></span><div><p className="font-medium">Your video is published</p><p className="text-sm text-muted-foreground">It has been added to {channelName}.</p></div></div>
            <Button type="button" variant="outline" onClick={clearForm}>Upload another</Button>
        </div> : <form onSubmit={publish} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(280px,0.82fr)]">
            <div className="space-y-4">
                <input ref={videoInput} type="file" accept="video/mp4,video/webm,video/quicktime,video/x-matroska" className="hidden" onChange={chooseVideo} />
                {file ? <div className="flex items-center gap-3 rounded-2xl border border-border bg-muted/30 p-3">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><FileVideo className="size-5" /></div>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{file.name}</p><p className="mt-0.5 text-xs text-muted-foreground">{(file.size / (1024 * 1024)).toFixed(1)} MB · ready to upload</p></div>
                    <Button type="button" variant="ghost" size="icon" aria-label="Remove video file" onClick={() => { setFile(null); if (videoInput.current) videoInput.current.value = ""; }}><X className="size-4" /></Button>
                </div> : <button type="button" onClick={() => videoInput.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const dropped = event.dataTransfer.files?.[0]; if (dropped && videoInput.current) { const transfer = new DataTransfer(); transfer.items.add(dropped); videoInput.current.files = transfer.files; videoInput.current.dispatchEvent(new Event("change", { bubbles: true })); } }} className="flex min-h-44 w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border bg-muted/20 p-6 text-center transition hover:border-primary/50 hover:bg-muted/40">
                    <span className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Upload className="size-5" /></span><span className="font-medium">Drop your video here or browse</span><span className="mt-1 text-xs text-muted-foreground">MP4, WebM, MOV or MKV · up to 500 MB</span>
                </button>}

                <div className="space-y-2"><Label htmlFor="video-title">Title <span className="text-destructive">*</span></Label><Input id="video-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={150} required placeholder="Give your video a clear title" /></div>
                <div className="space-y-2"><Label htmlFor="video-description">Description</Label><textarea id="video-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={5000} rows={5} placeholder="Tell viewers what they’ll see. Add links or credits if they help." className="flex w-full resize-y rounded-xl border border-input bg-background px-3 py-2.5 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring" /><p className="text-right text-xs text-muted-foreground">{description.length}/5,000</p></div>
                <div className="space-y-2"><Label htmlFor="video-tags">Tags <span className="font-normal text-muted-foreground">(comma separated)</span></Label><Input id="video-tags" value={tags} onChange={(event) => setTags(event.target.value)} maxLength={500} placeholder="tutorial, beginner, tips" /></div>
            </div>

            <div className="space-y-4 rounded-2xl bg-muted/30 p-4 sm:p-5">
                <div className="space-y-2"><Label htmlFor="video-category">Category</Label><select id="video-category" value={category} onChange={(event) => setCategory(event.target.value)} className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring">{categories.map((item) => <option key={item}>{item}</option>)}</select></div>
                <div className="space-y-2"><Label htmlFor="video-visibility">Visibility</Label><select id="video-visibility" value={visibility} onChange={(event) => setVisibility(event.target.value)} className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"><option value="public">Public — anyone can watch</option><option value="unlisted">Unlisted — link access</option><option value="private">Private — only you</option></select></div>
                <div className="space-y-2"><Label htmlFor="video-membership">Membership access</Label><select id="video-membership" value={minimumPlan} onChange={(event) => setMinimumPlan(event.target.value)} className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"><option value="Free">Free — anyone can watch</option><option value="Bronze">Bronze or higher</option><option value="Silver">Silver or Gold</option><option value="Gold">Gold only</option></select><p className="flex items-start gap-1.5 text-xs leading-5 text-muted-foreground"><Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />Viewers need the selected active membership to watch or download. You can always view your own upload.</p></div>
                <input ref={thumbnailInput} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => setThumbnail(event.target.files?.[0] || null)} />
                <div className="space-y-2"><Label>Thumbnail <span className="font-normal text-muted-foreground">(optional)</span></Label><button type="button" onClick={() => thumbnailInput.current?.click()} className="flex min-h-24 w-full items-center gap-3 rounded-xl border border-dashed border-border bg-background px-4 text-left hover:bg-muted/50">{thumbnail ? <><ImagePlus className="size-5 shrink-0 text-primary" /><span className="truncate text-sm">{thumbnail.name}</span></> : <><ImagePlus className="size-5 shrink-0 text-muted-foreground" /><span className="text-sm text-muted-foreground">Add a JPG, PNG or WebP image</span></>}</button></div>
                {uploading && <div className="space-y-2"><div className="flex justify-between text-xs text-muted-foreground"><span>Uploading video…</span><span>{progress}%</span></div><Progress value={progress} className="h-2" /></div>}
                <div className="rounded-xl border border-border bg-background/70 p-3 text-xs leading-5 text-muted-foreground">Videos are stored on this server. For a larger production library, connect durable object storage and a video transcoding service.</div>
                <Button type="submit" className="h-11 w-full rounded-xl" disabled={uploading || !file || !title.trim()}>{uploading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Upload className="mr-2 size-4" />}{uploading ? "Uploading…" : "Publish video"}</Button>
            </div>
        </form>}
    </section>;
}
