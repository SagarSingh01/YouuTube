"use client";

import { useEffect, useState } from "react";
import { BarChart3, Eye, Heart, MessageSquareText, Users, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { API } from "@/lib/AuthContext";
import { useStudio, type StudioVideo } from "@/components/studio/StudioFrame";

export default function StudioAnalytics() {
    const { overview } = useStudio();
    const [videos, setVideos] = useState<StudioVideo[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        API.get("/api/studio/videos", { timeout: 15000 })
            .then((response) => { if (active) setVideos(Array.isArray(response.data.videos) ? response.data.videos : []); })
            .catch((requestError) => { if (active) setError((requestError as { response?: { data?: { message?: string } } }).response?.data?.message || "Analytics could not be loaded right now."); })
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, []);

    if (!overview) return null;
    const maximum = Math.max(1, ...videos.map((video) => Number(video.views) || 0));
    const tiles = [
        { label: "Lifetime views", value: overview.summary.views, icon: Eye },
        { label: "Subscribers", value: overview.channel.subscribers, icon: Users },
        { label: "Likes", value: overview.summary.likes, icon: Heart },
        { label: "Comments", value: overview.summary.comments, icon: MessageSquareText },
        { label: "Videos", value: overview.summary.videos, icon: Video },
    ];

    return <div className="space-y-6">
        <header><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Channel performance</p><h2 className="mt-1 text-2xl font-bold tracking-tight">Analytics</h2><p className="mt-1 text-sm text-muted-foreground">A clear view of the channel totals currently recorded by YouuTube.</p></header>
        <section className="grid grid-cols-2 gap-3 xl:grid-cols-5" aria-label="Channel analytics">
            {tiles.map(({ label, value, icon: Icon }) => <article key={label} className="rounded-2xl border border-border bg-card p-4"><div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-muted-foreground">{label}</span><Icon className="size-4 text-primary" /></div><p className="mt-3 text-2xl font-bold tabular-nums">{Number(value || 0).toLocaleString()}</p></article>)}
        </section>
        <aside className="rounded-2xl border border-border bg-muted/30 p-4 sm:p-5"><div className="flex items-start gap-3"><BarChart3 className="mt-0.5 size-5 shrink-0 text-primary" /><div><h3 className="text-sm font-semibold">Lifetime totals only</h3><p className="mt-1 text-sm leading-6 text-muted-foreground">{overview.analyticsNote} Performance-over-time charts will be accurate once the backend records individual view events.</p></div></div></aside>
        <section className="rounded-2xl border border-border bg-card p-4 sm:p-5"><div className="mb-5"><h3 className="font-semibold">Views by video</h3><p className="mt-1 text-xs text-muted-foreground">Based on each upload’s stored view total.</p></div>
            {loading ? <div className="h-32 animate-pulse rounded-xl bg-muted" aria-label="Loading video analytics" />
                : error ? <div className="py-8 text-center"><p className="text-sm text-destructive">{error}</p><Button type="button" variant="outline" className="mt-3 cursor-pointer rounded-full" onClick={() => window.location.reload()}>Try again</Button></div>
                    : videos.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Video view totals will show here after you publish.</p>
                        : <div className="space-y-4">{[...videos].sort((left, right) => (right.views || 0) - (left.views || 0)).slice(0, 10).map((video) => {
                            const views = Number(video.views) || 0;
                            return <div key={video._id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2"><p className="truncate text-sm font-medium">{video.videoTitle}</p><span className="text-xs tabular-nums text-muted-foreground">{views.toLocaleString()}</span><div className="col-span-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.max(2, (views / maximum) * 100)}%` }} /></div></div>;
                        })}</div>}
        </section>
    </div>;
}
