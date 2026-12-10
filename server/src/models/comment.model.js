import mongoose from "mongoose";

const commentSchema = mongoose.Schema(
    {
        userid: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "user",
            required: true,
        },
        videoid: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "videofiles",
            required: true,
        },
        commentbody: { type: String },
        usercommented: { type: String },
        commentedon: { type: Date, default: Date.now },
    },
    {
        timestamps: true,
    }
);

const commentModel = mongoose.model("comment", commentSchema);

export default commentModel