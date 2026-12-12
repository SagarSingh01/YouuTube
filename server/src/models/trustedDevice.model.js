import mongoose from "mongoose";

const trustedDeviceSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    fingerprint: { type: String, required: true },
    name: { type: String, default: "This device" },
    browser: { type: String, default: "Unknown" },
    browserVersion: { type: String, default: "" },
    operatingSystem: { type: String, default: "Unknown" },
    deviceType: { type: String, default: "Unknown" },
    deviceModel: { type: String, default: "" },
    ipAddress: { type: String, default: "" },
    city: { type: String, default: "" },
    state: { type: String, default: "" },
    country: { type: String, default: "" },
    firstUsedAt: { type: Date, default: Date.now },
    lastUsedAt: { type: Date, default: Date.now },
    trustedUntil: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
}, { timestamps: true });

trustedDeviceSchema.index({ user: 1, fingerprint: 1 }, { unique: true });
const trustedDeviceModel = mongoose.models.trustedDevice || mongoose.model("trustedDevice", trustedDeviceSchema);
export default trustedDeviceModel;
