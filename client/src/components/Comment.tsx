"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { formatDistanceToNow } from "date-fns";
import {
  ChevronDown, ChevronUp, Clock3, Languages, MessageCircle, Pencil,
  Reply, Send, ShieldAlert, ThumbsDown, ThumbsUp, Trash2, X,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { API, useAuth } from "@/lib/AuthContext";
import { ActionConfirmDialog } from "@/components/ActionConfirmDialog";

type Reaction = "like" | "dislike" | null;
interface CommentHistory { version: number; body: string; action: string; editedAt: string; }
interface CommentType {
  _id: string;
  isOwner: boolean;
  isVideoOwner?: boolean;
  username: string;
  displayName: string;
  profilePicture: string;
  commentbody: string;
  commentedon: string;
  createdAt: string;
  editedAt?: string | null;
  edited: boolean;
  version: number;
  isDeleted: boolean;
  isHidden: boolean;
  parentComment: string | null;
  replyCount: number;
  likesCount: number;
  dislikesCount: number;
  reaction: Reaction;
  language: string;
  mentions: string[];
  replies: CommentType[];
}
interface CaptchaChallenge { id: string; prompt: string; expiresInSeconds: number; }
interface CommentProps { videoId: string; collapsible?: boolean; }

const LANGUAGES = [
  ["en", "English"], ["hi", "Hindi"], ["bn", "Bengali"], ["ta", "Tamil"], ["te", "Telugu"],
  ["ur", "Urdu"], ["es", "Spanish"], ["fr", "French"], ["de", "German"], ["pt", "Portuguese"],
  ["ar", "Arabic"], ["zh", "Chinese"], ["ja", "Japanese"], ["ko", "Korean"], ["ru", "Russian"],
  ["it", "Italian"], ["tr", "Turkish"], ["id", "Indonesian"], ["sw", "Swahili"], ["nl", "Dutch"],
] as const;
const REPORT_REASONS = [
  ["spam", "Spam or misleading"], ["harassment", "Harassment or bullying"],
  ["offensive", "Offensive content"], ["misinformation", "Misinformation"], ["other", "Other"],
] as const;
const EDIT_WINDOW_MS = Math.max(1, Number(process.env.NEXT_PUBLIC_COMMENT_EDIT_WINDOW_MINUTES) || 15) * 60 * 1000;

function formatWhen(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "Just now";
  return formatDistanceToNow(date, { addSuffix: true });
}

function makeTree(flatComments: CommentType[]) {
  const nodes = new Map(flatComments.map((comment) => [comment._id, { ...comment, replies: [] as CommentType[] }]));
  const roots: CommentType[] = [];
  nodes.forEach((comment) => {
    const parent = comment.parentComment ? nodes.get(comment.parentComment) : undefined;
    if (parent) parent.replies.push(comment);
    else roots.push(comment);
  });
  return roots;
}

function highlightMentions(text: string): ReactNode[] {
  return text.split(/(@[\p{L}\p{N}_.-]{2,30})/gu).map((part, index) => part.startsWith("@")
    ? <span key={`${part}-${index}`} className="font-medium text-primary">{part}</span>
    : part);
}

function updateInTree(comments: CommentType[], id: string, update: (comment: CommentType) => CommentType): CommentType[] {
  return comments.map((comment) => comment._id === id
    ? update(comment)
    : { ...comment, replies: updateInTree(comment.replies || [], id, update) });
}

export default function Comment({ videoId, collapsible = false }: CommentProps) {
  const { user } = useAuth();
  const [comments, setComments] = useState<CommentType[]>([]);
  const [newComment, setNewComment] = useState("");
  const [sourceLanguage, setSourceLanguage] = useState("auto");
  const [preferredLanguage, setPreferredLanguage] = useState("en");
  const [sort, setSort] = useState("relevant");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [totalComments, setTotalComments] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [expanded, setExpanded] = useState(!collapsible);
  const [currentTime, setCurrentTime] = useState(0);
  const [loadError, setLoadError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState("");
  const [captcha, setCaptcha] = useState<CaptchaChallenge | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [reportId, setReportId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState("spam");
  const [reportDetails, setReportDetails] = useState("");
  const [translationById, setTranslationById] = useState<Record<string, string>>({});
  const [translatedToById, setTranslatedToById] = useState<Record<string, string>>({});
  const [translationErrors, setTranslationErrors] = useState<Record<string, string>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [showTranslation, setShowTranslation] = useState<Record<string, boolean>>({});
  const [historyById, setHistoryById] = useState<Record<string, CommentHistory[]>>({});
  const [historyOpenId, setHistoryOpenId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<CommentType | null>(null);
  const [expandedComments, setExpandedComments] = useState<string[]>([]);

  useEffect(() => {
    queueMicrotask(() => {
      const browserLanguage = navigator.language.split("-")[0].toLowerCase();
      let savedLanguage = "";
      try { savedLanguage = localStorage.getItem("youtube-comment-language") || ""; } catch { /* Storage may be disabled. */ }
      const language = LANGUAGES.some(([code]) => code === savedLanguage) ? savedLanguage : LANGUAGES.some(([code]) => code === browserLanguage) ? browserLanguage : "en";
      setPreferredLanguage(language);
    });
  }, []);

  useEffect(() => {
    queueMicrotask(() => setCurrentTime(Date.now()));
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const loadComments = useCallback(async (requestedPage = 1, append = false) => {
    setLoadError("");
    if (append) setLoadingMore(true);
    else setLoading(true);
    try {
      const response = await API.get(`/api/comment/${videoId}`, { params: { sort, page: requestedPage, limit: 20 } });
      const payload = response.data;
      const incoming = Array.isArray(payload) ? payload : Array.isArray(payload.comments) ? payload.comments : [];
      setComments((current) => {
        if (!append) return incoming;
        const known = new Set(current.map((comment) => comment._id));
        return [...current, ...incoming.filter((comment: CommentType) => !known.has(comment._id))];
      });
      setTotalComments(Array.isArray(payload) ? payload.length : Number(payload.total) || 0);
      setPage(Array.isArray(payload) ? 1 : Number(payload.page) || requestedPage);
      setHasMore(!Array.isArray(payload) && Boolean(payload.hasMore));
    } catch (error) {
      console.error("Could not load comments:", error);
      setLoadError("Comments could not be loaded. Check your connection and try again.");
    } finally {
      if (append) setLoadingMore(false);
      else setLoading(false);
    }
  }, [sort, videoId]);

  useEffect(() => { queueMicrotask(() => { void loadComments(1, false); }); }, [loadComments]);

  const commentTree = useMemo(() => makeTree(comments), [comments]);

  function requireSignIn() {
    if (user?._id) return true;
    window.dispatchEvent(new Event("youtube:sign-in"));
    setNotice("Sign in to join the conversation.");
    return false;
  }

  async function submitComment(body: string, parentComment?: string) {
    const text = body.trim();
    if (!text || !requireSignIn() || submitting) return;
    setSubmitting(true);
    setNotice("");
    try {
      const response = await API.post("/api/comment/postcomment", {
        videoid: videoId,
        parentComment: parentComment || null,
        commentbody: text,
        language: sourceLanguage,
        ...(captcha ? { captcha: { id: captcha.id, answer: captchaAnswer } } : {}),
      });
      if (!response.data.comment) throw new Error("The comment was not saved.");
      setNewComment("");
      if (parentComment) setReplyDrafts((previous) => ({ ...previous, [parentComment]: "" }));
      setReplyTo(null);
      setCaptcha(null);
      setCaptchaAnswer("");
      setNotice("Comment posted.");
      await loadComments(1, false);
    } catch (error) {
      const response = (error as { response?: { status?: number; data?: { message?: string; captcha?: CaptchaChallenge } } }).response;
      setNotice(response?.data?.message || "We could not post your comment. Try again.");
      if (response?.status === 428 && response.data?.captcha) {
        setCaptcha(response.data.captcha);
        setCaptchaAnswer("");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function saveEdit(comment: CommentType) {
    if (!editDraft.trim() || !requireSignIn()) return;
    setSubmitting(true);
    setNotice("");
    try {
      const response = await API.post(`/api/comment/editcomment/${comment._id}`, { commentbody: editDraft.trim(), version: comment.version });
      setComments((previous) => updateInTree(previous, comment._id, () => response.data.comment));
      setEditingId(null);
      setEditDraft("");
      setNotice("Your edit was saved.");
    } catch (error) {
      const response = (error as { response?: { data?: { message?: string } } }).response;
      setNotice(response?.data?.message || "We could not save this edit.");
      await loadComments();
    } finally { setSubmitting(false); }
  }

  function deleteComment(comment: CommentType) {
    if (!requireSignIn()) return;
    setPendingDelete(comment);
  }

  async function removeComment(comment: CommentType) {
    try {
      await API.delete(`/api/comment/deletecomment/${comment._id}`);
      const isVideoOwnerModeration = Boolean(comment.isVideoOwner && !comment.isOwner);
      setComments((previous) => updateInTree(previous, comment._id, (item) => ({
        ...item,
        commentbody: "",
        isDeleted: !isVideoOwnerModeration,
        isHidden: isVideoOwnerModeration,
        version: item.version + 1,
      })));
      setNotice(isVideoOwnerModeration ? "Comment hidden from your video. Replies are still available." : "Comment deleted. Replies are still available.");
      return true;
    } catch (error) {
      const response = (error as { response?: { data?: { message?: string } } }).response;
      setNotice(response?.data?.message || "We could not delete this comment.");
      return false;
    }
  }

  async function react(comment: CommentType, reaction: Exclude<Reaction, null>) {
    if (!requireSignIn()) return;
    try {
      const response = await API.post(`/api/comment/${comment._id}/reaction`, { reaction });
      setComments((previous) => updateInTree(previous, comment._id, (item) => ({ ...item, ...response.data })));
    } catch (error) {
      const response = (error as { response?: { data?: { message?: string } } }).response;
      setNotice(response?.data?.message || "Your reaction could not be saved.");
    }
  }

  async function reportComment(comment: CommentType) {
    if (!requireSignIn()) return;
    try {
      const response = await API.post(`/api/comment/${comment._id}/report`, { reason: reportReason, details: reportDetails });
      setNotice(response.data.message || "Your report was sent to moderators.");
      setReportId(null);
      setReportDetails("");
    } catch (error) {
      const response = (error as { response?: { data?: { message?: string } } }).response;
      setNotice(response?.data?.message || "We could not submit this report.");
    }
  }

  async function translate(comment: CommentType) {
    const alreadyTranslatedToCurrentLanguage = translatedToById[comment._id] === preferredLanguage && Boolean(translationById[comment._id]);
    if (showTranslation[comment._id] && alreadyTranslatedToCurrentLanguage) {
      setShowTranslation((previous) => ({ ...previous, [comment._id]: false }));
      return;
    }
    if (alreadyTranslatedToCurrentLanguage) {
      setShowTranslation((previous) => ({ ...previous, [comment._id]: true }));
      return;
    }
    if (!requireSignIn()) return;
    setTranslatingId(comment._id);
    setTranslationErrors((previous) => ({ ...previous, [comment._id]: "" }));
    try {
      const response = await API.post("/api/comment/translate", { commentId: comment._id, targetLanguage: preferredLanguage });
      setTranslationById((previous) => ({ ...previous, [comment._id]: response.data.translatedText }));
      setTranslatedToById((previous) => ({ ...previous, [comment._id]: preferredLanguage }));
      setShowTranslation((previous) => ({ ...previous, [comment._id]: true }));
    } catch (error) {
      const response = (error as { response?: { data?: { message?: string } } }).response;
      setTranslationErrors((previous) => ({ ...previous, [comment._id]: response?.data?.message || "Translation failed. The original comment is unchanged." }));
    } finally { setTranslatingId(null); }
  }

  async function toggleHistory(comment: CommentType) {
    if (historyOpenId === comment._id) { setHistoryOpenId(null); return; }
    if (!historyById[comment._id]) {
      try {
        const response = await API.get(`/api/comment/history/${comment._id}`);
        setHistoryById((previous) => ({ ...previous, [comment._id]: response.data.history || [] }));
      } catch (error) {
        const response = (error as { response?: { data?: { message?: string } } }).response;
        setNotice(response?.data?.message || "Edit history could not be loaded.");
        return;
      }
    }
    setHistoryOpenId(comment._id);
  }

  function chooseLanguage(value: string) {
    setPreferredLanguage(value);
    try { localStorage.setItem("youtube-comment-language", value); } catch { /* Storage may be disabled. */ }
  }

  function toggleReply(comment: CommentType) {
    if (!requireSignIn()) return;
    setReplyTo((current) => current === comment._id ? null : comment._id);
  }

  function renderComment(comment: CommentType, depth = 0): ReactNode {
    const isOwner = comment.isOwner;
    const canEdit = isOwner && !comment.isDeleted && !comment.isHidden && currentTime > 0 && currentTime - new Date(comment.createdAt || comment.commentedon).getTime() <= EDIT_WINDOW_MS;
    const canModerate = comment.isVideoOwner && !isOwner && !comment.isDeleted && !comment.isHidden;
    const displayDate = comment.createdAt || comment.commentedon;
    const displayText = showTranslation[comment._id] && translatedToById[comment._id] === preferredLanguage ? translationById[comment._id] : comment.commentbody;
    const longComment = displayText.length > 300;
    const expanded = expandedComments.includes(comment._id);

    return <article key={comment._id} className="min-w-0" style={{ marginLeft: `min(${Math.min(depth, 4) * 14}px, 8vw)` }}>
      <div className="flex gap-3 sm:gap-4">
        <Avatar className="size-9 shrink-0 sm:size-10">
          <AvatarImage src={comment.profilePicture || ""} alt="" />
          <AvatarFallback>{comment.displayName?.[0]?.toUpperCase() || "U"}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-semibold">{comment.displayName || "Creator"}</span>
            <span className="text-xs text-muted-foreground">@{comment.username || "creator"}</span>
            <time className="text-xs text-muted-foreground" dateTime={displayDate} title={new Date(displayDate).toLocaleString()}>{formatWhen(displayDate)}</time>
            {comment.edited && !comment.isDeleted && <span className="text-xs text-muted-foreground">· edited</span>}
          </div>

          {editingId === comment._id ? <div className="mt-2 space-y-2">
            <Textarea value={editDraft} onChange={(event) => setEditDraft(event.target.value)} maxLength={2000} className="min-h-20 resize-y" />
            <div className="flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => { setEditingId(null); setEditDraft(""); }}>Cancel</Button><Button size="sm" onClick={() => void saveEdit(comment)} disabled={!editDraft.trim() || submitting}>Save edit</Button></div>
          </div> : <div className="mt-1">
            <p className={`whitespace-pre-wrap break-words text-sm leading-6 ${longComment && !expanded ? "line-clamp-5" : ""} ${comment.isDeleted || comment.isHidden ? "italic text-muted-foreground" : ""}`}>
              {comment.isDeleted ? "This comment was deleted by its author." : comment.isHidden ? "This comment is hidden while moderators review it." : highlightMentions(displayText || comment.commentbody)}
            </p>
            {longComment && !comment.isDeleted && !comment.isHidden && <button type="button" aria-expanded={expanded} onClick={() => setExpandedComments((current) => expanded ? current.filter((id) => id !== comment._id) : [...current, comment._id])} className="mt-1 cursor-pointer text-xs font-semibold text-foreground/75 hover:text-primary">{expanded ? "Show less" : "Show more"}</button>}
          </div>}

          {!comment.isDeleted && !comment.isHidden && translationById[comment._id] && translatedToById[comment._id] === preferredLanguage && <button type="button" onClick={() => setShowTranslation((previous) => ({ ...previous, [comment._id]: !previous[comment._id] }))} className="mt-1 text-xs font-medium text-primary hover:underline">{showTranslation[comment._id] ? "Show original" : `Show ${LANGUAGES.find(([code]) => code === preferredLanguage)?.[1] || "translation"}`}</button>}
          {!comment.isDeleted && !comment.isHidden && translationErrors[comment._id] && <p role="status" className="mt-1 text-xs text-muted-foreground">{translationErrors[comment._id]}</p>}

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {!comment.isDeleted && !comment.isHidden && <>
              <Button size="sm" variant="ghost" className={`h-8 rounded-full px-2.5 ${comment.reaction === "like" ? "text-primary" : ""}`} aria-label="Like comment" aria-pressed={comment.reaction === "like"} onClick={() => void react(comment, "like")}><ThumbsUp className="mr-1.5 size-4" />{comment.likesCount}</Button>
              <Button size="sm" variant="ghost" className={`h-8 rounded-full px-2.5 ${comment.reaction === "dislike" ? "text-primary" : ""}`} aria-label="Dislike comment" aria-pressed={comment.reaction === "dislike"} onClick={() => void react(comment, "dislike")}><ThumbsDown className="size-4" /><span className="sr-only">{comment.dislikesCount}</span></Button>
              <Button size="sm" variant="ghost" className="h-8 rounded-full px-2.5" onClick={() => toggleReply(comment)}><Reply className="mr-1.5 size-4" />Reply{comment.replyCount > 0 ? ` · ${comment.replyCount}` : ""}</Button>
              {user && <Button size="sm" variant="ghost" className="h-8 rounded-full px-2.5" onClick={() => void translate(comment)} disabled={translatingId === comment._id}><Languages className="mr-1.5 size-4" />{translatingId === comment._id ? "Translating…" : showTranslation[comment._id] && translatedToById[comment._id] === preferredLanguage ? "Show original" : translatedToById[comment._id] === preferredLanguage ? "Show translation" : "Translate"}</Button>}
              {user && !isOwner && <Button size="sm" variant="ghost" className="h-8 rounded-full px-2.5" onClick={() => { setReportId(reportId === comment._id ? null : comment._id); setNotice(""); }}><ShieldAlert className="mr-1.5 size-4" />Report</Button>}
              {canEdit && <Button size="sm" variant="ghost" className="h-8 rounded-full px-2.5" onClick={() => { setEditingId(comment._id); setEditDraft(comment.commentbody); }}><Pencil className="mr-1.5 size-4" />Edit</Button>}
              {canEdit && <Button size="sm" variant="ghost" className="h-8 rounded-full px-2.5 hover:text-destructive" onClick={() => void deleteComment(comment)}><Trash2 className="mr-1.5 size-4" />Delete</Button>}
              {canModerate && <Button size="sm" variant="ghost" className="h-8 rounded-full px-2.5 hover:text-destructive" onClick={() => void deleteComment(comment)}><Trash2 className="mr-1.5 size-4" />Remove</Button>}
            </>}
            {isOwner && <Button size="sm" variant="ghost" className="h-8 rounded-full px-2.5" onClick={() => void toggleHistory(comment)}><Clock3 className="mr-1.5 size-4" />History {historyOpenId === comment._id ? <ChevronUp className="ml-1 size-3" /> : <ChevronDown className="ml-1 size-3" />}</Button>}
          </div>

          {reportId === comment._id && <div className="mt-2 max-w-lg rounded-xl border border-border bg-muted/40 p-3">
            <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold">Report comment</p><button type="button" onClick={() => setReportId(null)} aria-label="Close report form"><X className="size-4" /></button></div>
            <div className="flex flex-wrap gap-2"><select value={reportReason} onChange={(event) => setReportReason(event.target.value)} className="h-9 min-w-48 rounded-lg border border-border bg-background px-3 text-sm">{REPORT_REASONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><Button size="sm" onClick={() => void reportComment(comment)}>Send report</Button></div>
            {reportReason === "other" && <Textarea value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} maxLength={500} placeholder="Add optional detail" className="mt-2 min-h-16 resize-y" />}
            <p className="mt-2 text-xs text-muted-foreground">Reports go to a moderator for review. They do not automatically remove the comment.</p>
          </div>}

          {historyOpenId === comment._id && historyById[comment._id] && <ol className="mt-2 space-y-2 rounded-xl border border-border bg-muted/30 p-3">
            {historyById[comment._id].map((entry) => <li key={`${entry.version}-${entry.action}`} className="border-b border-border/60 pb-2 last:border-0 last:pb-0"><div className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>Version {entry.version} · {entry.action}</span><time title={new Date(entry.editedAt).toLocaleString()}>{formatWhen(entry.editedAt)}</time></div><p className="mt-1 whitespace-pre-wrap break-words text-sm">{entry.action === "deleted" ? "Comment deleted" : entry.body}</p></li>)}
          </ol>}

          {replyTo === comment._id && <div className="mt-3 flex gap-2"><Avatar className="size-8 shrink-0"><AvatarImage src={user?.image || ""} /><AvatarFallback>{user?.name?.[0] || "U"}</AvatarFallback></Avatar><div className="min-w-0 flex-1"><Textarea value={replyDrafts[comment._id] || ""} onChange={(event) => setReplyDrafts((previous) => ({ ...previous, [comment._id]: event.target.value }))} maxLength={2000} placeholder={`Reply to @${comment.username}…`} className="min-h-16 resize-y" /><div className="mt-1 flex justify-end gap-2"><Button size="sm" variant="ghost" onClick={() => setReplyTo(null)}>Cancel</Button><Button size="sm" disabled={!replyDrafts[comment._id]?.trim() || submitting} onClick={() => void submitComment(replyDrafts[comment._id] || "", comment._id)}><Send className="mr-1.5 size-3.5" />Reply</Button></div></div></div>}

          {comment.replies?.length > 0 && <div className="mt-3 space-y-5 border-l border-border/70 pl-3 sm:pl-4">{comment.replies.map((reply) => renderComment(reply, depth + 1))}</div>}
        </div>
      </div>
    </article>;
  }

  function submitMainComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitComment(newComment);
  }

  return <>
  <section className="space-y-5" aria-label="Comments">
    <header className="flex flex-wrap items-center justify-between gap-3">
      {collapsible ? <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-2 text-left transition-colors hover:bg-muted/70">
        <MessageCircle className="size-5 text-muted-foreground" /><span className="text-xl font-bold">{totalComments.toLocaleString()} comments</span>{expanded ? <ChevronUp className="ml-1 size-4 text-muted-foreground" /> : <ChevronDown className="ml-1 size-4 text-muted-foreground" />}
      </button> : <div className="flex items-center gap-2"><MessageCircle className="size-5 text-muted-foreground" /><h2 className="text-xl font-bold">{totalComments.toLocaleString()} comments</h2></div>}
      {(!collapsible || expanded) && <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="comment-sort" className="sr-only">Sort comments</label>
        <select id="comment-sort" value={sort} onChange={(event) => setSort(event.target.value)} className="h-9 rounded-full border border-border bg-background px-3 text-sm">
          <option value="relevant">Most relevant</option><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="most-liked">Most liked</option>
        </select>
        <label htmlFor="comment-language" className="sr-only">Translate into</label>
        <select id="comment-language" value={preferredLanguage} onChange={(event) => chooseLanguage(event.target.value)} className="h-9 max-w-41 rounded-full border border-border bg-background px-3 text-sm" title="Preferred translation language">
          {LANGUAGES.map(([code, label]) => <option key={code} value={code}>Translate to {label}</option>)}
        </select>
      </div>}
    </header>

    {(!collapsible || expanded) && <div className="space-y-5">
    {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-sm"><span>{notice}</span><button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}><X className="size-4" /></button></div>}

    {user ? <form onSubmit={submitMainComment} className="flex gap-3 sm:gap-4">
      <Avatar className="size-9 shrink-0 sm:size-10"><AvatarImage src={user.image || ""} alt="" /><AvatarFallback>{user.name?.[0]?.toUpperCase() || "U"}</AvatarFallback></Avatar>
      <div className="min-w-0 flex-1 space-y-2">
        <Textarea value={newComment} onChange={(event) => setNewComment(event.target.value)} maxLength={2000} placeholder="Add a comment… Use @username to mention someone" className="min-h-20 resize-y" aria-label="Write a comment" />
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="comment-source-language" className="sr-only">Comment language</label>
          <select id="comment-source-language" value={sourceLanguage} onChange={(event) => setSourceLanguage(event.target.value)} className="h-9 max-w-40 rounded-full border border-border bg-background px-3 text-xs"><option value="auto">Detect language</option>{LANGUAGES.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select>
          <span className="ml-auto text-xs text-muted-foreground">{newComment.length}/2000</span>
          <Button type="button" variant="ghost" size="sm" onClick={() => setNewComment("")} disabled={!newComment || submitting}>Cancel</Button>
          <Button type="submit" size="sm" disabled={!newComment.trim() || submitting}>{submitting ? "Posting…" : "Comment"}</Button>
        </div>
        {captcha && <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3" role="group" aria-label="Comment verification">
          <ShieldAlert className="size-4 text-amber-600" /><span className="text-sm">{captcha.prompt}</span><input inputMode="numeric" pattern="[0-9]*" value={captchaAnswer} onChange={(event) => setCaptchaAnswer(event.target.value)} aria-label="Verification answer" className="h-9 w-20 rounded-lg border border-border bg-background px-2 text-center" /><span className="text-xs text-muted-foreground">Quick anti-spam check</span>
        </div>}
      </div>
    </form> : <div className="rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground"><button type="button" className="font-medium text-primary hover:underline" onClick={requireSignIn}>Sign in</button> to comment, reply, react, translate, and report.</div>}

    {loadError && <div className="rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm"><p>{loadError}</p><Button variant="ghost" size="sm" onClick={() => { setLoading(true); void loadComments(); }}>Try again</Button></div>}
    {loading ? <div className="space-y-5" aria-label="Loading comments">{[0, 1, 2].map((item) => <div key={item} className="flex animate-pulse gap-3"><div className="size-10 rounded-full bg-muted" /><div className="flex-1 space-y-2 pt-1"><div className="h-3 w-36 rounded bg-muted" /><div className="h-3 w-3/4 rounded bg-muted" /></div></div>)}</div>
      : commentTree.length === 0 && !loadError ? <div className="rounded-2xl border border-dashed border-border px-5 py-10 text-center"><MessageCircle className="mx-auto size-8 text-muted-foreground/50" /><p className="mt-3 font-medium">Start the conversation</p><p className="mt-1 text-sm text-muted-foreground">Be the first to share a thought about this video.</p></div>
        : <div className="space-y-6">{commentTree.map((comment) => renderComment(comment))}</div>}
    {hasMore && <div className="flex justify-center pt-1"><Button type="button" variant="outline" className="cursor-pointer rounded-full" disabled={loadingMore} onClick={() => void loadComments(page + 1, true)}>{loadingMore ? "Loading comments…" : "Load more comments"}</Button></div>}
    </div>}
  </section>
  <ActionConfirmDialog open={Boolean(pendingDelete)} onOpenChange={(open) => { if (!open) setPendingDelete(null); }} title={pendingDelete?.isVideoOwner && !pendingDelete?.isOwner ? "Remove this comment?" : "Delete this comment?"} description={pendingDelete?.isVideoOwner && !pendingDelete?.isOwner ? "The comment will be hidden from your video. Its replies will stay in the conversation." : "The comment will be removed. Replies will stay in the conversation."} confirmLabel={pendingDelete?.isVideoOwner && !pendingDelete?.isOwner ? "Remove comment" : "Delete comment"} onConfirm={async () => pendingDelete ? await removeComment(pendingDelete) : false} />
  </>;
}
