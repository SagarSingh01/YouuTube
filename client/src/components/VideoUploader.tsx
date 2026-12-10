"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { Check, FileVideo, Upload, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { API } from "@/lib/AuthContext";

interface VideoUploaderProps {
    channelId: string;
    channelName: string;
}

const MAX_FILE_SIZE = 100 * 1024 * 1024;

function VideoUploader({ channelId, channelName }: VideoUploaderProps) {
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [videoFile, setVideoFile] = useState<File | null>(null);
    const [videoTitle, setVideoTitle] = useState("");
    const [isUploading, setIsUploading] = useState(false);
    const [uploadProgress, setUploadProgress] = useState(0);
    const [uploadComplete, setUploadComplete] = useState(false);

    const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];

        if (!file) return;

        if (!file.type.startsWith("video/")) {
            toast.error("Please select a valid video file.");
            e.target.value = "";
            return;
        }

        if (file.size > MAX_FILE_SIZE) {
            toast.error("Video size must be less than 100MB.");
            e.target.value = "";
            return;
        }

        setVideoFile(file);
        setVideoTitle(file.name.replace(/\.[^/.]+$/, ""));
        setUploadComplete(false);
    };


    const resetForm = () => {
        setVideoFile(null);
        setVideoTitle("");
        setUploadProgress(0);
        setUploadComplete(false);

        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    const handleUpload = async () => {
        if (!videoFile || !videoTitle.trim()) {
            toast.error("Please select a video and enter its title.");
            return;
        }

        const formData = new FormData();

        formData.append("video", videoFile);
        formData.append("videoTitle", videoTitle.trim());
        formData.append("videoChannel", channelName);
        formData.append("uploader", channelId);

        try {
            setIsUploading(true);
            setUploadProgress(0);

            const response = await API.post(
                "/api/video/upload",
                formData,
                {
                    onUploadProgress: (event) => {
                        if (event.total) {
                            const progress = Math.round(
                                (event.loaded * 100) / event.total
                            );

                            setUploadProgress(progress);
                        }
                    },
                }
            );

            toast.success(
                response.data.message || "Video uploaded successfully."
            );

            setUploadComplete(true);
            setUploadProgress(100);

        } catch (error: any) {
            console.error(
                "Video Upload Error:",
                error.response?.data || error.message
            );

            toast.error(
                error.response?.data?.message || "Unable to upload video."
            );

        } finally {
            setIsUploading(false);
        }
    };

    return (
        <section className="rounded-2xl border border-border bg-card p-4 sm:p-6">
            <div className="mb-6 flex items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl font-semibold">
                        Upload a video
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                        Share a new video with your audience.
                    </p>
                </div>

                <span className="max-w-40 truncate rounded-full bg-muted px-3 py-1.5 text-xs font-medium">
                    {channelName}
                </span>
            </div>

            <div className="space-y-5">
                {!videoFile ? (
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                            e.preventDefault();

                            if (!isUploading) {
                                const file = e.dataTransfer.files?.[0];

                                if (file) {
                                    const input = fileInputRef.current;

                                    if (input) {
                                        input.files = e.dataTransfer.files;
                                    }

                                    handleFileChange({
                                        target: { files: e.dataTransfer.files }
                                    } as ChangeEvent<HTMLInputElement>);
                                }
                            }
                        }}
                        className="flex min-h-52 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-border bg-muted/30 p-8 text-center transition-colors hover:border-primary/50 hover:bg-muted/50"
                    >
                        <div className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                            <Upload className="size-7" />
                        </div>

                        <p className="font-medium">
                            Drag and drop your video here
                        </p>

                        <p className="mt-1 text-sm text-muted-foreground">
                            or click to browse files
                        </p>

                        <p className="mt-3 text-xs text-muted-foreground">
                            Video files only · Maximum size 100MB
                        </p>

                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="video/*"
                            className="hidden"
                            onChange={handleFileChange}
                        />
                    </div>
                ) : (
                    <>
                        <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/30 p-3">
                            <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                <FileVideo className="size-5" />
                            </div>

                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium">
                                    {videoFile.name}
                                </p>

                                <p className="mt-1 text-xs text-muted-foreground">
                                    {(videoFile.size / (1024 * 1024)).toFixed(2)} MB
                                </p>
                            </div>

                            {uploadComplete ? (
                                <div className="flex size-9 items-center justify-center rounded-full bg-green-500/10 text-green-600">
                                    <Check className="size-5" />
                                </div>
                            ) : (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    disabled={isUploading}
                                    onClick={resetForm}
                                    className="cursor-pointer"
                                >
                                    <X className="size-5" />
                                </Button>
                            )}
                        </div>

                        <div className="space-y-2">
                            <Label htmlFor="video-title">
                                Video title
                            </Label>

                            <Input
                                id="video-title"
                                value={videoTitle}
                                onChange={(e) => setVideoTitle(e.target.value)}
                                placeholder="Add a title that describes your video"
                                disabled={isUploading || uploadComplete}
                                maxLength={150}
                                className="h-11"
                            />
                        </div>

                        {isUploading && (
                            <div className="space-y-2">
                                <div className="flex justify-between text-sm text-muted-foreground">
                                    <span>Uploading video...</span>
                                    <span>{uploadProgress}%</span>
                                </div>

                                <Progress
                                    value={uploadProgress}
                                    className="h-2"
                                />
                            </div>
                        )}

                        <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
                            {!uploadComplete ? (
                                <>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={resetForm}
                                        disabled={isUploading}
                                        className="cursor-pointer"
                                    >
                                        Remove video
                                    </Button>

                                    <Button
                                        type="button"
                                        onClick={handleUpload}
                                        disabled={isUploading || !videoTitle.trim()}
                                        className="cursor-pointer"
                                    >
                                        {isUploading ? (
                                            <Loader2 className="mr-2 size-4 animate-spin" />
                                        ) : (
                                            <Upload className="mr-2 size-4" />
                                        )}

                                        {isUploading ? "Uploading..." : "Upload video"}
                                    </Button>
                                </>
                            ) : (
                                <Button
                                    type="button"
                                    onClick={resetForm}
                                    className="cursor-pointer"
                                >
                                    Upload another video
                                </Button>
                            )}
                        </div>
                    </>
                )}
            </div>
        </section>
    );
}

export default VideoUploader;