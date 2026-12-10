"use client";

import { useState } from "react";
import { Award, EyeOff, ShieldCheck } from "lucide-react";
import { publishEvaluation } from "@/services/admin";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { evaluationRubric } from "@/data/academics";
import { formatDateTime } from "@/lib/utils";
import type { Evaluation } from "@/types";
import { AvatarStack, Badge, Button, Card, ConfirmDialog, ProgressBar, StatusBadge } from "@/components/ui";

export default function ResultsPage() {
  useStoreVersion();
  const { user } = useAuth();
  const { toast } = useToast();
  const [publishing, setPublishing] = useState<Evaluation | null>(null);
  const [busy, setBusy] = useState(false);

  const activeGroups = mockStore
    .listAsArray(mockStore.groups)
    .filter((g) => g.status === "active")
    .sort((a, b) => a.code.localeCompare(b.code));

  const evaluationOf = (groupId: string) => mockStore.listAsArray(mockStore.evaluations).find((e) => e.groupId === groupId);

  const confirmPublish = async () => {
    if (!publishing) return;
    setBusy(true);
    try {
      await publishEvaluation(user!.name, publishing.id);
      const group = mockStore.groups.get(publishing.groupId);
      toast("success", "Results published", `${group?.name ?? "The group"} can now see their criterion breakdown. This action is in the audit log.`);
      setPublishing(null);
    } catch (error) {
      toast("error", "Could not publish", error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Results publication</h2>
        <p className="mt-1 text-sm text-ink-soft">The only way marks become visible to students — and it always leaves an audit record.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { icon: Award, title: "1 · Advisor submits", body: "Criterion scores are entered against the official rubric; totals are computed, never typed." },
          { icon: EyeOff, title: "2 · Hidden from students", body: "Submitted evaluations stay invisible in every student screen until publication." },
          { icon: ShieldCheck, title: "3 · You publish", body: "Publishing is one-way and audited. Published marks lock against silent edits." },
        ].map((step) => (
          <Card key={step.title} className="flex items-start gap-3.5 p-5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
              <step.icon className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">{step.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-soft">{step.body}</p>
            </div>
          </Card>
        ))}
      </div>

      <div className="space-y-4">
        {activeGroups.map((group) => {
          const evaluation = evaluationOf(group.id);
          const project = mockStore.projectForGroup(group.id);
          return (
            <Card key={group.id} className="p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <p className="font-mono text-xs font-medium text-brand-800">{group.code}</p>
                    <h3 className="font-display text-lg font-semibold tracking-tight text-ink">{group.name}</h3>
                    {evaluation ? <StatusBadge status={evaluation.status} /> : <Badge tone="stone">Not evaluated</Badge>}
                  </div>
                  <p className="mt-1 line-clamp-1 max-w-xl text-[13px] text-ink-soft">{project?.title ?? "No project"}</p>
                  <div className="mt-2 flex items-center gap-2.5">
                    <AvatarStack names={group.memberIds.map((id) => mockStore.displayName(id))} max={4} />
                    <span className="text-xs text-ink-soft">
                      {group.advisorId ? `Advisor: ${mockStore.displayName(group.advisorId)}` : "No advisor"}
                    </span>
                  </div>
                </div>

                <div className="w-full max-w-sm">
                  {evaluation ? (
                    <div className="rounded-xl border border-line bg-cream/60 p-4">
                      <div className="flex items-baseline justify-between">
                        <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Total (computed)</p>
                        <p className="font-display text-2xl font-semibold text-ink">
                          {evaluation.total}
                          <span className="text-sm font-normal text-stone-400">/{evaluation.maxTotal}</span>
                        </p>
                      </div>
                      <div className="mt-3 space-y-1.5">
                        {evaluationRubric.map((criterion) => {
                          const score = evaluation.scores[criterion.id] ?? 0;
                          return (
                            <div key={criterion.id} className="flex items-center gap-2 text-[11px]">
                              <span className="w-40 shrink-0 truncate text-ink-soft">{criterion.name}</span>
                              <ProgressBar value={(score / criterion.maxMarks) * 100} className="h-1 flex-1" tone="bg-brand-500" />
                              <span className="w-9 shrink-0 text-right font-medium text-ink">{score}/{criterion.maxMarks}</span>
                            </div>
                          );
                        })}
                      </div>
                      {evaluation.status === "submitted" ? (
                        <Button size="sm" className="mt-4 w-full" onClick={() => setPublishing(evaluation)}>
                          <Award className="h-4 w-4" /> Publish official marks
                        </Button>
                      ) : evaluation.status === "published" ? (
                        <p className="mt-3 rounded-lg bg-brand-50 px-3 py-2 text-center text-xs font-medium text-brand-800">
                          Published {evaluation.publishedAt ? formatDateTime(evaluation.publishedAt) : ""} — locked against silent edits
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <div className="grid h-full min-h-[96px] place-items-center rounded-xl border border-dashed border-line bg-cream/40 px-4 text-center">
                      <p className="text-xs leading-relaxed text-stone-500">The advisor has not submitted<br />an evaluation for this group yet.</p>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <ConfirmDialog
        open={publishing !== null}
        onClose={() => setPublishing(null)}
        onConfirm={confirmPublish}
        title="Publish official marks"
        confirmLabel="Publish marks"
        loading={busy}
        message={
          publishing ? (
            <span>
              Publish <strong className="text-ink">{publishing.total}/{publishing.maxTotal}</strong> for{" "}
              <strong className="text-ink">{mockStore.groups.get(publishing.groupId)?.name}</strong>? Students will immediately see the
              criterion breakdown, and the publication is recorded in the audit log. Published marks cannot be silently edited.
            </span>
          ) : null
        }
      />
    </div>
  );
}
