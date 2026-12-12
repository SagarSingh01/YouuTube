const builtInBlockedWords = [
    "fuck", "shit", "bitch", "asshole", "cunt",
    "mierda", "joder", "puta", "puto", "pendejo",
    "merde", "putain", "salope", "scheiße", "arschloch",
    "merda", "porra", "chinga",
];
const blockedWords = [
    ...builtInBlockedWords,
    ...(process.env.COMMENT_BLOCKED_WORDS || "").split(/[|,\n]/),
].map(normalizeToken).filter(Boolean);

const blockedDomains = (process.env.COMMENT_BLOCKED_DOMAINS || "").split(/[|,\n]/)
    .map((domain) => domain.trim().toLowerCase()).filter(Boolean);
const suspiciousShorteners = new Set([
    "bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "cutt.ly", "rb.gy",
    ...(process.env.COMMENT_BLOCKED_SHORTENERS || "").split(/[|,\n]/).map((domain) => domain.trim().toLowerCase()).filter(Boolean),
]);

export function normalizeToken(value) {
    return String(value || "").normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

export function normalizeCommentText(value) {
    return String(value || "").normalize("NFKC").toLocaleLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}

export function moderateComment(value) {
    const text = String(value || "").trim();
    if (!text) return { allowed: false, reason: "empty" };
    if (text.length > 2000) return { allowed: false, reason: "too_long" };

    const normalized = text.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
    const tokens = normalized.match(/[\p{L}\p{N}]+/gu) || [];
    if (tokens.some((token) => blockedWords.includes(normalizeToken(token)))) {
        return { allowed: false, reason: "profanity" };
    }

    if (/(?:javascript|vbscript|data|file):/iu.test(text)) {
        return { allowed: false, reason: "unsafe_link" };
    }

    const links = text.match(/(?:https?:\/\/|www\.)[^\s<>()]+/giu) || [];
    if (links.length > 3) return { allowed: false, reason: "too_many_links" };
    for (const link of links) {
        try {
            const url = new URL(link.startsWith("www.") ? `https://${link}` : link);
            const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
            if (url.protocol !== "http:" && url.protocol !== "https:") return { allowed: false, reason: "unsafe_link" };
            if (url.username || url.password) return { allowed: false, reason: "unsafe_link" };
            if (suspiciousShorteners.has(hostname) || blockedDomains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`))) {
                return { allowed: false, reason: "suspicious_link" };
            }
        } catch {
            return { allowed: false, reason: "unsafe_link" };
        }
    }

    const visible = Array.from(text).filter((character) => !/\s/u.test(character));
    const lettersAndNumbers = Array.from(text).filter((character) => /[\p{L}\p{N}]/u.test(character));
    const symbols = Array.from(text).filter((character) => /[\p{S}\p{P}]/u.test(character));
    if (visible.length > 8 && symbols.length / visible.length > 0.68) return { allowed: false, reason: "symbol_spam" };
    if (!lettersAndNumbers.length && (symbols.length > 6 || /(.)\1{5,}/u.test(text))) return { allowed: false, reason: "emoji_spam" };
    if (/(.)\1{7,}/u.test(text)) return { allowed: false, reason: "repeated_characters" };
    if (/@[\p{L}\p{N}_.-]{2,30}/gu.test(text) && (text.match(/@[\p{L}\p{N}_.-]{2,30}/gu) || []).length > 8) {
        return { allowed: false, reason: "mention_spam" };
    }
    if (lettersAndNumbers.length > 24) {
        const uppercase = Array.from(text).filter((character) => /\p{Lu}/u.test(character)).length;
        if (uppercase / lettersAndNumbers.length > 0.88) return { allowed: false, reason: "shouting" };
    }
    return { allowed: true, reason: "" };
}
