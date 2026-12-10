"use client"

import Image from "next/image";
import { useRouter } from "next/navigation";
import {
    Camera,
    CheckCircle2,
    MoreVertical,
    Pencil,
} from "lucide-react";

import { Button } from "@/components/ui/button";

interface Channel {
    id?: string;
    _id?: string;
    name?: string;
    channelname?: string;
    channelhandle?: string;
    image?: string;
    channelbanner?: string;
    banner?: string;
    subscribers?: number | string;
    description?: string;
    verified?: boolean;
}

interface User {
    id?: string;
    _id?: string;
}

interface ChannelHeaderProps {
    channel: Channel;
    user?: User | null;
}

function ChannelHeader({ channel, user }: ChannelHeaderProps) {
    const router = useRouter();

    const channelId = String(channel?._id || channel?.id || "");
    const userId = String(user?._id || "");

    const isOwner = Boolean(channelId && userId && channelId === userId);

    const channelName = channel?.channelname || channel?.name || "Unnamed Channel";

    const channelHandle = channel?.channelhandle || channelName.replace(/\s+/g, "").toLowerCase();

    const subscriberCount = Math.max(0, Number(channel?.subscribers) || 0);

    const formatSubscribers = (count: number) => {
        if (count >= 1_000_000) {
            return `${(count / 1_000_000).toFixed(1)}M`;
        }

        if (count >= 1_000) {
            return `${(count / 1_000).toFixed(1)}K`;
        }

        return count.toLocaleString();
    };

    const editChannel = () => {
        router.push("/channel/edit");
    };

    return (
        <section className="w-full">
            {/* Channel Banner */}
            <div className="relative h-36 w-full overflow-hidden bg-muted sm:h-48 md:h-56 lg:h-64">
                {channel?.channelbanner || channel?.banner ? (
                    <Image
                        src={channel.channelbanner || channel.banner!}
                        alt={`${channelName} banner`}
                        fill
                        priority
                        sizes="100vw"
                        className="object-cover"
                    />
                ) : (
                    <div className="absolute inset-0 bg-linear-to-br from-primary/20 via-muted to-primary/5" />
                )}

                {isOwner && (
                    <Button
                        type="button"
                        size="icon"
                        variant="secondary"
                        onClick={editChannel}
                        aria-label="Edit channel banner"
                        className="absolute bottom-4 right-4 size-9 cursor-pointer rounded-full shadow-md"
                    >
                        <Camera className="size-4" />
                    </Button>
                )}
            </div>

            {/* Channel Information */}
            <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-8 lg:flex-row lg:items-center lg:justify-between lg:px-8">
                <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">

                    {/* Channel Avatar */}
                    <div className="relative size-24 shrink-0 sm:size-32">
                        <div className="relative size-full overflow-hidden rounded-full border-4 border-background bg-muted">
                            {channel?.image ? (
                                <Image
                                    src={channel.image}
                                    alt={`${channelName} profile picture`}
                                    fill
                                    sizes="128px"
                                    className="object-cover"
                                />
                            ) : (
                                <div className="flex size-full items-center justify-center text-3xl font-bold text-muted-foreground">
                                    {channelName.charAt(0).toUpperCase()}
                                </div>
                            )}
                        </div>

                        {isOwner && (
                            <button
                                type="button"
                                onClick={editChannel}
                                aria-label="Edit channel picture"
                                className="absolute bottom-1 right-1 flex size-8 cursor-pointer items-center justify-center rounded-full border-2 border-background bg-secondary text-foreground shadow-sm transition-colors hover:bg-muted"
                            >
                                <Camera className="size-4" />
                            </button>
                        )}
                    </div>

                    {/* Channel Details */}
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                                {channelName}
                            </h1>

                            {channel?.verified && (
                                <CheckCircle2
                                    className="size-5 text-primary"
                                    aria-label="Verified channel"
                                />
                            )}
                        </div>

                        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                            <span>@{channelHandle.replace(/^@/, "")}</span>
                            <span aria-hidden="true">•</span>
                            <span>
                                {formatSubscribers(subscriberCount)} subscribers
                            </span>
                        </div>

                        {channel?.description && (
                            <p className="mt-3 line-clamp-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                                {channel.description}
                            </p>
                        )}
                    </div>
                </div>

                {/* Channel Actions */}
                <div className="flex shrink-0 items-center gap-2">
                    {isOwner ? (
                        <Button
                            type="button"
                            variant="outline"
                            onClick={editChannel}
                            className="cursor-pointer gap-2 rounded-full px-5"
                        >
                            <Pencil className="size-4" />
                            Customize channel
                        </Button>
                    ) : (
                        <Button
                            type="button"
                            className="cursor-pointer rounded-full px-6"
                        >
                            Subscribe
                        </Button>
                    )}

                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="More channel options"
                        className="cursor-pointer rounded-full"
                    >
                        <MoreVertical className="size-5" />
                    </Button>
                </div>
            </div>
        </section>
    );
}

export default ChannelHeader;