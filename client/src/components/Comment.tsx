"use client"

import { useCallback, useEffect, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Textarea } from "./ui/textarea";
import { Button } from "./ui/button";
import { API, useAuth } from "@/lib/AuthContext";
import { formatDistanceToNow } from "date-fns";

interface CommentType {
    _id: string;
    videoid: string;
    userid: string;
    commentbody: string;
    usercommented: string;
    commentedon: string;
}

interface CommentProps {
    videoId: string;
}

const Comment = ({ videoId }: CommentProps) => {
    const { user } = useAuth();

    const [comments, setComments] = useState<CommentType[]>([]);
    const [newComment, setNewComment] = useState("");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
    const [editText, setEditText] = useState("");
    const [loading, setLoading] = useState(true);

    // Fetch comments from MongoDB
    const loadComments = useCallback(async () => {
        try {
            setLoading(true);

            const res = await API.get(`/api/comment/${videoId}`);

            setComments(res.data);
        } catch (error) {
            console.error("Error fetching comments:", error);
            setComments([]);
        } finally {
            setLoading(false);
        }
    }, [videoId]);

    useEffect(() => {
        loadComments();
    }, [loadComments]);

    // Post a new comment
    const handleSubmitComment = async () => {
        if (!user?._id || !newComment.trim()) return;

        setIsSubmitting(true);

        try {
            const res = await API.post("/api/comment/postcomment", {
                videoid: videoId,
                userid: user._id,
                commentbody: newComment.trim(),
                usercommented: user.name || "Anonymous",
            });

            if (res.data.comment) {
                setNewComment("");
                await loadComments();
            }
        } catch (error) {
            console.error("Error adding comment:", error);
        } finally {
            setIsSubmitting(false);
        }
    };

    // Start editing
    const handleEdit = (comment: CommentType) => {
        setEditingCommentId(comment._id);
        setEditText(comment.commentbody);
    };

    // Update comment
    const handleUpdateComment = async () => {
        if (!editText.trim() || !editingCommentId) return;

        try {
            const res = await API.post(
                `/api/comment/editcomment/${editingCommentId}`,
                { commentbody: editText.trim() }
            );

            if (res.data) {
                setComments((prev) =>
                    prev.map((comment) =>
                        comment._id === editingCommentId
                            ? { ...comment, commentbody: editText.trim() }
                            : comment
                    )
                );

                setEditingCommentId(null);
                setEditText("");
            }
        } catch (error) {
            console.error("Error updating comment:", error);
        }
    };

    // Delete comment
    const handleDelete = async (id: string) => {
        try {
            const res = await API.delete(
                `/api/comment/deletecomment/${id}`
            );

            if (res.data.comment) {
                setComments((prev) =>
                    prev.filter((comment) => comment._id !== id)
                );
            }
        } catch (error) {
            console.error("Error deleting comment:", error);
        }
    };

    if (loading) {
        return <p className="text-sm text-muted-foreground">Loading comments...</p>;
    }

    return (
        <section className="space-y-6">
            <h2 className="text-xl font-semibold">
                {comments.length} Comments
            </h2>

            {/* Add comment */}
            {user && (
                <div className="flex gap-4">
                    <Avatar className="h-10 w-10">
                        <AvatarImage src={user.image || ""} />
                        <AvatarFallback>
                            {user.name?.[0]?.toUpperCase() || "U"}
                        </AvatarFallback>
                    </Avatar>

                    <div className="flex-1 space-y-2">
                        <Textarea
                            placeholder="Add a comment..."
                            value={newComment}
                            onChange={(e) => setNewComment(e.target.value)}
                            className="min-h-20 resize-none"
                        />

                        <div className="flex justify-end gap-2">
                            <Button
                                variant="ghost"
                                onClick={() => setNewComment("")}
                                disabled={!newComment.trim() || isSubmitting}
                            >
                                Cancel
                            </Button>

                            <Button
                                onClick={handleSubmitComment}
                                disabled={!newComment.trim() || isSubmitting}
                            >
                                {isSubmitting ? "Commenting..." : "Comment"}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Comments list */}
            <div className="space-y-5">
                {comments.length === 0 ? (
                    <p className="text-sm italic text-muted-foreground">
                        No comments yet. Be the first to comment!
                    </p>
                ) : (
                    comments.map((comment) => (
                        <div key={comment._id} className="flex gap-4">
                            <Avatar className="h-10 w-10">
                                <AvatarFallback>
                                    {comment.usercommented?.[0]?.toUpperCase() || "U"}
                                </AvatarFallback>
                            </Avatar>

                            <div className="min-w-0 flex-1">
                                <div className="mb-1 flex flex-wrap items-center gap-2">
                                    <span className="text-sm font-medium">
                                        {comment.usercommented}
                                    </span>

                                    <span className="text-xs text-muted-foreground">
                                        {formatDistanceToNow(
                                            new Date(comment.commentedon)
                                        )} ago
                                    </span>
                                </div>

                                {editingCommentId === comment._id ? (
                                    <div className="space-y-2">
                                        <Textarea
                                            value={editText}
                                            onChange={(e) =>
                                                setEditText(e.target.value)
                                            }
                                        />

                                        <div className="flex justify-end gap-2">
                                            <Button
                                                size="sm"
                                                onClick={handleUpdateComment}
                                                disabled={!editText.trim()}
                                            >
                                                Save
                                            </Button>

                                            <Button
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => {
                                                    setEditingCommentId(null);
                                                    setEditText("");
                                                }}
                                            >
                                                Cancel
                                            </Button>
                                        </div>
                                    </div>
                                ) : (
                                    <>
                                        <p className="whitespace-pre-wrap text-sm">
                                            {comment.commentbody}
                                        </p>

                                        {user?._id === comment.userid && (
                                            <div className="mt-2 flex gap-3 text-sm text-muted-foreground">
                                                <button
                                                    type="button"
                                                    className="cursor-pointer hover:text-foreground"
                                                    onClick={() => handleEdit(comment)}
                                                >
                                                    Edit
                                                </button>

                                                <button
                                                    type="button"
                                                    className="cursor-pointer hover:text-destructive"
                                                    onClick={() =>
                                                        handleDelete(comment._id)
                                                    }
                                                >
                                                    Delete
                                                </button>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </section>
    );
};

export default Comment;