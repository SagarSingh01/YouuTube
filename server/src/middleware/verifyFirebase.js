import jwt from "jsonwebtoken";
import userModel from "../models/user.model.js";
import trustedDeviceModel from "../models/trustedDevice.model.js";
import { emailOtpRequired, requestDeviceContext } from "../services/loginSecurity.js";

const projectId = process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "youutube-20e41";
const certificatesUrl = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
let certificates = null;
let certificatesExpireAt = 0;
let certificatesRequest = null;

async function getCertificates() {
    if (certificates && Date.now() < certificatesExpireAt) return certificates;
    if (!certificatesRequest) {
        certificatesRequest = fetch(certificatesUrl)
            .then(async (response) => {
                if (!response.ok) throw new Error("Firebase signing certificates are unavailable.");
                const values = await response.json();
                const cacheControl = response.headers.get("cache-control") || "";
                const maxAge = Number(cacheControl.match(/max-age=(\d+)/)?.[1] || 3600);
                certificates = values;
                certificatesExpireAt = Date.now() + Math.max(60, maxAge - 60) * 1000;
                return values;
            })
            .finally(() => { certificatesRequest = null; });
    }
    return certificatesRequest;
}

export async function verifyFirebaseIdToken(token) {
    return new Promise((resolve, reject) => {
        jwt.verify(token, (header, done) => {
            if (header.alg !== "RS256" || typeof header.kid !== "string") {
                done(new Error("Unsupported Firebase token signature."));
                return;
            }
            getCertificates()
                .then((values) => {
                    const certificate = values[header.kid];
                    if (!certificate) throw new Error("Unknown Firebase token signer.");
                    done(null, certificate);
                })
                .catch(done);
        }, {
            algorithms: ["RS256"],
            audience: projectId,
            issuer: `https://securetoken.google.com/${projectId}`,
        }, (error, decoded) => {
            if (error || !decoded || typeof decoded === "string") {
                reject(error || new Error("Invalid Firebase token."));
                return;
            }
            resolve(decoded);
        });
    });
}

async function verifyFirebase(request, _response, next) {
    const authorization = request.headers.authorization || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) return next(Object.assign(new Error("Sign in to continue."), { status: 401 }));

    try {
        const claims = await verifyFirebaseIdToken(token);
        if (claims.email_verified !== true || typeof claims.email !== "string") {
            return next(Object.assign(new Error("A verified Firebase account is required."), { status: 401 }));
        }
        const account = await userModel.findOne({ email: claims.email.toLowerCase() });
        if (!account) return next(Object.assign(new Error("Account not found."), { status: 401 }));
        if (emailOtpRequired()) {
            const { fingerprint } = requestDeviceContext(request);
            const trusted = fingerprint && await trustedDeviceModel.exists({ user: account._id, fingerprint, revokedAt: null, trustedUntil: { $gt: new Date() } });
            if (!trusted) return next(Object.assign(new Error("Verify this browser with the email code sent at sign-in."), { status: 403 }));
        }
        request.account = account;
        request.firebaseClaims = claims;
        return next();
    } catch (error) {
        console.error("Firebase token verification failed:", error.message);
        return next(Object.assign(new Error("Your sign-in has expired. Sign in again."), { status: 401 }));
    }
}

export default verifyFirebase;

export async function optionalFirebase(request, _response, next) {
    const authorization = request.headers.authorization || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) return next();

    try {
        const claims = await verifyFirebaseIdToken(token);
        if (claims.email_verified === true && typeof claims.email === "string") {
            const account = await userModel.findOne({ email: claims.email.toLowerCase() });
            if (account && emailOtpRequired()) {
                const { fingerprint } = requestDeviceContext(request);
                const trusted = fingerprint && await trustedDeviceModel.exists({ user: account._id, fingerprint, revokedAt: null, trustedUntil: { $gt: new Date() } });
                if (trusted) request.account = account;
            } else request.account = account;
        }
        return next();
    } catch {
        return next();
    }
}
