"use client";

import { AlarmClock, CalendarCheck, CircleCheck } from "lucide-react";
import { milestonesForGroup } from "@/services/student";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useAuth } from "@/hooks/use-auth";
import { orderByDateAsc } from "@/lib/priority-queue";
import { cn, daysUntil, formatDate } from "@/lib/utils";
import { Badge, Card, CardHeader, EmptyState, StatusBadge } from "@/components/ui";

export default function MilestonesPage() {
  useStoreVersion();
  const { user } = useAuth();

  const group = mockStore.activeGroupOf(user!.id);
  const milestones = group ? orderByDateAsc(milestonesForGroup(group.id), (m) => m.dueDate) : [];
  const session = mockStore.activeSession();
  const official = orderByDateAsc(
    mockStore.listAsArray(mockStore.deadlines).filter((d) => d.sessionId === session?.id),
    (d) => d.dueDate,
  );

  const done = milestones.filter((m) => m.status === "completed").length;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Milestones</h2>
          <p className="mt-1 text-sm text-ink-soft">Internal checkpoints set by your advisor, against the official session schedule.</p>
        </div>
        {milestones.length > 0 ? (
          <Badge tone="brand">{done}/{milestones.length} completed</Badge>
        ) : null}
      </div>

      {/* Official context */}
      <Card>
        <CardHeader title="Official session deadlines" subtitle="Set by the coordinator — internal milestones must fit inside these" />
        <div className="grid gap-3 px-5 py-5 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
          {official.map((deadline) => {
            const days = daysUntil(deadline.dueDate);
            const overdue = days < 0;
            return (
              <div key={deadline.id} className="flex items-start gap-3 rounded-xl border border-line bg-cream/50 p-3.5">
                <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", overdue ? "bg-red-50 text-red-600" : days <= 10 ? "bg-amber-50 text-amber-700" : "bg-violet-50 text-violet-700")}>
                  <AlarmClock className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-semibold text-ink">{deadline.title}</p>
                  <p className="text-[11px] text-ink-soft">{formatDate(deadline.dueDate)}</p>
                  <p className={cn("text-[11px] font-medium", overdue ? "text-red-600" : days <= 10 ? "text-amber-700" : "text-brand-700")}>
                    {overdue ? `${Math.abs(days)}d overdue` : days === 0 ? "Due today" : `in ${days}d`}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* Timeline */}
      <Card>
        <CardHeader title="Your group's milestones" subtitle="Priority-ordered; status updates come from your advisor" />
        {!group ? (
          <div className="p-6">
            <EmptyState title="No group yet" body="Milestones appear once your group is active." />
          </div>
        ) : milestones.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={<CalendarCheck className="h-5 w-5" />} title="No milestones set" body="Your advisor has not set internal milestones yet." />
          </div>
        ) : (
          <ol className="relative px-5 py-6 sm:px-8">
            <div className="absolute bottom-8 left-[39px] top-8 w-px bg-line sm:left-[51px]" aria-hidden />
            {milestones.map((milestone) => {
              const days = daysUntil(milestone.dueDate);
              const doneItem = milestone.status === "completed";
              const overdue = milestone.status === "overdue";
              return (
                <li key={milestone.id} className="relative flex gap-5 pb-8 last:pb-0">
                  <span
                    className={cn(
                      "z-10 grid h-9 w-9 shrink-0 place-items-center rounded-full ring-4 ring-white sm:h-10 sm:w-10",
                      doneItem ? "bg-brand-600 text-white" : overdue ? "bg-red-50 text-red-600 ring-red-50" : "bg-sky-50 text-sky-700 ring-sky-50",
                    )}
                  >
                    {doneItem ? <CircleCheck className="h-5 w-5" /> : <CalendarCheck className="h-5 w-5" />}
                  </span>
                  <div className="min-w-0 flex-1 rounded-xl border border-line bg-white p-4 shadow-card">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={cn("text-sm font-semibold text-ink", doneItem && "opacity-65")}>{milestone.title}</p>
                      <StatusBadge status={milestone.status} />
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">{milestone.description}</p>
                    <p className="mt-2 text-[11.5px] font-medium text-stone-500">
                      Due {formatDate(milestone.dueDate)}
                      {doneItem && milestone.completedAt
                        ? ` · completed ${formatDate(milestone.completedAt)}`
                        : days < 0
                          ? ` · ${Math.abs(days)}d overdue`
                          : ` · ${days}d left`}
                    </p>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>
    </div>
  );
}
