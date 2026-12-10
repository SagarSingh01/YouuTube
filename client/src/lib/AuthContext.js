"use client"

import { useContext, useState } from "react"
import { createContext } from "react"
import axios from 'axios'
import { useEffect } from "react"
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth"
import { auth, provider } from "./firebase"

const AuthContext = createContext()

export const API = axios.create({
    baseURL: process.env.NEXT_PUBLIC_BACKEND_URL,
    withCredentials: true
})

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null)

    function login(userData) {
        setUser(userData)
        localStorage.setItem("user", JSON.stringify(userData))
    }

    async function logout() {
        setUser(null)
        localStorage.removeItem("user")
        try {
            await signOut(auth)
        } catch (error) {
            console.log(error)
        }
    }

    async function handleSignin() {
        try {
            const res = await signInWithPopup(auth, provider)
            const firebaseuser = res.user
            const payload = {
                email: firebaseuser.email,
                name: firebaseuser.displayName,
                image: firebaseuser.photoURL || "https://github.com/shadcn.png"
            }
            const response = await API.post("/api/auth/login", payload)
            login(response?.data.user)
        } catch (error) {
            console.log(error)
        }
    }

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, async (firebaseuser) => {
            if (firebaseuser) {
                try {
                    const payload = {
                        email: firebaseuser.email,
                        name: firebaseuser.displayName,
                        image: firebaseuser.photoURL || "https://github.com/shadcn.png"
                    }
                    const response = await API.post("/api/auth/login", payload)
                    login(response?.data.user)
                } catch (error) {
                    console.log(error)
                    logout()
                }
            }
        })
        return () => unsubscribe();
    }, [])

    return (
        <AuthContext.Provider value={{ user, setUser, handleSignin, logout, login }}>
            {children}
        </AuthContext.Provider>
    )
}

export const useAuth = () => useContext(AuthContext)