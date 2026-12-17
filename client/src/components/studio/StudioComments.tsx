"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { formatDistanceToNow } from "date-fns";
import { LoaderCircle, MessageSquareText, Reply, Send, ShieldAlert, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { ActionConfirmDialog } from "@/components/ActionConfirmDialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { API } from "@/lib/AuthContext";
import { useStudio } from "@/components/studio/StudioFrame";

interface StudioComment {
    id: string;
    text: string;
    hidden: boolean;
    editedAt?: string | null;
    createdAt: string;
    isReply: boolean;
    videoId: string;
    videoTitle: string;
    canReply: boolean;
    commenter: { name: string; username: string; image: string };
}
interface CaptchaChallenge { id: string; prompt: string; commentId: string; }

export default function StudioComments() {
    const { refreshOverview } = useStudio();
    const [comments, setComments] = useState<StudioComment[]>([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(false);
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState("");
    const [replyTo, setReplyTo] = useState<string | null>(null);
    const [drafts, setDrafts] = useState<Record<string, string>>({});
    const [submitting, setSubmitting] = useState(false);
    const [captcha, setCaptcha] = useState<CaptchaChallenge | null>(null);
    const [captchaAnswer, setCaptchaAnswer] = useState("");
    const [pendingRemoval, setPendingRemoval] = useState<StudioComment | null>(null);

    const loadComments = useCallback(async (requestedPage = 1, append = false) => {
        setError("");
        if (append) setLoadingMore(true);
        else setLoading(true);
        try {
            const response = await API.get("/api/studio/comments", { params: { page: requestedPage, limit: 20 }, timeout: 15000 });
            const rows = Array.isArray(response.data.comments) ? response.data.comments as StudioComment[] : [];
            setComments((current) => {
                if (!append) return rows;
                const ids = new Set(current.map((comment) => comment.id));
                return [...current, ...rows.filter((comment) => !ids.has(comment.id))];
            });
            setTotal(Number(response.data.total) || 0);
            setPage(Number(response.data.page) || requestedPage);
            setHasMore(Boolean(response.data.hasMore));
        } catch (requestError) {
            const message = (requestError as { response?: { data?: { message?: string } } }).response?.data?.message;
            setError(message || "Channel comments could not be loaded. Try again shortly.");
        } finally {
            if (append) setLoadingMore(false);
            else setLoading(false);
        }
    }, []);

    useEffect(() => { queueMicrotask(() => { void loadComments(1, false); }); }, [loadComments]);

    async function submitReply(event: FormEvent<HTMLFormElement>, comment: StudioComment) {
        event.preventDefault();
        const text = (drafts[comment.id] || "").trim();
        if (!text || submitting) return;
        setSubmitting(true);
        try {
            await API.post("/api/comment/postcomment", {
                videoid: comment.videoId,
                parentComment: comment.id,
                commentbody: text,
                language: "auto",
                ...(captcha?.commentId === comment.id ? { captcha: { id: captcha.id, answer: captchaAnswer } } : {}),
            });
            setDrafts((current) => ({ ...current, [comment.id]: "" }));
            setReplyTo(null);
            setCaptcha(null);
            setCaptchaAnswer("");
            toast.success("Reply posted.");
            setPage(1);
            await loadComments(1, false);
            await refreshOverview();
        } catch (requestError) {
            const response = requestError as { response?: { status?: number; data?: { message?: string; captcha?: { id: string; prompt: string } } } };
            if (response.response?.status === 428 && response.response.data?.captcha) {
                setCaptcha({ ...response.response.data.captcha, commentId: comment.id });
                setCaptchaAnswer("");
            }
            toast.error(response.response?.data?.message || "Your reply could not be posted.");
        } finally { setSubmitting(false); }
    }

    async function removeComment() {
        if (!pendingRemoval) return false;
        try {
            await API.delete(`/api/comment/deletecomment/${pendingRemoval.id}`);
            setComments((current) => current.filter((comment) => comment.id !== pendingRemoval.id));
            setTotal((current) => Math.max(0, current - 1));
            toast.success("Comment hidden from your channel.");
            await refreshOverview();
        } catch (requestError) {
            const message = (requestError as { response?: { data?: { message?: string } } }).response?.data?.message;
            toast.error(message || "This comment could not be removed.");
            return false;
        }
    }

    return <div className="space-y-5">
        <header><p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Community</p><h2 className="mt-1 text-2xl font-bold tracking-tight">Comments</h2><p className="mt-1 text-sm text-muted-foreground">Reply to viewers and hide comments on your videos when needed.</p></header>
        <section className="overflow-hidden rounded-2xl border border-border bg-card">
            <div className="flex items-center gap-2 border-b border-border px-4 py-4 sm:px-5"><MessageSquareText className="size-4 text-primary" /><p className="text-sm font-semibold">{total.toLocaleString()} channel comments</p></div>
            {loading ? <div className="flex min-h-52 items-center justify-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" />Loading comments…</div>
                : error ? <div className="px-5 py-10 text-center"><p role="alert" className="text-sm text-destructive">{error}</p><Button type="button" variant="outline" className="mt-4 cursor-pointer rounded-full" onClick={() => void loadComments(1, false)}>Try again</Button></div>
                    : comments.length === 0 ? <div className="px-5 py-12 text-center"><MessageSquareText className="mx-auto size-8 text-muted-foreground/50" /><p className="mt-3 font-medium">No comments to manage yet</p><p className="mt-1 text-sm text-muted-foreground">Comments on your videos will appear here.</p></div>
                        : <div className="divide-y divide-border">{comments.map((comment) => <article key={comment.id} className={`min-w-0 p-4 sm:p-5 ${comment.isReply ? "bg-muted/15" : ""}`}>
                            <div className="flex items-start gap-3">
                                <Avatar className="size-9 shrink-0"><AvatarImage src={comment.commenter.image || ""} alt="" /><AvatarFallback>{comment.commenter.name?.[0]?.toUpperCase() || "U"}</AvatarFallback></Avatar>
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="text-sm font-semibold">{comment.commenter.name}</span>{comment.commenter.username && <span className="text-xs text-muted-foreground">@{comment.commenter.username}</span>}<time className="text-xs text-muted-foreground" dateTime={comment.createdAt}>{formatWhen(comment.createdAt)}</time>{comment.editedAt && <span className="text-xs text-muted-foreground">· edited</span>}{comment.isReply && <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium"><Reply className="size-3" />Reply</span>}</div>
                                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{comment.text}</p>
                                    <p className="mt-2 truncate text-xs text-muted-foreground">On: <span className="font-medium text-foreground/80">{comment.videoTitle}</span></p>
                                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                        {comment.canReply && <Button type="button" size="sm" variant="ghost" className="h-8 cursor-pointer rounded-full px-2.5" onClick={() => { setReplyTo((current) => current === comment.id ? null : comment.id); setCaptcha(null); }}><Reply className="mr-1.5 size-4" />Reply</Button>}
                                        <Button type="button" size="sm" variant="ghost" className="h-8 cursor-pointer rounded-full px-2.5 text-muted-foreground hover:text-destructive" onClick={() => setPendingRemoval(comment)}><Trash2 className="mr-1.5 size-4" />Hide</Button>
                                    </div>
                                    {replyTo === comment.id && <form onSubmit={(event) => void submitReply(event, comment)} className="mt-3 space-y-2 rounded-xl border border-border bg-muted/20 p-3">
                                        <div className="flex items-start gap-2"><Textarea aria-label={`Reply to ${comment.commenter.name}`} value={drafts[comment.id] || ""} maxLength={2000} rows={3} onChange={(event) => setDrafts((current) => ({ ...current, [comment.id]: event.target.value }))} placeholder={`Reply to ${comment.commenter.name}…`} className="min-h-16 resize-y bg-background" /><Button type="button" variant="ghost" size="icon" aria-label="Cancel reply" className="size-8 cursor-pointer rounded-full" onClick={() => { setReplyTo(null); setCaptcha(null); }}><X className="size-4" /></Button></div>
                                        {captcha?.commentId === comment.id && <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2.5"><ShieldAlert className="size-4 text-amber-600" /><span className="text-xs">{captcha.prompt}</span><input inputMode="numeric" pattern="[0-9]*" value={captchaAnswer} onChange={(event) => setCaptchaAnswer(event.target.value)} aria-label="Verification answer" className="h-8 w-20 rounded-lg border border-border bg-background px-2 text-center text-sm" /></div>}
                                        <div className="flex justify-end"><Button type="submit" size="sm" className="cursor-pointer rounded-full" disabled={!drafts[comment.id]?.trim() || submitting}>{submitting ? "Posting…" : <><Send className="mr-1.5 size-3.5" />Reply</>}</Button></div>
                                    </form>}
                                </div>
                            </div>
                        </article>)}</div>}
            {hasMore && !loading && !error && <div className="border-t border-border p-4 text-center"><Button type="button" variant="outline" className="cursor-pointer rounded-full" disabled={loadingMore} onClick={() => void loadComments(page + 1, true)}>{loadingMore ? "Loading comments…" : "Load more comments"}</Button></div>}
        </section>
        <ActionConfirmDialog open={Boolean(pendingRemoval)} onOpenChange={(open) => { if (!open) setPendingRemoval(null); }} title="Hide this comment?" description="The comment will be hidden from your video. Existing replies remain available and the moderation action is recorded." confirmLabel="Hide comment" onConfirm={removeComment} />
    </div>;
}

function formatWhen(value: string) {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? formatDistanceToNow(date, { addSuffix: true }) : "Recently";
}
