import mongoose from "mongoose";

export const VIDEO_CATEGORIES = [
    "Music", "Gaming", "Movies", "News", "Sports", "Technology", "Comedy",
    "Education", "Science", "Travel", "Food", "Fashion", "People & Blogs",
    "Autos & Vehicles", "Pets & Animals", "Howto & Style", "Entertainment",
];

const renditionSchema = new mongoose.Schema({
    label: { type: String, required: true },
    url: { type: String, required: true },
    fileType: { type: String, default: "video/mp4" },
}, { _id: false });

const videoSchema = new mongoose.Schema({
    videoTitle: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, trim: true, maxlength: 5000, default: "" },
    category: { type: String, enum: VIDEO_CATEGORIES, default: "People & Blogs", index: true },
    tags: { type: [String], default: [] },
    visibility: { type: String, enum: ["public", "unlisted", "private"], default: "public", index: true },
    isPremium: { type: Boolean, default: false, index: true },
    minimumPlan: { type: String, enum: ["Free", "Bronze", "Silver", "Gold"], default: "Free", index: true },
    fileName: { type: String, required: true },
    fileType: { type: String, required: true },
    filePath: { type: String, required: true },
    fileSize: { type: String, required: true },
    duration: { type: Number, default: 0, min: 0 },
    renditions: { type: [renditionSchema], default: [] },
    thumbnailPath: { type: String, default: "" },
    isDemo: { type: Boolean, default: false, index: true },
    demoKey: { type: String, default: undefined, unique: true, sparse: true },
    demoSourceUrl: { type: String, default: "" },
    sourceUrl: { type: String, default: "" },
    licenseLabel: { type: String, default: "" },
    licenseUrl: { type: String, default: "" },
    attribution: { type: String, default: "" },
    videoChannel: { type: String, required: true },
    channelId: { type: mongoose.Schema.Types.ObjectId, ref: "channel", index: true },
    like: { type: Number, default: 0, min: 0 },
    dislike: { type: Number, default: 0, min: 0 },
    views: { type: Number, default: 0, min: 0 },
    uploader: { type: String, required: true, index: true },
    status: { type: String, enum: ["active", "deleted"], default: "active", index: true },
    deletedAt: { type: Date, default: null },
}, { timestamps: true });

videoSchema.index({ status: 1, visibility: 1, createdAt: -1 });

const videoModel = mongoose.models.videoFile || mongoose.model("videoFile", videoSchema);

export default videoModel;
