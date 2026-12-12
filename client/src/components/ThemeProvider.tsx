"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { API, useAuth } from "@/lib/AuthContext";

type Theme = "light" | "dark";
const ThemeContext = createContext<{ theme: Theme; toggleTheme: () => void }>({ theme: "light", toggleTheme: () => {} });

export function ThemeProvider({ children }: { children: React.ReactNode }) {
    const { user, setUser } = useAuth();
    const [theme, setTheme] = useState<Theme>("light");

    useEffect(() => {
        let stored = "";
        try { stored = localStorage.getItem("youutube-theme") || localStorage.getItem("youtube-theme") || ""; } catch { /* Browser storage can be unavailable. */ }
        const requested = user?.themePreference || user?.loginTheme || stored;
        const initial: Theme = requested === "dark" || requested === "light" ? requested : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
        queueMicrotask(() => setTheme(initial));
        document.documentElement.classList.toggle("dark", initial === "dark");
    }, [user?.themePreference, user?.loginTheme]);

    function toggleTheme() {
        const next: Theme = theme === "dark" ? "light" : "dark";
        setTheme(next);
        try { localStorage.setItem("youutube-theme", next); } catch { /* Browser storage can be unavailable. */ }
        document.documentElement.classList.toggle("dark", next === "dark");
        if (user?._id) {
            API.patch("/api/auth/profile", { themePreference: next })
                .then((response) => setUser(response.data.user))
                .catch((error) => console.error("Theme preference could not be saved:", error));
        }
    }

    return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
