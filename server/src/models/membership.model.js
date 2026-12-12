import mongoose from "mongoose";

const membershipSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, unique: true, index: true },
    plan: { type: String, enum: ["Bronze", "Silver", "Gold"], required: true },
    status: { type: String, enum: ["active", "expired", "cancelled"], default: "active" },
    startsAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true, index: true },
    autoRenew: { type: Boolean, default: false },
    latestPayment: { type: mongoose.Schema.Types.ObjectId, ref: "payment" },
}, { timestamps: true });

const membershipModel = mongoose.models.membership || mongoose.model("membership", membershipSchema);
export default membershipModel;
