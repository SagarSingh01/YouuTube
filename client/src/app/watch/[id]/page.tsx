import { Suspense } from "react";
import { redirect } from "next/navigation";
import { watchUrl } from "@/lib/urls";

/** Keep older shared links working and move them onto the current URL format. */
async function LegacyWatchRedirect({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    redirect(watchUrl(id));
    return null;
}

export default function LegacyWatchPage({ params }: { params: Promise<{ id: string }> }) {
    return <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Opening video…</div>}><LegacyWatchRedirect params={params} /></Suspense>;
}
