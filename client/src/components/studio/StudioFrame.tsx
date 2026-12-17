"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
    BarChart3, Clapperboard, MessageSquareText, Settings2, SlidersHorizontal,
    CircleHelp, LayoutDashboard, LoaderCircle, Video,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { API, useAuth } from "@/lib/AuthContext";
import { CenteredLoading } from "@/components/CenteredStatus";

export interface StudioVideo {
    _id: string;
    videoTitle: string;
    description?: string;
    category?: string;
    tags?: string[];
    visibility?: "public" | "unlisted" | "private";
    minimumPlan?: string;
    thumbnailPath?: string;
    views?: number;
    like?: number;
    dislike?: number;
    duration?: number;
    fileSize?: string;
    createdAt: string;
    updatedAt?: string;
}
export interface StudioOverview {
    channel: { _id: string; name: string; handle?: string; description?: string; image?: string; banner?: string; subscribers: number };
    summary: { videos: number; views: number; likes: number; comments: number };
    recentVideos: StudioVideo[];
    analyticsNote: string;
}

interface StudioContextValue {
    overview: StudioOverview | null;
    refreshOverview: () => Promise<void>;
    updateOverview: (value: StudioOverview) => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

const sections = [
    { href: "/studio", label: "Dashboard", icon: LayoutDashboard, exact: true },
    { href: "/studio/content", label: "Content", icon: Clapperboard },
    { href: "/studio/analytics", label: "Analytics", icon: BarChart3 },
    { href: "/studio/comments", label: "Comments", icon: MessageSquareText },
    { href: "/studio/customization", label: "Customization", icon: SlidersHorizontal },
    { href: "/studio/settings", label: "Settings", icon: Settings2 },
];

export function useStudio() {
    const value = useContext(StudioContext);
    if (!value) throw new Error("Studio pages must be rendered inside StudioFrame.");
    return value;
}

export default function StudioFrame({ children }: { children: ReactNode }) {
    const pathname = usePathname();
    const { user, loading: authLoading } = useAuth();
    const [overview, setOverview] = useState<StudioOverview | null>(null);
    const [status, setStatus] = useState<"loading" | "ready" | "no-channel" | "error">("loading");
    const [error, setError] = useState("");

    useEffect(() => {
        document.body.classList.add("studio-body");
        return () => document.body.classList.remove("studio-body");
    }, []);

    const refreshOverview = useCallback(async () => {
        if (!user?._id) return;
        setError("");
        try {
            const response = await API.get("/api/studio/overview", { timeout: 15000 });
            setOverview(response.data as StudioOverview);
            setStatus("ready");
        } catch (requestError) {
            const errorResponse = requestError as { response?: { status?: number; data?: { message?: string } } };
            if (errorResponse.response?.status === 404) {
                setOverview(null);
                setStatus("no-channel");
            } else {
                setError(errorResponse.response?.data?.message || "Studio could not connect to the API. Try again in a moment.");
                setStatus("error");
            }
        }
    }, [user?._id]);

    useEffect(() => {
        if (authLoading) return;
        let active = true;
        if (!user?._id) {
            queueMicrotask(() => {
                if (!active) return;
                setOverview(null);
                setStatus("ready");
            });
            return () => { active = false; };
        }
        queueMicrotask(() => {
            if (!active) return;
            setStatus("loading");
            void refreshOverview();
        });
        return () => { active = false; };
    }, [authLoading, refreshOverview, user?._id, user?.channelId, user?.channelName]);

    const contextValue = useMemo(() => ({
        overview,
        refreshOverview,
        updateOverview: setOverview,
    }), [overview, refreshOverview]);

    if (authLoading || (user?._id && status === "loading")) return <CenteredLoading message="Opening Studio…" detail="Loading your channel workspace." />;
    if (!user?._id) return <main className="min-h-[calc(100dvh-4rem)] px-4 py-12"><GateCard title="Sign in to open Studio" description="Studio is private to your account. Sign in to manage your channel and videos." action="Sign in" onAction={() => window.dispatchEvent(new Event("youtube:sign-in"))} /></main>;
    if (status === "no-channel") return <main className="min-h-[calc(100dvh-4rem)] px-4 py-12"><GateCard title="Create your channel first" description="A channel gives your videos a public home. Create one, then return here to upload and manage content." action="Create a channel" onAction={() => window.dispatchEvent(new Event("youtube:open-channel"))} /></main>;
    if (status === "error") return <main className="min-h-[calc(100dvh-4rem)] px-4 py-12"><GateCard title="Studio could not load" description={error} action="Try again" onAction={() => { setStatus("loading"); void refreshOverview(); }} /></main>;

    return <StudioContext.Provider value={contextValue}>
        <main className="min-h-[calc(100dvh-4rem)] bg-background text-foreground">
            <div className="mx-auto max-w-[1500px] px-4 py-5 sm:px-6 lg:px-8">
                <header className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-5">
                    <div className="flex min-w-0 items-center gap-3">
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Video className="size-5" /></span>
                        <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Creator workspace</p><h1 className="truncate text-xl font-bold tracking-tight sm:text-2xl">Studio</h1></div>
                    </div>
                    <div className="flex min-w-0 items-center gap-3 rounded-full border border-border bg-card py-1.5 pl-1.5 pr-4">
                        <Avatar className="size-9"><AvatarImage src={overview?.channel.image || ""} alt="" /><AvatarFallback>{overview?.channel.name?.[0]?.toUpperCase() || "Y"}</AvatarFallback></Avatar>
                        <span className="min-w-0"><span className="block max-w-48 truncate text-sm font-semibold">{overview?.channel.name}</span><span className="block truncate text-xs text-muted-foreground">@{overview?.channel.handle || "channel"}</span></span>
                    </div>
                </header>
                <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
                    <aside className="hidden lg:block">
                        <nav aria-label="Studio navigation" className="sticky top-24 space-y-1 rounded-2xl border border-border bg-card p-2">
                            {sections.map((section) => {
                                const active = section.exact ? pathname === section.href : pathname.startsWith(section.href);
                                const Icon = section.icon;
                                return <Link key={section.href} href={section.href} aria-current={active ? "page" : undefined} className={`flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors ${active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/70 hover:text-foreground"}`}><Icon className="size-4 shrink-0" />{section.label}</Link>;
                            })}
                            <div className="my-2 border-t border-border" />
                            <Link href={`/channel/${overview?.channel._id}`} className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"><CircleHelp className="size-4 shrink-0" />View your channel</Link>
                        </nav>
                    </aside>
                    <div className="min-w-0">
                        <nav aria-label="Studio sections" className="mb-4 flex gap-2 overflow-x-auto pb-1 lg:hidden">
                            {sections.map((section) => {
                                const active = section.exact ? pathname === section.href : pathname.startsWith(section.href);
                                return <Link key={section.href} href={section.href} aria-current={active ? "page" : undefined} className={`shrink-0 rounded-full border px-3.5 py-2 text-sm font-medium transition-colors ${active ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:bg-muted"}`}>{section.label}</Link>;
                            })}
                        </nav>
                        {children}
                    </div>
                </div>
            </div>
        </main>
    </StudioContext.Provider>;
}

function GateCard({ title, description, action, onAction }: { title: string; description: string; action: string; onAction: () => void }) {
    return <section className="mx-auto max-w-xl rounded-3xl border border-border bg-card px-6 py-12 text-center shadow-sm sm:px-10">
        <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary"><LoaderCircle className="size-6" /></div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">{description}</p>
        <Button type="button" className="mt-6 cursor-pointer rounded-full px-5" onClick={onAction}>{action}</Button>
    </section>;
}
