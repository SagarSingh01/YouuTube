import mongoose from "mongoose";
import { randomInt, randomUUID } from "node:crypto";
import commentModel from "../models/comment.model.js";
import commentAuditModel from "../models/commentAudit.model.js";
import commentCaptchaModel from "../models/commentCaptcha.model.js";
import commentRateWindowModel from "../models/commentRateWindow.model.js";
import commentReportModel from "../models/commentReport.model.js";
import videoModel from "../models/video.model.js";
import userModel from "../models/user.model.js";
import { moderateComment, normalizeCommentText } from "../services/commentModeration.js";
import { normalizeLanguage, translateText } from "../services/translation.js";

const CAPTCHA_AFTER_POSTS = 4;
const MAX_ATTEMPTS_PER_WINDOW = 12;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const EDIT_WINDOW_MS = Math.max(1, Number(process.env.COMMENT_EDIT_WINDOW_MINUTES) || 15) * 60 * 1000;

function validObjectId(value) {
    return mongoose.Types.ObjectId.isValid(value);
}

function toId(value) {
    return value ? String(value._id || value) : "";
}

function validCommentKey(value) {
    return validObjectId(value) || /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(String(value || ""));
}

function commentKeyQuery(value) {
    return validObjectId(value) ? { _id: value } : { publicId: String(value || "") };
}

function findCommentByKey(value, extra = {}) {
    return commentModel.findOne({ ...commentKeyQuery(value), ...extra });
}

async function ensureCommentPublicId(comment) {
    if (comment.publicId) return comment.publicId;
    const candidate = randomUUID();
    await commentModel.updateOne({ _id: comment._id, publicId: { $exists: false } }, { $set: { publicId: candidate } });
    const current = await commentModel.findById(comment._id).select("publicId").lean();
    comment.publicId = current?.publicId || candidate;
    return comment.publicId;
}

async function publicIdMappingFor(comment) {
    const mapping = new Map([[toId(comment._id), await ensureCommentPublicId(comment)]]);
    if (comment.parentComment) {
        const parent = await commentModel.findById(comment.parentComment).select("publicId").lean();
        if (parent) mapping.set(toId(parent._id), await ensureCommentPublicId(parent));
    }
    return mapping;
}

async function audit(data) {
    try { await commentAuditModel.create(data); }
    catch (error) { console.error("Comment audit record could not be saved:", error.message); }
}

async function incrementRateWindow(userId, action, duration) {
    const now = Date.now();
    const windowStart = new Date(Math.floor(now / duration) * duration);
    try {
        return await commentRateWindowModel.findOneAndUpdate(
            { user: userId, action, windowStart },
            { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(windowStart.getTime() + 24 * 60 * 60 * 1000) } },
            { upsert: true, returnDocument: "after", setDefaultsOnInsert: false }
        );
    } catch (error) {
        if (error.code !== 11000) throw error;
        return commentRateWindowModel.findOneAndUpdate(
            { user: userId, action, windowStart }, { $inc: { count: 1 } }, { returnDocument: "after" }
        );
    }
}

async function issueCaptcha(userId) {
    const left = randomInt(2, 10);
    const right = randomInt(2, 10);
    const challenge = await commentCaptchaModel.create({ user: userId, answer: String(left + right), expiresAt: new Date(Date.now() + 5 * 60 * 1000) });
    return { id: String(challenge._id), prompt: `What is ${left} + ${right}?`, expiresInSeconds: 300 };
}

async function consumeCaptcha(userId, captcha) {
    if (!captcha?.id || !validObjectId(captcha.id)) return false;
    const challenge = await commentCaptchaModel.findOneAndDelete({ _id: captcha.id, user: userId, expiresAt: { $gt: new Date() } });
    return Boolean(challenge && challenge.answer === String(captcha.answer).trim());
}

function getModeratorEmails() {
    return new Set((process.env.COMMENT_MODERATOR_EMAILS || "").split(/[|,\n]/).map((email) => email.trim().toLowerCase()).filter(Boolean));
}

export function isCommentModerator(account) {
    return Boolean(account?.email && getModeratorEmails().has(account.email.toLowerCase()));
}

export function requireCommentModerator(req, res, next) {
    if (!isCommentModerator(req.account)) return res.status(403).json({ message: "Administrator access is not enabled for this account." });
    return next();
}

function mapPublicComment(comment, viewerId, replyCounts, publicIdByInternalId, videoOwnerId = "") {
    const account = comment.userid && typeof comment.userid === "object" ? comment.userid : null;
    const commentId = String(comment._id);
    const likes = comment.likes || [];
    const dislikes = comment.dislikes || [];
    const liked = viewerId ? likes.some((id) => toId(id) === viewerId) : false;
    const disliked = viewerId ? dislikes.some((id) => toId(id) === viewerId) : false;
    return {
        _id: comment.publicId,
        isOwner: Boolean(viewerId && toId(comment.userid) === viewerId),
        isVideoOwner: Boolean(viewerId && videoOwnerId && viewerId === videoOwnerId),
        username: account?.username || (comment.usercommented || account?.name || "creator").toLowerCase().replace(/[^\p{L}\p{N}_.-]/gu, ""),
        displayName: account?.name || comment.usercommented || "Creator",
        profilePicture: account?.image || "",
        commentbody: comment.isDeleted || comment.isHidden ? "" : comment.commentbody,
        commentedon: comment.commentedon || comment.createdAt,
        createdAt: comment.createdAt || comment.commentedon,
        editedAt: comment.editedAt || null,
        edited: Boolean(comment.editedAt),
        version: Number(comment.version) || 1,
        isDeleted: Boolean(comment.isDeleted),
        isHidden: Boolean(comment.isHidden),
        parentComment: publicIdByInternalId.get(toId(comment.parentComment)) || null,
        replyCount: replyCounts.get(commentId) || 0,
        likesCount: likes.length,
        dislikesCount: dislikes.length,
        reaction: liked ? "like" : disliked ? "dislike" : null,
        language: comment.language || "auto",
        mentions: (comment.mentions || []).map((mention) => typeof mention === "object" ? mention.username : "").filter(Boolean),
        updatedAt: comment.updatedAt,
    };
}

function getSortedComments(comments, sort) {
    if (sort === "oldest") return comments.sort((a, b) => new Date(a.createdAt || a.commentedon) - new Date(b.createdAt || b.commentedon));
    if (sort === "most-liked") return comments.sort((a, b) => (b.likes?.length || 0) - (a.likes?.length || 0) || new Date(b.createdAt || b.commentedon) - new Date(a.createdAt || a.commentedon));
    if (sort === "relevant") return comments.sort((a, b) => ((b.likes?.length || 0) - (b.dislikes?.length || 0)) - ((a.likes?.length || 0) - (a.dislikes?.length || 0)) || new Date(b.createdAt || b.commentedon) - new Date(a.createdAt || a.commentedon));
    return comments.sort((a, b) => new Date(b.createdAt || b.commentedon) - new Date(a.createdAt || a.commentedon));
}

export const postcomment = async (req, res) => {
    const account = req.account;
    const { videoid, parentComment } = req.body;
    const body = String(req.body.commentbody || "").trim();
    if (!validObjectId(videoid) || !body || body.length > 2000) return res.status(400).json({ message: "Write a comment of 1 to 2,000 characters." });

    try {
        if (parentComment && !validCommentKey(parentComment)) return res.status(400).json({ message: "Invalid reply target." });
        let internalParentComment = null;
        if (parentComment) {
            const parent = await findCommentByKey(parentComment, { videoid });
            if (!parent) return res.status(404).json({ message: "The comment you are replying to could not be found." });
            internalParentComment = parent._id;
        }

        const attempts = await incrementRateWindow(account._id, "post", RATE_WINDOW_MS);
        if (attempts.count > MAX_ATTEMPTS_PER_WINDOW) {
            return res.status(429).json({ message: "You have posted too often. Try again in a few minutes." });
        }
        if (attempts.count >= CAPTCHA_AFTER_POSTS && !await consumeCaptcha(account._id, req.body.captcha)) {
            return res.status(428).json({ message: req.body.captcha ? "That verification answer was incorrect or expired. Try the new check." : "Complete this quick check to keep commenting.", captcha: await issueCaptcha(account._id) });
        }

        const result = moderateComment(body);
        if (!result.allowed) {
            await audit({ actor: account._id, video: videoid, action: "blocked", metadata: { reason: result.reason, parentComment: internalParentComment || null } });
            return res.status(422).json({ message: result.reason === "profanity" ? "Please remove abusive language before posting." : "This comment looks like spam or contains an unsafe link. Edit it and try again." });
        }

        const normalizedText = normalizeCommentText(body);
        const duplicate = await commentModel.exists({
            userid: account._id, videoid, normalizedText, isDeleted: false,
            createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
        });
        if (duplicate) {
            await audit({ actor: account._id, video: videoid, action: "blocked", metadata: { reason: "duplicate", parentComment: internalParentComment || null } });
            return res.status(409).json({ message: "You have already posted this comment recently." });
        }

        const mentionHandles = [...new Set([...body.matchAll(/@([\p{L}\p{N}_.-]{2,30})/gu)].map((match) => match[1].toLowerCase()))].slice(0, 8);
        const mentionedUsers = mentionHandles.length ? await userModel.find({ username: { $in: mentionHandles } }).select("_id") : [];
        const now = new Date();
        const comment = await commentModel.create({
            userid: account._id,
            videoid,
            parentComment: internalParentComment,
            commentbody: body,
            normalizedText,
            usercommented: account.name || "Creator",
            language: normalizeLanguage(req.body.language),
            mentions: mentionedUsers.map((user) => user._id),
            history: [{ version: 1, body, editedBy: account._id, action: "created", editedAt: now }],
        });
        await audit({ actor: account._id, comment: comment._id, video: videoid, action: "created", metadata: { parentComment: internalParentComment || null } });
        const fresh = await commentModel.findById(comment._id).populate("userid", "name image username").populate("mentions", "username").lean();
        await ensureCommentPublicId(fresh);
        return res.status(201).json({ comment: mapPublicComment(fresh, String(account._id), new Map(), await publicIdMappingFor(fresh)) });
    } catch (error) {
        console.error("Post comment error:", error);
        return res.status(500).json({ message: "We could not post your comment. Please try again." });
    }
};

export const getallcomment = async (req, res) => {
    const { videoid } = req.params;
    if (!validObjectId(videoid)) return res.status(400).json({ message: "Invalid video ID." });
    try {
        const hasPagination = req.query.page !== undefined;
        const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
        const limit = Math.max(1, Math.min(50, Number.parseInt(req.query.limit, 10) || 20));
        const skip = (page - 1) * limit;
        const filter = { videoid };
        const [video, total, selectedIds] = await Promise.all([
            videoModel.findById(videoid).select("uploader").lean(),
            hasPagination ? commentModel.countDocuments(filter) : Promise.resolve(0),
            hasPagination && ["most-liked", "relevant"].includes(req.query.sort)
                ? commentModel.aggregate([
                    { $match: { videoid: new mongoose.Types.ObjectId(videoid) } },
                    { $addFields: {
                        _likeCount: { $size: { $ifNull: ["$likes", []] } },
                        _dislikeCount: { $size: { $ifNull: ["$dislikes", []] } },
                    } },
                    ...(req.query.sort === "most-liked" ? [] : [{ $addFields: { _relevance: { $subtract: ["$_likeCount", "$_dislikeCount"] } } }]),
                    { $sort: req.query.sort === "most-liked"
                        ? { _likeCount: -1, createdAt: -1, _id: -1 }
                        : { _relevance: -1, createdAt: -1, _id: -1 } },
                    { $skip: skip }, { $limit: limit }, { $project: { _id: 1 } },
                ])
                : null,
        ]);
        let comments;
        if (hasPagination) {
            if (selectedIds) {
                const sortedIds = selectedIds.map((item) => String(item._id));
                const selected = await commentModel.find({ _id: { $in: sortedIds } })
                    .populate("userid", "name image username").populate("mentions", "username").lean();
                const byId = new Map(selected.map((comment) => [toId(comment._id), comment]));
                comments = sortedIds.map((id) => byId.get(id)).filter(Boolean);
            } else {
                comments = await commentModel.find(filter)
                    .sort(req.query.sort === "oldest" ? { createdAt: 1, _id: 1 } : { createdAt: -1, _id: -1 })
                    .skip(skip).limit(limit)
                    .populate("userid", "name image username").populate("mentions", "username").lean();
            }
        } else {
            comments = await commentModel.find(filter).populate("userid", "name image username").populate("mentions", "username").lean();
        }
        await Promise.all(comments.map(ensureCommentPublicId));
        const missingParentIds = [...new Set(comments.map((comment) => toId(comment.parentComment)).filter((parentId) => parentId && !comments.some((comment) => toId(comment._id) === parentId)))];
        const parentComments = missingParentIds.length ? await commentModel.find({ _id: { $in: missingParentIds } }).select("_id publicId").lean() : [];
        await Promise.all(parentComments.map(ensureCommentPublicId));
        const publicIdByInternalId = new Map([...comments, ...parentComments].map((comment) => [toId(comment._id), comment.publicId]));
        const replyCounts = new Map();
        if (comments.length) {
            const ids = comments.map((comment) => comment._id);
            const replyCountsByParent = await commentModel.aggregate([
                { $match: { videoid: new mongoose.Types.ObjectId(videoid), parentComment: { $in: ids } } },
                { $group: { _id: "$parentComment", count: { $sum: 1 } } },
            ]);
            replyCountsByParent.forEach((item) => replyCounts.set(toId(item._id), item.count));
        }
        const viewerId = req.account ? String(req.account._id) : "";
        const videoOwnerId = String(video?.uploader || "");
        const sortedComments = hasPagination && req.query.sort === "relevant"
            ? comments
            : hasPagination && req.query.sort === "most-liked"
                ? comments
                : getSortedComments(comments, req.query.sort);
        const publicComments = sortedComments.map((comment) => mapPublicComment(comment, viewerId, replyCounts, publicIdByInternalId, videoOwnerId));
        return res.status(200).json(hasPagination
            ? { comments: publicComments, page, limit, total, hasMore: page * limit < total }
            : publicComments);
    } catch (error) {
        console.error("Get comments error:", error);
        return res.status(500).json({ message: "Unable to load comments." });
    }
};

export const editcomment = async (req, res) => {
    const { id } = req.params;
    const body = String(req.body.commentbody || "").trim();
    const expectedVersion = Number(req.body.version);
    if (!validCommentKey(id) || !body || body.length > 2000 || !Number.isInteger(expectedVersion)) {
        return res.status(400).json({ message: "Invalid comment details. Refresh the comment and try again." });
    }
    const result = moderateComment(body);
    if (!result.allowed) return res.status(422).json({ message: result.reason === "profanity" ? "Please remove abusive language before saving." : "This edit looks like spam or contains an unsafe link." });

    try {
        const current = await findCommentByKey(id);
        if (!current) return res.status(404).json({ message: "Comment not found." });
        if (String(current.userid) !== String(req.account._id)) return res.status(403).json({ message: "You can edit only your own comments." });
        if (current.isDeleted || current.isHidden) return res.status(409).json({ message: "This comment can no longer be edited." });
        if (Date.now() - new Date(current.createdAt || current.commentedon).getTime() > EDIT_WINDOW_MS) {
            return res.status(403).json({ message: "The edit window for this comment has ended." });
        }
        if (current.version !== expectedVersion) return res.status(409).json({ message: "This comment changed in another tab. Refresh it before editing." });

        const normalizedText = normalizeCommentText(body);
        const duplicate = await commentModel.exists({ _id: { $ne: current._id }, userid: req.account._id, videoid: current.videoid, normalizedText, isDeleted: false, createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } });
        if (duplicate) return res.status(409).json({ message: "You have already posted this comment recently." });
        const mentionHandles = [...new Set([...body.matchAll(/@([\p{L}\p{N}_.-]{2,30})/gu)].map((match) => match[1].toLowerCase()))].slice(0, 8);
        const mentionedUsers = mentionHandles.length ? await userModel.find({ username: { $in: mentionHandles } }).select("_id") : [];
        const now = new Date();
        const update = {
            $set: { commentbody: body, normalizedText, editedAt: now, mentions: mentionedUsers.map((user) => user._id), translations: new Map() },
            $inc: { version: 1, editCount: 1 },
        };
        if (!(current.history || []).some((entry) => entry.version === current.version)) {
            update.$push = { history: { version: current.version, body: current.commentbody, editedBy: req.account._id, action: current.editCount ? "edited" : "created", editedAt: current.editedAt || current.createdAt } };
        }
        const updated = await commentModel.findOneAndUpdate(
            { _id: current._id, userid: req.account._id, version: expectedVersion, isDeleted: false, isHidden: false },
            update,
            { returnDocument: "after", runValidators: true }
        );
        if (!updated) return res.status(409).json({ message: "This comment changed while you were editing. Refresh and try again." });
        await audit({ actor: req.account._id, comment: updated._id, video: updated.videoid, action: "edited", metadata: { version: updated.version } });
        const fresh = await commentModel.findById(updated._id).populate("userid", "name image username").populate("mentions", "username").lean();
        await ensureCommentPublicId(fresh);
        return res.status(200).json({ comment: mapPublicComment(fresh, String(req.account._id), new Map(), await publicIdMappingFor(fresh)) });
    } catch (error) {
        console.error("Edit comment error:", error);
        return res.status(500).json({ message: "Unable to save this edit." });
    }
};

export const deletecomment = async (req, res) => {
    const { id } = req.params;
    if (!validCommentKey(id)) return res.status(400).json({ message: "Invalid comment reference." });
    try {
        const current = await findCommentByKey(id);
        if (!current) return res.status(404).json({ message: "Comment not found." });
        const isAuthor = String(current.userid) === String(req.account._id);
        if (!isAuthor) {
            const ownedVideo = await videoModel.findOne({ _id: current.videoid, uploader: req.account._id, status: "active" }).select("_id").lean();
            if (!ownedVideo) return res.status(403).json({ message: "You can remove comments only from your own videos." });
            if (current.isDeleted || current.isHidden) return res.status(200).json({ comment: { _id: await ensureCommentPublicId(current), isHidden: true } });
            const hidden = await commentModel.findOneAndUpdate(
                { _id: current._id, isDeleted: false, isHidden: false },
                { $set: { isHidden: true }, $inc: { version: 1 } },
                { returnDocument: "after" },
            );
            if (!hidden) return res.status(409).json({ message: "This comment changed while you were moderating it. Refresh and try again." });
            await audit({ actor: req.account._id, comment: hidden._id, video: hidden.videoid, action: "moderated", metadata: { action: "hidden-by-video-owner" } });
            return res.status(200).json({ comment: { _id: await ensureCommentPublicId(hidden), isHidden: true } });
        }
        if (current.isDeleted) return res.status(200).json({ comment: { _id: await ensureCommentPublicId(current), isDeleted: true } });
        if (Date.now() - new Date(current.createdAt || current.commentedon).getTime() > EDIT_WINDOW_MS) {
            return res.status(403).json({ message: "The delete window for this comment has ended." });
        }
        const historyEntry = { version: current.version + 1, body: "", editedBy: req.account._id, action: "deleted", editedAt: new Date() };
        const update = {
            $set: { commentbody: "", normalizedText: "", isDeleted: true, editedAt: null },
            $inc: { version: 1 },
            $push: { history: historyEntry },
        };
        if (!(current.history || []).some((entry) => entry.version === current.version)) {
            update.$push.history = { $each: [
                { version: current.version, body: current.commentbody, editedBy: req.account._id, action: current.editCount ? "edited" : "created", editedAt: current.editedAt || current.createdAt },
                historyEntry,
            ] };
        }
        const updated = await commentModel.findOneAndUpdate(
            { _id: current._id, userid: req.account._id, version: current.version, isDeleted: false },
            update,
            { returnDocument: "after" }
        );
        if (!updated) return res.status(409).json({ message: "This comment changed while you were deleting it. Refresh and try again." });
        await audit({ actor: req.account._id, comment: updated._id, video: updated.videoid, action: "deleted", metadata: { version: updated.version } });
        return res.status(200).json({ comment: { _id: await ensureCommentPublicId(updated), isDeleted: true } });
    } catch (error) {
        console.error("Delete comment error:", error);
        return res.status(500).json({ message: "Unable to delete this comment." });
    }
};

export const reactToComment = async (req, res) => {
    const { id } = req.params;
    const { reaction } = req.body;
    if (!validCommentKey(id) || !["like", "dislike"].includes(reaction)) return res.status(400).json({ message: "Choose like or dislike." });
    try {
        const current = await findCommentByKey(id);
        if (!current || current.isDeleted || current.isHidden) return res.status(404).json({ message: "This comment is no longer available." });
        const userId = String(req.account._id);
        const list = reaction === "like" ? current.likes : current.dislikes;
        const alreadySelected = list.some((value) => String(value) === userId);
        const update = alreadySelected
            ? { $pull: { likes: req.account._id, dislikes: req.account._id } }
            : reaction === "like"
                ? { $addToSet: { likes: req.account._id }, $pull: { dislikes: req.account._id } }
                : { $addToSet: { dislikes: req.account._id }, $pull: { likes: req.account._id } };
        const updated = await commentModel.findByIdAndUpdate(current._id, update, { returnDocument: "after" });
        const liked = updated.likes.some((value) => String(value) === userId);
        const disliked = updated.dislikes.some((value) => String(value) === userId);
        await audit({ actor: req.account._id, comment: current._id, video: updated.videoid, action: "reaction", metadata: { reaction: liked ? "like" : disliked ? "dislike" : null } });
        return res.status(200).json({ likesCount: updated.likes.length, dislikesCount: updated.dislikes.length, reaction: liked ? "like" : disliked ? "dislike" : null });
    } catch (error) {
        console.error("Comment reaction error:", error);
        return res.status(500).json({ message: "Unable to update your reaction." });
    }
};

export const reportComment = async (req, res) => {
    const { id } = req.params;
    const reason = String(req.body.reason || "");
    const allowedReasons = ["spam", "harassment", "offensive", "misinformation", "other"];
    if (!validCommentKey(id) || !allowedReasons.includes(reason)) return res.status(400).json({ message: "Choose a report reason." });
    try {
        const comment = await findCommentByKey(id);
        if (!comment) return res.status(404).json({ message: "Comment not found." });
        if (String(comment.userid) === String(req.account._id)) return res.status(400).json({ message: "You cannot report your own comment." });
        const details = String(req.body.details || "").trim().slice(0, 500);
        let report;
        let duplicate = false;
        try {
            report = await commentReportModel.create({ comment: comment._id, video: comment.videoid, reporter: req.account._id, reason, details, commentSnapshot: comment.commentbody });
        } catch (error) {
            if (error.code !== 11000) throw error;
            duplicate = true;
            report = await commentReportModel.findOne({ comment: comment._id, reporter: req.account._id });
        }
        if (!duplicate) await audit({ actor: req.account._id, comment: comment._id, video: comment.videoid, action: "report", metadata: { reportId: report._id, reason } });
        const duplicateMessage = report.status === "open"
            ? "You already reported this comment. It remains in the moderator review queue."
            : "You already reported this comment. The moderator decision is recorded.";
        return res.status(duplicate ? 200 : 201).json({ status: report.status, duplicate, message: duplicate ? duplicateMessage : "Thanks. This comment has been sent for moderator review." });
    } catch (error) {
        console.error("Comment report error:", error);
        return res.status(500).json({ message: "Unable to submit this report." });
    }
};

export const getCommentHistory = async (req, res) => {
    const { id } = req.params;
    if (!validCommentKey(id)) return res.status(400).json({ message: "Invalid comment reference." });
    try {
        const comment = await findCommentByKey(id).populate("history.editedBy", "name username").lean();
        if (!comment) return res.status(404).json({ message: "Comment not found." });
        if (String(comment.userid) !== String(req.account._id) && !isCommentModerator(req.account)) {
            return res.status(403).json({ message: "Only the author or a moderator can view the edit history." });
        }
        const history = [...(comment.history || [])];
        if (!comment.isDeleted && comment.commentbody && !history.some((entry) => entry.version === comment.version)) {
            history.push({ version: comment.version, body: comment.commentbody, editedBy: comment.userid, action: comment.editedAt ? "edited" : "created", editedAt: comment.editedAt || comment.createdAt });
        }
        return res.status(200).json({ history: history.sort((a, b) => a.version - b.version).map(({ version, body, action, editedAt }) => ({ version, body, action, editedAt })) });
    } catch (error) {
        console.error("Comment history error:", error);
        return res.status(500).json({ message: "Unable to load comment history." });
    }
};

export const translateComment = async (req, res) => {
    const commentId = String(req.body.commentId || "");
    const target = normalizeLanguage(req.body.targetLanguage);
    if (!validCommentKey(commentId) || target === "auto") return res.status(400).json({ message: "Choose a target language." });
    try {
        const translationAttempts = await incrementRateWindow(req.account._id, "translate", 60_000);
        if (translationAttempts.count > 30) return res.status(429).json({ message: "Translation limit reached. Try again in a minute." });
        const comment = await findCommentByKey(commentId, { isDeleted: false, isHidden: false }).select("_id commentbody language translations version");
        if (!comment) return res.status(404).json({ message: "This comment is no longer available to translate." });
        const internalCommentId = comment._id;
        const cachedTranslation = comment.translations?.get(target) || comment.translations?.[target];
        if (cachedTranslation) return res.status(200).json({ translatedText: cachedTranslation, detectedSourceLanguage: comment.language || "auto", cached: true });

        const text = String(comment.commentbody || "").trim();
        if (!text || text.length > 2000) return res.status(400).json({ message: "This comment cannot be translated." });
        const source = normalizeLanguage(comment.language);
        if (source !== "auto" && source.replace("_", "-").toLowerCase() === target.replace("_", "-").toLowerCase()) {
            return res.status(200).json({ translatedText: text, detectedSourceLanguage: source, sameLanguage: true });
        }

        const translation = await translateText({ text, sourceLanguage: source, targetLanguage: target });
        const { translatedText, detectedSourceLanguage } = translation;
        const cacheUpdate = { [`translations.${target}`]: translatedText };
        if (source === "auto" && detectedSourceLanguage !== "auto") cacheUpdate.language = normalizeLanguage(detectedSourceLanguage);
        const cacheResult = await commentModel.updateOne({ _id: internalCommentId, version: comment.version, isDeleted: false, isHidden: false }, { $set: cacheUpdate });
        if (!cacheResult.matchedCount) return res.status(409).json({ message: "This comment changed while it was translating. Try again." });
        return res.status(200).json({ translatedText, detectedSourceLanguage });
    } catch (error) {
        console.error("Comment translation request failed:", error.message);
        return res.status(error.status || 502).json({ message: error.message || "Translation could not reach the translation service. Try again shortly." });
    }
};

export const translateCallMessage = async (req, res) => {
    try {
        const text = String(req.body.text || "").trim();
        const targetLanguage = normalizeLanguage(req.body.targetLanguage);
        const attempts = await incrementRateWindow(req.account._id, "call-translate", 60_000);
        if (attempts.count > 30) return res.status(429).json({ message: "Translation limit reached. Try again in a minute." });
        const translation = await translateText({ text, targetLanguage });
        return res.status(200).json(translation);
    } catch (error) {
        return res.status(error.status || 502).json({ message: error.message || "Translation could not reach the translation service. Try again shortly." });
    }
};

export const getModerationReports = async (req, res) => {
    try {
        const requestedStatus = String(req.query.status || "open");
        const filter = requestedStatus === "all" ? {} : { status: requestedStatus === "resolved" ? "resolved" : "open" };
        const reports = await commentReportModel.find(filter)
            .sort({ createdAt: 1 })
            .populate("reporter", "name username")
            .populate({ path: "comment", populate: { path: "userid", select: "name username image" } })
            .lean();
        return res.status(200).json({ reports });
    } catch (error) {
        console.error("Moderation queue error:", error);
        return res.status(500).json({ message: "Unable to load the review queue." });
    }
};

export const getModerationAudit = async (_req, res) => {
    try {
        const events = await commentAuditModel.find()
            .sort({ createdAt: -1 })
            .limit(100)
            .populate("actor", "name username")
            .populate("comment", "commentbody isDeleted isHidden")
            .lean();
        return res.status(200).json({ events });
    } catch (error) {
        console.error("Comment moderation audit error:", error);
        return res.status(500).json({ message: "Unable to load moderation history." });
    }
};

export const resolveCommentReport = async (req, res) => {
    const { reportId } = req.params;
    const { decision } = req.body;
    if (!validObjectId(reportId) || !["hidden", "dismissed", "restored"].includes(decision)) {
        return res.status(400).json({ message: "Choose hide, restore, or dismiss." });
    }
    try {
        const report = await commentReportModel.findOne({ _id: reportId, status: "open" });
        if (!report) return res.status(404).json({ message: "This report is already resolved or no longer exists." });
        if (decision === "hidden") await commentModel.updateOne({ _id: report.comment }, { $set: { isHidden: true } });
        if (decision === "restored") await commentModel.updateOne({ _id: report.comment }, { $set: { isHidden: false } });
        report.status = "resolved";
        report.decision = decision;
        report.handledBy = req.account._id;
        report.handledAt = new Date();
        await report.save();
        await audit({ actor: req.account._id, comment: report.comment, video: report.video, action: "moderated", metadata: { reportId: report._id, decision } });
        return res.status(200).json({ message: "The report has been resolved." });
    } catch (error) {
        console.error("Resolve comment report error:", error);
        return res.status(500).json({ message: "Unable to resolve this report." });
    }
};
