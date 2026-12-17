"use client";

import Link from "next/link";
import { ArrowUpRight, LockKeyhole, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { useStudio } from "@/components/studio/StudioFrame";

export default function StudioSettings() {
    const { overview } = useStudio();
    if (!overview) return null;
    const settings = [
        { title: "Channel details", description: "Update your channel name, description, and artwork.", href: "/studio/customization", icon: SlidersHorizontal, label: "Open customization" },
        { title: "Account security", description: "Review your sessions, trusted devices, and recent sign-ins.", href: "/security", icon: ShieldCheck, label: "Open security" },
        { title: "Membership and billing", description: "Check your current plan and payment history.", href: "/membership", icon: LockKeyhole, label: "Open membership" },
    ];

    return <div className="space-y-6">
        <header><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Preferences and account</p><h2 className="mt-1 text-2xl font-bold tracking-tight">Settings</h2><p className="mt-1 text-sm text-muted-foreground">Manage the controls this version of YouuTube supports.</p></header>
        <section className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {settings.map(({ title, description, href, icon: Icon, label }) => <Link key={href} href={href} className="group flex min-w-0 items-center gap-4 p-4 transition-colors hover:bg-muted/40 sm:p-5"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><Icon className="size-4" /></span><span className="min-w-0 flex-1"><span className="block font-semibold">{title}</span><span className="mt-1 block text-sm leading-5 text-muted-foreground">{description}</span></span><span className="hidden shrink-0 items-center gap-1 text-xs font-semibold text-primary sm:inline-flex">{label}<ArrowUpRight className="size-3.5" /></span><ArrowUpRight className="size-4 shrink-0 text-muted-foreground sm:hidden" /></Link>)}
        </section>
        <p className="rounded-xl bg-muted/40 p-4 text-xs leading-5 text-muted-foreground">Settings that require a billing provider or account-security verification are managed on their dedicated pages and are not duplicated here.</p>
    </div>;
}
