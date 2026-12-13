const normalizeLanguage = (value) => {
    const language = String(value || "auto").trim();
    return language === "auto" || /^[a-z]{2,3}(?:[-_][a-zA-Z0-9]{2,8})?$/u.test(language)
        ? language.slice(0, 12)
        : "auto";
};

export class TranslationError extends Error {
    constructor(message, status = 502) {
        super(message);
        this.status = status;
    }
}

function decodeEntities(value) {
    return value.replace(/&amp;/gi, "&").replace(/&#39;|&apos;/gi, "'").replace(/&quot;/gi, '"');
}

export async function translateText({ text: input, targetLanguage, sourceLanguage = "auto" }) {
    const text = String(input || "").trim();
    const target = normalizeLanguage(targetLanguage);
    const source = normalizeLanguage(sourceLanguage);
    if (!text || text.length > 2000) throw new TranslationError("Text must be between 1 and 2,000 characters.", 400);
    if (target === "auto") throw new TranslationError("Choose a target language.", 400);
    if (source !== "auto" && source.replace("_", "-").toLowerCase() === target.replace("_", "-").toLowerCase()) {
        return { translatedText: text, detectedSourceLanguage: source, sameLanguage: true };
    }

    let translatedText = "";
    let detectedSourceLanguage = source;
    let googleFailure = false;
    if (process.env.GOOGLE_TRANSLATE_API_KEY) {
        try {
            const endpoint = new URL("https://translation.googleapis.com/language/translate/v2");
            endpoint.searchParams.set("key", process.env.GOOGLE_TRANSLATE_API_KEY);
            const payload = { q: text, target, format: "text" };
            if (source !== "auto") payload.source = source.replace("_", "-");
            const response = await fetch(endpoint, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
                signal: AbortSignal.timeout(8000),
            });
            const result = await response.json().catch(() => ({}));
            if (response.ok) {
                translatedText = String(result.data?.translations?.[0]?.translatedText || "").trim();
                detectedSourceLanguage = normalizeLanguage(result.data?.translations?.[0]?.detectedSourceLanguage || source);
            } else {
                googleFailure = true;
                console.warn("Google translation request failed:", result.error?.message || response.status);
            }
        } catch (error) {
            googleFailure = true;
            console.warn("Google translation request could not reach the provider:", error.message);
        }
        if (translatedText) return { translatedText: decodeEntities(translatedText), detectedSourceLanguage, provider: "google" };
    }

    if (Buffer.byteLength(text, "utf8") > 500) {
        throw new TranslationError(process.env.GOOGLE_TRANSLATE_API_KEY
            ? "The translation service could not translate this text. Try again shortly."
            : "This free translation fallback supports text up to 500 bytes. Configure GOOGLE_TRANSLATE_API_KEY for longer text.", process.env.GOOGLE_TRANSLATE_API_KEY ? 502 : 413);
    }

    const from = source === "auto" ? "autodetect" : source.replace("_", "-");
    const to = target === "zh" ? "zh-CN" : target.replace("_", "-");
    const endpoint = new URL("https://api.mymemory.translated.net/get");
    endpoint.searchParams.set("q", text);
    endpoint.searchParams.set("langpair", `${from}|${to}`);
    try {
        const response = await fetch(endpoint, { signal: AbortSignal.timeout(8000) });
        const result = await response.json().catch(() => ({}));
        translatedText = String(result.responseData?.translatedText || "").trim();
        if (!response.ok || Number(result.responseStatus) !== 200 || !translatedText || /^(?:testvalue|translation unavailable|please help us to translate)$/i.test(translatedText)) {
            const status = response.status === 429 ? 429 : 502;
            console.warn("MyMemory returned no usable translation:", result.responseDetails || response.status);
            throw new TranslationError(googleFailure
                ? "The translation providers are temporarily unavailable. Try again shortly."
                : "Translation is temporarily unavailable. Try again shortly.", status);
        }
        const match = (result.matches || []).find((entry) => entry.source);
        if (source === "auto" && match?.source) detectedSourceLanguage = normalizeLanguage(match.source);
        return { translatedText: decodeEntities(translatedText), detectedSourceLanguage, provider: "mymemory" };
    } catch (error) {
        if (error instanceof TranslationError) throw error;
        console.warn("MyMemory translation request failed:", error.message);
        throw new TranslationError("Translation could not reach the translation service. Try again shortly.");
    }
}

export { normalizeLanguage };
