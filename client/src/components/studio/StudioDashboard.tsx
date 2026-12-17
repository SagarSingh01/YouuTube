"use client";

import Link from "next/link";
import { ArrowRight, BarChart3, Eye, Heart, MessageSquareText, Upload, Video } from "lucide-react";
import Image from "next/image";
import { useStudio } from "@/components/studio/StudioFrame";
import type { StudioVideo } from "@/components/studio/StudioFrame";
import { watchUrl } from "@/lib/urls";

function formatCount(value: number) {
    return new Intl.NumberFormat("en-IN", { notation: value >= 10_000 ? "compact" : "standard", maximumFractionDigits: 1 }).format(value || 0);
}

const summaryCards = [
    { key: "views", label: "Lifetime views", icon: Eye },
    { key: "videos", label: "Published videos", icon: Video },
    { key: "subscribers", label: "Subscribers", icon: Heart },
    { key: "comments", label: "Comments", icon: MessageSquareText },
] as const;

export default function StudioDashboard() {
    const { overview } = useStudio();
    if (!overview) return null;
    const values: Record<string, number> = { ...overview.summary, subscribers: overview.channel.subscribers };

    return <div className="space-y-6">
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:p-6">
            <div><p className="text-sm text-muted-foreground">Welcome back</p><h2 className="mt-1 text-2xl font-bold tracking-tight">{overview.channel.name}</h2><p className="mt-1 text-sm text-muted-foreground">Manage what viewers see and keep an eye on your channel.</p></div>
            <Link href="/studio/content" className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-foreground px-5 text-sm font-semibold text-background transition-colors hover:bg-foreground/85"><Upload className="size-4" />Upload video</Link>
        </section>

        <section className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Channel overview">
            {summaryCards.map(({ key, label, icon: Icon }) => <article key={key} className="rounded-2xl border border-border bg-card p-4 sm:p-5"><div className="flex items-center justify-between gap-2"><span className="text-xs font-medium text-muted-foreground sm:text-sm">{label}</span><Icon className="size-4 text-primary" /></div><p className="mt-3 text-2xl font-bold tabular-nums tracking-tight">{formatCount(values[key])}</p></article>)}
        </section>

        <section className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-4 sm:px-5"><div><h2 className="font-semibold">Recent content</h2><p className="mt-1 text-xs text-muted-foreground">Latest videos published to this channel</p></div><Link href="/studio/content" className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-medium hover:bg-muted">See all <ArrowRight className="size-4" /></Link></div>
            {overview.recentVideos.length ? <div className="divide-y divide-border">{overview.recentVideos.slice(0, 5).map((video) => <RecentVideo key={video._id} video={video} />)}</div> : <div className="px-5 py-12 text-center"><Video className="mx-auto size-8 text-muted-foreground/50" /><p className="mt-3 font-medium">Your first video starts here</p><p className="mt-1 text-sm text-muted-foreground">Upload your work and it will appear in this workspace.</p><Link href="/studio/content" className="mt-4 inline-flex h-10 cursor-pointer items-center rounded-full border border-border px-4 text-sm font-medium hover:bg-muted">Go to content</Link></div>}
        </section>

        <section className="rounded-2xl border border-border bg-muted/25 p-4 sm:p-5"><div className="flex items-start gap-3"><span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><BarChart3 className="size-4" /></span><div><h2 className="text-sm font-semibold">About these numbers</h2><p className="mt-1 text-sm leading-6 text-muted-foreground">{overview.analyticsNote}</p><Link href="/studio/analytics" className="mt-2 inline-flex cursor-pointer items-center gap-1 text-sm font-semibold text-primary hover:underline">View analytics <ArrowRight className="size-3.5" /></Link></div></div></section>
    </div>;
}

function RecentVideo({ video }: { video: StudioVideo }) {
    return <div className="flex min-w-0 items-center gap-3 px-4 py-3.5 sm:px-5">
        <Link href={watchUrl(video._id)} aria-label={`Open ${video.videoTitle}`} className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-muted sm:w-32">
            {video.thumbnailPath ? <Image src={video.thumbnailPath} alt="" fill sizes="128px" unoptimized className="object-cover" /> : <span className="grid size-full place-items-center text-muted-foreground"><Video className="size-5" /></span>}
        </Link>
        <div className="min-w-0 flex-1"><Link href={watchUrl(video._id)} className="line-clamp-2 text-sm font-semibold leading-5 hover:underline">{video.videoTitle}</Link><p className="mt-1 text-xs text-muted-foreground">{formatCount(Number(video.views) || 0)} views · {video.visibility || "public"}</p></div>
        <Link href="/studio/content" aria-label="Manage videos" className="flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"><ArrowRight className="size-4" /></Link>
    </div>;
}
