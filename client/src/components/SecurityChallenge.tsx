"use client";

import { FormEvent, useState } from "react";
import { ArrowLeft, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/lib/AuthContext";

export default function SecurityChallenge() {
    const { securityChallenge, verifySecurityCode, logout } = useAuth();
    const [code, setCode] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    if (!securityChallenge) return null;

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (code.length !== 6 || busy) return;
        setBusy(true);
        setError("");
        try { await verifySecurityCode(code); }
        catch (reason) { setError((reason as { response?: { data?: { message?: string } }; message?: string }).response?.data?.message || (reason as Error).message || "That code could not be verified."); }
        finally { setBusy(false); }
    }

    return <div className="fixed inset-0 z-[100] grid place-items-center bg-black/55 p-4 backdrop-blur-sm" role="presentation">
        <section role="dialog" aria-modal="true" aria-labelledby="otp-title" className="w-full max-w-md rounded-3xl border border-border bg-background p-6 text-foreground shadow-2xl sm:p-8">
            <span className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><ShieldCheck className="size-6" /></span>
            <h2 id="otp-title" className="mt-5 text-2xl font-bold">Verify this sign-in</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">A new browser or network needs a one-time code. We sent a six-digit code to <strong className="text-foreground">{securityChallenge.maskedEmail}</strong>.</p>
            <form onSubmit={submit} className="mt-6 space-y-4">
                <Input value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required aria-label="Six digit email code" placeholder="000000" className="h-14 rounded-2xl text-center text-2xl tracking-[0.4em]" />
                {error && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
                <Button type="submit" disabled={busy || code.length !== 6} className="h-11 w-full rounded-xl">{busy && <Loader2 className="mr-2 size-4 animate-spin" />}Verify and continue</Button>
                <Button type="button" variant="ghost" disabled={busy} onClick={() => void logout()} className="w-full rounded-xl text-muted-foreground"><ArrowLeft className="mr-2 size-4" />Back to sign in</Button>
            </form>
            <p className="mt-4 text-center text-xs text-muted-foreground">The code expires after 10 minutes. You can sign in again to request another.</p>
        </section>
    </div>;
}
