import mongoose from "mongoose";

const userSchema = mongoose.Schema({
    email: { type: String, required: true, unique: true },
    username: { type: String, lowercase: true, trim: true, unique: true, sparse: true, index: true },
    name: { type: String },
    location: { type: String, trim: true, maxlength: 80, default: "" },
    channelId: { type: mongoose.Schema.Types.ObjectId, ref: "channel" },
    channelName: { type: String },
    description: { type: String },
    image: { type: String },
    themePreference: { type: String, enum: ["light", "dark", null], default: null },
    joinedOn: { type: Date, default: Date.now }
})

const userModel = mongoose.model("user", userSchema)

export default userModel
