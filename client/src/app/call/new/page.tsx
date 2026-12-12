"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Video, LockKeyhole, Users } from "lucide-react";
import { API, useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";

export default function NewCallPage() {
    const { user, loading } = useAuth();
    const router = useRouter();
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState("");

    async function createRoom() {
        if (!user?._id) { window.dispatchEvent(new Event("youtube:sign-in")); return; }
        if (creating) return;
        setCreating(true);
        setError("");
        try {
            const response = await API.post("/api/calls", {});
            router.push(`/call/${response.data.roomId}?key=${encodeURIComponent(response.data.inviteKey)}`);
        } catch (createError) {
            console.error("Call room could not be created:", createError);
            setError("We couldn’t create the call room. Check your connection and try again.");
        } finally {
            setCreating(false);
        }
    }

    return <main className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-background px-5 py-10 md:ml-56">
        <section className="w-full max-w-xl rounded-3xl border border-border bg-card p-7 shadow-sm sm:p-10">
            <div className="mb-6 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground"><Video className="size-7"/></div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Watch together</p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">Start a video call</h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">Create a private room and share its invite link. Calls are peer-to-peer and support up to four people, with chat, screen sharing, and host controls.</p>
            <div className="my-7 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl bg-muted/60 p-4"><LockKeyhole className="size-5 text-primary"/><p className="mt-3 text-sm font-semibold">Invite protected</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Only people with the private invite key can join.</p></div>
                <div className="rounded-2xl bg-muted/60 p-4"><Users className="size-5 text-primary"/><p className="mt-3 text-sm font-semibold">Small group room</p><p className="mt-1 text-xs leading-5 text-muted-foreground">Four participant limit keeps peer-to-peer calls responsive.</p></div>
            </div>
            {!user && !loading && <p className="mb-4 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">Sign in to create a room and manage its settings.</p>}
            {error && <p role="alert" className="mb-4 text-sm text-destructive">{error}</p>}
            <Button onClick={createRoom} disabled={creating || loading} className="h-11 w-full rounded-full">{creating ? "Creating your room…" : user ? "Create a private room" : "Sign in to continue"}</Button>
            <p className="mt-4 text-center text-[11px] leading-5 text-muted-foreground">Your browser will ask for camera and microphone access before you join.</p>
        </section>
    </main>;
}
