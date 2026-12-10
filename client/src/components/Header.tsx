"use client";

import { useState } from "react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Bell, Menu, Mic, Search, User, VideoIcon, X } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "./ui/dropdown-menu";
import Channeldialogue from "./Channeldialogue";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";

function Header() {
    const { user, logout, handleSignin } = useAuth()

    const router = useRouter();

    const [searchQuery, setSearchQuery] = useState("");
    const [isDialogueOpen, setIsDialogueOpen] = useState(false);

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        if (searchQuery.trim()) {
            router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
        }
    }

    return (
        <header className="sticky top-0 z-50 flex h-16 w-full items-center justify-between gap-4 border-b border-zinc-200 bg-white px-4 text-zinc-900">
            <div className="flex shrink-0 items-center gap-3">
                <Button
                    variant="ghost"
                    size="icon"
                    className="h-10 w-10 cursor-pointer rounded-full hover:bg-zinc-100"
                >
                    <Menu className="h-5 w-5" />
                </Button>
                <Link
                    href="/"
                    className="absolute left-1/2 flex -translate-x-1/2 items-center gap-1 text-xl font-bold tracking-tight md:static md:translate-x-0"
                >
                    <svg viewBox="0 0 28 20" className="h-6 w-8 shrink-0" xmlns="http://www.w3.org/2000/svg">
                        <path fill="#FF0033" d="M27.4 3.1a3.5 3.5 0 0 0-2.5-2.5C22.7 0 14 0 14 0S5.3 0 3.1.6A3.5 3.5 0 0 0 .6 3.1C0 5.3 0 10 0 10s0 4.7.6 6.9a3.5 3.5 0 0 0 2.5 2.5C5.3 20 14 20 14 20s8.7 0 10.9-.6a3.5 3.5 0 0 0 2.5-2.5C28 14.7 28 10 28 10s0-4.7-.6-6.9Z" />
                        <path fill="white" d="M11.2 14.3V5.7L18.6 10l-7.4 4.3Z" />
                    </svg>
                    <span>YouTube</span>
                    <span className="self-start text-[10px] font-normal text-zinc-500">IN</span>
                </Link>
            </div>

            <form onSubmit={handleSearch} className="hidden max-w-2xl flex-1 items-center gap-4 md:flex">
                <div className="flex h-10 flex-1 items-center overflow-hidden rounded-full border border-zinc-300 bg-white transition-all focus-within:border-blue-500 focus-within:shadow-[0_0_0_1px_rgba(59,130,246,0.15)]">
                    <Input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search"
                        className="h-full flex-1 rounded-none border-0 bg-transparent px-5 text-base shadow-none focus-visible:ring-0 focus-visible:ring-offset-0"
                    />
                    {searchQuery && (
                        <X size={18} className="cursor-pointer" onClick={() => setSearchQuery("")} />
                    )}
                    <Button
                        type="submit"
                        variant="ghost"
                        size="icon"
                        className="h-full w-16 shrink-0 cursor-pointer rounded-none border-l border-zinc-200 bg-zinc-50 hover:bg-zinc-100"
                    >
                        <Search className="h-5 w-5 text-zinc-700" />
                    </Button>
                </div>
                <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    className="h-10 w-10 shrink-0 cursor-pointer rounded-full bg-zinc-100 hover:bg-zinc-200"
                >
                    <Mic className="h-5 w-5" />
                </Button>
            </form>

            {user ? (
                <div className="hidden md:flex shrink-0 items-center gap-1 sm:gap-2">
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-10 w-10 cursor-pointer rounded-full hover:bg-zinc-100"
                    >
                        <VideoIcon className="h-5 w-5" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-10 w-10 cursor-pointer rounded-full hover:bg-zinc-100"
                    >
                        <Bell className="h-5 w-5" />
                    </Button>
                    <DropdownMenu>
                        <DropdownMenuTrigger>
                            <Avatar className="h-8 w-8">
                                <AvatarImage src={user.image} alt={user.name} />
                                <AvatarFallback className="bg-zinc-200 text-sm font-semibold text-zinc-700">
                                    {user?.name.charAt(0).toUpperCase()}
                                </AvatarFallback>
                            </Avatar>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52 rounded-xl border border-zinc-200 bg-white p-2 shadow-lg">
                            <DropdownMenuItem className="cursor-pointer rounded-lg px-3 py-2.5">
                                {user?.channelName ? (
                                    <DropdownMenuItem>
                                        <Link href={`/channel/${user.id}`} className="w-full">
                                            Your Channel
                                        </Link>
                                    </DropdownMenuItem>
                                ) : (
                                    <div className="px-2 py-1.5">
                                        <Button
                                            className="w-full cursor-pointer"
                                            variant="secondary"
                                            size="sm"
                                            onClick={() => setIsDialogueOpen(true)}>
                                            Create a Channel
                                        </Button>
                                    </div>
                                )}
                            </DropdownMenuItem>
                            <DropdownMenuItem className="cursor-pointer rounded-lg px-3 py-2.5">
                                <Link href="/history" className="w-full">
                                    History
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem className="cursor-pointer rounded-lg px-3 py-2.5">
                                <Link href="/liked" className="w-full">
                                    Liked Videos
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem className="cursor-pointer rounded-lg px-3 py-2.5">
                                <Link href="/watch-later" className="w-full">
                                    Watch Later
                                </Link>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator className="my-2 bg-zinc-200" />
                            <DropdownMenuItem onClick={logout} className="cursor-pointer rounded-lg px-3 py-2.5 text-red-600 focus:bg-red-50 focus:text-red-600">
                                Sign Out
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            ) : (
                <Button onClick={handleSignin} variant="outline" className="cursor-pointer rounded-full border-zinc-300 px-4 hover:bg-zinc-100">
                    <User className="h-4 w-4" />
                    Sign In
                </Button>
            )} {" "}
            <Channeldialogue
                isOpen={isDialogueOpen}
                onClose={() => setIsDialogueOpen(false)}
                mode="create"
            />
        </header>
    );
}

export default Header;