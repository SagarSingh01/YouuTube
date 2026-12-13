const channelColors = [
    "bg-rose-600 text-white",
    "bg-amber-500 text-white",
    "bg-emerald-600 text-white",
    "bg-sky-600 text-white",
    "bg-violet-600 text-white",
    "bg-fuchsia-600 text-white",
    "bg-teal-600 text-white",
    "bg-orange-600 text-white",
];

/** Pick a stable, bright fallback color so channels feel distinct without artwork. */
export function channelAvatarColor(name?: string) {
    const normalized = name?.trim() || "YouuTube";
    let hash = 0;

    for (const character of normalized) {
        hash = (hash * 31 + character.charCodeAt(0)) | 0;
    }

    return channelColors[Math.abs(hash) % channelColors.length];
}
