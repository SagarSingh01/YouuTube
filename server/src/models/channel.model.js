import mongoose from "mongoose";

const channelSchema = new mongoose.Schema({
    owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "user",
        required: true,
        unique: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 60 },
    handle: { type: String, trim: true, maxlength: 40 },
    description: { type: String, trim: true, maxlength: 1000, default: "" },
    image: { type: String, default: "" },
    imageStorageId: { type: String, default: "" },
    banner: { type: String, default: "" },
    bannerStorageId: { type: String, default: "" },
    subscribers: { type: Number, default: 0, min: 0 },
}, { timestamps: true });

const channelModel = mongoose.models.channel || mongoose.model("channel", channelSchema);

export default channelModel;
