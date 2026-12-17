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

function rowStyle(active: boolean, compact: boolean) {
    return `group flex h-11 items-center rounded-xl text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${compact ? "justify-center px-2" : "gap-4 px-3"} ${active ? "bg-red-500/10 font-semibold text-red-700 dark:text-red-400" : "text-foreground hover:bg-muted"}`;
}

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
        ? `fixed left-0 top-16 z-[70] hidden h-[calc(100dvh-4rem)] w-72 max-w-[86vw] overflow-y-auto border-r border-border bg-background px-3 py-4 text-foreground shadow-2xl transition-transform duration-200 md:block ${drawerOpen ? "translate-x-0" : "-translate-x-full"}`
        : `fixed left-0 top-16 z-30 hidden h-[calc(100dvh-4rem)] overflow-y-auto border-r border-border/70 bg-background px-3 py-4 text-foreground transition-[width] duration-200 md:block ${compact ? "w-[4.5rem]" : "w-56"}`;

    return <>
        {isWatchPage && drawerOpen && <button type="button" aria-label="Close navigation" onClick={() => setDrawerPath(null)} className="fixed inset-x-0 bottom-0 top-16 z-[60] hidden cursor-pointer bg-black/55 backdrop-blur-[2px] md:block" />}
        <aside className={asideClassName} aria-label="Navigation drawer" aria-hidden={isWatchPage && !drawerOpen} inert={isWatchPage && !drawerOpen}>
            <nav className="space-y-5" aria-label="Main navigation">
                <section aria-label="Discover">
                    {!compact && <h2 className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Discover</h2>}
                    <div className="space-y-0.5">
                        {primaryLinks.map(({ href, label, icon: Icon }) => {
                            const active = href === "/" ? pathname === href : pathname.startsWith(href);
                            return <Link key={href} onClick={() => setDrawerPath(null)} href={href} title={compact ? label : undefined} aria-current={active ? "page" : undefined} className={rowStyle(active, compact)}>
                                <Icon className="size-5 shrink-0" strokeWidth={active ? 2.25 : 1.8} />
                                {!compact && <span className="truncate">{label}</span>}
                            </Link>;
                        })}
                    </div>
                </section>

                {user && <section aria-label="Your library" className="border-t border-border pt-4">
                    {!compact && <h2 className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Your library</h2>}
                    <div className="space-y-0.5">
                        {libraryLinks.map(({ href, label, icon: Icon }) => {
                            const active = pathname.startsWith(href);
                            return <Link key={href} onClick={() => setDrawerPath(null)} href={href} title={compact ? label : undefined} aria-current={active ? "page" : undefined} className={rowStyle(active, compact)}>
                                <Icon className="size-5 shrink-0" strokeWidth={active ? 2.25 : 1.8} />
                                {!compact && <span className="truncate">{label}</span>}
                            </Link>;
                        })}
                    </div>
                </section>}

                {user && <section aria-label="Your channel" className="border-t border-border pt-4">
                    {!compact && <h2 className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">You</h2>}
                    <div className="space-y-0.5">
                        {user.channelName ? <>
                            <Link onClick={() => setDrawerPath(null)} title={compact ? "Your channel" : undefined} href={`/channel/${user.channelId || user._id}`} aria-current={pathname.startsWith("/channel") ? "page" : undefined} className={rowStyle(pathname.startsWith("/channel"), compact)}>
                                <span className={`flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${channelAvatarColor(user.channelName)}`}>{user.channelName[0]?.toUpperCase()}</span>
                                {!compact && <span className="truncate">Your channel</span>}
                            </Link>
                            <Link onClick={() => setDrawerPath(null)} title={compact ? "YouuTube Studio" : undefined} href="/studio" aria-current={pathname.startsWith("/studio") ? "page" : undefined} className={rowStyle(pathname.startsWith("/studio"), compact)}>
                                <Clapperboard className="size-5 shrink-0" strokeWidth={pathname.startsWith("/studio") ? 2.25 : 1.8} />
                                {!compact && <span className="truncate">YouuTube Studio</span>}
                            </Link>
                        </> : <button title={compact ? "Create a channel" : undefined} type="button" onClick={() => { setDrawerPath(null); window.dispatchEvent(new Event("youtube:open-channel")); }} className={rowStyle(false, compact) + " w-full text-left"}>
                            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">+</span>
                            {!compact && <span className="truncate">Create a channel</span>}
                        </button>}
                    </div>
                </section>}
            </nav>
        </aside>
    </>;
}
