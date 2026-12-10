"use client"

import { useState } from "react";

interface VideoPlayerProps {
    video: {
        _id: string;
        filePath: string;
        fileType: string;
    };
}

export default function VideoPlayer({ video }: VideoPlayerProps) {
    const [error, setError] = useState(false);

    const backendUrl =
        process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:1000";

    const videoUrl = video.filePath.startsWith("http")
        ? video.filePath
        : `${backendUrl}${video.filePath}`;

    console.log("Video URL:", videoUrl);

    return (
        <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
            {error ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 p-4 text-center text-white">
                    <p className="font-semibold">Unable to play this video.</p>
                    <p className="text-sm text-zinc-400">
                        Check whether the uploaded video file exists on the server.
                    </p>
                </div>
            ) : (
                <video
                    key={video._id}
                    src={videoUrl}
                    controls
                    playsInline
                    preload="auto"
                    onError={() => setError(true)}
                    onLoadedMetadata={() => setError(false)}
                    className="h-full w-full object-contain"
                >
                    Your browser does not support video playback.
                </video>
            )}
        </div>
    );
}