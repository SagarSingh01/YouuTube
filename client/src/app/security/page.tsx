"use client";

import { useEffect, useState } from "react";
import { Laptop2, Loader2, MapPin, ShieldAlert, ShieldCheck, Smartphone, Tablet, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { API, useAuth } from "@/lib/AuthContext";
import { ActionConfirmDialog } from "@/components/ActionConfirmDialog";

type Device = { _id: string; name: string; browser: string; browserVersion: string; operatingSystem: string; deviceType: string; deviceModel: string; ipAddress: string; city: string; state: string; country: string; trustedUntil: string; lastUsedAt: string; revokedAt?: string | null };
type LoginEvent = { _id: string; browser: string; browserVersion: string; operatingSystem: string; deviceType: string; ipAddress: string; city: string; state: string; country: string; status: string; loginAt: string };

export default function SecurityPage() {
    const { user, loading: authLoading } = useAuth();
    const [devices, setDevices] = useState<Device[]>([]);
    const [events, setEvents] = useState<LoginEvent[]>([]);
    const [loading, setLoading] = useState(true);
    const [revoking, setRevoking] = useState("");
    const [pendingDevice, setPendingDevice] = useState<Device | null>(null);

    useEffect(() => {
        if (authLoading || !user?._id) return;
        let active = true;
        Promise.all([API.get("/api/auth/security/devices"), API.get("/api/auth/security/logins")])
            .then(([deviceResponse, eventResponse]) => { if (active) { setDevices(deviceResponse.data.devices || []); setEvents(eventResponse.data.loginEvents || []); } })
            .catch(() => toast.error("Account security information could not be loaded."))
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [authLoading, user?._id]);

    async function revoke(deviceId: string) {
        setRevoking(deviceId);
        try {
            await API.delete(`/api/auth/security/devices/${deviceId}`);
            setDevices((items) => items.map((item) => item._id === deviceId ? { ...item, revokedAt: new Date().toISOString() } : item));
            toast.success("Device access revoked.");
            return true;
        } catch { toast.error("Could not revoke this device."); return false; }
        finally { setRevoking(""); }
    }

    function locationLine(item: { city?: string; state?: string; country?: string; ipAddress?: string }) {
        const place = [item.city, item.state, item.country].filter(Boolean).join(", ");
        return [place || "Location unavailable", item.ipAddress].filter(Boolean).join(" · ");
    }

    return <main className="min-h-[calc(100dvh-4rem)] bg-background px-4 py-8 md:ml-56 md:px-7"><div className="mx-auto max-w-5xl">
        <header className="mb-7"><span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.15em] text-primary"><ShieldCheck className="size-4" /> Account security</span><h1 className="mt-2 text-3xl font-bold">Your sign-in activity</h1><p className="mt-1 text-sm text-muted-foreground">Review login attempts and devices trusted for email verification.</p></header>
        {!authLoading && !user ? <section className="rounded-3xl border border-border bg-card p-7 text-center"><h2 className="font-semibold">Sign in to review account security</h2><Button className="mt-4 rounded-full" onClick={() => window.dispatchEvent(new Event("youtube:sign-in"))}>Sign in</Button></section> : loading ? <div className="space-y-3">{[1,2,3].map((key) => <div key={key} className="h-24 animate-pulse rounded-2xl bg-muted" />)}</div> : <>
            <section className="rounded-3xl border border-border bg-card p-5 sm:p-6"><div className="mb-4"><h2 className="text-lg font-semibold">Trusted devices</h2><p className="mt-1 text-sm text-muted-foreground">New devices and IP addresses can require email verification when OTP protection is enabled.</p></div>{devices.length ? <div className="divide-y divide-border">{devices.map((device) => {
                const Icon = device.deviceType === "Mobile" ? Smartphone : device.deviceType === "Tablet" ? Tablet : Laptop2;
                return <article key={device._id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center"><span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted"><Icon className="size-5" /></span><div className="min-w-0 flex-1"><p className="font-medium">{device.name || `${device.browser} on ${device.operatingSystem}`}</p><p className="mt-1 text-xs text-muted-foreground">{locationLine(device)}</p><p className="mt-1 text-xs text-muted-foreground">Last used {new Date(device.lastUsedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })} · trusted until {new Date(device.trustedUntil).toLocaleDateString("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" })}</p></div>{device.revokedAt ? <span className="rounded-full bg-muted px-3 py-1.5 text-xs text-muted-foreground">Revoked</span> : <Button variant="outline" disabled={revoking === device._id} onClick={() => setPendingDevice(device)} className="cursor-pointer rounded-full text-destructive hover:bg-destructive/10">{revoking === device._id ? <Loader2 className="mr-2 size-4 animate-spin" /> : <Trash2 className="mr-2 size-4" />}Revoke</Button>}</article>;
            })}</div> : <p className="rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">No trusted devices yet. OTP device trust is available when server email verification is enabled.</p>}</section>

            <section className="mt-6 rounded-3xl border border-border bg-card p-5 sm:p-6"><div className="mb-4"><h2 className="text-lg font-semibold">Recent sign-ins</h2><p className="mt-1 text-sm text-muted-foreground">Up to 100 recent sign-in and verification events.</p></div>{events.length ? <div className="divide-y divide-border">{events.map((event) => <article key={event._id} className="flex gap-3 py-4"><span className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ${event.status === "verified" ? "bg-emerald-500/10 text-emerald-600" : "bg-amber-500/10 text-amber-600"}`}>{event.status === "verified" ? <ShieldCheck className="size-4" /> : <ShieldAlert className="size-4" />}</span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-medium">{event.browser} {event.browserVersion} · {event.operatingSystem}</p><span className="rounded-full bg-muted px-2.5 py-1 text-[11px] capitalize text-muted-foreground">{event.status.replaceAll("_", " ")}</span></div><p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="size-3" />{locationLine(event)}</p><time className="mt-1 block text-xs text-muted-foreground">{new Date(event.loginAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })}</time></div></article>)}</div> : <p className="rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">No sign-in events yet.</p>}</section>
        </>}
    </div><ActionConfirmDialog open={Boolean(pendingDevice)} onOpenChange={(open) => { if (!open) setPendingDevice(null); }} title="Revoke this trusted device?" description={pendingDevice ? `${pendingDevice.name || `${pendingDevice.browser} on ${pendingDevice.operatingSystem}`} will need verification again next time it signs in.` : "This device will need verification again next time it signs in."} confirmLabel="Revoke device" onConfirm={async () => pendingDevice ? await revoke(pendingDevice._id) : false} /></main>;
}
