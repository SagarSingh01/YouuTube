import commentModel from "../models/comment.model.js";
import mongoose from "mongoose";

export const postcomment = async (req, res) => {
    try {
        const { videoid, userid, commentbody, usercommented } = req.body;

        if (
            !mongoose.Types.ObjectId.isValid(videoid) ||
            !mongoose.Types.ObjectId.isValid(userid) ||
            !commentbody?.trim()
        ) {
            return res.status(400).json({
                message: "Invalid comment details."
            });
        }

        const newComment = await commentModel.create({
            videoid,
            userid,
            commentbody: commentbody.trim(),
            usercommented
        });

        return res.status(201).json({
            message: "Comment added successfully.",
            comment: newComment
        });
    } catch (error) {
        console.error("Post Comment Error:", error);

        return res.status(500).json({
            message: "Something went wrong."
        });
    }
};

export const getallcomment = async (req, res) => {
    try {
        const { videoid } = req.params;

        if (!mongoose.Types.ObjectId.isValid(videoid)) {
            return res.status(400).json({
                message: "Invalid video ID."
            });
        }

        const comments = await commentModel
            .find({ videoid })
            .sort({ createdAt: -1 });

        return res.status(200).json(comments);
    } catch (error) {
        console.error("Get Comments Error:", error);

        return res.status(500).json({
            message: "Something went wrong."
        });
    }
};

export const deletecomment = async (req, res) => {
    try {
        const { id } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({
                message: "Invalid comment ID."
            });
        }

        const deletedComment = await commentModel.findByIdAndDelete(id);

        if (!deletedComment) {
            return res.status(404).json({
                message: "Comment not found."
            });
        }

        return res.status(200).json({
            comment: true
        });
    } catch (error) {
        console.error("Delete Comment Error:", error);

        return res.status(500).json({
            message: "Something went wrong."
        });
    }
};

export const editcomment = async (req, res) => {
    try {
        const { id } = req.params;
        const { commentbody } = req.body;

        if (!mongoose.Types.ObjectId.isValid(id) || !commentbody?.trim()) {
            return res.status(400).json({
                message: "Invalid comment details."
            });
        }

        const updatedComment = await commentModel.findByIdAndUpdate(
            id,
            { $set: { commentbody: commentbody.trim() } },
            { returnDocument: "after", runValidators: true }
        );

        if (!updatedComment) {
            return res.status(404).json({
                message: "Comment not found."
            });
        }

        return res.status(200).json(updatedComment);
    } catch (error) {
        console.error("Edit Comment Error:", error);

        return res.status(500).json({
            message: "Something went wrong."
        });
    }
};
