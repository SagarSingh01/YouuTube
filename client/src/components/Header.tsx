"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
    Bell, BellOff, Clock3, Download, History, LogOut, Menu, Mic, Moon,
    Plus, Search, Settings, ShieldCheck, Sun, ThumbsUp, UserRound, Video,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem,
    DropdownMenuSeparator, DropdownMenuTrigger,
} from "./ui/dropdown-menu";
import Channeldialogue from "./Channeldialogue";
import { API, useAuth } from "@/lib/AuthContext";
import { useTheme } from "@/components/ThemeProvider";
import { watchUrl } from "@/lib/urls";

interface SearchSuggestion {
    _id: string;
    videoTitle: string;
    videoChannel: string;
    thumbnailPath?: string;
    isDemo?: boolean;
}

function SuggestionList({ suggestions, onChoose, id }: { suggestions: SearchSuggestion[]; onChoose: () => void; id: string }) {
    if (!suggestions.length) return null;
    const backend = (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:1000").replace(/\/$/, "");

    return (
        <div id={id} role="listbox" aria-label="Video suggestions" className="absolute inset-x-0 top-[calc(100%+0.5rem)] z-[70] max-h-[min(70dvh,30rem)] overflow-y-auto rounded-2xl border border-border bg-popover p-2 text-popover-foreground shadow-2xl">
            {suggestions.map((suggestion) => {
                const thumbnail = suggestion.thumbnailPath?.startsWith("http")
                    ? suggestion.thumbnailPath
                    : suggestion.thumbnailPath ? `${backend}${suggestion.thumbnailPath}` : "";

                return (
                    <Link key={suggestion._id} role="option" aria-selected="false" href={watchUrl(suggestion._id)} onMouseDown={(event) => event.preventDefault()} onClick={onChoose} className="flex min-w-0 items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
                        {thumbnail
                            ? <Image src={thumbnail} alt="" width={160} height={90} unoptimized className="aspect-video w-20 shrink-0 rounded-lg bg-muted object-cover" />
                            : <span className="flex aspect-video w-20 shrink-0 items-center justify-center rounded-lg bg-muted"><Video className="size-4 text-muted-foreground" /></span>}
                        <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{suggestion.videoTitle}</span>
                            <span className="mt-0.5 block truncate text-xs text-muted-foreground">{suggestion.videoChannel}{suggestion.isDemo ? " · Sample" : ""}</span>
                        </span>
                    </Link>
                );
            })}
        </div>
    );
}

function NotificationMenu() {
    const [open, setOpen] = useState(false);
    const panelRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        const closeOnOutsideClick = (event: PointerEvent) => {
            if (!panelRef.current?.contains(event.target as Node)) setOpen(false);
        };
        const closeOnEscape = (event: KeyboardEvent) => {
            if (event.key === "Escape") setOpen(false);
        };
        document.addEventListener("pointerdown", closeOnOutsideClick);
        document.addEventListener("keydown", closeOnEscape);
        return () => {
            document.removeEventListener("pointerdown", closeOnOutsideClick);
            document.removeEventListener("keydown", closeOnEscape);
        };
    }, [open]);

    return (
        <div ref={panelRef} className="relative">
            <button type="button" aria-label="Notifications" aria-haspopup="dialog" aria-expanded={open} title="Notifications" onClick={() => setOpen((current) => !current)} className="flex size-10 cursor-pointer items-center justify-center rounded-full text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Bell className="size-5" />
            </button>
            {open && <section role="dialog" aria-label="Notifications" className="absolute right-0 top-12 z-[80] w-[min(22rem,calc(100vw-1rem))] overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl">
                <h2 className="border-b border-border px-4 py-3 text-base font-semibold">Notifications</h2>
                <div className="flex min-h-56 flex-col items-center justify-center px-6 py-8 text-center">
                    <span className="mb-4 flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground"><BellOff className="size-6" /></span>
                    <p className="text-sm font-medium">No notifications</p>
                    <p className="mt-1 max-w-56 text-xs leading-5 text-muted-foreground">You’re all caught up. New activity will appear here.</p>
                </div>
            </section>}
        </div>
    );
}

function AccountMenu({ onCreateChannel }: { onCreateChannel: () => void }) {
    const { user, loading, authError, logout, handleSignin } = useAuth();
    const { theme, toggleTheme } = useTheme();
    const moderatorEmails = (process.env.NEXT_PUBLIC_COMMENT_MODERATOR_EMAILS || "")
        .split(/[|,\n]/).map((email) => email.trim().toLowerCase()).filter(Boolean);
    const canReviewComments = Boolean(user?.email && moderatorEmails.includes(user.email.toLowerCase()));
    const channelPath = user?.channelName ? user.channelId || user._id : undefined;
    const displayName = user?.channelName || user?.name || "YouuTube viewer";
    const initials = displayName.trim().charAt(0).toUpperCase() || "Y";

    if (loading) return <div aria-label="Restoring session" className="size-9 animate-pulse rounded-full bg-muted" />;

    return (
        <DropdownMenu>
            <DropdownMenuTrigger aria-label="Account menu" title="Account" className="rounded-full outline-none transition-transform hover:scale-[1.04] focus-visible:ring-2 focus-visible:ring-ring">
                {user
                    ? <Avatar className="size-9"><AvatarImage src={user.image || ""} alt={displayName} /><AvatarFallback>{initials}</AvatarFallback></Avatar>
                    : <span className="flex size-9 items-center justify-center rounded-full border border-border bg-muted/50"><UserRound className="size-4" /></span>}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={8} className="max-h-[calc(100dvh-5rem)] w-[min(22rem,calc(100vw-1rem))] overflow-y-auto rounded-2xl border border-border bg-popover p-2 text-popover-foreground shadow-2xl">
                {authError && <p role="alert" className="mx-2 my-1 rounded-lg bg-destructive/10 p-2 text-xs text-destructive">{authError}</p>}
                {user ? <>
                    <div className="flex items-start gap-3 px-3 py-3">
                        <Avatar className="size-11 shrink-0"><AvatarImage src={user.image || ""} alt="" /><AvatarFallback>{initials}</AvatarFallback></Avatar>
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-semibold">{displayName}</p>
                            <p className="mt-0.5 truncate text-xs text-muted-foreground">{user.email}</p>
                            {channelPath
                                ? <DropdownMenuItem render={<Link href={`/channel/${channelPath}`} />} className="-ml-1 mt-1 h-auto min-h-0 w-fit px-1 py-1 text-sm font-medium text-sky-600 focus:text-sky-700">View your channel</DropdownMenuItem>
                                : <DropdownMenuItem onClick={onCreateChannel} className="-ml-1 mt-1 h-auto min-h-0 w-fit px-1 py-1 text-sm font-medium text-sky-600 focus:text-sky-700">Create your channel</DropdownMenuItem>}
                        </div>
                    </div>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem render={channelPath ? <Link href={`/channel/${channelPath}`} /> : undefined} onClick={channelPath ? undefined : onCreateChannel}><Video />{channelPath ? "YouuTube Studio" : "Create a channel"}</DropdownMenuItem>
                    <DropdownMenuItem render={<Link href="/call/new" />}><UserRound />Start a video call</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem render={<Link href="/history" />}><History />History</DropdownMenuItem>
                    <DropdownMenuItem render={<Link href="/liked" />}><ThumbsUp />Liked videos</DropdownMenuItem>
                    <DropdownMenuItem render={<Link href="/watch-later" />}><Clock3 />Watch later</DropdownMenuItem>
                    <DropdownMenuItem render={<Link href="/downloads" />}><Download />Downloads</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem render={<Link href="/membership" />}><ShieldCheck />Purchases and memberships</DropdownMenuItem>
                    <DropdownMenuItem render={<Link href="/security" />}><Settings />Your data and account security</DropdownMenuItem>
                    {canReviewComments && <DropdownMenuItem render={<Link href="/admin/comments" />}><ShieldCheck />Comment review</DropdownMenuItem>}
                </> : <div className="px-3 py-3">
                    <p className="text-sm font-semibold">Welcome to YouuTube</p>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">Sign in to like, comment, and save videos.</p>
                    <Button className="mt-3 h-9 w-full rounded-full" onClick={handleSignin}>Continue with Google</Button>
                </div>}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={toggleTheme}>{theme === "dark" ? <Sun /> : <Moon />}{theme === "dark" ? "Appearance: Light theme" : "Appearance: Dark theme"}</DropdownMenuItem>
                {user && <><DropdownMenuSeparator /><DropdownMenuItem variant="destructive" onClick={logout}><LogOut />Sign out</DropdownMenuItem></>}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

export default function Header() {
    const { user, handleSignin } = useAuth();
    const router = useRouter();
    const [query, setQuery] = useState("");
    const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
    const [suggestionsOpen, setSuggestionsOpen] = useState(false);
    const [channelDialogOpen, setChannelDialogOpen] = useState(false);
    const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
    const channelPath = user?.channelName ? user.channelId || user._id : undefined;

    useEffect(() => {
        const signIn = () => { void handleSignin(); };
        const openChannel = () => setChannelDialogOpen(true);
        window.addEventListener("youtube:sign-in", signIn);
        window.addEventListener("youtube:open-channel", openChannel);
        return () => {
            window.removeEventListener("youtube:sign-in", signIn);
            window.removeEventListener("youtube:open-channel", openChannel);
        };
    }, [handleSignin]);

    useEffect(() => {
        const value = query.trim();
        if (value.length < 2) {
            queueMicrotask(() => setSuggestions([]));
            return;
        }
        let active = true;
        const timer = window.setTimeout(() => {
            API.get("/api/video/suggest", { params: { q: value } })
                .then((response) => { if (active) setSuggestions(Array.isArray(response.data.suggestions) ? response.data.suggestions : []); })
                .catch((error) => { console.error("Search suggestions could not be loaded:", error); if (active) setSuggestions([]); });
        }, 180);
        return () => { active = false; window.clearTimeout(timer); };
    }, [query]);

    function handleSearch(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!query.trim()) return;
        router.push(`/search?q=${encodeURIComponent(query.trim())}`);
        setMobileSearchOpen(false);
        setSuggestionsOpen(false);
    }

    function createOrUpload() {
        if (!user) { void handleSignin(); return; }
        if (channelPath) router.push(`/channel/${channelPath}`);
        else setChannelDialogOpen(true);
    }

    const closeSuggestionsOnBlur = (event: React.FocusEvent<HTMLFormElement>) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            window.setTimeout(() => setSuggestionsOpen(false), 100);
        }
    };

    return <>
        <header className="sticky top-0 z-50 flex h-16 items-center justify-between gap-2 border-b border-border bg-background/95 px-3 text-foreground backdrop-blur sm:gap-4 sm:px-5">
            <div className="flex min-w-0 shrink-0 items-center gap-2 sm:gap-4">
                <Button variant="ghost" size="icon" className="hidden rounded-full md:inline-flex" aria-label="Toggle navigation" onClick={() => window.dispatchEvent(new Event("youtube:toggle-sidebar"))}><Menu className="size-5" /></Button>
                <Link href="/" aria-label="YouuTube India home" className="flex items-center gap-1.5 font-sans text-lg font-extrabold tracking-[-0.055em] sm:text-xl">
                    <span className="flex h-[1.42rem] w-[2rem] shrink-0 items-center justify-center rounded-[0.52rem] bg-[#ff0033] text-white shadow-sm shadow-[#ff0033]/20"><svg viewBox="0 0 14 14" className="size-[0.9rem]" aria-hidden="true"><path fill="currentColor" d="M4.5 2.5v9l7-4.5z" /></svg></span>
                    <span className="hidden min-[380px]:inline">YouuTube</span>
                    <span className="-ml-1 hidden self-start pt-0.5 text-[9px] font-semibold tracking-normal text-muted-foreground min-[380px]:inline sm:text-[10px]">IN</span>
                </Link>
            </div>

            <form onSubmit={handleSearch} onBlur={closeSuggestionsOnBlur} className="relative mx-auto hidden max-w-[42rem] flex-1 items-center md:flex">
                <div className="flex h-10 w-full overflow-hidden rounded-full border border-input bg-muted/30 focus-within:border-ring focus-within:bg-background focus-within:ring-1 focus-within:ring-ring">
                    <Input value={query} onFocus={() => setSuggestionsOpen(true)} onKeyDown={(event) => { if (event.key === "Escape") setSuggestionsOpen(false); }} onChange={(event) => { setQuery(event.target.value); setSuggestionsOpen(true); }} placeholder="Search" aria-label="Search videos" role="combobox" aria-expanded={suggestionsOpen && suggestions.length > 0} aria-controls="desktop-video-suggestions" className="h-full flex-1 rounded-none border-0 bg-transparent px-5 shadow-none focus-visible:ring-0" />
                    <Button type="submit" variant="ghost" size="icon" aria-label="Search" className="h-full w-16 rounded-none border-l border-border bg-muted/50"><Search className="size-5" /></Button>
                </div>
                {suggestionsOpen && <SuggestionList id="desktop-video-suggestions" suggestions={suggestions} onChoose={() => setSuggestionsOpen(false)} />}
            </form>

            <div className="flex shrink-0 items-center gap-1 sm:gap-2">
                <Button type="button" variant="ghost" size="icon" aria-label="Search videos" title="Search videos" className="rounded-full md:hidden" onClick={() => setMobileSearchOpen((open) => !open)}><Search className="size-5" /></Button>
                <span role="img" aria-label="Voice search is not available" title="Voice search is not available" className="hidden size-10 items-center justify-center rounded-full bg-muted text-foreground md:flex"><Mic className="size-5" /></span>
                <Button type="button" variant="secondary" className="h-10 rounded-full px-3 font-semibold sm:px-4" aria-label="Create or upload a video" onClick={createOrUpload}><Plus className="size-5 sm:mr-1.5" /><span className="hidden sm:inline">Create</span></Button>
                <NotificationMenu />
                <AccountMenu onCreateChannel={() => setChannelDialogOpen(true)} />
            </div>
        </header>

        {mobileSearchOpen && <form onSubmit={handleSearch} onBlur={closeSuggestionsOnBlur} className="fixed inset-x-0 top-16 z-40 border-b border-border bg-background p-3 shadow-lg md:hidden">
            <div className="flex h-10 overflow-hidden rounded-full border border-input">
                <Input autoFocus value={query} onFocus={() => setSuggestionsOpen(true)} onKeyDown={(event) => { if (event.key === "Escape") setSuggestionsOpen(false); }} onChange={(event) => { setQuery(event.target.value); setSuggestionsOpen(true); }} placeholder="Search videos" aria-label="Search videos" role="combobox" aria-expanded={suggestionsOpen && suggestions.length > 0} aria-controls="mobile-video-suggestions" className="h-full flex-1 rounded-none border-0 bg-transparent px-4 shadow-none focus-visible:ring-0" />
                <Button type="submit" aria-label="Submit search" size="icon" className="h-full rounded-none"><Search className="size-4" /></Button>
            </div>
            {suggestionsOpen && <SuggestionList id="mobile-video-suggestions" suggestions={suggestions} onChoose={() => { setSuggestionsOpen(false); setMobileSearchOpen(false); }} />}
        </form>}
        {channelDialogOpen && <Channeldialogue isOpen={channelDialogOpen} onClose={() => setChannelDialogOpen(false)} mode="create" />}
    </>;
}
