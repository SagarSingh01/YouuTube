"use client"

import Image from "next/image";
import {
    Camera,
    CheckCircle2,
    MoreVertical,
    Pencil,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { useState } from "react";
import Channeldialogue from "@/components/Channeldialogue";
import { API, useAuth } from "@/lib/AuthContext";
import { useEffect } from "react";
import { toast } from "sonner";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { channelAvatarColor } from "@/lib/channelStyle";
import ExpandableText from "@/components/ExpandableText";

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
    handle?: string;
    owner?: string | { _id: string };
    isOwner?: boolean;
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
    const { user: signedInUser } = useAuth();
    const channelId = String(channel?._id || channel?.id || "");
    const userId = String(user?._id || "");
    const ownerId = typeof channel?.owner === "string" ? channel.owner : channel?.owner?._id;

    const isOwner = Boolean(channel?.isOwner || (userId && (channelId === userId || ownerId === userId)));
    const [editOpen, setEditOpen] = useState(false);
    const [isSubscribed, setIsSubscribed] = useState(false);
    const [subscriptionLoading, setSubscriptionLoading] = useState(false);
    const [subscriberCount, setSubscriberCount] = useState(Math.max(0, Number(channel?.subscribers) || 0));

    const channelName = channel?.channelname || channel?.name || "Unnamed Channel";

    const channelHandle = channel?.channelhandle || channel?.handle || channelName.replace(/\s+/g, "").toLowerCase();

    useEffect(() => {
        let active = true;
        if (!channelId) return;
        API.get(`/api/channel/${channelId}`)
            .then((response) => {
                if (active) setSubscriberCount(Math.max(0, Number(response.data.channel?.subscribers) || 0));
            })
            .catch((error) => console.error("Channel stats could not be loaded:", error));
        if (!signedInUser?._id) return () => { active = false; };
        API.get("/api/channel/subscriptions/me")
            .then((response) => {
                const subscribed = (response.data.channels || []).some((item: { _id: string }) => String(item._id) === channelId);
                if (active) setIsSubscribed(subscribed);
            })
            .catch((error) => console.error("Subscription status could not be loaded:", error));
        return () => { active = false; };
    }, [channelId, signedInUser?._id]);

    const formatSubscribers = (count: number) => {
        if (count >= 1_000_000) {
            return `${(count / 1_000_000).toFixed(1)}M`;
        }

        if (count >= 1_000) {
            return `${(count / 1_000).toFixed(1)}K`;
        }

        return count.toLocaleString();
    };

    async function handleSubscribe() {
        if (!signedInUser?._id) {
            window.dispatchEvent(new Event("youtube:sign-in"));
            return;
        }
        if (subscriptionLoading) return;
        try {
            setSubscriptionLoading(true);
            const response = await API.post(`/api/channel/${channelId}/subscribe`);
            setIsSubscribed(response.data.subscribed);
            if (typeof response.data.subscribers === "number") setSubscriberCount(response.data.subscribers);
            toast.success(response.data.subscribed ? `Subscribed to ${channelName}.` : `Unsubscribed from ${channelName}.`);
        } catch (error) {
            console.error("Subscription could not be updated:", error);
            toast.error("Could not update your subscription. Try again.");
        } finally {
            setSubscriptionLoading(false);
        }
    }

    const editChannel = () => setEditOpen(true);

    return (
        <>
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
                                <div className={`flex size-full items-center justify-center text-3xl font-bold ${channelAvatarColor(channelName)}`}>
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
                            <ExpandableText text={channel.description} className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground" collapsedClassName="line-clamp-2" threshold={130} />
                        )}
                    </div>
                </div>

                {/* Channel Actions */}
                <div className="flex w-full shrink-0 items-center gap-2 sm:w-auto">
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
                            variant={isSubscribed ? "secondary" : "default"}
                            onClick={handleSubscribe}
                            disabled={subscriptionLoading}
                            className="h-10 flex-1 cursor-pointer rounded-full px-6 sm:flex-none"
                        >
                            {subscriptionLoading ? "Updating..." : isSubscribed ? "Subscribed" : "Subscribe"}
                        </Button>
                    )}

                    <DropdownMenu>
                        <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" aria-label="More channel options" className="cursor-pointer rounded-full" />}><MoreVertical className="size-5" /></DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-52 rounded-xl">
                            <DropdownMenuItem onClick={async () => { try { await navigator.clipboard.writeText(`${window.location.origin}/channel/${channelId}`); toast.success("Channel link copied."); } catch { toast.error("Could not copy the channel link."); } }}>Copy channel link</DropdownMenuItem>
                            {!isOwner && <DropdownMenuItem onClick={handleSubscribe} disabled={subscriptionLoading}>{isSubscribed ? "Unsubscribe" : "Subscribe"}</DropdownMenuItem>}
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>
        </section>
        {editOpen && <Channeldialogue isOpen={editOpen} onClose={() => setEditOpen(false)} mode="edit" channelData={{ name: channelName, description: channel.description || "" }} />}
        </>
    );
}

export default ChannelHeader;
