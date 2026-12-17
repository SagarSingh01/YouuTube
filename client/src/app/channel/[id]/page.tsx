"use client";

import { Suspense, use, useEffect, useState } from "react";
import { useAuth } from "@/lib/AuthContext";
import { API } from "@/lib/AuthContext";
import ChannelHeader from "@/components/ChannelHeader";
import Channeltabs from "@/components/Channeltabs";
import ChannelVideos from "@/components/ChannelVideos";

interface Channel {
  _id: string;
  name: string;
  handle?: string;
  image?: string;
  banner?: string;
  description?: string;
  subscribers?: number;
  isOwner?: boolean;
}

function ChannelPageContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { user } = useAuth();
  const [channel, setChannel] = useState<Channel | null>(null);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [activeTab, setActiveTab] = useState("videos");

  useEffect(() => {
    let active = true;
    API.get(`/api/channel/${id}`)
      .then((response) => { if (active) { setChannel(response.data.channel); setLoadedId(id); setNotFound(false); } })
      .catch((error) => {
        console.error("Channel could not be loaded:", error);
        if (active) { setNotFound(true); setLoadedId(id); }
      });
    return () => { active = false; };
  }, [id]);

  if (loadedId !== id) return <main className="min-h-[calc(100dvh-4rem)] bg-background md:ml-56"><div className="mx-auto max-w-7xl space-y-6 p-5"><div className="h-40 animate-pulse rounded-3xl bg-muted sm:h-56"/><div className="h-20 w-2/3 animate-pulse rounded-2xl bg-muted"/><div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">{[1,2,3].map((item)=><div key={item} className="aspect-video animate-pulse rounded-2xl bg-muted"/>)}</div></div></main>;

  if (!channel || notFound) return <main className="flex min-h-[calc(100dvh-4rem)] items-center justify-center bg-background px-5 md:ml-56"><div className="max-w-md text-center"><div className="mx-auto mb-5 flex size-16 items-center justify-center rounded-2xl bg-muted text-2xl">📺</div><h1 className="text-2xl font-bold">This channel isn’t available</h1><p className="mt-2 text-sm text-muted-foreground">The channel may have been removed or the address may be incorrect.</p></div></main>;

  const viewChannel = {
    ...channel,
    _id: channel._id,
    name: channel.name,
    channelhandle: channel.handle,
    image: channel.image,
    description: channel.description || "",
  };

  return <main className="min-h-[calc(100dvh-4rem)] bg-background text-foreground md:ml-56">
    <div className="mx-auto max-w-7xl">
      <ChannelHeader key={channel._id} channel={viewChannel} user={user} />
      <div className="px-4 pb-12 sm:px-6">
        <Channeltabs activeTab={activeTab} onTabChange={setActiveTab} />
        {activeTab === "about" ? <section className="mx-auto max-w-3xl space-y-5 py-8">
          <div><h2 className="text-xl font-semibold">About this channel</h2><p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-muted-foreground">{channel.description || "This creator has not added a channel description yet."}</p></div>
          <div className="grid gap-4 rounded-2xl border border-border bg-card p-5 text-sm sm:grid-cols-2"><div><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Channel handle</p><p className="mt-1 font-medium">@{(channel.handle || channel.name.replace(/\s+/g, "")).replace(/^@/, "")}</p></div><div><p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Subscribers</p><p className="mt-1 font-medium">{Number(channel.subscribers || 0).toLocaleString()}</p></div></div>
        </section> : <ChannelVideos channelId={channel._id} isCreator={Boolean(user?._id && channel.isOwner)} />}
      </div>
    </div>
  </main>;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<main className="min-h-[calc(100dvh-4rem)] bg-background md:ml-56"><div className="mx-auto max-w-7xl space-y-6 p-5"><div className="h-40 animate-pulse rounded-3xl bg-muted sm:h-56"/><div className="h-20 w-2/3 animate-pulse rounded-2xl bg-muted"/></div></main>}><ChannelPageContent params={params}/></Suspense>;
}
