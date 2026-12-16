"use client";
import { watchUrl } from "@/lib/urls";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Download, HardDriveDownload, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { API, useAuth } from "@/lib/AuthContext";

type DownloadItem = {
    _id: string;
    status: "authorized" | "downloading" | "completed" | "failed";
    plan: string;
    fileSize: number;
    requestedAt: string;
    browser?: string;
    device?: string;
    video?: { _id: string; videoTitle: string; fileName: string; thumbnailPath?: string };
};

type Quota = { plan: string; limit: number; used: number; remaining: number; dayKey: string; planExpiresAt?: string | null };

export default function DownloadsPage() {
    const { user, loading: authLoading } = useAuth();
    const [downloads, setDownloads] = useState<DownloadItem[]>([]);
    const [quota, setQuota] = useState<Quota | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (authLoading) return;
        if (!user) return;
        let active = true;
        Promise.all([API.get("/api/downloads/me"), API.get("/api/downloads/quota")])
            .then(([history, limit]) => { if (active) { setDownloads(history.data.downloads || []); setQuota(limit.data); } })
            .catch(() => toast.error("Your downloads could not be loaded."))
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [authLoading, user]);

    const backend = (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:1000").replace(/\/$/, "");
    const formatSize = (size: number) => size >= 1024 ** 3 ? `${(size / 1024 ** 3).toFixed(1)} GB` : `${(size / 1024 ** 2).toFixed(1)} MB`;

    return <main className="min-h-[calc(100dvh-4rem)] bg-background px-4 py-8 md:ml-56 md:px-7">
        <div className="mx-auto max-w-6xl">
            <header className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em] text-primary"><HardDriveDownload className="size-4" /> Offline library</span><h1 className="mt-2 text-3xl font-bold">Downloads</h1><p className="mt-1 text-sm text-muted-foreground">Your authorized video download history and daily allowance.</p></div><Link href="/membership" className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-muted"><Sparkles className="size-4" /> {quota?.plan || "Membership"}</Link></header>

            {quota && <section className="mb-6 rounded-3xl border border-border bg-card p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-sm font-semibold">Today’s downloads · {quota.plan}</p><p className="mt-1 text-xs text-muted-foreground">Each video can be downloaded once per account. Your daily allowance resets at midnight India time.</p></div><div className="min-w-36 rounded-2xl bg-muted px-4 py-3 text-center"><p className="text-2xl font-bold tabular-nums">{quota.remaining}<span className="text-base font-medium text-muted-foreground"> / {quota.limit}</span></p><p className="text-[11px] text-muted-foreground">remaining today</p></div></div></section>}

            {authLoading || (Boolean(user) && loading) ? <div className="space-y-3">{[1,2,3].map((key) => <div key={key} className="h-28 animate-pulse rounded-2xl bg-muted" />)}</div> : !user ? <section className="rounded-3xl border border-border bg-card px-5 py-14 text-center"><h2 className="text-lg font-semibold">Sign in to manage downloads</h2><p className="mt-2 text-sm text-muted-foreground">Your download quota and history are linked to your account.</p><Button className="mt-5 rounded-full" onClick={() => window.dispatchEvent(new Event("youtube:sign-in"))}>Sign in</Button></section> : downloads.length ? <div className="space-y-3">{downloads.map((item) => {
                const thumbnailPath = item.video?.thumbnailPath || "";
                const thumbnail = thumbnailPath.startsWith("http") ? thumbnailPath : thumbnailPath ? `${backend}${thumbnailPath}` : "";
                return <article key={item._id} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:p-4">
                    <Link href={item.video ? watchUrl(item.video._id) : "#"} className="relative aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-muted sm:w-44">{thumbnail ? <Image src={thumbnail} alt="" fill unoptimized className="object-cover" /> : <span className="flex h-full items-center justify-center"><Download className="size-6 text-muted-foreground" /></span>}</Link>
                    <div className="min-w-0 flex-1"><h2 className="line-clamp-2 font-semibold">{item.video?.videoTitle || "Video removed"}</h2><p className="mt-1 text-sm text-muted-foreground">{new Date(item.requestedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</p><div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground"><span className="rounded-full bg-muted px-2.5 py-1 capitalize">{item.status}</span><span className="rounded-full bg-muted px-2.5 py-1">{item.plan} plan</span><span className="rounded-full bg-muted px-2.5 py-1">{formatSize(item.fileSize)}</span><span className="rounded-full bg-muted px-2.5 py-1">{item.browser || "Unknown browser"} · {item.device || "Unknown device"}</span></div></div>
                    {item.status === "completed" && <span className="inline-flex h-10 shrink-0 items-center rounded-full bg-emerald-500/10 px-4 text-sm font-semibold text-emerald-700 dark:text-emerald-300">Downloaded</span>}
                </article>;
            })}</div> : <section className="rounded-3xl border border-dashed border-border px-5 py-16 text-center"><div className="mx-auto mb-4 flex size-14 items-center justify-center rounded-2xl bg-muted"><Download className="size-6 text-muted-foreground" /></div><h2 className="text-lg font-semibold">No downloads yet</h2><p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Open a video and choose Download to save an authorized copy. Your plan controls how many new videos you can save each day.</p><Link href="/" className="mt-5 inline-flex h-10 items-center rounded-full bg-foreground px-5 text-sm font-medium text-background">Browse videos</Link></section>}
        </div>
    </main>;
}
