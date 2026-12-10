"use client"

import { Suspense } from "react";
import { useParams } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import ChannelHeader from "@/components/ChannelHeader";
import Channeltabs from "@/components/Channeltabs";
import ChannelVideos from "@/components/ChannelVideos";
import VideoUploader from "@/components/VideoUploader";

function ChannelContent() {
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <main className="min-h-screen bg-background text-foreground md:ml-40">
        <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
          <div className="h-56 animate-pulse rounded-2xl bg-muted" />
          <div className="h-10 w-48 animate-pulse rounded-lg bg-muted" />
          <div className="h-64 animate-pulse rounded-xl bg-muted" />
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground md:ml-64">
        <div className="text-center">
          <h1 className="text-2xl font-semibold">
            Please sign in
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to access your channel.
          </p>
        </div>
      </main>
    );
  }

  if (String(id) !== String(user._id)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground md:ml-64">
        <div className="text-center">
          <h1 className="text-2xl font-semibold tracking-tight">
            Channel not found
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            The channel you're looking for doesn't exist.
          </p>
        </div>
      </main>
    );
  }

  const channel = {
    ...user,
    _id: user._id,
    name: user.channelName || user.name,
    image: user.image,
    description: user.description || "",
  };

  if (!user.channelName) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4 text-foreground md:ml-64">
        <div className="max-w-md text-center">
          <h1 className="text-2xl font-semibold">
            Create your channel
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Set up your channel to start uploading and sharing videos.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex-1 bg-background text-foreground md:ml-40">
      <div className="mx-auto max-w-7xl">
        <ChannelHeader channel={channel} user={user} />

        <div className="px-4 sm:px-6">
          <Channeltabs />

          <VideoUploader
            channelId={user._id}
            channelName={channel.name}
          />
          <ChannelVideos videos={[]} />
        </div>
      </div>
    </main>
  );
}

function Page() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-background text-foreground md:ml-64">
          <div className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
            <div className="h-56 animate-pulse rounded-2xl bg-muted" />
            <div className="h-10 w-48 animate-pulse rounded-lg bg-muted" />
            <div className="h-64 animate-pulse rounded-xl bg-muted" />
          </div>
        </main>
      }
    >
      <ChannelContent />
    </Suspense>
  );
}

export default Page;