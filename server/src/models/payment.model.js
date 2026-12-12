import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, index: true },
    plan: { type: String, enum: ["Bronze", "Silver", "Gold"], required: true },
    period: { type: String, enum: ["monthly", "quarterly", "yearly"], required: true },
    amount: { type: Number, required: true },
    currency: { type: String, default: "INR" },
    orderId: { type: String, unique: true, sparse: true },
    paymentId: { type: String, unique: true, sparse: true },
    clientRequestId: { type: String, required: true },
    invoiceNumber: { type: String, unique: true, sparse: true },
    status: { type: String, enum: ["creating", "created", "authorized", "captured", "failed", "cancelled"], default: "creating", index: true },
    paidAt: { type: Date, default: null },
    startsAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
}, { timestamps: true });

paymentSchema.index({ user: 1, clientRequestId: 1 }, { unique: true });
const paymentModel = mongoose.models.payment || mongoose.model("payment", paymentSchema);
export default paymentModel;
