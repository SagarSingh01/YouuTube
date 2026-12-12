"use client";

import { useState } from "react";
import Category from "@/components/Category";
import Videogrid from "@/components/Videogrid";
import { Compass } from "lucide-react";

export default function ExplorePage() {
  const [category, setCategory] = useState("All");
  return <main className="min-h-[calc(100dvh-4rem)] bg-background px-4 py-5 md:ml-56 md:px-6">
    <header className="mb-5 flex items-center gap-3"><span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Compass className="size-5"/></span><div><h1 className="text-xl font-bold sm:text-2xl">Explore</h1><p className="text-sm text-muted-foreground">Find something worth watching.</p></div></header>
    <Category selected={category} onSelect={setCategory}/><Videogrid category={category}/>
  </main>;
}
