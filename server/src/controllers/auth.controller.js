import { createHash, randomInt, timingSafeEqual } from "node:crypto";
import userModel from "../models/user.model.js";
import loginEventModel from "../models/loginEvent.model.js";
import loginChallengeModel from "../models/loginChallenge.model.js";
import trustedDeviceModel from "../models/trustedDevice.model.js";
import { verifyFirebaseIdToken } from "../middleware/verifyFirebase.js";
import { emailOtpRequired, hashLoginCode, lookupIpLocation, requestDeviceContext } from "../services/loginSecurity.js";

function getLoginTheme(date = new Date()) {
    const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" }).format(date));
    return hour >= 5 && hour < 12 ? "light" : "dark";
}

async function sendLoginCode(email, code) {
    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
            from: process.env.EMAIL_FROM,
            to: [email],
            subject: "Your YouuTube sign-in code",
            html: `<h1>Verify this sign-in</h1><p>Your YouuTube security code is:</p><p style="font-size:30px;font-weight:700;letter-spacing:8px">${code}</p><p>It expires in 10 minutes. If you did not try to sign in, you can ignore this email.</p>`,
        }),
    });
    if (!response.ok) throw new Error("The email provider could not send the sign-in code.");
}

async function verifiedClaims(req) {
    const authorization = req.headers.authorization || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) throw Object.assign(new Error("Sign in with Google to continue."), { status: 401 });
    let claims;
    try {
        claims = await verifyFirebaseIdToken(token);
    } catch (error) {
        console.error("Firebase sign-in token could not be verified:", error.message);
        throw Object.assign(new Error("Unable to verify this sign-in."), { status: 401, cause: error });
    }
    if (claims.email_verified !== true || typeof claims.email !== "string") throw Object.assign(new Error("A verified Google account is required."), { status: 401 });
    return claims;
}

async function makeUser(claims, profile = {}) {
    const email = claims.email.trim().toLowerCase();
    const existing = await userModel.findOne({ email }).select("username");
    const emailName = email.split("@")[0].replace(/[^a-z0-9._]/g, "").slice(0, 20) || "creator";
    const username = existing?.username || `${emailName}_${createHash("sha256").update(email).digest("hex").slice(0, 10)}`;
    return userModel.findOneAndUpdate(
        { email },
        { $set: {
            name: typeof profile.name === "string" ? profile.name.slice(0, 100) : claims.name || emailName,
            image: typeof profile.image === "string" ? profile.image.slice(0, 2048) : claims.picture || "",
            username,
        } },
        { returnDocument: "after", upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
}

async function recordLogin(user, context, status, verificationMethod = "google", trustedDevice = null, location = {}) {
    await loginEventModel.create({
        user: user?._id,
        email: user?.email || "",
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        browser: context.browser,
        browserVersion: context.browserVersion,
        operatingSystem: context.operatingSystem,
        deviceType: context.deviceType,
        deviceModel: context.deviceModel,
        ...location,
        status,
        verificationMethod,
        trustedDevice: trustedDevice?._id || null,
    });
}

function responseUser(user, theme = getLoginTheme()) {
    const data = user.toObject();
    return { ...data, loginTheme: user.themePreference || theme };
}

export async function login(req, res) {
    let context;
    let user;
    try {
        const claims = await verifiedClaims(req);
        context = requestDeviceContext(req);
        if (emailOtpRequired() && (!context.deviceId || !context.fingerprint)) return res.status(400).json({ message: "This browser could not create a trusted device ID. Check browser storage and try again." });
        user = await makeUser(claims, req.body || {});
        const location = await lookupIpLocation(context.ipAddress);
        const trusted = context.fingerprint
            ? await trustedDeviceModel.findOne({ user: user._id, fingerprint: context.fingerprint, revokedAt: null, trustedUntil: { $gt: new Date() } })
            : null;
        if (!emailOtpRequired() || trusted) {
            if (trusted) await trustedDeviceModel.updateOne({ _id: trusted._id }, { $set: { lastUsedAt: new Date(), ipAddress: context.ipAddress, ...location } });
            await recordLogin(user, context, "verified", "google", trusted, location);
            return res.status(200).json({ message: "Account ready.", user: responseUser(user) });
        }
        if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM || !process.env.LOGIN_OTP_SECRET) {
            await recordLogin(user, context, "failed", "none", null, location);
            return res.status(503).json({ message: "Email verification is required, but the mail provider is not configured on this server." });
        }

        const activeChallenge = await loginChallengeModel.findOne({ user: user._id, fingerprint: context.fingerprint, status: "pending", expiresAt: { $gt: new Date() } }).sort({ createdAt: -1 });
        if (activeChallenge) return res.status(202).json({ requiresOtp: true, challengeId: String(activeChallenge._id), maskedEmail: user.email.replace(/^(.).+(@.*)$/, "$1••••$2") });
        const recentChallenges = await loginEventModel.countDocuments({ user: user._id, status: "otp_required", loginAt: { $gt: new Date(Date.now() - 60 * 60 * 1000) } });
        if (recentChallenges >= 5) {
            await recordLogin(user, context, "failed", "none", null, location);
            return res.status(429).json({ message: "Too many verification emails were requested. Try again in an hour." });
        }

        const code = String(randomInt(100000, 1000000));
        const challenge = await loginChallengeModel.create({
            user: user._id,
            fingerprint: context.fingerprint,
            codeHash: hashLoginCode(code),
            expiresAt: new Date(Date.now() + 10 * 60 * 1000),
            context: { ...context, ...location },
        });
        try {
            await sendLoginCode(user.email, code);
        } catch (mailError) {
            challenge.status = "locked";
            await challenge.save();
            await recordLogin(user, context, "failed", "none", null, location);
            console.error("Login OTP delivery failed:", mailError.message);
            return res.status(502).json({ message: "Unable to send the sign-in code. Try again shortly." });
        }
        await recordLogin(user, context, "otp_required", "none", null, location);
        return res.status(202).json({ requiresOtp: true, challengeId: String(challenge._id), maskedEmail: user.email.replace(/^(.).+(@.*)$/, "$1••••$2") });
    } catch (error) {
        console.error("Account sign-in failed:", error.message);
        const status = Number(error.status) || 500;
        const message = error.status ? error.message : "Account setup is temporarily unavailable. Check the API database connection and try again.";
        return res.status(status).json({ message });
    }
}

export async function verifyLoginOtp(req, res) {
    if (!/^[a-f\d]{24}$/i.test(String(req.body?.challengeId || ""))) return res.status(400).json({ message: "Sign-in challenge is invalid. Sign in again to request a new code." });
    let context;
    let user;
    try {
        const claims = await verifiedClaims(req);
        context = requestDeviceContext(req);
        user = await userModel.findOne({ email: claims.email.toLowerCase() });
        const challenge = await loginChallengeModel.findOne({ _id: req.body?.challengeId, user: user?._id, status: "pending", expiresAt: { $gt: new Date() } });
        if (!user || !challenge) return res.status(400).json({ message: "This sign-in code has expired. Sign in again to request a new one." });
        if (challenge.fingerprint !== context.fingerprint || !context.fingerprint) return res.status(403).json({ message: "This code was requested by a different browser or network. Sign in again on this device." });
        if (challenge.attempts >= 5) {
            challenge.status = "locked";
            await challenge.save();
            await recordLogin(user, context, "otp_failed", "email_otp", null, challenge.context || {});
            return res.status(429).json({ message: "Too many incorrect codes. Sign in again to request another code." });
        }
        const submitted = hashLoginCode(String(req.body?.code || ""));
        const expected = Buffer.from(challenge.codeHash, "hex");
        const received = Buffer.from(submitted, "hex");
        if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
            challenge.attempts += 1;
            if (challenge.attempts >= 5) challenge.status = "locked";
            await challenge.save();
            await recordLogin(user, context, "otp_failed", "email_otp", null, challenge.context || {});
            return res.status(challenge.attempts >= 5 ? 429 : 400).json({ message: challenge.attempts >= 5 ? "Too many incorrect codes. Sign in again to request another code." : "That code is not correct. Check your email and try again." });
        }

        challenge.status = "verified";
        await challenge.save();
        const trustedDays = Math.min(90, Math.max(1, Number(process.env.TRUSTED_DEVICE_DAYS) || 30));
        const trustedDevice = await trustedDeviceModel.findOneAndUpdate(
            { user: user._id, fingerprint: context.fingerprint },
            { $set: {
                name: `${context.browser} on ${context.operatingSystem}`.slice(0, 100),
                browser: context.browser,
                browserVersion: context.browserVersion,
                operatingSystem: context.operatingSystem,
                deviceType: context.deviceType,
                deviceModel: context.deviceModel,
                ipAddress: context.ipAddress,
                ...(challenge.context || {}),
                lastUsedAt: new Date(),
                trustedUntil: new Date(Date.now() + trustedDays * 24 * 60 * 60 * 1000),
                revokedAt: null,
            }, $setOnInsert: { firstUsedAt: new Date() } },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
        );
        await recordLogin(user, context, "verified", "email_otp", trustedDevice, challenge.context || {});
        return res.status(200).json({ message: "Sign-in verified.", user: responseUser(user) });
    } catch (error) {
        console.error("Login OTP verification failed:", error.message);
        return res.status(error.status || 500).json({ message: error.status ? error.message : "Unable to verify this sign-in." });
    }
}

export async function updateProfile(req, res) {
    const { channelName, description, themePreference } = req.body;
    if (channelName !== undefined && (typeof channelName !== "string" || channelName.length > 60)) return res.status(400).json({ message: "Channel name must be 60 characters or fewer." });
    if (description !== undefined && (typeof description !== "string" || description.length > 1000)) return res.status(400).json({ message: "Description must be 1,000 characters or fewer." });
    if (themePreference !== undefined && !["light", "dark", null].includes(themePreference)) return res.status(400).json({ message: "Choose a valid theme preference." });
    try {
        const updates = {};
        if (channelName !== undefined) updates.channelName = channelName.trim();
        if (description !== undefined) updates.description = description.trim();
        if (themePreference !== undefined) updates.themePreference = themePreference;
        const updatedProfile = await userModel.findByIdAndUpdate(req.account._id, { $set: updates }, { returnDocument: "after" });
        return res.status(200).json({ message: "Profile updated.", user: updatedProfile });
    } catch (error) {
        console.error("Profile update failed:", error.message);
        return res.status(500).json({ message: "Unable to update this profile." });
    }
}

export async function getLoginHistory(req, res) {
    try {
        const loginEvents = await loginEventModel.find({ user: req.account._id }).sort({ loginAt: -1 }).limit(100).lean();
        return res.status(200).json({ loginEvents });
    } catch (error) {
        console.error("Login history lookup failed:", error.message);
        return res.status(500).json({ message: "Unable to load login history." });
    }
}

export async function getTrustedDevices(req, res) {
    try {
        const devices = await trustedDeviceModel.find({ user: req.account._id }).sort({ lastUsedAt: -1 }).lean();
        return res.status(200).json({ devices });
    } catch (error) {
        console.error("Trusted device lookup failed:", error.message);
        return res.status(500).json({ message: "Unable to load trusted devices." });
    }
}

export async function revokeTrustedDevice(req, res) {
    try {
        const result = await trustedDeviceModel.updateOne({ _id: req.params.deviceId, user: req.account._id }, { $set: { revokedAt: new Date() } });
        return result.matchedCount ? res.status(200).json({ message: "Device access revoked." }) : res.status(404).json({ message: "Trusted device not found." });
    } catch (error) {
        console.error("Trusted device revoke failed:", error.message);
        return res.status(500).json({ message: "Unable to revoke this device." });
    }
}
