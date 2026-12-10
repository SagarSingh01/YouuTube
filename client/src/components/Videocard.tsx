import Link from "next/link";
import { MoreVertical } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";

interface Video {
    _id: string;
    videoTitle: string;
    fileName: string;
    fileType: string;
    filePath: string;
    fileSize: number;
    videoChannel: string;
    uploader: string;
    views: number;
    like: number;
    createdAt: string;
    channel?: {
        image?: string;
        name?: string;
    };
}

interface VideocardProps {
    video: Video;
}

function Videocard({ video }: VideocardProps) {
    const uploadedDate = new Date(video.createdAt).toLocaleDateString(
        "en-IN",
        {
            day: "numeric",
            month: "short",
            year: "numeric"
        }
    );

    return (
        <article className="group min-w-0 cursor-pointer">
            <Link href={`/watch/${video._id}`} className="block">
                <div className="relative aspect-video overflow-hidden rounded-2xl bg-muted">
                    <video
                        src={`http://localhost:1000${video.filePath}`}
                        preload="metadata"
                        className="h-full w-full object-cover"
                        muted
                    />

                </div>
            </Link>

            <div className="mt-4 flex items-start gap-3">
                <Avatar className="h-10 w-10 shrink-0">
                    <AvatarImage
                        src={video.channel?.image}
                        alt={video.videoChannel}
                    />

                    <AvatarFallback className="bg-muted text-sm font-semibold">
                        {video.videoChannel?.charAt(0).toUpperCase()}
                    </AvatarFallback>
                </Avatar>

                <div className="min-w-0 flex-1">
                    <Link href={`/watch/${video._id}`}>
                        <h3 className="line-clamp-2 text-[15px] font-semibold leading-normal tracking-[-0.3px] text-foreground transition-colors group-hover:text-muted-foreground">
                            {video.videoTitle}
                        </h3>
                    </Link>

                    <p className="mt-2 text-[13px] text-muted-foreground">
                        {video.videoChannel}
                    </p>

                    <p className="mt-1 text-[13px] text-muted-foreground">
                        {video.views} views
                        <span className="mx-1">·</span>
                        {uploadedDate}
                    </p>
                </div>

                <button
                    type="button"
                    aria-label="More options"
                    className="shrink-0 cursor-pointer rounded-full p-2 text-foreground opacity-0 transition-all duration-200 hover:bg-muted group-hover:opacity-100 focus:opacity-100"
                >
                    <MoreVertical className="h-5 w-5" />
                </button>
            </div>
        </article>
    );
}

export default Videocard;