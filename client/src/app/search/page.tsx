"use client";

import SearchResult from "@/components/SearchResult";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

function SearchContent() {
    const searchParams = useSearchParams();
    const query = searchParams.get("q") || "";

    return <SearchResult query={query} />;
}

function Page() {
    return (
        <main className="min-h-screen bg-background text-foreground md:ml-56">
            <Suspense
                fallback={
                    <div className="mx-auto max-w-7xl space-y-5 p-4 sm:p-6">
                        <div className="h-8 w-48 animate-pulse rounded-lg bg-muted" />
                        <div className="h-40 animate-pulse rounded-xl bg-muted" />
                        <div className="h-40 animate-pulse rounded-xl bg-muted" />
                    </div>
                }
            >
                <SearchContent />
            </Suspense>
        </main>
    );
}

export default Page;
