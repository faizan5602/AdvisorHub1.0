"use client";

import { useState } from "react";
import { ArrowLeftRight, History } from "lucide-react";
import { assignAdvisor, listAdvisors, listAssignments, listGroups } from "@/services/admin";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { cn, formatDate } from "@/lib/utils";
import type { Group } from "@/types";
import { Avatar, AvatarStack, Badge, Button, Card, CardHeader, Field, Modal, ProgressBar, Textarea } from "@/components/ui";

export default function AssignmentsPage() {
  useStoreVersion();
  const { user } = useAuth();
  const { toast } = useToast();

  const [target, setTarget] = useState<Group | null>(null);
  const [advisorId, setAdvisorId] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeGroups = listGroups().filter((g) => g.status === "active");
  const advisors = listAdvisors();
  const history = listAssignments();

  const openReassign = (group: Group) => {
    setTarget(group);
    setAdvisorId("");
    setReason("");
    setError(null);
  };

  const submit = async () => {
    if (!target || !advisorId) return;
    setBusy(true);
    setError(null);
    try {
      await assignAdvisor(user!.id, user!.name, target.id, advisorId, reason);
      toast("success", "Advisor updated", `${mockStore.advisors.get(advisorId)?.name} now supervises ${target.code}. The previous assignment is preserved below.`);
      setTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign the advisor.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Advisor assignment</h2>
        <p className="mt-1 text-sm text-ink-soft">One advisor per active group. Reassignment closes the old record — nothing is overwritten.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {activeGroups.map((group) => {
          const advisor = group.advisorId ? mockStore.advisors.get(group.advisorId) : null;
          const project = mockStore.projectForGroup(group.id);
          return (
            <Card key={group.id} hover className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-xs font-medium text-brand-800">{group.code}</p>
                  <h3 className="mt-0.5 font-display text-lg font-semibold tracking-tight text-ink">{group.name}</h3>
                </div>
                <AvatarStack names={group.memberIds.map((id) => mockStore.displayName(id))} max={3} />
              </div>
              <p className="mt-1.5 line-clamp-1 text-xs text-ink-soft">{project?.title ?? "No project yet"}</p>
              <div className="mt-4 flex-1 rounded-xl border border-line bg-cream/70 p-3.5">
                {advisor ? (
                  <div className="flex items-center gap-3">
                    <Avatar name={advisor.name} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{advisor.name}</p>
                      <p className="truncate text-xs text-ink-soft">{advisor.specialization}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm font-medium text-amber-700">No advisor assigned yet</p>
                )}
              </div>
              <Button variant="outline" size="sm" className="mt-4" onClick={() => openReassign(group)}>
                <ArrowLeftRight className="h-4 w-4" /> {advisor ? "Reassign advisor" : "Assign advisor"}
              </Button>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader title="Assignment history" subtitle="Append-only — closed records are kept for the audit trail" />
        <div className="scroll-slim overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-line bg-cream/70">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.06em] text-stone-500">Group</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.06em] text-stone-500">Advisor</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.06em] text-stone-500">Assigned</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.06em] text-stone-500">Ended</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.06em] text-stone-500">Status</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-[0.06em] text-stone-500">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {history.map((record) => {
                const group = mockStore.groups.get(record.groupId);
                const advisor = mockStore.advisors.get(record.advisorId);
                const live = !record.endedAt;
                return (
                  <tr key={record.id} className={cn("transition hover:bg-cream/60", !live && "opacity-75")}>
                    <td className="px-4 py-3.5 font-mono text-[13px] font-medium text-brand-800">{group?.code ?? record.groupId}</td>
                    <td className="px-4 py-3.5 text-sm text-ink">{advisor?.name ?? "—"}</td>
                    <td className="px-4 py-3.5 text-sm text-ink-soft">{formatDate(record.assignedAt)}</td>
                    <td className="px-4 py-3.5 text-sm text-ink-soft">{record.endedAt ? formatDate(record.endedAt) : "—"}</td>
                    <td className="px-4 py-3.5">
                      <Badge tone={live ? "brand" : "stone"} dot>{live ? "Current" : "Closed"}</Badge>
                    </td>
                    <td className="max-w-[260px] px-4 py-3.5 text-[13px] leading-snug text-ink-soft">{record.reason ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={target !== null} onClose={() => setTarget(null)} title={target ? `Assign advisor — ${target.code}` : ""} wide>
        {target ? (
          <div className="space-y-4">
            <p className="text-sm leading-relaxed text-ink-soft">
              Choose a new advisor for <strong className="text-ink">{target.name}</strong>. The current assignment will be closed with
              your reason and kept in history.
            </p>
            <Field label="Advisor" required>
              <div className="scroll-slim max-h-64 space-y-2 overflow-y-auto">
                {advisors
                  .filter((a) => a.id !== target.advisorId)
                  .map((advisor) => {
                    const load = mockStore.advisorLoad(advisor.id);
                    const full = load >= advisor.maxGroups;
                    return (
                      <button
                        key={advisor.id}
                        type="button"
                        disabled={full}
                        onClick={() => setAdvisorId(advisor.id)}
                        className={cn(
                          "flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition",
                          advisorId === advisor.id ? "border-brand-600 bg-brand-50" : "border-line bg-white hover:border-brand-300",
                          full && "cursor-not-allowed opacity-55",
                        )}
                      >
                        <Avatar name={advisor.name} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold text-ink">{advisor.name}</span>
                          <span className="block text-xs text-ink-soft">{advisor.specialization}</span>
                        </span>
                        <span className="flex w-28 shrink-0 items-center gap-2">
                          <ProgressBar value={(load / advisor.maxGroups) * 100} tone={full ? "bg-red-500" : "bg-brand-600"} className="w-16" />
                          <span className="text-xs font-medium text-ink-soft">{load}/{advisor.maxGroups}</span>
                        </span>
                      </button>
                    );
                  })}
              </div>
            </Field>
            <Field label="Reason" required hint="Stored on the closed and new assignment records.">
              <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Specialisation match: project moved to a computer-vision topic." />
            </Field>
            {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{error}</p> : null}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setTarget(null)}>Cancel</Button>
              <Button onClick={submit} loading={busy} disabled={!advisorId || !reason.trim()}>
                <History className="h-4 w-4" /> Confirm assignment
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
