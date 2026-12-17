"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Clapperboard, Clock3, Compass, History, Home, PlaySquare, ThumbsUp } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { channelAvatarColor } from "@/lib/channelStyle";

const primaryLinks = [
    { href: "/", label: "Home", icon: Home },
    { href: "/explore", label: "Explore", icon: Compass },
    { href: "/subscriptions", label: "Subscriptions", icon: PlaySquare },
];
const libraryLinks = [
    { href: "/history", label: "History", icon: History },
    { href: "/liked", label: "Liked videos", icon: ThumbsUp },
    { href: "/watch-later", label: "Watch later", icon: Clock3 },
];

export default function Sidebar() {
    const { user } = useAuth();
    const pathname = usePathname();
    const [compact, setCompact] = useState(false);
    const [drawerPath, setDrawerPath] = useState<string | null>(null);
    const isWatchPage = pathname === "/watch" || pathname.startsWith("/watch/");
    const drawerOpen = drawerPath === pathname;

    useEffect(() => {
        const toggle = () => {
            if (pathname === "/watch" || pathname.startsWith("/watch/")) {
                setDrawerPath((openPath) => openPath === pathname ? null : pathname);
                return;
            }
            setCompact((value) => {
                const next = !value;
                document.body.classList.toggle("sidebar-compact", next);
                return next;
            });
        };
        window.addEventListener("youtube:toggle-sidebar", toggle);
        return () => window.removeEventListener("youtube:toggle-sidebar", toggle);
    }, [pathname]);

    useEffect(() => {
        if (!drawerOpen) return;
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") setDrawerPath(null);
        };
        window.addEventListener("keydown", closeOnEscape);
        return () => window.removeEventListener("keydown", closeOnEscape);
    }, [drawerOpen]);

    if (pathname.startsWith("/studio")) return null;

    const asideClassName = isWatchPage
        ? `fixed left-0 top-16 z-[70] hidden h-[calc(100dvh-4rem)] w-72 max-w-[86vw] overflow-y-auto bg-background px-3 py-4 text-foreground shadow-2xl transition-transform duration-200 md:block ${drawerOpen ? "translate-x-0" : "-translate-x-full"}`
        : `fixed left-0 top-16 z-30 hidden h-[calc(100dvh-4rem)] overflow-y-auto bg-background px-3 py-4 text-foreground transition-[width] duration-200 md:block ${compact ? "w-[4.5rem]" : "w-56"}`;

    return <>
        {isWatchPage && drawerOpen && <button type="button" aria-label="Close navigation" onClick={() => setDrawerPath(null)} className="fixed inset-x-0 bottom-0 top-16 z-[60] hidden cursor-pointer bg-black/55 backdrop-blur-[2px] md:block" />}
        <aside className={asideClassName} aria-label="Navigation drawer" aria-hidden={isWatchPage && !drawerOpen} inert={isWatchPage && !drawerOpen}>
            <nav className="space-y-1" aria-label="Main navigation">
                {[...primaryLinks, ...(user ? libraryLinks : [])].map(({ href, label, icon: Icon }, index) => <div key={href}>
                    {index === 3 && <div className="my-3 border-t border-border" />}
                    <Link onClick={() => setDrawerPath(null)} href={href} title={compact ? label : undefined} aria-current={pathname === href ? "page" : undefined} className={`flex h-11 items-center rounded-xl text-sm transition-colors ${compact ? "justify-center px-2" : "gap-5 px-4"} ${pathname === href ? "bg-muted font-semibold" : "font-normal hover:bg-muted"}`}><Icon className="size-5 shrink-0" strokeWidth={pathname === href ? 2.3 : 1.8} />{!compact && label}</Link>
                </div>)}
                {user && <>
                    <div className="my-3 border-t border-border" />
                    {!compact && <p className="px-4 py-2 text-sm font-semibold">You <span className="text-muted-foreground">›</span></p>}
                    {user.channelName ? <Link onClick={() => setDrawerPath(null)} title="Your channel" href={`/channel/${user.channelId || user._id}`} className={`flex h-11 items-center rounded-xl text-sm hover:bg-muted ${compact ? "justify-center px-2" : "gap-5 px-4"} ${pathname.startsWith("/channel") ? "bg-muted font-semibold" : ""}`}><span className={`flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${channelAvatarColor(user.channelName)}`}>{user.channelName[0]?.toUpperCase()}</span>{!compact && "Your channel"}</Link> : <button title="Create a channel" type="button" onClick={() => { setDrawerPath(null); window.dispatchEvent(new Event("youtube:open-channel")); }} className={`flex h-11 w-full items-center rounded-xl text-left text-sm hover:bg-muted ${compact ? "justify-center px-2" : "gap-5 px-4"}`}><span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">+</span>{!compact && "Create a channel"}</button>}
                    {user.channelName && <Link onClick={() => setDrawerPath(null)} title="YouuTube Studio" href="/studio" className={`flex h-11 items-center rounded-xl text-sm transition-colors ${compact ? "justify-center px-2" : "gap-5 px-4"} ${pathname.startsWith("/studio") ? "bg-muted font-semibold" : "hover:bg-muted"}`}><Clapperboard className="size-5 shrink-0" />{!compact && "YouuTube Studio"}</Link>}
                </>}
            </nav>
        </aside>
    </>;
}
