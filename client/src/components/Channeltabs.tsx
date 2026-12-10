
"use client";

import { useState } from "react";
import { Button } from "./ui/button";

const tabs = [
    { id: "home", label: "Home" },
    { id: "videos", label: "Videos" },
    { id: "shorts", label: "Shorts" },
    { id: "playlists", label: "Playlists" },
    { id: "community", label: "Community" },
    { id: "about", label: "About" },
];

interface ChanneltabsProps {
    activeTab?: string;
    onTabChange?: (tab: string) => void;
}

function Channeltabs({
    activeTab: controlledTab,
    onTabChange,
}: ChanneltabsProps) {
    const [internalTab, setInternalTab] = useState("videos");

    // Supports both controlled and uncontrolled usage.
    const activeTab = controlledTab ?? internalTab;

    const handleTabChange = (tab: string) => {
        setInternalTab(tab);
        onTabChange?.(tab);
    };

    return (
        <div className="w-full border-b border-border">
            <div
                role="tablist"
                aria-label="Channel navigation"
                className="scrollbar-hide flex items-center gap-6 overflow-x-auto px-4 sm:gap-8"
            >
                {tabs.map((tab) => {
                    const isActive = activeTab === tab.id;

                    return (
                        <Button
                            key={tab.id}
                            type="button"
                            role="tab"
                            id={`channel-tab-${tab.id}`}
                            aria-selected={isActive}
                            aria-controls={`channel-panel-${tab.id}`}
                            tabIndex={isActive ? 0 : -1}
                            variant="ghost"
                            onClick={() => handleTabChange(tab.id)}
                            className={`relative h-12 shrink-0 cursor-pointer rounded-none px-1 text-sm font-medium hover:bg-transparent ${isActive
                                    ? "text-foreground"
                                    : "text-muted-foreground hover:text-foreground"
                                }`}
                        >
                            {tab.label}

                            <span
                                className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full transition-colors duration-200 ${isActive
                                        ? "bg-foreground"
                                        : "bg-transparent"
                                    }`}
                            />
                        </Button>
                    );
                })}
            </div>
        </div>
    );
}

export default Channeltabs;