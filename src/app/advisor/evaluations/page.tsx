"use client";

import { useMemo, useState } from "react";
import { Award, EyeOff, Lock, Send } from "lucide-react";
import { evaluationForGroup, evaluationsByAdvisor, listAssignedGroups, saveEvaluation } from "@/services/advisor";
import { evaluationRubric } from "@/data/academics";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { cn, formatDateTime } from "@/lib/utils";
import { Button, Card, CardHeader, EmptyState, Field, Input, ProgressBar, Select, StatusBadge, Textarea } from "@/components/ui";

export default function AdvisorEvaluationsPage() {
  useStoreVersion();
  const { user } = useAuth();
  const { toast } = useToast();

  const groups = listAssignedGroups(user!.id);
  const initialGroupId = groups[0]?.id ?? "";
  const initialEvaluation = initialGroupId ? evaluationForGroup(initialGroupId) : undefined;
  const [groupId, setGroupId] = useState<string>(initialGroupId);
  const [scores, setScores] = useState<Record<string, number | undefined>>(
    () => initialEvaluation ? { ...initialEvaluation.scores } : {},
  );
  const [remarks, setRemarks] = useState(initialEvaluation?.remarks ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const existing = groupId ? evaluationForGroup(groupId) : undefined;
  const locked = existing !== undefined && existing.status !== "draft";
  const history = evaluationsByAdvisor(user!.id);

  // Total is derived from criterion scores only — never user-supplied (agent.md §6).
  const computedTotal = useMemo(
    () => evaluationRubric.reduce((sum, criterion) => sum + (scores[criterion.id] ?? 0), 0),
    [scores],
  );
  const maxTotal = useMemo(() => evaluationRubric.reduce((sum, c) => sum + c.maxMarks, 0), []);
  const allFilled = evaluationRubric.every((c) => scores[c.id] !== undefined);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await saveEvaluation(user!.id, user!.name, {
        groupId,
        scores: scores as Record<string, number>,
        remarks,
      });
      toast("success", existing ? "Evaluation updated" : "Evaluation submitted", `Total ${saved.total}/${saved.maxTotal} — hidden from students until the coordinator publishes.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the evaluation.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Evaluations</h2>
        <p className="mt-1 text-sm text-ink-soft">Score against the official rubric. The total is computed from criterion scores — it cannot be typed in.</p>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3.5 text-sm text-sky-900">
        <EyeOff className="mt-0.5 h-5 w-5 shrink-0" />
        <p className="text-[13px] leading-relaxed">
          Students never see these marks until the coordinator officially publishes results for the session.
          Once submitted, evaluations are locked; contact the coordinator if a correction is needed.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Rubric form */}
        <Card className="lg:col-span-3">
          <CardHeader
            title="Marking rubric"
            subtitle={`${evaluationRubric.length} criteria · ${maxTotal} marks total`}
            action={
              <Select
                value={groupId}
                onChange={(e) => {
                  const nextGroupId = e.target.value;
                  const nextEvaluation = evaluationForGroup(nextGroupId);
                  setGroupId(nextGroupId);
                  setScores(nextEvaluation ? { ...nextEvaluation.scores } : {});
                  setRemarks(nextEvaluation?.remarks ?? "");
                  setError(null);
                }}
                className="w-52"
              >
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>{group.code} · {group.name}</option>
                ))}
              </Select>
            }
          />
          {groups.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<Award className="h-5 w-5" />} title="No groups assigned" body="You can only evaluate groups assigned to you." />
            </div>
          ) : (
            <div className="px-5 py-5 sm:px-6">
              {locked ? (
                <p className="mb-4 flex items-start gap-2.5 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-[13px] leading-relaxed text-brand-900">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0" />
                  This evaluation has been submitted and is locked. For a correction, contact the coordinator.
                </p>
              ) : null}
              <div className="space-y-3.5">
                {evaluationRubric.map((criterion) => {
                  const value = scores[criterion.id];
                  const invalid = value !== undefined && (value < 0 || value > criterion.maxMarks);
                  return (
                    <div key={criterion.id} className="flex items-center gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-ink">{criterion.name}</p>
                        <ProgressBar value={value !== undefined ? (Math.min(value, criterion.maxMarks) / criterion.maxMarks) * 100 : 0} className="mt-1.5 h-1" tone={invalid ? "bg-red-500" : "bg-brand-500"} />
                      </div>
                      <div className="flex w-32 shrink-0 items-center gap-1.5">
                        <Input
                          type="number"
                          min={0}
                          max={criterion.maxMarks}
                          value={value ?? ""}
                          disabled={locked}
                          placeholder="0"
                          onChange={(e) => {
                            const next = e.target.value === "" ? undefined : Math.round(Number(e.target.value));
                            setScores((prev) => ({ ...prev, [criterion.id]: next }));
                          }}
                          className={cn("text-center font-semibold", invalid && "border-red-400 ring-2 ring-red-100")}
                        />
                        <span className="shrink-0 text-xs text-stone-400">/ {criterion.maxMarks}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 flex items-center justify-between rounded-xl bg-brand-950 px-5 py-4 text-cream">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-300">Computed total</p>
                  <p className="text-[11px] text-brand-200/80">{allFilled ? "All criteria scored" : "Score every criterion to submit"}</p>
                </div>
                <p className="font-display text-3xl font-semibold">
                  {computedTotal}
                  <span className="text-base font-normal text-brand-300">/{maxTotal}</span>
                </p>
              </div>

              <Field label="Overall remarks" required hint="Shown to students only after publication.">
                <Textarea rows={3} value={remarks} onChange={(e) => setRemarks(e.target.value)} disabled={locked} className="mt-4" placeholder="Strengths, weaknesses, and what the panel should probe at the viva…" />
              </Field>

              {error ? <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{error}</p> : null}
              <div className="mt-4 flex justify-end">
                <Button onClick={submit} loading={busy} disabled={locked || !allFilled || !remarks.trim()}>
                  <Send className="h-4 w-4" />
                  {existing ? "Update (audited)" : "Submit for publication"}
                </Button>
              </div>
            </div>
          )}
        </Card>

        {/* History */}
        <Card className="h-fit lg:col-span-2">
          <CardHeader title="Your submitted evaluations" subtitle="Status and breakdowns" />
          <div className="space-y-3 px-5 py-5 sm:px-6">
            {history.length === 0 ? (
              <EmptyState icon={<Award className="h-5 w-5" />} title="Nothing submitted yet" body="Use the rubric form to evaluate a group." />
            ) : (
              history.map((evaluation) => {
                const group = mockStore.groups.get(evaluation.groupId);
                return (
                  <div key={evaluation.id} className="rounded-xl border border-line p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-ink">{group?.code} · {group?.name}</p>
                      <StatusBadge status={evaluation.status} />
                    </div>
                    <p className="mt-1 font-display text-2xl font-semibold text-ink">
                      {evaluation.total}
                      <span className="text-sm font-normal text-stone-400">/{evaluation.maxTotal}</span>
                    </p>
                    <div className="mt-2 space-y-1">
                      {evaluationRubric.map((criterion) => (
                        <div key={criterion.id} className="flex items-center gap-2 text-[10.5px] text-ink-soft">
                          <span className="w-32 shrink-0 truncate">{criterion.name}</span>
                          <ProgressBar value={((evaluation.scores[criterion.id] ?? 0) / criterion.maxMarks) * 100} className="h-1 flex-1" tone="bg-brand-500" />
                          <span className="w-8 shrink-0 text-right font-medium">{evaluation.scores[criterion.id]}/{criterion.maxMarks}</span>
                        </div>
                      ))}
                    </div>
                    <p className="mt-2 text-[11px] text-stone-400">
                      Submitted {formatDateTime(evaluation.submittedAt)}
                      {evaluation.publishedAt ? ` · Published ${formatDateTime(evaluation.publishedAt)}` : " · Awaiting publication"}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
