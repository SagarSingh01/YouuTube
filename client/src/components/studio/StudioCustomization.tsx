"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ImagePlus, LoaderCircle, Save, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { API, useAuth } from "@/lib/AuthContext";
import { useStudio } from "@/components/studio/StudioFrame";

const MAX_IMAGE_SIZE = 8 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export default function StudioCustomization() {
    const { overview, updateOverview } = useStudio();
    const { setUser } = useAuth();
    const [name, setName] = useState(overview?.channel.name || "");
    const [description, setDescription] = useState(overview?.channel.description || "");
    const [channelImage, setChannelImage] = useState<File | null>(null);
    const [banner, setBanner] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState("");
    const [bannerPreview, setBannerPreview] = useState("");
    const imagePreviewRef = useRef("");
    const bannerPreviewRef = useRef("");
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        return () => {
            if (imagePreviewRef.current) URL.revokeObjectURL(imagePreviewRef.current);
            if (bannerPreviewRef.current) URL.revokeObjectURL(bannerPreviewRef.current);
        };
    }, []);

    function selectArtwork(file: File | undefined, field: "image" | "banner") {
        if (!file) return;
        if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
            toast.error("Use a JPG, PNG, or WebP image.");
            return;
        }
        if (file.size > MAX_IMAGE_SIZE) {
            toast.error("Channel images must be 8 MB or smaller.");
            return;
        }
        if (field === "image") {
            if (imagePreviewRef.current) URL.revokeObjectURL(imagePreviewRef.current);
            imagePreviewRef.current = URL.createObjectURL(file);
            setImagePreview(imagePreviewRef.current);
            setChannelImage(file);
        } else {
            if (bannerPreviewRef.current) URL.revokeObjectURL(bannerPreviewRef.current);
            bannerPreviewRef.current = URL.createObjectURL(file);
            setBannerPreview(bannerPreviewRef.current);
            setBanner(file);
        }
    }

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!overview || !name.trim() || saving) return;
        const currentOverview = overview;
        const payload = new FormData();
        payload.append("name", name.trim());
        payload.append("description", description.trim());
        if (channelImage) payload.append("channelImage", channelImage);
        if (banner) payload.append("banner", banner);
        setSaving(true);
        try {
            const response = await API.post("/api/studio/branding", payload, { timeout: 60000 });
            updateOverview({ ...currentOverview, channel: { ...currentOverview.channel, ...response.data.channel } });
            if (response.data.user) setUser(response.data.user);
            setName(response.data.channel.name);
            setDescription(response.data.channel.description || "");
            if (imagePreviewRef.current) URL.revokeObjectURL(imagePreviewRef.current);
            if (bannerPreviewRef.current) URL.revokeObjectURL(bannerPreviewRef.current);
            imagePreviewRef.current = "";
            bannerPreviewRef.current = "";
            setImagePreview("");
            setBannerPreview("");
            setChannelImage(null);
            setBanner(null);
            toast.success("Your channel appearance is saved.");
        } catch (requestError) {
            const message = (requestError as { response?: { data?: { message?: string } } }).response?.data?.message;
            toast.error(message || "Unable to save your channel appearance.");
        } finally { setSaving(false); }
    }

    if (!overview) return null;
    const avatarSrc = imagePreview || overview.channel.image || "";
    const bannerSrc = bannerPreview || overview.channel.banner || "";

    return <div className="space-y-6">
        <header><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Channel appearance</p><h2 className="mt-1 text-2xl font-bold tracking-tight">Customization</h2><p className="mt-1 text-sm text-muted-foreground">Set the name, description, profile picture, and banner shown on your public channel.</p></header>
        <form onSubmit={save} className="space-y-5">
            <section className="overflow-hidden rounded-2xl border border-border bg-card">
                <div className="border-b border-border px-4 py-4 sm:px-5"><h3 className="font-semibold">Channel banner</h3><p className="mt-1 text-xs text-muted-foreground">A wide image sits at the top of your public channel. JPG, PNG, or WebP up to 8 MB.</p></div>
                <div className="p-4 sm:p-5">
                    <div className="relative flex aspect-[3/1] min-h-28 max-h-64 items-center justify-center overflow-hidden rounded-2xl bg-muted">
                        {bannerSrc ? <Image src={bannerSrc} alt="Channel banner preview" fill sizes="(max-width: 768px) 100vw, 900px" unoptimized className="object-cover" /> : <div className="text-center text-muted-foreground"><ImagePlus className="mx-auto size-7" /><p className="mt-2 text-sm">Add a banner image</p></div>}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-3"><label htmlFor="studio-banner" className="inline-flex h-10 cursor-pointer items-center rounded-full border border-border px-4 text-sm font-medium transition-colors hover:bg-muted">Choose banner<input id="studio-banner" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => { selectArtwork(event.target.files?.[0], "banner"); event.currentTarget.value = ""; }} /></label>{banner && <><span className="max-w-64 truncate text-xs text-muted-foreground">{banner.name}</span><button type="button" aria-label="Remove selected banner" className="cursor-pointer rounded-full p-1.5 text-muted-foreground hover:bg-muted" onClick={() => { if (bannerPreviewRef.current) URL.revokeObjectURL(bannerPreviewRef.current); bannerPreviewRef.current = ""; setBannerPreview(""); setBanner(null); }}><X className="size-4" /></button></>}</div>
                </div>
            </section>

            <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
                <h3 className="font-semibold">Profile picture</h3><p className="mt-1 text-xs text-muted-foreground">This icon appears beside videos and comments.</p>
                <div className="mt-4 flex flex-wrap items-center gap-4">
                    <div className="relative flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted">{avatarSrc ? <Image src={avatarSrc} alt="Channel profile preview" fill sizes="80px" unoptimized className="object-cover" /> : <UserRound className="size-8 text-muted-foreground" />}</div>
                    <div className="min-w-0"><label htmlFor="studio-channel-image" className="inline-flex h-10 cursor-pointer items-center rounded-full border border-border px-4 text-sm font-medium transition-colors hover:bg-muted">Choose picture<input id="studio-channel-image" type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => { selectArtwork(event.target.files?.[0], "image"); event.currentTarget.value = ""; }} /></label><p className="mt-2 max-w-md text-xs leading-5 text-muted-foreground">The channel avatar can be changed here. Your account picture and sign-in provider settings are separate.</p>{channelImage && <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground"><span className="max-w-52 truncate">{channelImage.name}</span><button type="button" aria-label="Remove selected picture" className="cursor-pointer rounded-full p-1 hover:bg-muted" onClick={() => { if (imagePreviewRef.current) URL.revokeObjectURL(imagePreviewRef.current); imagePreviewRef.current = ""; setImagePreview(""); setChannelImage(null); }}><X className="size-3.5" /></button></div>}</div>
                </div>
            </section>

            <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
                <div><h3 className="font-semibold">Channel information</h3><p className="mt-1 text-xs text-muted-foreground">These details are visible to anyone who opens your channel.</p></div>
                <div className="space-y-2"><Label htmlFor="studio-channel-name">Channel name</Label><Input id="studio-channel-name" value={name} maxLength={60} required onChange={(event) => setName(event.target.value)} /></div>
                <div className="space-y-2"><Label htmlFor="studio-channel-description">Description</Label><Textarea id="studio-channel-description" value={description} maxLength={1000} rows={5} onChange={(event) => setDescription(event.target.value)} placeholder="Tell viewers what your channel is about." /><p className="text-right text-xs text-muted-foreground">{description.length}/1,000</p></div>
            </section>
            <div className="flex justify-end"><Button type="submit" className="h-11 cursor-pointer rounded-full px-5" disabled={saving || !name.trim()}>{saving ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : <Save className="mr-2 size-4" />}{saving ? "Saving…" : "Save appearance"}</Button></div>
        </form>
    </div>;
}
