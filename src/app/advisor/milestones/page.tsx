"use client";

import { useState } from "react";
import { CalendarCheck, CalendarClock, CircleCheck, Plus, RotateCcw } from "lucide-react";
import { addMilestone, listAssignedGroups, listMilestonesForAdvisor, setMilestoneCompleted } from "@/services/advisor";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { cn, daysUntil, formatDate } from "@/lib/utils";
import { orderByDateAsc } from "@/lib/priority-queue";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, Select, StatusBadge, Textarea } from "@/components/ui";

export default function AdvisorMilestonesPage() {
  useStoreVersion();
  const { user } = useAuth();
  const { toast } = useToast();

  const groups = listAssignedGroups(user!.id);
  const [groupFilter, setGroupFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ groupId: "", title: "", description: "", dueDate: "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null);

  let milestones = orderByDateAsc(listMilestonesForAdvisor(user!.id), (m) => m.dueDate);
  if (groupFilter !== "all") milestones = milestones.filter((m) => m.groupId === groupFilter);

  const openModal = () => {
    setForm({ groupId: groups[0]?.id ?? "", title: "", description: "", dueDate: "" });
    setError(null);
    setOpen(true);
  };

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await addMilestone(user!.id, user!.name, form);
      toast("success", "Milestone set", "The group's members were notified. Dates must stay inside official deadlines — the service checks.");
      setOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the milestone.");
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (id: string, completed: boolean) => {
    setToggling(id);
    try {
      await setMilestoneCompleted(user!.id, user!.name, id, completed);
      toast(completed ? "success" : "info", completed ? "Milestone completed" : "Milestone reopened", completed ? "Members were notified." : "The milestone is open again.");
    } catch (err) {
      toast("error", "Not allowed", err instanceof Error ? err.message : undefined);
    } finally {
      setToggling(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Internal milestones</h2>
          <p className="mt-1 text-sm text-ink-soft">
            Your own checkpoints per group — they must fit inside the official session deadlines, which only the coordinator can change.
          </p>
        </div>
        <Button onClick={openModal} disabled={groups.length === 0}>
          <Plus className="h-4 w-4" /> Add milestone
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setGroupFilter("all")}
          className={cn("rounded-full border px-4 py-2 text-[13px] font-medium transition", groupFilter === "all" ? "border-brand-600 bg-brand-700 text-white" : "border-line bg-white text-ink-soft hover:border-brand-300")}
        >
          All groups
        </button>
        {groups.map((group) => (
          <button
            key={group.id}
            type="button"
            onClick={() => setGroupFilter(group.id)}
            className={cn("rounded-full border px-4 py-2 text-[13px] font-medium transition", groupFilter === group.id ? "border-brand-600 bg-brand-700 text-white" : "border-line bg-white text-ink-soft hover:border-brand-300")}
          >
            {group.code}
          </button>
        ))}
      </div>

      <Card>
        <CardHeader title={`${milestones.length} milestone${milestones.length === 1 ? "" : "s"}`} subtitle="Priority-ordered by due date" />
        <ul className="divide-y divide-line/70">
          {milestones.length === 0 ? (
            <li className="p-6">
              <EmptyState icon={<CalendarCheck className="h-5 w-5" />} title="No milestones yet" body="Break the semester into verifiable checkpoints for each group." />
            </li>
          ) : (
            milestones.map((milestone) => {
              const group = mockStore.groups.get(milestone.groupId);
              const days = daysUntil(milestone.dueDate);
              const done = milestone.status === "completed";
              return (
                <li key={milestone.id} className="flex items-start gap-4 px-5 py-4 sm:px-6">
                  <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-xl", done ? "bg-brand-50 text-brand-700" : milestone.status === "overdue" ? "bg-red-50 text-red-600" : "bg-sky-50 text-sky-700")}>
                    <CalendarClock className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className={cn("text-sm font-semibold text-ink", done && "line-through opacity-60")}>{milestone.title}</p>
                      <Badge tone="stone">{group?.code}</Badge>
                      <StatusBadge status={milestone.status} />
                    </div>
                    <p className="mt-1 text-[13px] leading-relaxed text-ink-soft">{milestone.description}</p>
                    <p className="mt-1 text-xs font-medium text-stone-500">
                      Due {formatDate(milestone.dueDate)}
                      {!done ? (days < 0 ? ` · ${Math.abs(days)}d overdue` : ` · ${days}d left`) : milestone.completedAt ? ` · Done ${formatDate(milestone.completedAt)}` : ""}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant={done ? "ghost" : "outline"}
                    loading={toggling === milestone.id}
                    onClick={() => toggle(milestone.id, !done)}
                  >
                    {done ? <RotateCcw className="h-3.5 w-3.5" /> : <CircleCheck className="h-3.5 w-3.5" />}
                    {done ? "Reopen" : "Mark complete"}
                  </Button>
                </li>
              );
            })
          )}
        </ul>
      </Card>

      <Modal open={open} onClose={() => setOpen(false)} title="Add internal milestone">
        <div className="space-y-4">
          <Field label="Group" required>
            <Select value={form.groupId} onChange={(e) => setForm({ ...form, groupId: e.target.value })}>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>{group.code} · {group.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Title" required hint="Verifiable beats vague — “engine runs on 10 traces”, not “work on engine”.">
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Android app integration" />
          </Field>
          <Field label="Description">
            <Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What does “done” look like?" />
          </Field>
          <Field label="Due date" required hint="Cannot exceed the last official session deadline — the service enforces it.">
            <Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
          </Field>
          {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{error}</p> : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save} loading={busy} disabled={!form.title.trim() || !form.dueDate}>Add milestone</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
