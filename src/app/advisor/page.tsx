"use client";

import Link from "next/link";
import { ArrowRight, Award, CalendarCheck, FileSearch, FileText, Users } from "lucide-react";
import { evaluationsByAdvisor, listAssignedGroups, listMilestonesForAdvisor, listSubmissionsForAdvisor } from "@/services/advisor";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useAuth } from "@/hooks/use-auth";
import { formatFileSize, relativeTime } from "@/lib/utils";
import { AvatarStack, Badge, Button, Card, CardHeader, EmptyState, StatCard, StatusBadge } from "@/components/ui";

export default function AdvisorDashboard() {
  useStoreVersion();
  const { user } = useAuth();

  const groups = listAssignedGroups(user!.id);
  const submissions = listSubmissionsForAdvisor(user!.id);
  const milestones = listMilestonesForAdvisor(user!.id);
  const evaluations = evaluationsByAdvisor(user!.id);
  const pending = submissions.filter((s) => s.status === "pending-review");
  const openMilestones = milestones.filter((m) => m.status !== "completed");

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-brand-700">{mockStore.activeSession()?.name}</p>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">
            Welcome back, {user!.name.split(" ")[0]} {user!.name.split(" ").slice(1, 2).join(" ")}
          </h2>
        </div>
        <Badge tone="sky">You only see groups currently assigned to you</Badge>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard icon={<Users className="h-5 w-5" />} label="Assigned groups" value={groups.length} tone="brand" sub={`${mockStore.advisors.get(user!.id)?.maxGroups ?? "—"} max capacity`} />
        <StatCard icon={<FileSearch className="h-5 w-5" />} label="Pending reviews" value={pending.length} tone="amber" sub={pending.length ? "Waiting on your decision" : "All caught up"} />
        <StatCard icon={<CalendarCheck className="h-5 w-5" />} label="Open milestones" value={openMilestones.length} tone="sky" sub="Across your groups" />
        <StatCard icon={<Award className="h-5 w-5" />} label="Evaluations submitted" value={evaluations.length} tone="violet" sub="Hidden from students" />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Review queue */}
        <Card className="lg:col-span-3">
          <CardHeader
            title="Review queue"
            subtitle="Submissions waiting for your decision"
            action={
              <Link href="/advisor/submissions" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
                All submissions <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="divide-y divide-line/70">
            {pending.length === 0 ? (
              <div className="p-6">
                <EmptyState icon={<FileSearch className="h-5 w-5" />} title="Nothing to review" body="New submissions from your groups will appear here." />
              </div>
            ) : (
              pending.map((submission) => {
                const group = mockStore.groups.get(submission.groupId);
                return (
                  <div key={submission.id} className="flex items-center gap-4 px-5 py-4 sm:px-6">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-red-50 text-red-700">
                      <FileText className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{submission.fileName}</p>
                      <p className="mt-0.5 text-xs text-ink-soft">
                        {group?.code} · {group?.name} · {submission.type} v{submission.version} · {formatFileSize(submission.fileSizeKB)}
                      </p>
                    </div>
                    <span className="hidden shrink-0 text-[11px] font-medium text-stone-400 sm:block">{relativeTime(submission.submittedAt)}</span>
                    <Link href="/advisor/submissions">
                      <Button size="sm" variant="outline">Review</Button>
                    </Link>
                  </div>
                );
              })
            )}
          </div>
        </Card>

        {/* Groups */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="Your groups"
            subtitle="Current supervision"
            action={
              <Link href="/advisor/groups" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
                Details <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <div className="space-y-3 px-5 py-5 sm:px-6">
            {groups.map((group) => {
              const project = mockStore.projectForGroup(group.id);
              const nextMilestone = milestones.filter((m) => m.groupId === group.id && m.status !== "completed").sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
              const latestSub = submissions.filter((s) => s.groupId === group.id)[0];
              return (
                <Link key={group.id} href="/advisor/groups" className="block rounded-xl border border-line p-4 transition hover:border-brand-300 hover:bg-brand-50/40">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-ink">
                      <span className="font-mono text-xs text-brand-800">{group.code}</span> · {group.name}
                    </p>
                    {project ? <StatusBadge status={project.stage} /> : null}
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <AvatarStack names={group.memberIds.map((id) => mockStore.displayName(id))} max={4} />
                    {latestSub ? <StatusBadge status={latestSub.status} /> : <span className="text-[11px] text-stone-400">No submissions</span>}
                  </div>
                  {nextMilestone ? (
                    <p className="mt-2.5 truncate rounded-lg bg-cream px-2.5 py-1.5 text-[11px] text-ink-soft">
                      Next milestone: <span className="font-medium text-ink">{nextMilestone.title}</span>
                    </p>
                  ) : null}
                </Link>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
