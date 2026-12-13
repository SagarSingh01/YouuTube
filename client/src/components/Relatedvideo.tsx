import { watchUrl } from "@/lib/urls";
import Link from "next/link";
import { channelAvatarColor } from "@/lib/channelStyle";

interface RelatedVideoType {
    _id: string;
    videoTitle: string;
    filePath: string;
    fileType: string;
    videoChannel: string;
    views: number;
    createdAt: string;
}

interface RelatedVideoProps {
    videos: RelatedVideoType[];
}

function Relatedvideo({ videos }: RelatedVideoProps) {
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "";

    const formatViews = (views: number) => {
        if (views >= 1000000) {
            return `${(views / 1000000).toFixed(1)}M`;
        }

        if (views >= 1000) {
            return `${(views / 1000).toFixed(1)}K`;
        }

        return views.toString();
    };

    const formatDate = (date: string) => {
        return new Date(date).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
        });
    };

    return (
        <aside className="max-w-full space-y-4">
            <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold tracking-tight text-foreground">
                    Related videos
                </h2>

                <span className="text-xs text-muted-foreground">
                    {videos.length} videos
                </span>
            </div>

            {videos.length > 0 ? (
                <div className="space-y-3">
                    {videos.map((video) => (
                        <Link
                            key={video._id}
                            href={watchUrl(video._id)}
                            className="group flex gap-3 rounded-xl p-1 transition-colors hover:bg-muted"
                        >
                            {/* Video Preview */}
                            <div className="relative aspect-video w-2/5 shrink-0 overflow-hidden rounded-lg bg-black">
                                <video
                                    src={
                                        video.filePath.startsWith("http")
                                            ? video.filePath
                                            : `${backendUrl}${video.filePath}`
                                    }
                                    preload="metadata"
                                    muted
                                    className="h-full w-full object-cover"
                                />
                            </div>

                            {/* Video Information */}
                            <div className="min-w-0 flex-1 py-0.5">
                                <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground transition-colors group-hover:text-muted-foreground">
                                    {video.videoTitle}
                                </h3>

                                <p className="mt-2 flex min-w-0 items-center gap-1.5 truncate text-xs text-muted-foreground">
                                    <span aria-hidden="true" className={`flex size-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${channelAvatarColor(video.videoChannel)}`}>{video.videoChannel?.charAt(0).toUpperCase() || "Y"}</span>
                                    <span className="truncate">{video.videoChannel}</span>
                                </p>

                                <p className="mt-1 text-xs text-muted-foreground">
                                    {formatViews(video.views || 0)} views
                                    {" · "}
                                    {formatDate(video.createdAt)}
                                </p>
                            </div>
                        </Link>
                    ))}
                </div>
            ) : (
                <p className="rounded-xl border border-dashed border-border py-8 text-center text-sm text-muted-foreground">
                    No related videos available.
                </p>
            )}
        </aside>
    );
}

export default Relatedvideo;
