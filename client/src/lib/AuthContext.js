"use client"

import { createContext, useCallback, useContext, useEffect, useState } from "react"
import axios from "axios"
import { browserLocalPersistence, onAuthStateChanged, setPersistence, signInWithPopup, signOut } from "firebase/auth"
import { toast } from "sonner"
import { auth, provider } from "./firebase"

const AuthContext = createContext(/** @type {any} */ (null))
const configuredBackendUrl = process.env.NEXT_PUBLIC_BACKEND_URL?.trim() || ""
const productionApiError = process.env.NODE_ENV !== "production"
    ? ""
    : !configuredBackendUrl
        ? "The live API address is not configured. Set NEXT_PUBLIC_BACKEND_URL to your deployed API URL."
        : !/^https:\/\//i.test(configuredBackendUrl)
            ? "The live API address must use HTTPS. Update NEXT_PUBLIC_BACKEND_URL in the web deployment settings."
            : ""

export const API = axios.create({
    baseURL: configuredBackendUrl || (process.env.NODE_ENV === "production" ? "" : "http://localhost:1000"),
    withCredentials: true,
    timeout: 20000,
    timeoutErrorMessage: "The server did not respond in time.",
})

function waitForToken(promise, timeoutMs = 10000) {
    let timer
    const timeout = new Promise((_, reject) => {
        timer = window.setTimeout(() => reject(new Error("Firebase sign-in is taking too long. Check your connection and try again.")), timeoutMs)
    })
    return Promise.race([promise, timeout]).finally(() => window.clearTimeout(timer))
}

function getDeviceId() {
    try {
        const storageKey = "youutube-device-id"
        let deviceId = localStorage.getItem(storageKey)
        if (!deviceId) {
            deviceId = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
            localStorage.setItem(storageKey, deviceId)
        }
        return deviceId
    } catch {
        return ""
    }
}

const profileStorageKey = "youutube-account-profile";

function readCachedProfile(email) {
    try {
        const profile = JSON.parse(localStorage.getItem(profileStorageKey) || "null");
        if (!profile || typeof profile !== "object" || !profile._id || !profile.email) return null;
        return String(profile.email).toLowerCase() === String(email || "").toLowerCase() ? profile : null;
    } catch {
        return null;
    }
}

function cacheProfile(profile) {
    if (!profile?._id || !profile?.email) return;
    const safeProfile = {
        _id: String(profile._id),
        email: String(profile.email),
        name: typeof profile.name === "string" ? profile.name : "",
        image: typeof profile.image === "string" ? profile.image : "",
        username: typeof profile.username === "string" ? profile.username : "",
        channelId: profile.channelId ? String(profile.channelId) : "",
        channelName: typeof profile.channelName === "string" ? profile.channelName : "",
        description: typeof profile.description === "string" ? profile.description : "",
        themePreference: profile.themePreference === "dark" || profile.themePreference === "light" ? profile.themePreference : null,
    };
    try { localStorage.setItem(profileStorageKey, JSON.stringify(safeProfile)); } catch { /* Browser storage may be disabled. */ }
}

function clearCachedProfile() {
    try { localStorage.removeItem(profileStorageKey); } catch { /* Browser storage may be disabled. */ }
}

API.interceptors.request.use(async (config) => {
    if (process.env.NODE_ENV === "production" && productionApiError) throw new Error(productionApiError)
    const deviceId = getDeviceId()
    if (deviceId) config.headers["X-Device-Id"] = deviceId
    const firebaseUser = auth.currentUser
    if (firebaseUser) {
        config.headers.Authorization = `Bearer ${await waitForToken(firebaseUser.getIdToken())}`
    }
    return config
})

function getSignInErrorMessage(error) {
    const code = error?.code
    const rejectedHost = typeof window === "undefined" ? "this website’s hostname" : `“${window.location.hostname}”`
    const messages = {
        "auth/unauthorized-domain": `Firebase rejected ${rejectedHost}. Add that hostname under Firebase Authentication → Settings → Authorized domains, then try again.`,
        "auth/invalid-api-key": "Firebase sign-in is not configured for this deployment. Check the public Firebase web app settings.",
        "auth/configuration-not-found": "Firebase sign-in is not enabled for this deployment. Check the Firebase project and Google provider settings.",
        "auth/operation-not-allowed": "Google sign-in is disabled for this Firebase project. Enable the Google provider in Firebase Authentication.",
        "auth/popup-blocked": "Your browser blocked the Google sign-in popup. Allow popups for this site and try again.",
        "auth/popup-closed-by-user": "The Google sign-in window was closed before signup finished.",
        "auth/network-request-failed": "Firebase could not connect. Check your network and try again.",
    }
    return messages[code] || `Google sign-in failed${code ? ` (${code})` : ". Check your Firebase settings and try again."}`
}

function getAccountSetupErrorMessage(error) {
    if (error?.response?.data?.message === "Unable to verify this sign-in.") {
        return "The API could not verify this Firebase token. Check that FIREBASE_PROJECT_ID on the API matches NEXT_PUBLIC_FIREBASE_PROJECT_ID on the web service, then inspect the API logs."
    }
    if (error?.response?.data?.message) return error.response.data.message
    if (error?.code === "ECONNABORTED") {
        return "The YouuTube API timed out. Check that the Render API service is running and can connect to MongoDB."
    }
    if (!error?.response || error?.code === "ERR_NETWORK") {
        const apiUrl = API.defaults.baseURL
        return `The YouuTube API${apiUrl ? ` at ${apiUrl}` : ""} could not be reached. Check NEXT_PUBLIC_BACKEND_URL on the web service, CLIENT_URL on the API service, and MONGO_URI on the API service.`
    }
    return "The backend could not finish setting up your account. Check the API service logs and try again."
}

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null)
    const [loading, setLoading] = useState(true)
    const [authError, setAuthError] = useState("")
    const [securityChallenge, setSecurityChallenge] = useState(null)

    useEffect(() => {
        if (user?.email && auth.currentUser?.email?.toLowerCase() === user.email.toLowerCase()) cacheProfile(user)
    }, [user])

    useEffect(() => {
        let active = true
        let authRevision = 0
        let initialAuthCallback = true
        const startupTimer = window.setTimeout(() => {
            if (!active || !initialAuthCallback) return
            setAuthError("Sign-in is taking longer than expected. Check your connection and try again.")
            setLoading(false)
        }, 15000)
        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
            const callbackRevision = ++authRevision
            const isInitialCallback = initialAuthCallback
            initialAuthCallback = false
            if (isInitialCallback) window.clearTimeout(startupTimer)
            if (!firebaseUser) {
                clearCachedProfile()
                if (active) {
                    setUser(null)
                    setSecurityChallenge(null)
                    setAuthError("")
                    setLoading(false)
                }
                return
            }

            const cachedProfile = readCachedProfile(firebaseUser.email)
            if (active && cachedProfile) {
                setUser(cachedProfile)
                setLoading(false)
            }

            try {
                const response = await API.post("/api/auth/login", {
                    email: firebaseUser.email,
                    name: firebaseUser.displayName,
                    image: firebaseUser.photoURL || "https://github.com/shadcn.png",
                })
                if (!active || callbackRevision !== authRevision) return
                if (response.data?.requiresOtp) {
                    clearCachedProfile()
                    if (active) {
                        setSecurityChallenge({ challengeId: response.data.challengeId, maskedEmail: response.data.maskedEmail })
                        setUser(null)
                        setAuthError("")
                        setLoading(false)
                    }
                    toast.info("Check your email for a sign-in verification code.")
                    return
                }
                if (!response.data?.user) throw new Error("The backend did not return an account")
                cacheProfile(response.data.user)
                if (active) {
                    setSecurityChallenge(null)
                    setUser(response.data.user)
                    setAuthError("")
                    if (!isInitialCallback) {
                        const isNewAccount = firebaseUser.metadata?.creationTime === firebaseUser.metadata?.lastSignInTime
                        toast.success(isNewAccount ? "Your YouuTube account is ready." : "You are signed in.")
                    }
                }
            } catch (error) {
                console.error("Unable to sync your account:", error)
                if (active && callbackRevision === authRevision) {
                    const status = error?.response?.status
                    const sessionIsRejected = [401, 403, 429, 502, 503].includes(status)
                    if (sessionIsRejected) clearCachedProfile()
                    if (!cachedProfile || sessionIsRejected) setUser(null)
                    const message = error?.message?.includes("Firebase sign-in is taking too long")
                        ? error.message
                        : productionApiError
                            ? productionApiError
                            : cachedProfile && !sessionIsRejected
                                ? "Your account is still signed in, but the server could not refresh your profile. Some account actions may be unavailable until the connection returns."
                                : getAccountSetupErrorMessage(error)
                    setAuthError(message)
                    if (!isInitialCallback) toast.error(message)
                }
            } finally {
                if (active && callbackRevision === authRevision) setLoading(false)
            }
        })

        return () => {
            active = false
            window.clearTimeout(startupTimer)
            unsubscribe()
        }
    }, [])

    function login(userData) {
        setUser(userData)
    }

    async function logout() {
        try {
            await signOut(auth)
        } catch (error) {
            console.error("Unable to sign out:", error)
        } finally {
            setUser(null)
            clearCachedProfile()
            setSecurityChallenge(null)
            toast.success("You have signed out.")
        }
    }

    async function verifySecurityCode(code) {
        if (!securityChallenge?.challengeId) throw new Error("The sign-in verification has expired.")
        const response = await API.post("/api/auth/otp/verify", { challengeId: securityChallenge.challengeId, code })
        if (!response.data?.user) throw new Error("The server did not return the verified account.")
        setUser(response.data.user)
        setSecurityChallenge(null)
        setAuthError("")
        toast.success("Sign-in verified. Welcome to YouuTube.")
    }

    const handleSignin = useCallback(async () => {
        try {
            setAuthError("")
            setLoading(true)
            await setPersistence(auth, browserLocalPersistence)
            await signInWithPopup(auth, provider)
            // onAuthStateChanged syncs the Firebase identity with the API.
        } catch (error) {
            console.error("Unable to sign in:", error)
            setAuthError(getSignInErrorMessage(error))
            if (error?.code === "auth/popup-closed-by-user") toast.info("Sign-in was cancelled.")
            else toast.error(getSignInErrorMessage(error))
            setLoading(false)
        }
    }, [])

    return (
        <AuthContext.Provider value={{ user, setUser, loading, authError, setAuthError, handleSignin, logout, login, securityChallenge, verifySecurityCode }}>
            {children}
        </AuthContext.Provider>
    )
}

export const useAuth = () => useContext(AuthContext)
