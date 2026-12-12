"use client"

import { createContext, useCallback, useContext, useEffect, useState } from "react"
import axios from "axios"
import { browserLocalPersistence, onAuthStateChanged, setPersistence, signInWithPopup, signOut } from "firebase/auth"
import { toast } from "sonner"
import { auth, provider } from "./firebase"

const AuthContext = createContext(/** @type {any} */ (null))

export const API = axios.create({
    baseURL: process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:1000",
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

API.interceptors.request.use(async (config) => {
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
    const messages = {
        "auth/unauthorized-domain": "This domain is not allowed for Firebase sign-in. Add localhost to Firebase Authentication's Authorized domains.",
        "auth/operation-not-allowed": "Google sign-in is disabled for this Firebase project. Enable the Google provider in Firebase Authentication.",
        "auth/popup-blocked": "Your browser blocked the Google sign-in popup. Allow popups for this site and try again.",
        "auth/popup-closed-by-user": "The Google sign-in window was closed before signup finished.",
        "auth/network-request-failed": "Firebase could not connect. Check your network and try again.",
    }
    return messages[code] || `Google sign-in failed${code ? ` (${code})` : ". Check your Firebase settings and try again."}`
}

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null)
    const [loading, setLoading] = useState(true)
    const [authError, setAuthError] = useState("")
    const [securityChallenge, setSecurityChallenge] = useState(null)

    useEffect(() => {
        let active = true
        let initialAuthCallback = true
        const startupTimer = window.setTimeout(() => {
            if (!active || !initialAuthCallback) return
            setAuthError("Sign-in is taking longer than expected. Check your connection and try again.")
            setLoading(false)
        }, 15000)
        const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
            const isInitialCallback = initialAuthCallback
            initialAuthCallback = false
            if (isInitialCallback) window.clearTimeout(startupTimer)
            if (!firebaseUser) {
                if (active) {
                    setUser(null)
                    setSecurityChallenge(null)
                    setAuthError("")
                    setLoading(false)
                }
                return
            }

            try {
                const response = await API.post("/api/auth/login", {
                    email: firebaseUser.email,
                    name: firebaseUser.displayName,
                    image: firebaseUser.photoURL || "https://github.com/shadcn.png",
                })
                if (response.data?.requiresOtp) {
                    if (active) {
                        setSecurityChallenge({ challengeId: response.data.challengeId, maskedEmail: response.data.maskedEmail })
                        setUser(null)
                        setAuthError("")
                    }
                    toast.info("Check your email for a sign-in verification code.")
                    return
                }
                if (!response.data?.user) throw new Error("The backend did not return an account")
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
                if (active) {
                    setUser(null)
                    const message = error?.response?.data?.message || (error?.message?.includes("Firebase sign-in is taking too long")
                        ? error.message
                        : "Google sign-in succeeded, but account setup failed. Check that the backend and MongoDB are running, then try again.")
                    setAuthError(message)
                    if (!isInitialCallback) toast.error(message)
                }
            } finally {
                if (active) setLoading(false)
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
