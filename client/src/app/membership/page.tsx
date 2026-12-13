"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Check, Crown, Loader2, ShieldCheck, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { API, useAuth } from "@/lib/AuthContext";
import { ActionConfirmDialog } from "@/components/ActionConfirmDialog";

type Period = "monthly" | "quarterly" | "yearly";
type Plan = { name: string; monthly: number; dailyDownloads: number; ads: boolean; features: string[]; prices: Record<Period, number> };
type Payment = { _id: string; plan: string; period: string; amount: number; currency: string; invoiceNumber?: string; status: string; createdAt: string; expiresAt?: string };
type RzpReply = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type CheckoutOptions = { key: string; amount: number; currency: string; name: string; description: string; order_id: string; prefill: { email?: string }; theme: { color: string }; handler: (reply: RzpReply) => void; modal: { ondismiss: () => void }; retry?: { enabled: boolean; max_count: number } };
declare global { interface Window { Razorpay?: new (options: CheckoutOptions) => { open: () => void; on: (event: string, handler: (error: { description?: string; metadata?: { order_id?: string } }) => void) => void }; } }

const periods: { id: Period; label: string }[] = [{ id: "monthly", label: "Monthly" }, { id: "quarterly", label: "Quarterly" }, { id: "yearly", label: "Yearly" }];

export default function MembershipPage() {
    const { user, loading: authLoading } = useAuth();
    const [plans, setPlans] = useState<Plan[]>([]);
    const [payments, setPayments] = useState<Payment[]>([]);
    const [currentPlan, setCurrentPlan] = useState("Free");
    const [expiresAt, setExpiresAt] = useState<string | null>(null);
    const [period, setPeriod] = useState<Period>("monthly");
    const [paymentsConfigured, setPaymentsConfigured] = useState(false);
    const [keyId, setKeyId] = useState("");
    const [busyPlan, setBusyPlan] = useState("");
    const [cancelling, setCancelling] = useState(false);
    const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
    const [loading, setLoading] = useState(true);

    async function finishPayment(reply: RzpReply) {
        try { localStorage.setItem("youutube-pending-payment", JSON.stringify(reply)); } catch { /* Keep the payment response in memory if browser storage is unavailable. */ }
        const verified = await API.post("/api/membership/verify", reply);
        try { localStorage.removeItem("youutube-pending-payment"); } catch { /* Ignore unavailable storage. */ }
        const [membership, history] = await Promise.all([API.get("/api/membership/me"), API.get("/api/membership/history")]);
        setCurrentPlan(membership.data.plan || verified.data.plan || "Free");
        setExpiresAt(membership.data.expiresAt || verified.data.expiresAt || null);
        setPayments(history.data.payments || []);
        toast.success("Payment verified. Your membership is active.");
    }

    useEffect(() => {
        let active = true;
        API.get("/api/membership/plans").then((response) => {
            if (!active) return;
            setPlans(response.data.plans || []);
            setPaymentsConfigured(Boolean(response.data.paymentsConfigured));
            setKeyId(response.data.razorpayKeyId || "");
        }).catch(() => toast.error("Membership plans could not be loaded."));
        return () => { active = false; };
    }, []);

    useEffect(() => {
        if (authLoading) return;
        if (!user?._id) return;
        let active = true;
        Promise.all([API.get("/api/membership/me"), API.get("/api/membership/history")])
            .then(([membership, history]) => {
                if (!active) return;
                setCurrentPlan(membership.data.plan || "Free");
                setExpiresAt(membership.data.expiresAt || null);
                setPayments(history.data.payments || []);
            }).catch(() => toast.error("Your membership details could not be loaded."))
            .finally(() => { if (active) setLoading(false); });
        return () => { active = false; };
    }, [authLoading, user?._id]);

    async function loadCheckout() {
        if (window.Razorpay) return;
        await new Promise<void>((resolve, reject) => {
            const script = document.createElement("script");
            script.src = "https://checkout.razorpay.com/v1/checkout.js";
            script.onload = () => resolve();
            script.onerror = () => reject(new Error("Razorpay checkout did not load."));
            document.body.appendChild(script);
        });
    }

    async function subscribe(plan: Plan) {
        if (plan.name === "Free") return;
        if (!user) { window.dispatchEvent(new Event("youtube:sign-in")); return; }
        if (!paymentsConfigured) { toast.error("Add Razorpay test keys to the server to enable checkout."); return; }
        if (!window.crypto?.randomUUID) { toast.error("Use a current browser to open secure checkout."); return; }
        setBusyPlan(plan.name);
        let orderId = "";
        try {
            await loadCheckout();
            const orderResponse = await API.post("/api/membership/order", { plan: plan.name, period, requestId: window.crypto.randomUUID() });
            const order = orderResponse.data.order;
            orderId = order.id;
            const Razorpay = window.Razorpay;
            if (!Razorpay) throw new Error("Razorpay checkout did not initialize.");
            const checkout = new Razorpay({
                key: keyId,
                amount: order.amount,
                currency: order.currency,
                name: "YouuTube",
                description: `${plan.name} membership · ${period}`,
                order_id: order.id,
                prefill: { email: user.email || undefined },
                theme: { color: "#f21b3f" },
                retry: { enabled: true, max_count: 3 },
                handler: async (reply) => {
                    try { await finishPayment(reply); }
                    catch (error) {
                        const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
                        toast.error(message || "We could not verify this payment yet. Use the recovery button below to retry.");
                    }
                },
                modal: { ondismiss: () => { if (orderId) void API.post(`/api/membership/cancel/${orderId}`).catch(() => {}); } },
            });
            checkout.on("payment.failed", (failure) => toast.error(failure.description || "Payment failed. You have not been charged for a failed attempt."));
            checkout.open();
        } catch (error) {
            const message = (error as { response?: { data?: { message?: string } }; message?: string }).response?.data?.message || (error as { message?: string }).message;
            toast.error(message || "Could not start secure checkout.");
        } finally {
            setBusyPlan("");
        }
    }

    function cancelMembership() {
        if (!user) { window.dispatchEvent(new Event("youtube:sign-in")); return; }
        setCancelDialogOpen(true);
    }

    async function confirmCancelMembership() {
        setCancelling(true);
        try {
            await API.post("/api/membership/cancel");
            setCurrentPlan("Free");
            setExpiresAt(null);
            toast.success("Membership cancelled. Your account is on the Free plan.");
            return true;
        } catch (error) {
            const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
            toast.error(message || "Could not cancel this membership.");
            return false;
        } finally { setCancelling(false); }
    }

    async function recoverPayment() {
        let pending: RzpReply | null = null;
        try { pending = JSON.parse(localStorage.getItem("youutube-pending-payment") || "null") as RzpReply | null; }
        catch { pending = null; }
        if (!pending?.razorpay_order_id || !pending.razorpay_payment_id || !pending.razorpay_signature) {
            toast.info("There is no payment to verify on this browser.");
            return;
        }
        setBusyPlan("recovery");
        try { await finishPayment(pending); }
        catch (error) {
            const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
            toast.error(message || "Payment verification is still unavailable. Try again shortly.");
        } finally { setBusyPlan(""); }
    }

    const rupees = (paise: number) => paise === 0 ? "Free" : `₹${(paise / 100).toLocaleString("en-IN")}`;

    return <main className="min-h-[calc(100dvh-4rem)] bg-background px-4 py-8 md:ml-56 md:px-7">
        <div className="mx-auto max-w-7xl">
            <header className="mb-8 rounded-3xl bg-gradient-to-br from-primary/10 via-card to-card p-6 sm:p-9">
                <span className="inline-flex items-center gap-2 rounded-full bg-background px-3 py-1.5 text-xs font-semibold text-primary"><Sparkles className="size-3.5" /> Membership</span>
                <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">More room to watch and create.</h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Compare plans, check what you get, and manage renewals in one place. Paid plans do not renew automatically yet.</p>
                <div className="mt-5 flex flex-wrap items-center gap-3"><span className="rounded-full border border-border bg-background px-4 py-2 text-sm">Current plan: <strong>{currentPlan}</strong></span>{expiresAt && <span className="text-sm text-muted-foreground">Valid until {new Date(expiresAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}</span>}{user && currentPlan !== "Free" && <Button type="button" variant="outline" disabled={cancelling} onClick={() => void cancelMembership()} className="rounded-full text-destructive hover:bg-destructive/10">{cancelling ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}Cancel membership</Button>}</div>
            </header>

            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-xl font-semibold">Choose a plan</h2><p className="mt-1 text-sm text-muted-foreground">Prices shown in Indian rupees. Test checkout uses Razorpay test mode keys.</p></div><div className="inline-flex w-fit rounded-full border border-border bg-card p-1">{periods.map((item) => <button type="button" key={item.id} aria-pressed={period === item.id} onClick={() => setPeriod(item.id)} className={`rounded-full px-4 py-2 text-sm font-medium transition ${period === item.id ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}>{item.label}</button>)}</div></div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {plans.map((plan) => <article key={plan.name} className={`flex flex-col rounded-3xl border bg-card p-5 ${plan.name === "Gold" ? "border-primary/50 shadow-lg shadow-primary/10" : "border-border"}`}>
                    <div className="flex items-center justify-between"><h3 className="text-lg font-semibold">{plan.name}</h3>{plan.name === "Gold" ? <Crown className="size-5 text-primary" /> : <BadgeCheck className="size-5 text-muted-foreground" />}</div>
                    <p className="mt-5 text-3xl font-bold tabular-nums">{rupees(plan.prices?.[period] || 0)}<span className="text-sm font-normal text-muted-foreground">{plan.name === "Free" ? " / always" : ` / ${period}`}</span></p>
                    <p className="mt-1 text-xs text-muted-foreground">{plan.name === "Free" ? "No payment details needed" : "One-time payment · no auto-renewal"}</p>
                    <ul className="my-6 flex-1 space-y-3">{plan.features.map((feature) => <li key={feature} className="flex gap-2 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-primary" /><span>{feature}</span></li>)}</ul>
                    <Button type="button" variant={plan.name === currentPlan ? "secondary" : "default"} disabled={busyPlan !== "" || cancelling || plan.name === currentPlan || plan.name === "Free" && currentPlan === "Free"} onClick={() => plan.name === "Free" ? void cancelMembership() : void subscribe(plan)} className="h-11 rounded-xl">{busyPlan === plan.name ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}{plan.name === currentPlan ? "Current plan" : plan.name === "Free" ? "Switch to Free" : `Choose ${plan.name}`}</Button>
                </article>)}
            </div>

            {!paymentsConfigured && <div className="mt-6 flex gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-amber-600" /><p><strong>Checkout is not configured.</strong> Add <code>RAZORPAY_KEY_ID</code> and <code>RAZORPAY_KEY_SECRET</code> to the server environment with Razorpay test-mode credentials to enable payments.</p></div>}

            {user && <div className="mt-5 flex flex-wrap items-center gap-3"><Button type="button" variant="outline" disabled={Boolean(busyPlan)} onClick={() => void recoverPayment()} className="rounded-full">{busyPlan === "recovery" && <Loader2 className="mr-2 size-4 animate-spin" />}Verify a previous payment</Button><span className="text-xs text-muted-foreground">Use this if checkout completed but your plan did not update.</span></div>}

            {user && <section className="mt-10 rounded-3xl border border-border bg-card p-5 sm:p-6"><div className="mb-4"><h2 className="text-xl font-semibold">Billing history</h2><p className="mt-1 text-sm text-muted-foreground">Receipts and past membership payments.</p></div>{loading ? <div className="h-20 animate-pulse rounded-xl bg-muted" /> : payments.length ? <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground"><tr><th className="py-3 pr-4">Date</th><th className="py-3 pr-4">Plan</th><th className="py-3 pr-4">Invoice</th><th className="py-3 pr-4">Amount</th><th className="py-3">Status</th></tr></thead><tbody>{payments.map((payment) => <tr key={payment._id} className="border-b border-border/70 last:border-0"><td className="py-3 pr-4">{new Date(payment.createdAt).toLocaleDateString("en-IN")}</td><td className="py-3 pr-4">{payment.plan} · {payment.period}</td><td className="py-3 pr-4">{payment.invoiceNumber || "—"}</td><td className="py-3 pr-4">{rupees(payment.amount)}</td><td className="py-3 capitalize">{payment.status}</td></tr>)}</tbody></table></div> : <p className="rounded-xl bg-muted/50 p-5 text-sm text-muted-foreground">{authLoading ? "Loading account…" : "No payments yet."}</p>}</section>}

            <p className="mt-7 text-xs leading-5 text-muted-foreground">Membership plans unlock the listed playback and download allowances. Payments are verified on the server before a plan is activated. Cancellation stops future manual renewals; access remains available until the displayed expiry date.</p>
            <ActionConfirmDialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen} title="Cancel your membership?" description="Your account will move to the Free plan. Past invoices remain in your billing history." confirmLabel="Cancel membership" onConfirm={confirmCancelMembership} />
        </div>
    </main>;
}
