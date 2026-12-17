"use client";
import { watchUrl } from "@/lib/urls";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
    Captions, Expand, LoaderCircle, Maximize, Minimize,
    Pause, PictureInPicture2, Play, Settings2, Shrink, SkipBack, SkipForward,
    Volume2, VolumeX,
} from "lucide-react";
import { API, useAuth } from "@/lib/AuthContext";

interface CaptionTrack { src: string; label: string; lang?: string; }
interface VideoRendition { label: string; url: string; fileType?: string; }
type WebKitVideoElement = HTMLVideoElement & {
    webkitEnterFullscreen?: () => void;
    webkitPresentationMode?: string;
    webkitSetPresentationMode?: (mode: "inline" | "picture-in-picture") => void;
    webkitSupportsPresentationMode?: (mode: "picture-in-picture") => boolean;
};
interface Video {
    _id: string;
    filePath: string;
    fileType: string;
    videoTitle?: string;
    captions?: CaptionTrack[];
    renditions?: VideoRendition[];
}
interface VideoPlayerProps { video: Video; nextVideo?: Video | null; }

const SPEEDS = [0.5, 1, 1.25, 1.5, 2];
const PROGRESS_KEY = "youtube-watch-progress:";

function formatTime(seconds: number) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const value = Math.floor(seconds);
    const hours = Math.floor(value / 3600);
    const minutes = Math.floor((value % 3600) / 60);
    const remainder = value % 60;
    return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}` : `${minutes}:${String(remainder).padStart(2, "0")}`;
}

export default function VideoPlayer({ video, nextVideo }: VideoPlayerProps) {
    const router = useRouter();
    const { user } = useAuth();
    const playerRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const previewRef = useRef<HTMLVideoElement>(null);
    const autoPlayAttemptedRef = useRef(false);
    const mediaRefreshAttemptedRef = useRef(false);
    const sourceSwitchRef = useRef<{ time: number; wasPlaying: boolean; previousUrl: string } | null>(null);
    const failedSourceUrlsRef = useRef(new Set<string>());
    const lastSurfaceTapRef = useRef<{ at: number; timer: number } | null>(null);
    const [error, setError] = useState("");
    const [isPlaying, setIsPlaying] = useState(false);
    const [isBuffering, setIsBuffering] = useState(false);
    const [controlsVisible, setControlsVisible] = useState(true);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(0);
    const [buffered, setBuffered] = useState(0);
    const [volume, setVolume] = useState(1);
    const [muted, setMuted] = useState(false);
    const [playbackRate, setPlaybackRate] = useState(1);
    const [theaterMode, setTheaterMode] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [pipAvailable, setPipAvailable] = useState(false);
    const [captionsAvailable, setCaptionsAvailable] = useState(false);
    const [captionsEnabled, setCaptionsEnabled] = useState(false);
    const [quality, setQuality] = useState("");
    const [activeSourceUrl, setActiveSourceUrl] = useState(video.filePath);
    const [previewTime, setPreviewTime] = useState<number | null>(null);
    const [resumePosition, setResumePosition] = useState<number | null>(null);
    const [completionThreshold, setCompletionThreshold] = useState(0.9);
    const [completed, setCompleted] = useState(false);
    const [autoPlayNext, setAutoPlayNext] = useState(true);
    const [countdown, setCountdown] = useState<number | null>(null);
    const [activity, setActivity] = useState(0);

    const backendUrl = (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:1000").replace(/\/$/, "");
    const videoUrl = activeSourceUrl.startsWith("http") ? activeSourceUrl : `${backendUrl}${activeSourceUrl}`;
    const sourceOptions = useMemo<VideoRendition[]>(() => video.renditions?.length ? video.renditions : [{ label: "Original", url: video.filePath, fileType: video.fileType }], [video.filePath, video.fileType, video.renditions]);
    const activeSourceLabel = sourceOptions.find((source) => source.url === activeSourceUrl)?.label || "Original";
    const nextTitle = nextVideo?.videoTitle || "Up next";
    const userId = user?._id;

    const saveProgress = useCallback(() => {
        const element = videoRef.current;
        if (!element || !Number.isFinite(element.duration) || element.duration <= 0) return;
        const position = Math.max(0, element.currentTime);
        const wasCompleted = completed || position / element.duration >= completionThreshold;
        const progress = { position, duration: element.duration, completed: wasCompleted, updatedAt: Date.now() };
        try { localStorage.setItem(`${PROGRESS_KEY}${video._id}`, JSON.stringify(progress)); } catch { /* Storage may be disabled. */ }
        if (wasCompleted && !completed) setCompleted(true);
        if (userId) {
            void API.put(`/api/progress/${video._id}`, {
                position,
                duration: element.duration,
                completionThreshold,
            }).catch((saveError) => console.error("Watch progress could not be synced:", saveError));
        }
    }, [completed, completionThreshold, userId, video._id]);

    useEffect(() => {
        let storedPosition: number | null = null;
        try {
            const stored = localStorage.getItem(`${PROGRESS_KEY}${video._id}`);
            if (stored) {
                const saved = JSON.parse(stored);
                storedPosition = Number(saved.position) || 0;
                if (saved.completed) queueMicrotask(() => setCompleted(true));
            }
            const savedThreshold = Number(localStorage.getItem("youtube-completion-threshold"));
            if (savedThreshold >= 0.5 && savedThreshold <= 1) queueMicrotask(() => setCompletionThreshold(savedThreshold));
            const savedAutoplay = localStorage.getItem("youtube-autoplay-next");
            if (savedAutoplay !== null) queueMicrotask(() => setAutoPlayNext(savedAutoplay === "true"));
        } catch { /* Ignore invalid local preferences. */ }
        if (storedPosition) queueMicrotask(() => setResumePosition(storedPosition));
    }, [video._id]);

    useEffect(() => {
        if (!user?._id) return;
        API.get(`/api/progress/${video._id}`)
            .then((response) => {
                const progress = response.data.progress;
                if (progress && Number(progress.position) > 0) setResumePosition(Number(progress.position));
                if (progress?.completed) setCompleted(true);
                if (progress?.completionThreshold) setCompletionThreshold(Number(progress.completionThreshold));
            })
            .catch((progressError) => console.error("Watch progress could not be loaded:", progressError));
    }, [user?._id, video._id]);

    useEffect(() => {
        const timer = window.setInterval(saveProgress, 5000);
        const onPageHide = () => saveProgress();
        window.addEventListener("pagehide", onPageHide);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener("pagehide", onPageHide);
            saveProgress();
        };
    }, [saveProgress]);

    useEffect(() => {
        const element = videoRef.current;
        const player = playerRef.current;
        return () => {
            if (!element) return;
            if (lastSurfaceTapRef.current) window.clearTimeout(lastSurfaceTapRef.current.timer);
            element.pause();
            if (document.pictureInPictureElement === element) void document.exitPictureInPicture().catch(() => {});
            if (document.fullscreenElement === player) void document.exitFullscreen().catch(() => {});
        };
    }, [video._id]);

    useEffect(() => {
        const element = videoRef.current;
        if (!element || resumePosition === null || !duration) return;
        const resumeAt = Math.min(resumePosition, Math.max(0, duration - 2));
        if (resumeAt > 2 && Math.abs(element.currentTime - resumeAt) > 2) {
            element.currentTime = resumeAt;
            setCurrentTime(resumeAt);
        }
        setResumePosition(null);
    }, [duration, resumePosition]);

    useEffect(() => {
        if (!isPlaying) return;
        const timer = window.setTimeout(() => setControlsVisible(false), 2800);
        return () => window.clearTimeout(timer);
    }, [activity, isPlaying]);

    useEffect(() => {
        if (countdown === null) return;
        if (countdown <= 0 && nextVideo) {
            router.push(watchUrl(nextVideo._id));
            return;
        }
        const timer = window.setTimeout(() => setCountdown((value) => value === null ? null : value - 1), 1000);
        return () => window.clearTimeout(timer);
    }, [countdown, nextVideo, router]);

    useEffect(() => {
        const element = playerRef.current;
        const media = videoRef.current as WebKitVideoElement | null;
        if (!element) return;
        const updateFullscreen = () => setIsFullscreen(document.fullscreenElement === element || media?.webkitPresentationMode === "fullscreen");
        const enterNativeFullscreen = () => setIsFullscreen(true);
        const exitNativeFullscreen = () => setIsFullscreen(false);
        document.addEventListener("fullscreenchange", updateFullscreen);
        media?.addEventListener("webkitbeginfullscreen", enterNativeFullscreen);
        media?.addEventListener("webkitendfullscreen", exitNativeFullscreen);
        return () => {
            document.removeEventListener("fullscreenchange", updateFullscreen);
            media?.removeEventListener("webkitbeginfullscreen", enterNativeFullscreen);
            media?.removeEventListener("webkitendfullscreen", exitNativeFullscreen);
        };
    }, []);

    useEffect(() => {
        const media = videoRef.current as WebKitVideoElement | null;
        queueMicrotask(() => setPipAvailable(Boolean(document.pictureInPictureEnabled || media?.webkitSupportsPresentationMode?.("picture-in-picture"))));
    }, []);

    const play = useCallback(async (showBlockedMessage = true) => {
        const element = videoRef.current;
        if (!element) return;
        document.querySelectorAll("video").forEach((other) => { if (other !== element) other.pause(); });
        try {
            await element.play();
            setError("");
            setCountdown(null);
        } catch (playError) {
            console.error("Video playback failed:", playError);
            if (showBlockedMessage) setError("Playback was blocked. Press play to try again.");
            else setControlsVisible(true);
        }
    }, []);

    useEffect(() => {
        const element = videoRef.current;
        if (!element) return;
        autoPlayAttemptedRef.current = false;
        const attemptPlayback = () => {
            if (autoPlayAttemptedRef.current) return;
            autoPlayAttemptedRef.current = true;
            void play(false);
        };
        element.addEventListener("canplay", attemptPlayback);
        if (element.readyState >= 2) attemptPlayback();
        return () => element.removeEventListener("canplay", attemptPlayback);
    }, [play, video._id]);

    const togglePlay = useCallback(() => {
        const element = videoRef.current;
        if (!element) return;
        if (element.paused) void play();
        else element.pause();
    }, [play]);

    const handleVolumeChange = useCallback((value: number) => {
        const safeValue = Math.min(1, Math.max(0, value));
        setVolume(safeValue);
        setMuted(safeValue === 0);
        if (videoRef.current) {
            videoRef.current.volume = safeValue;
            videoRef.current.muted = safeValue === 0;
        }
    }, []);

    const toggleMute = useCallback(() => {
        setMuted((value) => {
            const next = !value;
            if (videoRef.current) videoRef.current.muted = next;
            return next;
        });
    }, []);

    const changePlaybackRate = useCallback((direction: number) => {
        setPlaybackRate((value) => {
            const index = SPEEDS.indexOf(value);
            const next = SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, index + direction))];
            if (videoRef.current) videoRef.current.playbackRate = next;
            return next;
        });
    }, []);

    const seek = useCallback((amount: number) => {
        const element = videoRef.current;
        if (!element) return;
        element.currentTime = Math.min(duration || element.duration || 0, Math.max(0, element.currentTime + amount));
    }, [duration]);

    const handleVideoSurfaceClick = useCallback((event: ReactMouseEvent<HTMLVideoElement>) => {
        if (!window.matchMedia("(pointer: coarse)").matches) {
            togglePlay();
            return;
        }
        const now = Date.now();
        const previousTap = lastSurfaceTapRef.current;
        if (previousTap && now - previousTap.at < 300) {
            window.clearTimeout(previousTap.timer);
            lastSurfaceTapRef.current = null;
            const bounds = playerRef.current?.getBoundingClientRect();
            if (bounds) seek(event.clientX < bounds.left + bounds.width / 2 ? -10 : 10);
            setControlsVisible(true);
            setActivity((value) => value + 1);
            return;
        }
        const timer = window.setTimeout(() => {
            lastSurfaceTapRef.current = null;
            togglePlay();
        }, 260);
        lastSurfaceTapRef.current = { at: now, timer };
    }, [seek, togglePlay]);

    const changeQuality = useCallback((sourceUrl: string) => {
        const element = videoRef.current;
        if (!element || !sourceOptions.some((source) => source.url === sourceUrl) || sourceUrl === activeSourceUrl) return;
        sourceSwitchRef.current = { time: element.currentTime, wasPlaying: !element.paused, previousUrl: activeSourceUrl };
        element.pause();
        setActiveSourceUrl(sourceUrl);
    }, [activeSourceUrl, sourceOptions]);

    const toggleCaptions = useCallback(() => {
        const element = videoRef.current;
        if (!element) return;
        const next = !captionsEnabled;
        Array.from(element.textTracks).forEach((track) => { track.mode = next ? "showing" : "hidden"; });
        setCaptionsEnabled(next);
    }, [captionsEnabled]);

    const toggleFullscreen = useCallback(async () => {
        const player = playerRef.current;
        const media = videoRef.current as WebKitVideoElement | null;
        if (!player) return;
        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else if (player.requestFullscreen) {
                try { await player.requestFullscreen(); }
                catch (fullscreenError) {
                    if (!media?.webkitEnterFullscreen) throw fullscreenError;
                    media.webkitEnterFullscreen();
                }
            }
            else media?.webkitEnterFullscreen?.();
        } catch (fullscreenError) { console.error("Fullscreen is unavailable:", fullscreenError); }
    }, []);

    const togglePictureInPicture = useCallback(async () => {
        const element = videoRef.current as WebKitVideoElement | null;
        if (!element) return;
        try {
            if (document.pictureInPictureEnabled && element.requestPictureInPicture) {
                if (document.pictureInPictureElement) await document.exitPictureInPicture();
                else await element.requestPictureInPicture();
                return;
            }
            if (element.webkitSetPresentationMode && element.webkitSupportsPresentationMode?.("picture-in-picture")) {
                element.webkitSetPresentationMode(element.webkitPresentationMode === "picture-in-picture" ? "inline" : "picture-in-picture");
            }
        } catch (pipError) { console.error("Picture-in-Picture is unavailable:", pipError); }
    }, []);

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null;
            if (target && (["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName) || target.isContentEditable)) return;
            const key = event.key.toLowerCase();
            const actions: Record<string, () => void> = {
                " ": togglePlay,
                k: togglePlay,
                j: () => seek(-10),
                l: () => seek(10),
                arrowleft: () => seek(event.shiftKey ? -30 : -10),
                arrowright: () => seek(event.shiftKey ? 30 : 10),
                arrowup: () => handleVolumeChange(volume + 0.05),
                arrowdown: () => handleVolumeChange(volume - 0.05),
                m: toggleMute,
                f: () => { void toggleFullscreen(); },
                t: () => setTheaterMode((value) => !value),
                c: toggleCaptions,
                p: () => { void togglePictureInPicture(); },
                n: () => nextVideo && router.push(watchUrl(nextVideo._id)),
                ">": () => changePlaybackRate(1),
                "<": () => changePlaybackRate(-1),
            };
            const action = actions[key];
            if (!action) return;
            event.preventDefault();
            action();
            setControlsVisible(true);
            setActivity((value) => value + 1);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [changePlaybackRate, handleVolumeChange, nextVideo, router, seek, toggleCaptions, toggleFullscreen, toggleMute, togglePictureInPicture, togglePlay, volume]);

    const bufferedEnd = () => {
        const element = videoRef.current;
        if (!element?.buffered.length || !element.duration) return;
        setBuffered(element.buffered.end(element.buffered.length - 1) / element.duration * 100);
    };

    const onTimelinePointerMove = (event: ReactPointerEvent<HTMLInputElement>) => {
        if (!duration) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
        const time = ratio * duration;
        setPreviewTime(time);
        const preview = previewRef.current;
        if (preview && preview.readyState >= 1 && Math.abs(preview.currentTime - time) > 0.65) preview.currentTime = time;
    };

    const percentage = duration ? Math.min(100, currentTime / duration * 100) : 0;

    return <div className={theaterMode ? "fixed inset-0 z-[60] flex items-center justify-center bg-black p-2 sm:p-8" : "relative w-full rounded-xl bg-black shadow-xl sm:rounded-2xl"}>
        <div
            ref={playerRef}
            tabIndex={0}
            aria-label="Video player. Double-tap the left or right side to seek 10 seconds. Shortcuts: space or K play/pause, arrows seek and adjust volume, M mute, F fullscreen, T theater, C captions, P picture in picture, N next video."
            className={`group/player relative aspect-video w-full bg-black text-white outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/70 ${theaterMode ? "max-h-full max-w-[min(100%,1600px)] rounded-lg sm:rounded-xl" : "rounded-xl sm:rounded-2xl"} ${isPlaying && !controlsVisible ? "cursor-none" : "cursor-default"}`}
            onPointerMove={() => { setControlsVisible(true); setActivity((value) => value + 1); }}
            onPointerLeave={() => { if (isPlaying) setControlsVisible(false); setPreviewTime(null); }}
        >
            {error ? <div className="flex size-full flex-col items-center justify-center gap-3 rounded-xl bg-zinc-950 p-6 text-center sm:rounded-2xl"><p className="font-semibold text-white">Unable to play this video</p><p className="max-w-md text-sm text-zinc-400">{error}</p><button type="button" onClick={() => { failedSourceUrlsRef.current.clear(); sourceSwitchRef.current = null; mediaRefreshAttemptedRef.current = false; setActiveSourceUrl(video.filePath); setError(""); }} className="cursor-pointer rounded-full bg-white px-5 py-2 text-sm font-semibold text-black">Try again</button></div> : <>
                <video
                    ref={videoRef}
                    key={video._id}
                    src={videoUrl}
                    autoPlay
                    playsInline
                    preload="metadata"
                    onClick={handleVideoSurfaceClick}
                    onPlay={() => { setIsPlaying(true); setIsBuffering(false); }}
                    onPause={() => { setIsPlaying(false); setControlsVisible(true); saveProgress(); }}
                    onWaiting={() => setIsBuffering(true)}
                    onPlaying={() => setIsBuffering(false)}
                    onCanPlay={() => setIsBuffering(false)}
                    onTimeUpdate={(event) => {
                        const element = event.currentTarget;
                        setCurrentTime(element.currentTime);
                        if (element.duration && element.currentTime / element.duration >= completionThreshold) setCompleted(true);
                    }}
                    onProgress={bufferedEnd}
                    onLoadedMetadata={(event) => {
                        const element = event.currentTarget;
                        setDuration(element.duration || 0);
                        setQuality(`${element.videoWidth} × ${element.videoHeight}`);
                        setCaptionsAvailable(element.textTracks.length > 0 || Boolean(video.captions?.length));
                        const sourceSwitch = sourceSwitchRef.current;
                        if (sourceSwitch) {
                            element.currentTime = Math.min(sourceSwitch.time, Math.max(0, element.duration - 1));
                            setCurrentTime(element.currentTime);
                            sourceSwitchRef.current = null;
                            if (sourceSwitch.wasPlaying) void play(false);
                        }
                        if (resumePosition === null) {
                            try {
                                const saved = JSON.parse(localStorage.getItem(`${PROGRESS_KEY}${video._id}`) || "null");
                                if (saved?.position > 2 && saved.position < element.duration - 2) {
                                    element.currentTime = saved.position;
                                    setCurrentTime(saved.position);
                                }
                            } catch { /* Ignore invalid saved progress. */ }
                        }
                    }}
                    onEnded={() => {
                        setIsPlaying(false);
                        saveProgress();
                        if (nextVideo && autoPlayNext) setCountdown(8);
                    }}
                    onError={async () => {
                        failedSourceUrlsRef.current.add(activeSourceUrl);
                        if (!mediaRefreshAttemptedRef.current && activeSourceUrl.startsWith("/media/")) {
                            mediaRefreshAttemptedRef.current = true;
                            try {
                                const response = await API.get(`/api/video/${encodeURIComponent(video._id)}`);
                                const freshUrl = response.data?.video?.filePath;
                                if (freshUrl && freshUrl !== activeSourceUrl) {
                                    const element = videoRef.current;
                                    sourceSwitchRef.current = {
                                        time: element?.currentTime || currentTime,
                                        wasPlaying: Boolean(element && !element.paused),
                                        previousUrl: activeSourceUrl,
                                    };
                                    setError("");
                                    setIsBuffering(true);
                                    setActiveSourceUrl(freshUrl);
                                    toast.info("Refreshing the video link…");
                                    return;
                                }
                            } catch (refreshError) {
                                console.warn("Could not refresh the video link:", refreshError);
                            }
                        }
                        const alternateSource = sourceOptions.find((source) => !failedSourceUrlsRef.current.has(source.url));
                        if (alternateSource) {
                            const element = videoRef.current;
                            sourceSwitchRef.current = {
                                time: element?.currentTime || currentTime,
                                wasPlaying: true,
                                previousUrl: activeSourceUrl,
                            };
                            setError("");
                            setIsBuffering(true);
                            setActiveSourceUrl(alternateSource.url);
                            toast.info(`Trying the ${alternateSource.label} video source.`);
                            return;
                        }
                        sourceSwitchRef.current = null;
                        setIsBuffering(false);
                        setError("This video source could not be loaded. Try again or choose another video.");
                    }}
                    className="size-full rounded-xl bg-black object-contain sm:rounded-2xl"
                >
                    {video.captions?.map((track) => <track key={track.src} kind="captions" src={track.src} srcLang={track.lang || "en"} label={track.label} />)}
                </video>
                {isBuffering && <div className="pointer-events-none absolute inset-0 flex items-center justify-center"><LoaderCircle className="size-9 animate-spin drop-shadow sm:size-11" aria-label="Buffering" /></div>}
                {!isPlaying && countdown === null && <button aria-label="Play video" onClick={togglePlay} className="absolute left-1/2 top-1/2 flex size-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white shadow-xl backdrop-blur-sm transition hover:scale-105 hover:bg-black/75 sm:size-16"><Play className="ml-1 size-7 fill-current sm:size-8" /></button>}
                {countdown !== null && nextVideo && <div className="absolute inset-0 z-10 flex items-start justify-center bg-black/20 px-3 pt-3 sm:items-end sm:justify-end sm:px-8 sm:pb-24 sm:pt-0"><div className="w-full max-w-sm rounded-2xl border border-white/15 bg-zinc-950/95 p-3 shadow-2xl backdrop-blur sm:p-4"><p className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Up next · {countdown}s</p><p className="mt-1.5 line-clamp-2 text-sm font-semibold sm:text-base">{nextTitle}</p><div className="mt-3 flex gap-2"><button onClick={() => router.push(watchUrl(nextVideo._id))} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-black">Play now</button><button onClick={() => setCountdown(null)} className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20">Cancel</button></div></div></div>}
                <div className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-2 pb-2 pt-10 transition-opacity duration-200 sm:px-5 sm:pb-4 sm:pt-12 ${controlsVisible || !isPlaying ? "opacity-100" : "pointer-events-none opacity-0"}`}>
                    <div className="relative mb-2 flex h-5 items-center" onPointerLeave={() => setPreviewTime(null)}>
                        {previewTime !== null && <div className="pointer-events-none absolute bottom-7 z-10 w-40 -translate-x-1/2 overflow-hidden rounded-lg border border-white/20 bg-zinc-950 shadow-xl" style={{ left: `${duration ? previewTime / duration * 100 : 0}%` }}><video ref={previewRef} src={videoUrl} muted preload="metadata" className="aspect-video w-full bg-black object-cover" onLoadedMetadata={(event) => { event.currentTarget.currentTime = previewTime; }} /><span className="block py-1 text-center text-xs font-medium">{formatTime(previewTime)}</span></div>}
                        <div className="pointer-events-none absolute inset-x-0 mx-0.5 h-1 overflow-hidden rounded-full bg-white/30"><span className="absolute inset-y-0 left-0 bg-white/45" style={{ width: `${buffered}%` }} /><span className="absolute inset-y-0 left-0 bg-red-500" style={{ width: `${percentage}%` }} /></div>
                        <input aria-label="Seek video" aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`} type="range" min={0} max={duration || 1} step={0.1} value={Math.min(currentTime, duration || 0)} onPointerMove={onTimelinePointerMove} onPointerDown={onTimelinePointerMove} onChange={(event) => { const time = Number(event.target.value); if (videoRef.current) videoRef.current.currentTime = time; setCurrentTime(time); }} className="relative z-[1] h-5 w-full cursor-pointer appearance-none bg-transparent accent-red-500 [&::-webkit-slider-runnable-track]:h-1 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-thumb]:-mt-1 [&::-webkit-slider-thumb]:size-3 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-red-500" />
                    </div>

                    <div className="flex min-w-0 items-center gap-0.5 sm:gap-2">
                        <button onClick={togglePlay} aria-label={isPlaying ? "Pause" : "Play"} title="Play/pause (Space)" className="flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-white/15">{isPlaying ? <Pause className="size-5 fill-current"/> : <Play className="ml-0.5 size-5 fill-current"/>}</button>
                        <button onClick={() => seek(-10)} aria-label="Back 10 seconds" title="Back 10 seconds (Left arrow)" className="hidden size-9 shrink-0 items-center justify-center rounded-full hover:bg-white/15 sm:flex"><SkipBack className="size-4"/><span className="sr-only">10 seconds</span></button>
                        <button onClick={() => seek(10)} aria-label="Forward 10 seconds" title="Forward 10 seconds (Right arrow)" className="hidden size-9 shrink-0 items-center justify-center rounded-full hover:bg-white/15 sm:flex"><SkipForward className="size-4"/><span className="sr-only">10 seconds</span></button>
                        <button onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"} title="Mute (M)" className="flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-white/15">{muted || volume === 0 ? <VolumeX className="size-5"/> : <Volume2 className="size-5"/>}</button>
                        <input aria-label="Volume" type="range" min={0} max={1} step={0.01} value={muted ? 0 : volume} onChange={(event) => handleVolumeChange(Number(event.target.value))} className="hidden h-1 w-12 cursor-pointer accent-white sm:block sm:w-20" />
                        <span className="ml-0.5 flex shrink-0 items-center whitespace-nowrap text-[10px] tabular-nums sm:ml-2 sm:text-sm">{formatTime(currentTime)} <span className="text-white/55"> / {formatTime(duration)}<span className="hidden sm:inline"> · −{formatTime(Math.max(0,duration-currentTime))}</span></span></span>
                        <span className="hidden rounded bg-black/35 px-1.5 py-1 text-[10px] font-medium text-white/75 lg:inline">{quality || "Original"}{completed ? " · Watched" : ""}</span>
                        <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
                            {captionsAvailable && <button onClick={toggleCaptions} aria-label="Toggle captions" aria-pressed={captionsEnabled} title="Captions (C)" className={`flex size-9 items-center justify-center rounded-full hover:bg-white/15 ${captionsEnabled ? "text-red-400" : ""}`}><Captions className="size-5"/></button>}
                            <button onClick={() => { const value = !autoPlayNext; setAutoPlayNext(value); localStorage.setItem("youtube-autoplay-next", String(value)); }} aria-label={`Autoplay ${autoPlayNext ? "on" : "off"}`} title={`Autoplay ${autoPlayNext ? "on" : "off"}`} className={`hidden size-8 items-center justify-center rounded-full hover:bg-white/15 sm:flex ${autoPlayNext ? "text-white" : "text-white/45"}`}><span className="text-xs font-semibold">Auto</span></button>
                            <button onClick={() => setTheaterMode((value) => !value)} aria-label={theaterMode ? "Exit theater mode" : "Theater mode"} title="Theater mode (T)" className="hidden size-9 items-center justify-center rounded-full hover:bg-white/15 md:flex">{theaterMode ? <Shrink className="size-5"/> : <Expand className="size-5"/>}</button>
                            <button onClick={() => { void togglePictureInPicture(); }} aria-label="Picture in picture" title="Picture-in-Picture (P)" disabled={!pipAvailable} className="hidden size-9 items-center justify-center rounded-full hover:bg-white/15 disabled:opacity-40 md:flex"><PictureInPicture2 className="size-5"/></button>
                            <details className="group/settings relative">
                                <summary aria-label="Playback settings" title="Settings" className="flex size-9 cursor-pointer list-none items-center justify-center rounded-full hover:bg-white/15"><Settings2 className="size-5 transition-transform group-open/settings:rotate-45"/></summary>
                                <div className="absolute bottom-11 right-0 z-20 max-h-[min(22rem,calc(100dvh-6rem))] w-[min(15rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-white/10 bg-zinc-950/95 p-3 shadow-2xl backdrop-blur">
                                    <div className="mb-2 flex items-center justify-between gap-2 text-sm"><label htmlFor={`quality-${video._id}`}>Quality</label><select id={`quality-${video._id}`} aria-label="Video quality" value={activeSourceUrl} onChange={(event) => changeQuality(event.target.value)} className="max-w-36 rounded-md bg-white/10 px-2 py-1 text-white outline-none">{sourceOptions.map((source) => <option key={source.url} value={source.url} className="bg-zinc-900">{source.label}</option>)}</select></div>
                                    <div className="mb-2 flex items-center justify-between text-sm"><span>Playback speed</span><select aria-label="Playback speed" value={playbackRate} onChange={(event) => { const speed = Number(event.target.value); setPlaybackRate(speed); if (videoRef.current) videoRef.current.playbackRate = speed; }} className="rounded-md bg-white/10 px-2 py-1 text-white outline-none">{SPEEDS.map((speed)=><option key={speed} value={speed} className="bg-zinc-900">{speed}×</option>)}</select></div>
                                    <label className="mb-2 flex items-center gap-3 text-sm sm:hidden"><span className="min-w-12">Volume</span><input aria-label="Volume" type="range" min={0} max={1} step={0.01} value={muted ? 0 : volume} onChange={(event) => handleVolumeChange(Number(event.target.value))} className="h-1 min-w-0 flex-1 cursor-pointer accent-white" /></label>
                                    {pipAvailable && <button type="button" onClick={() => { void togglePictureInPicture(); }} className="mb-2 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-white/10 md:hidden"><PictureInPicture2 className="size-4" />Picture-in-Picture</button>}
                                    <button type="button" onClick={() => { const value = !autoPlayNext; setAutoPlayNext(value); localStorage.setItem("youtube-autoplay-next", String(value)); }} className="mb-2 flex w-full items-center justify-between rounded-lg px-2 py-2 text-left text-sm hover:bg-white/10 sm:hidden"><span>Autoplay next video</span><span className={autoPlayNext ? "text-red-400" : "text-white/50"}>{autoPlayNext ? "On" : "Off"}</span></button>
                                    <button type="button" onClick={() => setTheaterMode((value) => !value)} className="mb-2 flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-white/10 md:hidden">{theaterMode ? <Shrink className="size-4" /> : <Expand className="size-4" />}{theaterMode ? "Exit theater mode" : "Theater mode"}</button>
                                    <div className="my-2 border-t border-white/10"/>
                                    <div className="flex items-center justify-between gap-2 text-sm"><label htmlFor={`completion-${video._id}`}>Mark watched at</label><select id={`completion-${video._id}`} value={completionThreshold} onChange={(event) => { const threshold = Number(event.target.value); setCompletionThreshold(threshold); localStorage.setItem("youtube-completion-threshold", String(threshold)); }} className="rounded-md bg-white/10 px-2 py-1 text-white outline-none">{[0.75,0.8,0.9,0.95,1].map((value)=><option key={value} value={value} className="bg-zinc-900">{Math.round(value*100)}%</option>)}</select></div>
                                    <p className="mt-3 text-[11px] leading-relaxed text-white/50">{activeSourceLabel} · {quality || "Reading resolution"} · {nextVideo ? "Next video will play at the end" : "No next video in this feed"}</p>
                                </div>
                            </details>
                            <button onClick={() => { void toggleFullscreen(); }} aria-label={isFullscreen ? "Exit full screen" : "Full screen"} title="Fullscreen (F)" className="flex size-9 items-center justify-center rounded-full hover:bg-white/15">{isFullscreen ? <Minimize className="size-5"/> : <Maximize className="size-5"/>}</button>
                        </div>
                    </div>
                </div>
            </>}
        </div>
    </div>;
}
