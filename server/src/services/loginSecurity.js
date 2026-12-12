import { createHmac } from "node:crypto";

export function requestDeviceContext(req) {
    const userAgent = String(req.headers["user-agent"] || "").slice(0, 600);
    const deviceId = String(req.headers["x-device-id"] || "").slice(0, 120);
    const ipAddress = String(req.ip || req.socket.remoteAddress || "").slice(0, 100);
    const browserMatch = /(?:Edg|Edge|Firefox|Chrome|CriOS|Version|Safari)\/([\d.]+)/.exec(userAgent);
    const browser = /Edg\//.test(userAgent) ? "Edge" : /Edge\//.test(userAgent) ? "Edge" : /Firefox|FxiOS/.test(userAgent) ? "Firefox" : /Chrome|CriOS/.test(userAgent) ? "Chrome" : /Safari/.test(userAgent) ? "Safari" : "Unknown";
    const os = /Windows NT 10/.test(userAgent) ? "Windows 10/11" : /Windows/.test(userAgent) ? "Windows" : /Android/.test(userAgent) ? "Android" : /iPhone|iPad|iPod/.test(userAgent) ? "iOS" : /Mac OS X/.test(userAgent) ? "macOS" : /Linux/.test(userAgent) ? "Linux" : "Unknown";
    const deviceType = /iPad|Tablet/i.test(userAgent) ? "Tablet" : /Mobi|Android|iPhone|iPod/i.test(userAgent) ? "Mobile" : userAgent ? "Desktop" : "Unknown";
    const model = /Android[^;)]*;\s*([^;)]+?)(?:\s+Build\/|\))/i.exec(userAgent)?.[1]?.trim() || "";
    const fingerprintKey = process.env.DEVICE_HASH_SECRET || process.env.FIREBASE_PROJECT_ID || "local-device-key";
    const fingerprint = deviceId ? createHmac("sha256", fingerprintKey).update(`${deviceId}|${userAgent}|${ipAddress}`).digest("hex") : "";
    return { deviceId, fingerprint, ipAddress, userAgent, browser, browserVersion: browserMatch?.[1] || "", operatingSystem: os, deviceType, deviceModel: model.slice(0, 100) };
}

export function emailOtpRequired() {
    return process.env.LOGIN_OTP_REQUIRED === "true";
}

export function hashLoginCode(code) {
    const secret = process.env.LOGIN_OTP_SECRET;
    if (!secret) throw new Error("LOGIN_OTP_SECRET must be configured when login OTP is required.");
    return createHmac("sha256", secret).update(String(code)).digest("hex");
}

export async function lookupIpLocation(ipAddress) {
    const template = process.env.IP_GEOLOCATION_URL;
    if (!template || !ipAddress || ipAddress === "::1" || ipAddress === "127.0.0.1") return {};
    try {
        const response = await fetch(template.replace("{ip}", encodeURIComponent(ipAddress)), { signal: AbortSignal.timeout(2500) });
        if (!response.ok) return {};
        const place = await response.json();
        return { city: String(place.city || "").slice(0, 100), state: String(place.region || place.state || "").slice(0, 100), country: String(place.country_name || place.country || "").slice(0, 100) };
    } catch { return {}; }
}
