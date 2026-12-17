"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clapperboard, Home, PlaySquare, Plus } from "lucide-react";
import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import Channeldialogue from "@/components/Channeldialogue";

export default function MobileNavigation() {
    const pathname = usePathname();
    const { user } = useAuth();
    const [channelDialogOpen, setChannelDialogOpen] = useState(false);
    const yourPath = user?.channelName ? user.channelId || user._id : undefined;
    if (pathname.startsWith("/studio")) return null;

    return <>
      <nav aria-label="Mobile navigation" className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-5 border-t border-border bg-background/95 px-1 pb-[env(safe-area-inset-bottom)] pt-2 backdrop-blur md:hidden">
        <Link href="/" className={`flex flex-col items-center gap-1 py-1 text-[10px] ${pathname === "/" ? "text-foreground" : "text-muted-foreground"}`}><Home className="size-5" strokeWidth={pathname === "/" ? 2.5 : 1.8} /><span>Home</span></Link>
        <Link href="/shorts" className={`flex flex-col items-center gap-1 py-1 text-[10px] ${pathname.startsWith("/shorts") ? "text-foreground" : "text-muted-foreground"}`}><Clapperboard className="size-5" /><span>Shorts</span></Link>
        {yourPath ? <Link href="/studio/content" aria-label="Upload a video in Studio" className="flex flex-col items-center gap-1 py-0.5 text-[10px] text-muted-foreground"><span className="flex size-8 items-center justify-center rounded-full bg-foreground text-background"><Plus className="size-5" /></span><span>Upload</span></Link> : <Button type="button" variant="ghost" aria-label={user ? "Create a channel" : "Sign in to create a channel"} onClick={() => user ? setChannelDialogOpen(true) : window.dispatchEvent(new Event("youtube:sign-in"))} className="flex h-auto flex-col items-center gap-1 py-0.5 text-[10px] text-muted-foreground"><span className="flex size-8 items-center justify-center rounded-full bg-foreground text-background"><Plus className="size-5" /></span><span>Create</span></Button>}
        <Link href="/subscriptions" className={`flex flex-col items-center gap-1 py-1 text-[10px] ${pathname.startsWith("/subscriptions") ? "text-foreground" : "text-muted-foreground"}`}><PlaySquare className="size-5" /><span>Subscriptions</span></Link>
        <Link href={yourPath ? `/channel/${yourPath}` : "/history"} className={`flex flex-col items-center gap-1 py-0.5 text-[10px] ${pathname.startsWith("/channel") || pathname === "/history" ? "text-foreground" : "text-muted-foreground"}`}>
            {user ? <Avatar className="size-7"><AvatarImage src={user.image || ""} alt="" /><AvatarFallback>{user.name?.[0]?.toUpperCase() || "Y"}</AvatarFallback></Avatar> : <Home className="mt-1 size-5" />}
            <span>You</span>
        </Link>
      </nav>
      {channelDialogOpen && <Channeldialogue isOpen={channelDialogOpen} onClose={() => setChannelDialogOpen(false)} mode="create" />}
    </>;
}
