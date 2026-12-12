import mongoose from "mongoose";

const loginChallengeSchema = new mongoose.Schema({
    user: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, index: true },
    fingerprint: { type: String, required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    status: { type: String, enum: ["pending", "verified", "expired", "locked"], default: "pending", index: true },
    expiresAt: { type: Date, required: true },
    context: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

loginChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
const loginChallengeModel = mongoose.models.loginChallenge || mongoose.model("loginChallenge", loginChallengeSchema);
export default loginChallengeModel;
