"use client";

import { Award, EyeOff, Lock, ShieldCheck } from "lucide-react";
import { publishedResultFor } from "@/services/student";
import { evaluationRubric } from "@/data/academics";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useAuth } from "@/hooks/use-auth";
import { formatDateTime } from "@/lib/utils";
import { Avatar, Badge, Card, CardHeader, EmptyState, ProgressBar } from "@/components/ui";

/**
 * Publication gate: students only ever receive an evaluation whose status is
 * "published" — the service layer refuses anything else (agent.md §6).
 */
export default function ResultsPage() {
  useStoreVersion();
  const { user } = useAuth();

  const result = publishedResultFor(user!.id);
  const group = mockStore.activeGroupOf(user!.id);

  if (!result) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Results</h2>
          <p className="mt-1 text-sm text-ink-soft">Criterion-based marks, released by the coordinator.</p>
        </div>
        <Card className="overflow-hidden">
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <span className="grid h-16 w-16 place-items-center rounded-2xl bg-stone-100 text-stone-500">
              <Lock className="h-7 w-7" />
            </span>
            <h3 className="mt-5 font-display text-2xl font-semibold tracking-tight text-ink">Marks are not published yet</h3>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-soft">
              Once your advisor submits the evaluation and the coordinator officially publishes results for the
              session, the full criterion breakdown appears here — never before.
            </p>
            <div className="mt-8 w-full max-w-lg rounded-2xl border border-line bg-cream/60 p-5 text-left">
              <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-stone-400">
                <EyeOff className="h-3.5 w-3.5" /> The rubric you will be marked against
              </p>
              <ul className="space-y-2.5">
                {evaluationRubric.map((criterion) => (
                  <li key={criterion.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="text-ink">{criterion.name}</span>
                    <span className="shrink-0 font-mono text-xs text-stone-400">/ {criterion.maxMarks}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 border-t border-line pt-3 text-right text-xs text-stone-400">Total / {evaluationRubric.reduce((s, c) => s + c.maxMarks, 0)}</p>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  const advisor = mockStore.advisors.get(result.advisorId);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Results</h2>
          <p className="mt-1 text-sm text-ink-soft">{group?.code} · {group?.name} · Spring 2026</p>
        </div>
        <Badge tone="brand" dot>Officially published {result.publishedAt ? `· ${formatDateTime(result.publishedAt)}` : ""}</Badge>
      </div>

      <Card className="overflow-hidden">
        <div className="bg-brand-950 px-6 py-8 text-cream sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-brand-300">Official total</p>
              <p className="mt-2 font-display text-[56px] font-semibold leading-none tracking-tight">
                {result.total}
                <span className="text-2xl font-normal text-brand-300">/{result.maxTotal}</span>
              </p>
            </div>
            <div className="flex items-center gap-3 rounded-2xl bg-brand-900/70 px-4 py-3 ring-1 ring-brand-100/15">
              <Award className="h-6 w-6 text-brand-300" />
              <div className="text-[13px] leading-snug">
                <p className="font-semibold">Criterion-computed total</p>
                <p className="text-brand-200/85">Sum of the rubric scores below</p>
              </div>
            </div>
          </div>
        </div>

        <CardHeader title="Criterion breakdown" subtitle={`Evaluated by ${advisor?.name ?? "your advisor"}`} />
        <ul className="divide-y divide-line/70">
          {evaluationRubric.map((criterion) => {
            const score = result.scores[criterion.id] ?? 0;
            const pct = (score / criterion.maxMarks) * 100;
            return (
              <li key={criterion.id} className="px-5 py-4 sm:px-7">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-ink">{criterion.name}</p>
                  <p className="font-display text-lg font-semibold text-ink">
                    {score}<span className="text-xs font-normal text-stone-400">/{criterion.maxMarks}</span>
                  </p>
                </div>
                <ProgressBar value={pct} className="mt-2 h-2" tone={pct >= 70 ? "bg-brand-600" : pct >= 50 ? "bg-amber-500" : "bg-red-500"} />
              </li>
            );
          })}
        </ul>

        <div className="border-t border-line bg-cream/50 px-5 py-5 sm:px-7">
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.12em] text-stone-400">
            <ShieldCheck className="h-3.5 w-3.5" /> Advisor remarks
          </p>
          <div className="mt-3 flex gap-3">
            {advisor ? <Avatar name={advisor.name} size="sm" className="mt-0.5" /> : null}
            <p className="text-sm leading-relaxed text-ink">{result.remarks}</p>
          </div>
        </div>
      </Card>

      <p className="text-center text-xs text-stone-500">
        Questions about your marks go through your advisor — published results are locked against silent edits; any
        correction is authorised and audited.
      </p>
    </div>
  );
}
