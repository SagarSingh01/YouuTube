import { createHmac, timingSafeEqual } from "node:crypto";
import membershipModel from "../models/membership.model.js";
import paymentModel from "../models/payment.model.js";
import { activeMembership } from "../services/membershipAccess.js";
import { addBillingMonths, BILLING_PERIODS, MEMBERSHIP_PLANS, planPrice } from "../services/membershipPlans.js";

function configured() {
    const credentialsPresent = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
    const testKey = String(process.env.RAZORPAY_KEY_ID || "").startsWith("rzp_test_");
    return credentialsPresent && (testKey || process.env.RAZORPAY_ALLOW_LIVE === "true");
}

function verifySignature(orderId, paymentId, signature) {
    if (!/^[a-f\d]{64}$/i.test(signature || "")) return false;
    const expected = createHmac("sha256", process.env.RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest();
    const received = Buffer.from(signature, "hex");
    return expected.length === received.length && timingSafeEqual(expected, received);
}

async function razorpayRequest(path, options = {}) {
    const authorization = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
    const response = await fetch(`https://api.razorpay.com/v1${path}`, {
        ...options,
        headers: { Authorization: `Basic ${authorization}`, "Content-Type": "application/json", ...(options.headers || {}) },
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error?.description || "Razorpay could not process the request.");
    return data;
}

export async function getPlans(_req, res) {
    const plans = Object.values(MEMBERSHIP_PLANS).map((plan) => ({
        ...plan,
        prices: Object.fromEntries(Object.keys(BILLING_PERIODS).map((period) => [period, plan.name === "Free" ? 0 : planPrice(plan.name, period)])),
    }));
    return res.status(200).json({ plans, paymentsConfigured: configured(), razorpayKeyId: process.env.RAZORPAY_KEY_ID || "" });
}

async function activateMembershipFromPayment(userId, record) {
    const current = await membershipModel.findOne({ user: userId }).lean();
    if (current?.latestPayment && String(current.latestPayment) === String(record._id)) return current;
    if (current?.latestPayment && String(current.latestPayment) !== String(record._id)) {
        const currentPayment = await paymentModel.findById(current.latestPayment).select("paidAt").lean();
        if (currentPayment?.paidAt && record.paidAt && currentPayment.paidAt > record.paidAt) return current;
    }
    return membershipModel.findOneAndUpdate(
        { user: userId },
        { $set: { plan: record.plan, status: "active", startsAt: record.startsAt, expiresAt: record.expiresAt, autoRenew: false, latestPayment: record._id } },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    );
}

export async function getMyMembership(req, res) {
    try {
        const [membership, recentPayment] = await Promise.all([
            activeMembership(req.account._id),
            paymentModel.findOne({ user: req.account._id, status: "captured" }).sort({ paidAt: -1 }).select("_id plan period amount currency invoiceNumber status paidAt expiresAt orderId paymentId").lean(),
        ]);
        return res.status(200).json({
            plan: membership?.plan || "Free",
            status: membership ? "active" : "free",
            startsAt: membership?.startsAt || null,
            expiresAt: membership?.expiresAt || null,
            autoRenew: membership?.autoRenew || false,
            membership,
            latestPayment: recentPayment,
        });
    } catch (error) {
        console.error("Membership lookup failed:", error.message);
        return res.status(500).json({ message: "Unable to load your membership." });
    }
}

export async function getPaymentHistory(req, res) {
    try {
        const payments = await paymentModel.find({ user: req.account._id }).sort({ createdAt: -1 }).limit(100)
            .select("plan period amount currency orderId paymentId invoiceNumber status paidAt startsAt expiresAt createdAt").lean();
        return res.status(200).json({ payments });
    } catch (error) {
        console.error("Billing history lookup failed:", error.message);
        return res.status(500).json({ message: "Unable to load billing history." });
    }
}

export async function createPaymentOrder(req, res) {
    const { plan, period = "monthly", requestId } = req.body || {};
    const amount = planPrice(plan, period);
    if (!amount) return res.status(400).json({ message: "Choose a paid plan and a valid billing period." });
    if (typeof requestId !== "string" || !/^[a-z\d._-]{8,80}$/i.test(requestId)) return res.status(400).json({ message: "Refresh the checkout and try again." });
    if (!configured()) return res.status(503).json({ message: "Razorpay test keys are not configured on the server." });

    try {
        let record = await paymentModel.findOne({ user: req.account._id, clientRequestId: requestId });
        if (record) {
            if (record.plan !== plan || record.period !== period) return res.status(409).json({ message: "This checkout request was already used for another plan." });
            if (record.orderId && ["created", "authorized", "captured"].includes(record.status)) {
                return res.status(200).json({ keyId: process.env.RAZORPAY_KEY_ID, order: { id: record.orderId, amount: record.amount, currency: record.currency }, payment: record });
            }
            if (record.status === "creating") return res.status(409).json({ message: "This checkout is already being created. Refresh your billing page in a moment." });
            return res.status(409).json({ message: "This payment request has already finished. Start a new checkout." });
        }

        record = await paymentModel.create({ user: req.account._id, plan, period, amount, clientRequestId: requestId, status: "creating" });
        const order = await razorpayRequest("/orders", {
            method: "POST",
            body: JSON.stringify({
                amount,
                currency: "INR",
                receipt: `yu_${record._id.toString()}`,
                notes: { userId: String(req.account._id), plan, period },
            }),
        });
        record.orderId = order.id;
        record.status = "created";
        await record.save();
        return res.status(201).json({ keyId: process.env.RAZORPAY_KEY_ID, order: { id: order.id, amount: order.amount, currency: order.currency }, payment: record });
    } catch (error) {
        console.error("Payment order failed:", error.message);
        return res.status(502).json({ message: "Unable to start checkout. Please try again." });
    }
}

async function sendReceiptEmail(account, payment) {
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) return;
    const escapeHtml = (value) => String(value || "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
    const expiry = payment.expiresAt.toLocaleDateString("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" });
    const support = process.env.SUPPORT_EMAIL
        ? `<p>For help, contact ${escapeHtml(process.env.SUPPORT_EMAIL)}.</p>`
        : "<p>Reply to this email for support.</p>";
    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
            from: process.env.EMAIL_FROM,
            to: [account.email],
            subject: `Your YouuTube ${payment.plan} receipt`,
            html: `<h1>Thanks for joining YouuTube ${payment.plan}</h1><p>Invoice: ${payment.invoiceNumber}</p><p>Plan: ${payment.plan} (${payment.period})</p><p>Amount: ₹${(payment.amount / 100).toFixed(2)} ${payment.currency}</p><p>Valid from: ${payment.startsAt.toLocaleDateString("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" })}</p><p>Valid through: ${expiry}</p><p>Order ID: ${payment.orderId}</p><p>Payment ID: ${payment.paymentId}</p>${support}`,
        }),
    });
    if (!response.ok) throw new Error("Receipt email could not be sent.");
}

export async function verifyPayment(req, res) {
    const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body || {};
    if (typeof orderId !== "string" || typeof paymentId !== "string" || typeof signature !== "string") return res.status(400).json({ message: "Payment details are incomplete." });
    if (!configured()) return res.status(503).json({ message: "Razorpay is not configured." });

    try {
        const record = await paymentModel.findOne({ user: req.account._id, orderId });
        if (!record) return res.status(404).json({ message: "This payment order was not found." });
        if (record.status === "captured") {
            await activateMembershipFromPayment(req.account._id, record);
            return res.status(200).json({ message: "Membership is active.", plan: record.plan, expiresAt: record.expiresAt });
        }
        if (!verifySignature(record.orderId, paymentId, signature)) return res.status(400).json({ message: "Payment signature verification failed." });

        const payment = await razorpayRequest(`/payments/${encodeURIComponent(paymentId)}`);
        if (payment.order_id !== record.orderId || Number(payment.amount) !== record.amount || payment.currency !== record.currency) {
            return res.status(400).json({ message: "Payment details do not match this order." });
        }
        if (payment.status !== "captured") {
            record.status = payment.status === "authorized" ? "authorized" : "failed";
            await record.save();
            return res.status(409).json({ message: payment.status === "authorized" ? "Payment is awaiting capture. Refresh billing shortly to verify again." : "Payment was not captured." });
        }

        const paidAt = new Date((payment.created_at || Math.floor(Date.now() / 1000)) * 1000);
        const currentMembership = await activeMembership(req.account._id);
        const startsAt = currentMembership?.plan === record.plan && currentMembership.expiresAt > paidAt
            ? currentMembership.expiresAt
            : paidAt;
        const expiresAt = addBillingMonths(startsAt, BILLING_PERIODS[record.period].months);
        const invoiceNumber = `YU-${paidAt.getFullYear()}-${record._id.toString().slice(-8).toUpperCase()}`;
        record.paymentId = paymentId;
        record.status = "captured";
        record.paidAt = paidAt;
        record.startsAt = startsAt;
        record.expiresAt = expiresAt;
        record.invoiceNumber = invoiceNumber;
        await record.save();
        await activateMembershipFromPayment(req.account._id, record);
        try { await sendReceiptEmail(req.account, record); }
        catch (emailError) { console.error("Receipt email failed after payment:", emailError.message); }
        return res.status(200).json({ message: "Payment verified. Your membership is active.", plan: record.plan, expiresAt, invoiceNumber });
    } catch (error) {
        console.error("Payment verification failed:", error.message);
        return res.status(502).json({ message: "Unable to verify payment right now. Your payment has not been used to unlock features." });
    }
}

export async function markPaymentCancelled(req, res) {
    const { orderId } = req.params;
    const payment = await paymentModel.findOneAndUpdate(
        { user: req.account._id, orderId, status: "created" },
        { $set: { status: "cancelled" } },
        { new: true },
    );
    return res.status(200).json({ cancelled: Boolean(payment) });
}

export async function cancelMembership(req, res) {
    try {
        const membership = await membershipModel.findOneAndUpdate(
            { user: req.account._id, status: "active", expiresAt: { $gt: new Date() } },
            { $set: { status: "cancelled", autoRenew: false } },
            { new: true },
        );
        if (!membership) return res.status(404).json({ message: "There is no active membership to cancel." });
        return res.status(200).json({ message: "Membership cancelled. Paid access ends now; past invoices remain available.", status: "cancelled" });
    } catch (error) {
        console.error("Membership cancellation failed:", error.message);
        return res.status(500).json({ message: "Unable to cancel this membership." });
    }
}
