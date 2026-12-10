"use client";

import Link from "next/link";
import { AlarmClock, ArrowRight, Award, ClipboardList, FileSearch, GraduationCap, Megaphone, Users, UserCheck } from "lucide-react";
import { dashboardStats, recentAudit } from "@/services/admin";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { orderByDateAsc } from "@/lib/priority-queue";
import { daysUntil, formatDateTime, relativeTime } from "@/lib/utils";
import { Badge, Card, CardHeader, EmptyState, StatCard, StatusBadge } from "@/components/ui";

export default function AdminDashboard() {
  useStoreVersion();
  const stats = dashboardStats();
  const store = mockStore;
  const session = store.activeSession();

  // DSA: binary min-heap orders deadlines by urgency (docs/DSA_IMPLEMENTATION.md)
  const upcomingDeadlines = orderByDateAsc(
    store.listAsArray(store.deadlines).filter((d) => d.sessionId === session?.id),
    (d) => d.dueDate,
  ).slice(0, 5);

  const activity = recentAudit(7);

  const submissionsByStatus = (["pending-review", "approved", "revision-requested", "rejected"] as const).map((status) => ({
    status,
    count: store.listAsArray(store.submissions).filter((s) => s.status === status).length,
  }));
  const maxCount = Math.max(1, ...submissionsByStatus.map((s) => s.count));

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-brand-700">{session?.name ?? "No active session"}</p>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Coordinator overview</h2>
        </div>
        <Badge tone="brand">Live data — changes are saved to the API</Badge>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard icon={<GraduationCap className="h-5 w-5" />} label="Students" value={stats.activeStudents} tone="brand" />
        <StatCard icon={<Users className="h-5 w-5" />} label="Advisors" value={stats.advisors} tone="sky" />
        <StatCard icon={<UserCheck className="h-5 w-5" />} label="Active groups" value={stats.activeGroups} tone="violet" />
        <StatCard icon={<ClipboardList className="h-5 w-5" />} label="Proposals pending" value={stats.pendingProposals} tone="amber" sub={stats.pendingProposals ? "Need your review" : undefined} />
        <StatCard icon={<FileSearch className="h-5 w-5" />} label="Reviews pending" value={stats.pendingReviews} tone="sky" sub="Across all advisors" />
        <StatCard icon={<Award className="h-5 w-5" />} label="Awaiting publication" value={stats.awaitingPublication} tone="red" sub={stats.awaitingPublication ? "Evaluations submitted" : undefined} />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Deadlines */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="Official deadlines"
            subtitle="Priority-ordered by due date"
            action={
              <Link href="/admin/sessions" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
                Manage <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <ul className="divide-y divide-line/70">
            {upcomingDeadlines.map((deadline) => {
              const days = daysUntil(deadline.dueDate);
              const overdue = days < 0;
              return (
                <li key={deadline.id} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${overdue ? "bg-red-50 text-red-600" : days <= 10 ? "bg-amber-50 text-amber-700" : "bg-brand-50 text-brand-700"}`}>
                    <AlarmClock className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{deadline.title}</p>
                    <p className="text-xs text-ink-soft">{formatDateTime(deadline.dueDate)}</p>
                  </div>
                  <Badge tone={overdue ? "red" : days <= 10 ? "amber" : "brand"}>
                    {overdue ? `${Math.abs(days)}d overdue` : days === 0 ? "Due today" : `in ${days}d`}
                  </Badge>
                </li>
              );
            })}
          </ul>
        </Card>

        {/* Recent activity */}
        <Card className="lg:col-span-3">
          <CardHeader
            title="Recent activity"
            subtitle="Append-only audit trail"
            action={
              <Link href="/admin/audit" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
                Full log <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          />
          <ul className="divide-y divide-line/70">
            {activity.map((entry) => (
              <li key={entry.id} className="flex items-start gap-3 px-5 py-3 sm:px-6">
                <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${entry.actorRole === "admin" ? "bg-brand-600" : entry.actorRole === "advisor" ? "bg-sky-500" : "bg-violet-500"}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm leading-snug text-ink">
                    <span className="font-semibold">{entry.actorName}</span> — {entry.action.toLowerCase()}
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-ink-soft">{entry.details}</p>
                </div>
                <span className="shrink-0 text-[11px] font-medium text-stone-400">{relativeTime(entry.at)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Submission status */}
        <Card className="lg:col-span-3">
          <CardHeader title="Submission pipeline" subtitle="All deliverables this session, by review status" />
          <div className="space-y-4 px-5 py-5 sm:px-6">
            {submissionsByStatus.map(({ status, count }) => (
              <div key={status} className="flex items-center gap-4">
                <div className="w-40 shrink-0">
                  <StatusBadge status={status} />
                </div>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-stone-100">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${status === "approved" ? "bg-brand-600" : status === "pending-review" ? "bg-amber-500" : status === "revision-requested" ? "bg-orange-400" : "bg-red-500"}`}
                    style={{ width: `${(count / maxCount) * 100}%` }}
                  />
                </div>
                <span className="w-8 text-right font-display text-lg font-semibold text-ink">{count}</span>
              </div>
            ))}
          </div>
        </Card>

        {/* Quick actions */}
        <Card className="lg:col-span-2">
          <CardHeader title="Quick actions" subtitle="Jump to a task" />
          <div className="space-y-2.5 px-5 py-5 sm:px-6">
            {[
              { href: "/admin/groups", icon: ClipboardList, title: "Review group proposals", desc: `${stats.pendingProposals} waiting for a decision`, show: stats.pendingProposals > 0 },
              { href: "/admin/results", icon: Award, title: "Publish official results", desc: `${stats.awaitingPublication} evaluations submitted`, show: stats.awaitingPublication > 0 },
              { href: "/admin/guidelines", icon: Megaphone, title: "Post an announcement", desc: "Notify students and advisors", show: true },
              { href: "/admin/assignments", icon: UserCheck, title: "Reassign an advisor", desc: "History is always preserved", show: true },
            ]
              .filter((a) => a.show)
              .map((action) => (
                <Link
                  key={action.href + action.title}
                  href={action.href}
                  className="group flex items-center gap-3 rounded-xl border border-line px-4 py-3 transition hover:border-brand-300 hover:bg-brand-50/50"
                >
                  <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-50 text-brand-700 transition group-hover:bg-brand-700 group-hover:text-white">
                    <action.icon className="h-[18px] w-[18px]" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink">{action.title}</span>
                    <span className="block text-xs text-ink-soft">{action.desc}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-stone-300 transition group-hover:translate-x-0.5 group-hover:text-brand-700" />
                </Link>
              ))}
            {stats.pendingProposals === 0 && stats.awaitingPublication === 0 ? (
              <EmptyState title="Inbox zero" body="No proposals or publications need your attention right now." />
            ) : null}
          </div>
        </Card>
      </div>
    </div>
  );
}
