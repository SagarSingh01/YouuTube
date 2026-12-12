"use client";
import { watchUrl } from "@/lib/urls";

import { useEffect, useState } from "react";
import Link from "next/link";
import { API } from "@/lib/AuthContext";
import { Play, Volume2 } from "lucide-react";

interface ShortVideo { _id: string; videoTitle: string; videoChannel: string; filePath: string; views: number; }

export default function ShortsPage() {
  const [videos, setVideos] = useState<ShortVideo[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    API.get("/api/video/get").then((response) => { if (active) setVideos(response.data.videos || []); })
      .catch((error) => console.error("Shorts feed could not be loaded:", error))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const backendUrl = (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:1000").replace(/\/$/, "");

  return <main className="min-h-[calc(100dvh-4rem)] bg-background px-4 py-6 md:ml-56 md:px-8"><div className="mx-auto max-w-5xl"><header className="mb-5 flex items-center justify-between"><div><h1 className="text-2xl font-bold">Shorts</h1><p className="mt-1 text-sm text-muted-foreground">Quick videos from the community.</p></div><span className="flex size-10 items-center justify-center rounded-full bg-muted"><Volume2 className="size-5"/></span></header>
    {loading ? <div className="mx-auto aspect-[9/16] max-h-[72dvh] animate-pulse rounded-3xl bg-muted"/> : videos.length ? <div className="flex snap-y snap-mandatory flex-col items-center gap-5">{videos.map((video)=>{const src=video.filePath.startsWith("http")?video.filePath:`${backendUrl}${video.filePath}`;return <article key={video._id} className="relative h-[min(72dvh,720px)] w-full max-w-[405px] snap-start overflow-hidden rounded-3xl bg-black shadow-xl"><video src={src} controls playsInline className="size-full object-contain"/><div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-5 pt-20 text-white"><Link href={watchUrl(video._id)} className="pointer-events-auto"><h2 className="line-clamp-2 font-semibold">{video.videoTitle}</h2><p className="mt-2 text-sm text-white/75">{video.videoChannel} · {Number(video.views||0).toLocaleString()} views</p></Link></div><span className="pointer-events-none absolute left-4 top-4 flex size-9 items-center justify-center rounded-full bg-black/40"><Play className="size-4 fill-white"/></span></article>})}</div> : <div className="rounded-3xl border border-dashed border-border py-16 text-center"><h2 className="font-semibold">No videos to play yet</h2><p className="mt-2 text-sm text-muted-foreground">Community uploads will appear here.</p></div>}
  </div></main>;
}
