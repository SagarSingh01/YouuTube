/** Build the public, shareable URL used to watch a video. */
export function watchUrl(videoId: string) {
    return `/watch?v=${encodeURIComponent(videoId)}`;
}
