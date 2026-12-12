import mongoose from "mongoose";

const loginEventSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "user", index: true },
    email: { type: String, lowercase: true, default: "" },
    ipAddress: { type: String, default: "" },
    userAgent: { type: String, default: "" },
    browser: { type: String, default: "Unknown" },
    browserVersion: { type: String, default: "" },
    operatingSystem: { type: String, default: "Unknown" },
    deviceType: { type: String, default: "Unknown" },
    deviceModel: { type: String, default: "" },
    city: { type: String, default: "" },
    state: { type: String, default: "" },
    country: { type: String, default: "" },
    status: { type: String, enum: ["verified", "otp_required", "otp_failed", "failed"], required: true },
    verificationMethod: { type: String, enum: ["google", "email_otp", "none"], default: "google" },
    trustedDevice: { type: mongoose.Schema.Types.ObjectId, ref: "trustedDevice", default: null },
    loginAt: { type: Date, default: Date.now, index: true },
}, { timestamps: true });

loginEventSchema.index({ user: 1, loginAt: -1 });
const loginEventModel = mongoose.models.loginEvent || mongoose.model("loginEvent", loginEventSchema);
export default loginEventModel;
