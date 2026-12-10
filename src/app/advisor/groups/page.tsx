"use client";

import { useState } from "react";
import { BookOpen, CalendarClock, FileText, Users } from "lucide-react";
import { listAssignedGroups, listMilestonesForAdvisor, listSubmissionsForAdvisor } from "@/services/advisor";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useAuth } from "@/hooks/use-auth";
import { cn, formatDate, formatFileSize } from "@/lib/utils";
import { Avatar, AvatarStack, Badge, Card, CardHeader, EmptyState, StatusBadge } from "@/components/ui";

export default function AdvisorGroupsPage() {
  useStoreVersion();
  const { user } = useAuth();
  const groups = listAssignedGroups(user!.id);
  const [selectedId, setSelectedId] = useState<string | null>(groups[0]?.id ?? null);
  const selected = groups.find((g) => g.id === selectedId) ?? groups[0];

  const submissions = listSubmissionsForAdvisor(user!.id);
  const milestones = listMilestonesForAdvisor(user!.id);

  if (groups.length === 0) {
    return (
      <div className="mx-auto max-w-4xl">
        <Card className="p-6">
          <EmptyState icon={<Users className="h-5 w-5" />} title="No groups assigned" body="The coordinator assigns groups from the Advisor Assignment screen." />
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">My groups</h2>
        <p className="mt-1 text-sm text-ink-soft">{groups.length} group{groups.length === 1 ? "" : "s"} under your supervision — access is scoped server-side in the future API too.</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[300px_1fr]">
        {/* Group list */}
        <div className="space-y-2.5">
          {groups.map((group) => {
            const project = mockStore.projectForGroup(group.id);
            const isActive = selected?.id === group.id;
            return (
              <button
                key={group.id}
                type="button"
                onClick={() => setSelectedId(group.id)}
                className={cn(
                  "w-full rounded-2xl border p-4 text-left transition-all",
                  isActive ? "border-brand-600 bg-white shadow-lift" : "border-line bg-white hover:border-brand-300",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-xs font-medium text-brand-800">{group.code}</p>
                  {project ? <StatusBadge status={project.stage} /> : null}
                </div>
                <p className="mt-1 font-display text-lg font-semibold tracking-tight text-ink">{group.name}</p>
                <p className="mt-0.5 line-clamp-1 text-xs text-ink-soft">{project?.title ?? "No project details yet"}</p>
                <div className="mt-3 flex items-center justify-between">
                  <AvatarStack names={group.memberIds.map((id) => mockStore.displayName(id))} max={3} />
                  <span className="text-[11px] font-medium text-stone-400">{group.memberIds.length} members</span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Detail */}
        {selected ? (
          <div className="space-y-5">
            <Card>
              <CardHeader
                title={
                  <span>
                    {selected.name} <span className="font-mono text-sm font-medium text-brand-800">· {selected.code}</span>
                  </span>
                }
                subtitle={mockStore.projectForGroup(selected.id)?.domain ?? "Domain to be decided"}
                action={<Badge tone="brand">Active</Badge>}
              />
              <div className="grid gap-6 px-5 py-5 sm:px-6 md:grid-cols-2">
                <div>
                  <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.1em] text-stone-400">
                    <Users className="h-3.5 w-3.5" /> Members
                  </h4>
                  <ul className="mt-3 space-y-2.5">
                    {selected.memberIds.map((id) => {
                      const student = mockStore.students.get(id);
                      return (
                        <li key={id} className="flex items-center gap-3">
                          <Avatar name={mockStore.displayName(id)} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-ink">{mockStore.displayName(id)}</p>
                            <p className="font-mono text-[11px] text-stone-400">{student?.regNo}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <div>
                  <h4 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.1em] text-stone-400">
                    <BookOpen className="h-3.5 w-3.5" /> Project
                  </h4>
                  {(() => {
                    const project = mockStore.projectForGroup(selected.id);
                    if (!project) return <p className="mt-3 text-sm text-ink-soft">No project registered yet.</p>;
                    return (
                      <div className="mt-3">
                        <p className="text-sm font-semibold leading-snug text-ink">{project.title}</p>
                        <p className="mt-1.5 line-clamp-3 text-[13px] leading-relaxed text-ink-soft">{project.description}</p>
                        {project.objectives.length > 0 ? (
                          <ul className="mt-2.5 space-y-1.5">
                            {project.objectives.slice(0, 4).map((objective) => (
                              <li key={objective} className="flex items-start gap-2 text-xs leading-snug text-ink-soft">
                                <span className="mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" /> {objective}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </Card>

            <div className="grid gap-5 md:grid-cols-2">
              <Card>
                <CardHeader title="Recent submissions" subtitle="Newest first" />
                <ul className="divide-y divide-line/70">
                  {submissions.filter((s) => s.groupId === selected.id).slice(0, 4).map((submission) => (
                    <li key={submission.id} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-red-50 text-red-700">
                        <FileText className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-ink">{submission.fileName}</p>
                        <p className="text-[11px] text-ink-soft">
                          {submission.type} v{submission.version} · {formatFileSize(submission.fileSizeKB)} · {formatDate(submission.submittedAt)}
                        </p>
                      </div>
                      <StatusBadge status={submission.status} />
                    </li>
                  ))}
                  {submissions.filter((s) => s.groupId === selected.id).length === 0 ? (
                    <li className="px-5 py-5 text-sm text-ink-soft sm:px-6">No submissions yet.</li>
                  ) : null}
                </ul>
              </Card>

              <Card>
                <CardHeader title="Milestones" subtitle="Internal schedule for this group" />
                <ul className="divide-y divide-line/70">
                  {milestones.filter((m) => m.groupId === selected.id).map((milestone) => (
                    <li key={milestone.id} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
                      <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-lg", milestone.status === "completed" ? "bg-brand-50 text-brand-700" : milestone.status === "overdue" ? "bg-red-50 text-red-600" : "bg-sky-50 text-sky-700")}>
                        <CalendarClock className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-ink">{milestone.title}</p>
                        <p className="text-[11px] text-ink-soft">Due {formatDate(milestone.dueDate)}</p>
                      </div>
                      <StatusBadge status={milestone.status} />
                    </li>
                  ))}
                  {milestones.filter((m) => m.groupId === selected.id).length === 0 ? (
                    <li className="px-5 py-5 text-sm text-ink-soft sm:px-6">No milestones set yet — add them from the Milestones screen.</li>
                  ) : null}
                </ul>
              </Card>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
