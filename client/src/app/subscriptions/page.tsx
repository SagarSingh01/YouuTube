"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { API, useAuth } from "@/lib/AuthContext";
import Videocard from "@/components/Videocard";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { PlaySquare } from "lucide-react";
import { CenteredLoading } from "@/components/CenteredStatus";

interface Channel {
  _id: string;
  name: string;
  handle?: string;
  image?: string;
  subscribers?: number;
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
  isOwner?: boolean;
  channel?: { _id?: string; name?: string; image?: string };
}

export default function SubscriptionsPage() {
  const { user, loading: authLoading } = useAuth();
  const [videos, setVideos] = useState<Video[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setLoading(true);
        setError("");
      }
    });

    if (!user?._id) {
      queueMicrotask(() => {
        if (active) {
          setVideos([]);
          setChannels([]);
          setLoading(false);
        }
      });
      return () => { active = false; };
    }

    Promise.all([API.get("/api/video/get"), API.get("/api/channel/subscriptions/me")])
      .then(([videoResponse, subscriptionsResponse]) => {
        if (!active) return;
        const allVideos = Array.isArray(videoResponse.data.videos) ? videoResponse.data.videos as Video[] : [];
        const followedChannels = Array.isArray(subscriptionsResponse.data.channels) ? subscriptionsResponse.data.channels as Channel[] : [];
        const followedIds = new Set(followedChannels.map((channel) => String(channel._id)));
        setChannels(followedChannels);
        setVideos(allVideos.filter((video) => video.channel?._id && followedIds.has(String(video.channel._id))));
      })
      .catch((requestError) => {
        console.error("Subscriptions could not be loaded:", requestError);
        if (active) setError("We couldn’t load your subscriptions. Check your connection and try again.");
      })
      .finally(() => { if (active) setLoading(false); });

    return () => { active = false; };
  }, [authLoading, user?._id]);

  const grid = (items: Video[]) => <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">{items.map((video) => <Videocard key={video._id} video={video} />)}</div>;

  if (authLoading || loading) return <main className="min-h-screen bg-background md:ml-56"><CenteredLoading message="Loading your subscriptions…" /></main>;

  return <main className="min-h-[calc(100dvh-4rem)] bg-background px-4 py-6 text-foreground md:ml-56 md:px-6">
    <div className="mx-auto max-w-7xl">
      <header className="mb-7 flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary"><PlaySquare className="size-5" /></span>
        <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Your creator feed</p><h1 className="text-xl font-bold tracking-tight sm:text-2xl">Subscriptions</h1><p className="mt-0.5 text-xs text-muted-foreground sm:text-sm">New uploads from the channels you follow.</p></div>
      </header>

      {!user ? <section className="rounded-3xl border border-border bg-card px-5 py-12 text-center">
        <h2 className="text-lg font-semibold">Sign in to build your subscriptions</h2>
        <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">Follow channels and their new videos will appear here.</p>
        <Button className="mt-5 rounded-full" onClick={() => window.dispatchEvent(new Event("youtube:sign-in"))}>Sign in</Button>
      </section> : error ? <div role="alert" className="rounded-2xl border border-destructive/20 bg-destructive/5 p-5 text-sm text-destructive">{error}</div> : <>
        {channels.length > 0 && <section className="mb-8" aria-label="Your followed channels">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold sm:text-base">Channels you follow</h2><span className="text-xs text-muted-foreground">{channels.length}</span></div>
          <div className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]">
            {channels.map((channel) => <Link key={channel._id} href={`/channel/${channel._id}`} className="flex min-w-24 flex-col items-center gap-2 rounded-2xl border border-transparent px-3 py-3 text-center transition-colors hover:border-border hover:bg-muted/60">
              <Avatar className="size-12"><AvatarImage src={channel.image || ""} alt="" /><AvatarFallback className="bg-primary/10 font-semibold text-primary">{channel.name?.[0]?.toUpperCase() || "C"}</AvatarFallback></Avatar>
              <span className="max-w-32 truncate text-xs font-medium">{channel.name}</span>
            </Link>)}
          </div>
        </section>}

        {videos.length > 0 ? <section><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold">Latest uploads</h2><span className="text-xs text-muted-foreground">{videos.length} videos</span></div>{grid(videos)}</section> : <section className="mb-8 rounded-3xl border border-dashed border-border bg-card/70 px-5 py-12 text-center sm:px-8">
          <h2 className="text-lg font-semibold">{channels.length ? "No new uploads yet" : "You haven’t followed a channel yet"}</h2>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-muted-foreground">{channels.length ? "New videos from your channels will show up here." : "Browse videos and subscribe to creators to keep up with their latest uploads."}</p>
          <Link href="/explore" className="mt-4 inline-flex text-sm font-semibold text-primary hover:underline">Explore videos</Link>
        </section>}
      </>}
    </div>
  </main>;
}
