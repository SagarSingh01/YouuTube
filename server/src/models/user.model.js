import mongoose from "mongoose";

const userSchema = mongoose.Schema({
    email: { type: String, required: true, unique: true },
    name: { type: String },
    channelName: { type: String },
    description: { type: String },
    image: { type: String },
    joinedOn: { type: Date, default: Date.now() }
})

const userModel = mongoose.model("user", userSchema)

export default userModel