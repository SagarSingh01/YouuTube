"use client"

import Link from "next/link";
import { Button } from "./ui/button";
import { Clock, Compass, History, Home, PlaySquare, ThumbsUp, User } from "lucide-react";
import { DropdownMenu, DropdownMenuItem, DropdownMenuSeparator } from "./ui/dropdown-menu";
import { useState } from "react";
import Channeldialogue from "./Channeldialogue";
import { useAuth } from "@/lib/AuthContext";

function Sidebar() {
    const { user, handleSignin } = useAuth();

    const [isDialogueOpen, setIsDialogueOpen] = useState(false);

    return (
        <aside className="fixed left-0 top-16 z-40 hidden h-[calc(100vh-4rem)] w-50 overflow-y-auto border-r border-zinc-200 bg-white px-3 py-4 text-zinc-900 md:block">
            <nav className="flex flex-col gap-1">
                <Link href="/">
                    <Button variant="ghost" className="h-11 w-full cursor-pointer justify-start gap-6 rounded-xl px-4 text-sm font-medium hover:bg-zinc-100">
                        <Home className="h-5 w-5" />
                        Home
                    </Button>
                </Link>
                <Link href="/explore">
                    <Button variant="ghost" className="h-11 w-full cursor-pointer justify-start gap-6 rounded-xl px-4 text-sm font-medium hover:bg-zinc-100">
                        <Compass className="h-5 w-5" />
                        Explore
                    </Button>
                </Link>
                <Link href="/subscriptions">
                    <Button variant="ghost" className="h-11 w-full cursor-pointer justify-start gap-6 rounded-xl px-4 text-sm font-medium hover:bg-zinc-100">
                        <PlaySquare className="h-5 w-5" />
                        Subscriptions
                    </Button>
                </Link>

                <DropdownMenuSeparator className="my-3 bg-zinc-200" />

                {user ? (
                    <div className="flex flex-col gap-1">
                        <p className="px-4 py-2 text-base font-semibold">
                            You <span className="ml-1">›</span>
                        </p>
                        <Link href="/history">
                            <Button variant="ghost" className="h-11 w-full cursor-pointer justify-start gap-6 rounded-xl px-4 text-sm font-medium hover:bg-zinc-100">
                                <History className="h-5 w-5" />
                                History
                            </Button>
                        </Link>
                        <Link href="/liked">
                            <Button variant="ghost" className="h-11 w-full cursor-pointer justify-start gap-6 rounded-xl px-4 text-sm font-medium hover:bg-zinc-100">
                                <ThumbsUp className="h-5 w-5" />
                                Liked Videos
                            </Button>
                        </Link>
                        <Link href="/watch-later">
                            <Button variant="ghost" className="h-11 w-full cursor-pointer justify-start gap-6 rounded-xl px-4 text-sm font-medium hover:bg-zinc-100">
                                <Clock className="h-5 w-5" />
                                Watch Later
                            </Button>
                        </Link>
                        {user?.channelName ? (
                            <DropdownMenu>
                                <DropdownMenuItem>
                                    <Link href={`/channel/${user.id}`} className="w-full">
                                        Your Channel
                                    </Link>
                                </DropdownMenuItem>
                            </DropdownMenu>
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
                    </div>
                ) : (
                    <div className="px-4 py-3">
                        <p className="mb-3 text-sm leading-6">
                            Sign in to like videos, comment, and subscribe.
                        </p>
                        <Button onClick={handleSignin} variant="outline" className="cursor-pointer rounded-full border-blue-600 text-blue-600 hover:bg-blue-50">
                            <User className="h-4 w-4" />
                            Sign In
                        </Button>
                    </div>
                )}
            </nav>
            <Channeldialogue
                isOpen={isDialogueOpen}
                onClose={() => setIsDialogueOpen(false)}
                mode="create"
            />
        </aside>
    );
}

export default Sidebar;