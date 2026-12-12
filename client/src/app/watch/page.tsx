"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import WatchPageContent from "@/components/WatchPageContent";

function QueryWatchPage() {
    const searchParams = useSearchParams();
    const id = searchParams.get("v")?.trim() || "";
    if (!id) return <div className="p-6 text-sm text-muted-foreground">Choose a video to start watching.</div>;
    return <WatchPageContent id={id} />;
}

export default function WatchPage() {
    return <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading video…</div>}><QueryWatchPage /></Suspense>;
}
