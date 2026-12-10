"use client";

import Link from "next/link";
import { AlarmClock, ArrowRight, Award, CalendarCheck, FileText, FileUp, Lightbulb, MessageSquareText, Target } from "lucide-react";
import { milestonesForGroup, myProposal, submissionsForGroup } from "@/services/student";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useAuth } from "@/hooks/use-auth";
import { orderByDateAsc } from "@/lib/priority-queue";
import { cn, daysUntil, formatDate, formatDateTime, relativeTime } from "@/lib/utils";
import type { ProjectStage } from "@/types";
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ProgressBar, StatCard, StatusBadge } from "@/components/ui";

const stageProgress: Record<ProjectStage, number> = { proposal: 25, mid: 55, final: 85, completed: 100 };

export default function StudentDashboard() {
  useStoreVersion();
  const { user } = useAuth();
  const store = mockStore;

  const group = store.activeGroupOf(user!.id);
  const project = group ? store.projectForGroup(group.id) : undefined;
  const advisor = group?.advisorId ? store.advisors.get(group.advisorId) : null;
  const milestones = group ? milestonesForGroup(group.id) : [];
  const submissions = group ? submissionsForGroup(group.id) : [];
  const doneMilestones = milestones.filter((m) => m.status === "completed").length;
  const proposal = myProposal(user!.id);

  // DSA: min-heap picks the most urgent official deadlines first
  const session = store.activeSession();
  const upcomingDeadlines = orderByDateAsc(
    store.listAsArray(store.deadlines).filter((d) => d.sessionId === session?.id && daysUntil(d.dueDate) >= 0),
    (d) => d.dueDate,
  ).slice(0, 3);

  const nextDeadline = upcomingDeadlines[0];

  const recentFeedback = submissions
    .flatMap((s) => s.feedback.map((f) => ({ submission: s, feedback: f })))
    .sort((a, b) => b.feedback.createdAt.localeCompare(a.feedback.createdAt))
    .slice(0, 3);

  const openMilestones = orderByDateAsc(milestones.filter((m) => m.status !== "completed"), (m) => m.dueDate).slice(0, 4);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-brand-700">{session?.name} · {user!.title}</p>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Assalam-o-alaikum, {user!.name.split(" ")[0]}</h2>
        </div>
        {group ? <Badge tone="violet">{group.code} · {group.name}</Badge> : <Badge tone="amber">No active group yet</Badge>}
      </div>

      {!group ? (
        <Card className="p-8">
          <EmptyState
            icon={<Lightbulb className="h-5 w-5" />}
            title="You are not in an active group yet"
            body={
              proposal?.status === "pending"
                ? `Your proposal “${proposal.title}” is awaiting coordinator review.`
                : "Propose a group with your teammates, or wait for the coordinator to create one for you."
            }
            action={
              proposal?.status === "pending" ? undefined : (
                <Link href="/student/propose">
                  <Button>
                    <Lightbulb className="h-4 w-4" /> Propose a group
                  </Button>
                </Link>
              )
            }
          />
        </Card>
      ) : (
        <>
          {/* Project summary */}
          <Card className="overflow-hidden">
            <div className="flex flex-col gap-6 p-6 sm:p-7 lg:flex-row lg:items-center">
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={project?.stage ?? "proposal"} />
                  <Badge tone="stone">{project?.domain ?? "Domain TBD"}</Badge>
                </div>
                <h3 className="mt-3 font-display text-[22px] font-semibold leading-snug tracking-tight text-ink">
                  {project?.title ?? "Project details pending"}
                </h3>
                <p className="mt-2 line-clamp-2 max-w-2xl text-sm leading-relaxed text-ink-soft">{project?.description}</p>
                <div className="mt-4 max-w-md">
                  <div className="flex items-center justify-between text-xs font-medium text-ink-soft">
                    <span>Semester progress</span>
                    <span className="text-brand-700">{stageProgress[project?.stage ?? "proposal"]}%</span>
                  </div>
                  <ProgressBar value={stageProgress[project?.stage ?? "proposal"]} className="mt-1.5" />
                </div>
              </div>
              <div className="grid shrink-0 grid-cols-2 gap-3 lg:w-96">
                <div className="rounded-2xl border border-line bg-cream/60 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">Advisor</p>
                  {advisor ? (
                    <div className="mt-2 flex items-center gap-2.5">
                      <Avatar name={advisor.name} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-ink">{advisor.name}</p>
                        <p className="truncate text-[11px] text-ink-soft">{advisor.specialization}</p>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 text-[13px] font-medium text-amber-700">Awaiting assignment</p>
                  )}
                </div>
                <div className="rounded-2xl border border-line bg-cream/60 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">Next official deadline</p>
                  {nextDeadline ? (
                    <>
                      <p className="mt-2 truncate text-[13px] font-semibold text-ink">{nextDeadline.title}</p>
                      <p className={cn("text-[11px] font-medium", daysUntil(nextDeadline.dueDate) <= 10 ? "text-amber-700" : "text-ink-soft")}>
                        {formatDate(nextDeadline.dueDate)} · in {daysUntil(nextDeadline.dueDate)}d
                      </p>
                    </>
                  ) : (
                    <p className="mt-2 text-[13px] text-ink-soft">All passed</p>
                  )}
                </div>
              </div>
            </div>
          </Card>

          {/* Stats */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard icon={<Target className="h-5 w-5" />} label="Milestones" value={`${doneMilestones}/${milestones.length}`} tone="brand" sub="Completed so far" />
            <StatCard icon={<FileUp className="h-5 w-5" />} label="Submissions" value={submissions.length} tone="sky" sub={`${submissions.filter((s) => s.status === "pending-review").length} awaiting review`} />
            <StatCard icon={<MessageSquareText className="h-5 w-5" />} label="Feedback threads" value={submissions.filter((s) => s.feedback.length > 0).length} tone="violet" sub="From your advisor" />
            <StatCard
              icon={<Award className="h-5 w-5" />}
              label="Results"
              value={<span className="text-lg">—</span>}
              tone="amber"
              sub="Visible after official publication"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Milestones & deadlines */}
            <Card>
              <CardHeader
                title="What is next"
                subtitle="Official deadlines and internal milestones"
                action={
                  <Link href="/student/milestones" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
                    Milestones <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              />
              <ul className="divide-y divide-line/70">
                {upcomingDeadlines.map((deadline) => {
                  const days = daysUntil(deadline.dueDate);
                  return (
                    <li key={deadline.id} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
                      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", days <= 10 ? "bg-amber-50 text-amber-700" : "bg-violet-50 text-violet-700")}>
                        <AlarmClock className="h-[18px] w-[18px]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{deadline.title}</p>
                        <p className="text-xs text-ink-soft">Official · {formatDate(deadline.dueDate)}</p>
                      </div>
                      <Badge tone={days <= 10 ? "amber" : "violet"}>in {days}d</Badge>
                    </li>
                  );
                })}
                {openMilestones.map((milestone) => {
                  const days = daysUntil(milestone.dueDate);
                  const overdue = days < 0;
                  return (
                    <li key={milestone.id} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
                      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", overdue ? "bg-red-50 text-red-600" : "bg-sky-50 text-sky-700")}>
                        <CalendarCheck className="h-[18px] w-[18px]" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{milestone.title}</p>
                        <p className="text-xs text-ink-soft">Internal · {formatDate(milestone.dueDate)}</p>
                      </div>
                      {overdue ? <Badge tone="red">{Math.abs(days)}d overdue</Badge> : <Badge tone="sky">in {days}d</Badge>}
                    </li>
                  );
                })}
                {openMilestones.length === 0 && upcomingDeadlines.length === 0 ? (
                  <li className="px-5 py-6 text-sm text-ink-soft sm:px-6">Nothing scheduled — enjoy the calm.</li>
                ) : null}
              </ul>
            </Card>

            {/* Recent feedback */}
            <Card>
              <CardHeader
                title="Latest advisor feedback"
                subtitle="Newest first"
                action={
                  <Link href="/student/feedback" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
                    All feedback <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              />
              <ul className="divide-y divide-line/70">
                {recentFeedback.length === 0 ? (
                  <li className="px-5 py-6 text-sm text-ink-soft sm:px-6">No feedback yet — submit a document to start the loop.</li>
                ) : (
                  recentFeedback.map(({ submission, feedback }) => (
                    <li key={feedback.id} className="px-5 py-4 sm:px-6">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-stone-400" />
                          <p className="text-[13px] font-semibold text-ink">
                            {submission.type} v{submission.version}
                          </p>
                          <StatusBadge status={feedback.action} />
                        </div>
                        <span className="shrink-0 text-[11px] text-stone-400">{relativeTime(feedback.createdAt)}</span>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-ink-soft">“{feedback.comment}”</p>
                      <p className="mt-1 text-[11px] text-stone-400">{formatDateTime(feedback.createdAt)}</p>
                    </li>
                  ))
                )}
              </ul>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
