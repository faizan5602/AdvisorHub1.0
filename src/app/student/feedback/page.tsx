"use client";

import { useState } from "react";
import { FileText, MessageSquareText } from "lucide-react";
import { submissionsForGroup } from "@/services/student";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useAuth } from "@/hooks/use-auth";
import { formatDateTime, formatFileSize } from "@/lib/utils";
import { Avatar, Badge, Card, EmptyState, StatusBadge, Tabs } from "@/components/ui";

export default function FeedbackPage() {
  useStoreVersion();
  const { user } = useAuth();
  const [tab, setTab] = useState("all");

  const group = mockStore.activeGroupOf(user!.id);
  const submissions = group ? submissionsForGroup(group.id) : [];
  const threads = submissions.filter((s) => s.feedback.length > 0);

  const needsAction = threads.filter((s) => s.status === "revision-requested");
  const filtered = tab === "action" ? needsAction : tab === "approved" ? threads.filter((s) => s.status === "approved") : threads;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Advisor feedback</h2>
        <p className="mt-1 text-sm text-ink-soft">One clear thread per submission — approvals, revision requests, and rejections with comments.</p>
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "all", label: `All threads (${threads.length})` },
          {
            id: "action",
            label: (
              <span className="inline-flex items-center gap-2">
                Needs action
                {needsAction.length > 0 ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">{needsAction.length}</span> : null}
              </span>
            ),
          },
          { id: "approved", label: "Approved" },
        ]}
      />

      {filtered.length === 0 ? (
        <Card className="p-8">
          <EmptyState
            icon={<MessageSquareText className="h-5 w-5" />}
            title="No feedback in this view"
            body={threads.length === 0 ? "Feedback appears after your advisor reviews a submission." : "Switch tabs to see other threads."}
          />
        </Card>
      ) : (
        <div className="space-y-5">
          {filtered.map((submission) => (
            <Card key={submission.id}>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-red-50 text-red-700">
                    <FileText className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-ink">{submission.fileName}</p>
                    <p className="text-xs text-ink-soft">
                      {submission.type} · v{submission.version} · {formatFileSize(submission.fileSizeKB)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {submission.status === "revision-requested" ? <Badge tone="amber">Your move: submit a revision</Badge> : null}
                  <StatusBadge status={submission.status} />
                </div>
              </div>
              <ul className="space-y-0 divide-y divide-line/60">
                {submission.feedback.map((entry) => (
                  <li key={entry.id} className="flex gap-4 px-5 py-4 sm:px-6">
                    <Avatar name={mockStore.displayName(entry.advisorId)} size="sm" className="mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-semibold text-ink">{mockStore.displayName(entry.advisorId)}</p>
                        <StatusBadge status={entry.action} />
                        <span className="text-[11px] text-stone-400">{formatDateTime(entry.createdAt)}</span>
                      </div>
                      <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{entry.comment}</p>
                    </div>
                  </li>
                ))}
              </ul>
              {submission.note ? (
                <p className="border-t border-line bg-cream/50 px-5 py-3 text-[12.5px] leading-relaxed text-ink-soft sm:px-6">
                  <span className="font-semibold text-ink">Your note on this version:</span> {submission.note}
                </p>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
