"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, EyeOff, LoaderCircle, ShieldCheck } from "lucide-react";
import { API, useAuth } from "@/lib/AuthContext";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";

interface Report {
  _id: string;
  reason: string;
  details: string;
  commentSnapshot: string;
  createdAt: string;
  status: "open" | "resolved";
  decision: string;
  handledAt?: string | null;
  reporter?: { name?: string; username?: string };
  comment?: { _id: string; commentbody: string; isDeleted: boolean; isHidden: boolean; userid?: { name?: string; username?: string; image?: string } } | null;
}
interface AuditEvent {
  _id: string;
  action: string;
  createdAt: string;
  actor?: { name?: string; username?: string } | null;
  comment?: { commentbody?: string; isDeleted?: boolean; isHidden?: boolean } | null;
  metadata?: { reason?: string; decision?: string; reaction?: string | null };
}

const reasonNames: Record<string, string> = {
  spam: "Spam or misleading",
  harassment: "Harassment or bullying",
  offensive: "Offensive content",
  misinformation: "Misinformation",
  other: "Other",
};

export default function CommentModerationPage() {
  const { user, loading: authLoading } = useAuth();
  const [reports, setReports] = useState<Report[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reportStatus, setReportStatus] = useState("open");

  const loadReports = useCallback(async () => {
    if (!user?._id) { setLoading(false); return; }
    setLoading(true);
    setError("");
    try {
      const [reportResponse, auditResponse] = await Promise.all([
        API.get("/api/comment/moderation/reports", { params: { status: reportStatus } }),
        API.get("/api/comment/moderation/audit"),
      ]);
      setReports(reportResponse.data.reports || []);
      setAuditEvents(auditResponse.data.events || []);
    } catch (requestError) {
      const response = (requestError as { response?: { data?: { message?: string } } }).response;
      setError(response?.data?.message || "The moderation queue could not be loaded.");
    } finally { setLoading(false); }
  }, [reportStatus, user?._id]);

  useEffect(() => { queueMicrotask(() => { void loadReports(); }); }, [loadReports]);

  async function resolve(report: Report, decision: "hidden" | "dismissed" | "restored") {
    setBusyId(report._id);
    setError("");
    try {
      await API.patch(`/api/comment/moderation/reports/${report._id}`, { decision });
      setReports((previous) => reportStatus === "open"
        ? previous.filter((item) => item._id !== report._id)
        : previous.map((item) => item._id === report._id ? { ...item, status: "resolved", decision } : item));
    } catch (requestError) {
      const response = (requestError as { response?: { data?: { message?: string } } }).response;
      setError(response?.data?.message || "This report could not be resolved.");
    } finally { setBusyId(null); }
  }

  if (authLoading) return <main className="grid min-h-[calc(100dvh-4rem)] place-items-center bg-background text-muted-foreground"><LoaderCircle className="mr-2 size-5 animate-spin" />Loading your account…</main>;
  if (!user) return <main className="mx-auto min-h-[calc(100dvh-4rem)] max-w-3xl px-5 py-12 md:ml-56"><h1 className="text-2xl font-bold">Moderator review</h1><p className="mt-2 text-sm text-muted-foreground">Sign in with an authorized moderator account to review reports.</p></main>;

  return <main className="mx-auto min-h-[calc(100dvh-4rem)] max-w-4xl px-4 py-8 sm:px-6 md:ml-56">
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><div className="flex items-center gap-2 text-primary"><ShieldCheck className="size-5" /><span className="text-xs font-semibold uppercase tracking-wider">Community safety</span></div><h1 className="mt-2 text-3xl font-bold tracking-tight">Comment review</h1><p className="mt-2 text-sm text-muted-foreground">Reports stay queued until a moderator makes a decision. Dislikes never remove comments.</p></div><div className="flex items-center gap-2"><label htmlFor="report-status" className="sr-only">Report log filter</label><select id="report-status" value={reportStatus} onChange={(event) => { setLoading(true); setReportStatus(event.target.value); }} className="h-9 rounded-full border border-border bg-background px-3 text-sm"><option value="open">Open reports</option><option value="resolved">Resolved log</option><option value="all">All reports</option></select><Button variant="outline" onClick={() => void loadReports()} disabled={loading} className="rounded-full">{loading ? <LoaderCircle className="mr-2 size-4 animate-spin" /> : null}Refresh</Button></div></header>
    {error && <div role="alert" className="mb-4 rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm">{error}{error.includes("not enabled") && <p className="mt-2 text-xs">Set COMMENT_MODERATOR_EMAILS in the server environment for this account.</p>}</div>}
    {loading ? <div className="flex items-center justify-center gap-2 rounded-2xl border border-border p-12 text-sm text-muted-foreground"><LoaderCircle className="size-5 animate-spin" />Loading open reports…</div>
      : reports.length === 0 ? <div className="rounded-2xl border border-dashed border-border px-5 py-14 text-center"><CheckCircle2 className="mx-auto size-9 text-emerald-600" /><h2 className="mt-3 font-semibold">All clear</h2><p className="mt-1 text-sm text-muted-foreground">There are no open comment reports.</p></div>
        : <div className="space-y-4">{reports.map((report) => <article key={report._id} className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex flex-wrap items-center gap-2"><span className="inline-flex items-center gap-2 rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-800 dark:text-amber-200"><AlertTriangle className="size-3.5" />{reasonNames[report.reason] || report.reason}</span><span className="rounded-full bg-muted px-2.5 py-1 text-xs capitalize text-muted-foreground">{report.status}{report.decision ? ` · ${report.decision}` : ""}</span></div><time className="text-xs text-muted-foreground" title={new Date(report.createdAt).toLocaleString()}>{new Date(report.createdAt).toLocaleString()}</time></div>
          <div className="mt-4 flex items-center gap-3"><Avatar className="size-9"><AvatarImage src={report.comment?.userid?.image || ""} /><AvatarFallback>{report.comment?.userid?.name?.[0]?.toUpperCase() || "U"}</AvatarFallback></Avatar><div><p className="text-sm font-semibold">{report.comment?.userid?.name || "Unknown author"}</p><p className="text-xs text-muted-foreground">Reported by @{report.reporter?.username || report.reporter?.name || "user"}</p></div></div>
          <blockquote className="mt-3 rounded-xl bg-muted/50 p-3 text-sm leading-6">{report.commentSnapshot || "The original comment is unavailable."}</blockquote>
          {report.details && <p className="mt-2 text-sm text-muted-foreground">Reporter note: {report.details}</p>}
          {report.comment?.isDeleted && <p className="mt-2 text-xs text-muted-foreground">The author deleted this comment; the report snapshot is retained.</p>}
          {report.status === "open" && <div className="mt-4 flex flex-wrap justify-end gap-2">
            {report.comment?.isHidden && <Button size="sm" variant="outline" onClick={() => void resolve(report, "restored")} disabled={busyId === report._id}><Eye className="mr-1.5 size-4" />Restore comment</Button>}
            {!report.comment?.isHidden && !report.comment?.isDeleted && <Button size="sm" variant="outline" onClick={() => void resolve(report, "hidden")} disabled={busyId === report._id}><EyeOff className="mr-1.5 size-4" />Hide comment</Button>}
            <Button size="sm" variant="ghost" onClick={() => void resolve(report, "dismissed")} disabled={busyId === report._id}>Dismiss report</Button>
          </div>}
        </article>)}</div>}
    <section className="mt-10"><div className="mb-3 flex items-end justify-between gap-3"><div><h2 className="text-lg font-semibold">Recent moderation activity</h2><p className="mt-1 text-xs text-muted-foreground">Latest 100 comment actions, reports, and automated blocks.</p></div><span className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">{auditEvents.length}</span></div>
      {auditEvents.length === 0 ? <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">No moderation activity has been recorded yet.</p> : <ol className="divide-y divide-border rounded-2xl border border-border bg-card px-4">{auditEvents.map((event) => <li key={event._id} className="flex flex-wrap items-start justify-between gap-2 py-3"><div className="min-w-0"><p className="text-sm font-medium capitalize">{event.action.replaceAll("_", " ")}{event.metadata?.reason ? ` · ${event.metadata.reason.replaceAll("_", " ")}` : event.metadata?.decision ? ` · ${event.metadata.decision}` : event.metadata?.reaction ? ` · ${event.metadata.reaction}` : ""}</p><p className="mt-0.5 truncate text-xs text-muted-foreground">{event.actor?.username ? `@${event.actor.username}` : event.actor?.name || "System"}{event.comment?.commentbody ? ` · ${event.comment.commentbody}` : event.comment?.isDeleted ? " · Deleted comment" : event.comment?.isHidden ? " · Hidden comment" : ""}</p></div><time className="shrink-0 text-xs text-muted-foreground" title={new Date(event.createdAt).toLocaleString()}>{new Date(event.createdAt).toLocaleString()}</time></li>)}</ol>}
    </section>
  </main>;
}
