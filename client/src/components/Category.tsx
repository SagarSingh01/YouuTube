"use client";

import { Button } from "./ui/button";

export const videoCategories = ["All", "Music", "Gaming", "Movies", "News", "Sports", "Technology", "Comedy", "Education", "Science", "Travel", "Food", "Fashion", "People & Blogs", "Entertainment", "Autos & Vehicles", "Pets & Animals", "Howto & Style"];

export default function Category({ selected, onSelect }: { selected: string; onSelect: (category: string) => void }) {
    return <nav aria-label="Video categories" className="sticky top-16 z-20 -mx-4 mb-5 flex gap-2 overflow-x-auto bg-background/95 px-4 py-3 backdrop-blur [scrollbar-width:none] md:mx-0 md:mb-6 md:px-0">
        {videoCategories.map((category) => <Button key={category} variant={selected === category ? "default" : "secondary"} className="h-9 shrink-0 cursor-pointer rounded-full px-4 text-sm" aria-pressed={selected === category} onClick={() => onSelect(category)}>{category}</Button>)}
    </nav>;
}
