import membershipModel from "../models/membership.model.js";

export async function activeMembership(userId) {
    if (!userId) return null;
    return membershipModel.findOneAndUpdate(
        { user: userId, status: "active", expiresAt: { $lte: new Date() } },
        { $set: { status: "expired" } },
    ).then(() => membershipModel.findOne({ user: userId, status: "active", expiresAt: { $gt: new Date() } }).lean());
}
