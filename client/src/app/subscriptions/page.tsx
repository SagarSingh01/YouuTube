"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { API, useAuth } from "@/lib/AuthContext";
import Videocard from "@/components/Videocard";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { PlaySquare, Sparkles } from "lucide-react";

interface Channel {
  _id: string;
  name: string;
  handle?: string;
  image?: string;
  subscribers?: number;
  isDemo?: boolean;
}

interface Video {
  _id: string;
  videoTitle: string;
  fileName?: string;
  fileType?: string;
  filePath: string;
  fileSize?: number | string;
  videoChannel: string;
  views: number;
  like: number;
  createdAt: string;
  description?: string;
  category?: string;
  thumbnailPath?: string;
  minimumPlan?: string;
  isDemo?: boolean;
  isOwner?: boolean;
  sourceUrl?: string;
  licenseLabel?: string;
  licenseUrl?: string;
  attribution?: string;
  channel?: { _id?: string; name?: string; image?: string };
}

export default function SubscriptionsPage() {
  const { user, loading: authLoading } = useAuth();
  const [videos, setVideos] = useState<Video[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [sampleVideos, setSampleVideos] = useState<Video[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      setLoading(true);
      setError("");
    });

    const requests: Promise<unknown>[] = [API.get("/api/video/get")];
    if (user?._id) requests.push(API.get("/api/channel/subscriptions/me"));

    Promise.all(requests)
      .then((responses) => {
        const videoResponse = responses[0] as { data?: { videos?: Video[] } };
        const allVideos = Array.isArray(videoResponse.data?.videos) ? videoResponse.data.videos : [];
        const subscriptionsResponse = responses[1] as { data?: { channels?: Channel[] } } | undefined;
        const followedChannels = Array.isArray(subscriptionsResponse?.data?.channels) ? subscriptionsResponse.data.channels : [];
        const followedIds = new Set(followedChannels.map((channel) => String(channel._id)));
        const followedVideos = allVideos.filter((video) => video.channel?._id && followedIds.has(String(video.channel._id)));
        if (active) {
          setSampleVideos(allVideos.filter((video) => video.isDemo));
          setChannels(followedChannels);
          setVideos(followedVideos);
        }
      })
      .catch((requestError) => {
        console.error("Subscriptions could not be loaded:", requestError);
        if (active) setError("We couldn’t load the latest videos. Check your connection and retry.");
      })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [authLoading, user?._id]);

  const suggestedChannels = useMemo(() => {
    const followedIds = new Set(channels.map((channel) => channel._id));
    const suggestions = new Map<string, Channel>();
    for (const video of sampleVideos) {
      const channel = video.channel;
      if (channel?._id && !followedIds.has(channel._id)) {
        suggestions.set(channel._id, { _id: channel._id, name: channel.name || video.videoChannel, image: channel.image, isDemo: video.isDemo });
      }
    }
    return [...suggestions.values()];
  }, [channels, sampleVideos]);

  const grid = (items: Video[]) => <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">{items.map((video) => <Videocard key={video._id} video={video} />)}</div>;

  return <main className="min-h-[calc(100dvh-4rem)] bg-background px-4 py-6 text-foreground md:ml-56 md:px-6">
    <div className="mx-auto max-w-7xl">
      <header className="mb-7 flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary"><PlaySquare className="size-5"/></span>
        <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Your creator feed</p><h1 className="text-xl font-bold tracking-tight sm:text-2xl">Subscriptions</h1><p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">New uploads from the channels you follow.</p></div>
      </header>

      {!authLoading && !user && <div className="mb-7 flex flex-col gap-4 rounded-3xl border border-border bg-gradient-to-br from-primary/10 via-card to-card p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7">
        <div><p className="font-semibold">Make this feed yours</p><p className="mt-1 max-w-xl text-sm text-muted-foreground">Sign in to follow creators. You can preview the open sample library below while you explore.</p></div>
        <Button className="shrink-0 rounded-full" onClick={() => window.dispatchEvent(new Event("youtube:sign-in"))}>Sign in to follow</Button>
      </div>}

      {channels.length > 0 && <section className="mb-8" aria-label="Your followed channels">
        <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold sm:text-base">Channels you follow</h2><span className="text-xs text-muted-foreground">{channels.length}</span></div>
        <div className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]">
          {channels.map((channel) => <Link key={channel._id} href={`/channel/${channel._id}`} className="flex min-w-24 flex-col items-center gap-2 rounded-2xl border border-transparent px-3 py-3 text-center transition-colors hover:border-border hover:bg-muted/60">
            <Avatar className="size-12"><AvatarImage src={channel.image || ""} alt=""/><AvatarFallback className="bg-primary/10 font-semibold text-primary">{channel.name?.[0]?.toUpperCase() || "Y"}</AvatarFallback></Avatar>
            <span className="max-w-32 truncate text-xs font-medium">{channel.name}</span>
          </Link>)}
        </div>
      </section>}

      {loading || authLoading ? <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{[0,1,2].map((item) => <div key={item} className="animate-pulse"><div className="aspect-video rounded-2xl bg-muted"/><div className="mt-4 h-4 w-3/4 rounded bg-muted"/><div className="mt-2 h-3 w-1/3 rounded bg-muted"/></div>)}</div>
        : error && sampleVideos.length === 0 ? <div role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/5 p-5 text-sm text-destructive">{error}</div>
        : videos.length > 0 ? <section><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold">Latest uploads</h2><span className="text-xs text-muted-foreground">{videos.length} videos</span></div>{grid(videos)}</section>
        : <section className="mb-8 rounded-3xl border border-dashed border-border bg-card/70 px-5 py-10 text-center sm:px-8">
          <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Sparkles className="size-5"/></span>
          <h2 className="mt-4 text-lg font-semibold">{user ? channels.length ? "Your creators are warming up" : "Start with a creator you like" : "A few open samples to get you started"}</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted-foreground">{user ? channels.length ? "There are no new uploads from your channels yet. Explore a sample and subscribe to more creators." : "These sample channels keep the feed lively on a new account. Open a video and subscribe to get its uploads here." : "Browse a small, attributed collection while you decide who to follow."}</p>
          <Link href="/explore" className="mt-4 inline-flex text-sm font-semibold text-primary hover:underline">Explore all videos</Link>
        </section>}

      {!loading && suggestedChannels.length > 0 && <section className="mb-7 rounded-3xl border border-border bg-card/50 p-4 sm:p-6">
        <div className="mb-4"><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Find your next favorite</p><h2 className="mt-1 text-lg font-semibold">Sample creators</h2><p className="mt-1 text-xs text-muted-foreground">Open a channel to subscribe. These clearly labeled demos are here to preview the experience.</p></div>
        <div className="flex flex-wrap gap-3">{suggestedChannels.map((channel) => <Link key={channel._id} href={`/channel/${channel._id}`} className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-background px-3 py-2.5 transition hover:border-primary/30 hover:bg-muted/60">
          <Avatar className="size-9"><AvatarImage src={channel.image || ""} alt=""/><AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">{channel.name?.[0]?.toUpperCase() || "Y"}</AvatarFallback></Avatar>
          <span className="max-w-48 truncate text-sm font-medium">{channel.name}</span><span className="rounded-full bg-muted px-2 py-1 text-[10px] text-muted-foreground">Sample</span>
        </Link>)}</div>
      </section>}

      {!loading && sampleVideos.length > 0 && <section><div className="mb-4 flex items-end justify-between gap-3"><div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Curated open media</p><h2 className="mt-1 text-lg font-semibold">Demo picks</h2></div><span className="text-xs text-muted-foreground">Attribution shown in video details</span></div>{grid(sampleVideos)}</section>}
    </div>
  </main>;
}
