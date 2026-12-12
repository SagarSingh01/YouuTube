"use client";

import { useState } from "react";
import { Sparkles } from "lucide-react";
import Category from "@/components/Category";
import Videogrid from "@/components/Videogrid";

export default function HomeFeed() {
    const [category, setCategory] = useState("All");
    return <main className="min-h-[calc(100vh-4rem)] flex-1 px-4 py-5 md:ml-56 md:px-6">
        <header className="mb-2 flex items-center gap-3 sm:mb-3">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Sparkles className="size-5" /></span>
            <div><p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Discover</p><h1 className="text-lg font-bold tracking-tight sm:text-xl">Videos for you</h1></div>
        </header>
        <Category selected={category} onSelect={setCategory} />
        <Videogrid category={category} />
    </main>;
}
