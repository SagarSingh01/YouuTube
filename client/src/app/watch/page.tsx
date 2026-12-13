"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import WatchPageContent from "@/components/WatchPageContent";
import { CenteredLoading, CenteredNotice } from "@/components/CenteredStatus";

function QueryWatchPage() {
    const searchParams = useSearchParams();
    const id = searchParams.get("v")?.trim() || "";
    if (!id) return <CenteredNotice title="Choose a video to watch" detail="Open a video from the home feed, search, or your subscriptions." />;
    return <WatchPageContent id={id} />;
}

export default function WatchPage() {
    return <Suspense fallback={<CenteredLoading message="Loading video…" detail="Getting the player and video details ready." />}><QueryWatchPage /></Suspense>;
}
