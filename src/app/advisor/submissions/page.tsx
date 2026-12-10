"use client";

import { useState } from "react";
import { Download, FileText, Inbox } from "lucide-react";
import { listAssignedGroups, listSubmissionsForAdvisor, reviewSubmission } from "@/services/advisor";
import { downloadSubmission } from "@/services/api";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { filterRows } from "@/hooks/use-table";
import { formatDateTime, formatFileSize, relativeTime } from "@/lib/utils";
import type { ReviewAction, Submission } from "@/types";
import { Badge, Button, Card, EmptyState, Field, Modal, SearchInput, Select, StatusBadge, Tabs, Textarea, tdClass, thClass } from "@/components/ui";

const actions: { value: ReviewAction; label: string; hint: string; style: string }[] = [
  { value: "approved", label: "Approve", hint: "Accept this version", style: "border-brand-600 bg-brand-50 text-brand-800" },
  { value: "revision-requested", label: "Request revision", hint: "Send back with required edits", style: "border-amber-500 bg-amber-50 text-amber-800" },
  { value: "rejected", label: "Reject", hint: "Not acceptable — resubmit from scratch", style: "border-red-500 bg-red-50 text-red-700" },
];

export default function AdvisorSubmissionsPage() {
  useStoreVersion();
  const { user } = useAuth();
  const { toast } = useToast();

  const [statusTab, setStatusTab] = useState("pending-review");
  const [groupFilter, setGroupFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [reviewing, setReviewing] = useState<Submission | null>(null);
  const [action, setAction] = useState<ReviewAction>("approved");
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const groups = listAssignedGroups(user!.id);
  const all = listSubmissionsForAdvisor(user!.id);
  const pendingCount = all.filter((s) => s.status === "pending-review").length;

  let rows = filterRows(all, query, (s) => [s.fileName, mockStore.groups.get(s.groupId)?.name ?? "", s.note]);
  if (statusTab !== "all") rows = rows.filter((s) => s.status === statusTab);
  if (groupFilter !== "all") rows = rows.filter((s) => s.groupId === groupFilter);

  const openReview = (submission: Submission) => {
    setReviewing(submission);
    setAction("approved");
    setComment("");
    setError(null);
  };

  const submitReview = async () => {
    if (!reviewing) return;
    setBusy(true);
    setError(null);
    try {
      await reviewSubmission(user!.id, user!.name, reviewing.id, action, comment);
      const group = mockStore.groups.get(reviewing.groupId);
      toast("success", "Review recorded", `${group?.name ?? "The group"} was notified of your decision.`);
      setReviewing(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the review.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Submission reviews</h2>
        <p className="mt-1 text-sm text-ink-soft">Every decision requires written comments — students see them as structured feedback.</p>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          active={statusTab}
          onChange={setStatusTab}
          tabs={[
            {
              id: "pending-review",
              label: (
                <span className="inline-flex items-center gap-2">
                  Awaiting review
                  {pendingCount > 0 ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">{pendingCount}</span> : null}
                </span>
              ),
            },
            { id: "approved", label: "Approved" },
            { id: "revision-requested", label: "Revision requested" },
            { id: "rejected", label: "Rejected" },
            { id: "all", label: "All" },
          ]}
        />
        <div className="flex gap-2.5">
          <Select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} className="w-44">
            <option value="all">All groups</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>{group.code} · {group.name}</option>
            ))}
          </Select>
          <SearchInput value={query} onChange={setQuery} placeholder="Search files…" className="w-52" />
        </div>
      </div>

      <Card>
        <div className="scroll-slim overflow-x-auto">
          <table className="w-full min-w-[860px]">
            <thead className="border-b border-line bg-cream/70">
              <tr>
                <th className={thClass}>Document</th>
                <th className={thClass}>Group</th>
                <th className={thClass}>Version</th>
                <th className={thClass}>Submitted</th>
                <th className={thClass}>Status</th>
                <th className={`${thClass} text-right`}>Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {rows.map((submission) => {
                const group = mockStore.groups.get(submission.groupId);
                return (
                  <tr key={submission.id} className="transition hover:bg-cream/60">
                    <td className={tdClass}>
                      <span className="flex items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-red-50 text-red-700">
                          <FileText className="h-4 w-4" />
                        </span>
                        <span>
                          <span className="block max-w-[260px] truncate font-medium">{submission.fileName}</span>
                          <span className="block text-xs text-ink-soft">{submission.fileType.toUpperCase()} · {formatFileSize(submission.fileSizeKB)}</span>
                        </span>
                      </span>
                    </td>
                    <td className={tdClass}>
                      <span className="block font-mono text-xs text-brand-800">{group?.code}</span>
                      <span className="block text-xs text-ink-soft">{group?.name}</span>
                    </td>
                    <td className={tdClass}>
                      <Badge tone="stone">{submission.type} v{submission.version}</Badge>
                    </td>
                    <td className={`${tdClass} text-ink-soft`}>
                      <span className="block text-[13px]">{formatDateTime(submission.submittedAt)}</span>
                      <span className="block text-[11px] text-stone-400">{relativeTime(submission.submittedAt)}</span>
                    </td>
                    <td className={tdClass}><StatusBadge status={submission.status} /></td>
                    <td className={`${tdClass} text-right`}>
                      <Button size="sm" variant={submission.status === "pending-review" ? "primary" : "outline"} onClick={() => openReview(submission)}>
                        {submission.status === "pending-review" ? "Review" : "View / re-review"}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<Inbox className="h-5 w-5" />} title="Nothing here" body="Adjust the filters, or wait for the next submission from your groups." />
            </div>
          ) : null}
        </div>
      </Card>

      {/* Review modal */}
      <Modal open={reviewing !== null} onClose={() => setReviewing(null)} title="Review submission" wide>
        {reviewing ? (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl border border-line bg-cream/70 p-4">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-red-50 text-red-700">
                <FileText className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-ink">{reviewing.fileName}</p>
                <p className="text-xs text-ink-soft">
                  {mockStore.groups.get(reviewing.groupId)?.name} · {reviewing.type} v{reviewing.version} · {reviewing.fileType.toUpperCase()} ·{" "}
                  {formatFileSize(reviewing.fileSizeKB)} · by {mockStore.displayName(reviewing.submittedById)}
                </p>
              </div>
              <StatusBadge status={reviewing.status} />
            </div>
            {reviewing.note ? (
              <p className="rounded-xl bg-cream px-4 py-3 text-[13px] leading-relaxed text-ink-soft">
                <span className="font-semibold text-ink">Student note:</span> {reviewing.note}
              </p>
            ) : null}
            <Button variant="outline" onClick={() => void downloadSubmission(reviewing.id, reviewing.fileName).catch((error: unknown) =>
              toast("error", "Could not download file", error instanceof Error ? error.message : undefined))}>
              <Download className="h-4 w-4" /> Download submitted file
            </Button>

            {reviewing.feedback.length > 0 ? (
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-[0.1em] text-stone-400">Review history — preserved across versions</p>
                <div className="space-y-2">
                  {reviewing.feedback.map((entry) => (
                    <div key={entry.id} className="rounded-xl border border-line px-4 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge status={entry.action} />
                        <span className="text-[11px] text-stone-400">{formatDateTime(entry.createdAt)}</span>
                      </div>
                      <p className="mt-2 text-[13px] leading-relaxed text-ink-soft">{entry.comment}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <Field label="Your decision" required>
              <div className="grid gap-2 sm:grid-cols-3">
                {actions.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setAction(option.value)}
                    className={`rounded-xl border px-3.5 py-3 text-left transition ${action === option.value ? option.style : "border-line bg-white text-ink-soft hover:border-stone-300"}`}
                  >
                    <span className="block text-sm font-semibold">{option.label}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug opacity-80">{option.hint}</span>
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Comments for the group" required hint="Sent to every member and kept in the version history.">
              <Textarea rows={4} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Be specific: what changed your decision, and what should happen next?" />
            </Field>
            {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{error}</p> : null}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setReviewing(null)}>Cancel</Button>
              <Button variant={action === "rejected" ? "danger" : "primary"} onClick={submitReview} loading={busy} disabled={!comment.trim()}>
                Submit review
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
