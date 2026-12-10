"use client";

import { useState } from "react";
import { CalendarClock, CalendarPlus, Plus, Trash2 } from "lucide-react";
import { addDeadline, addSession, removeDeadline } from "@/services/admin";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { orderByDateAsc } from "@/lib/priority-queue";
import { daysUntil, formatDate, formatDateTime } from "@/lib/utils";
import type { DeliverableType } from "@/types";
import { Badge, Button, Card, CardHeader, ConfirmDialog, Field, Input, Modal, Select, StatusBadge, Textarea } from "@/components/ui";

const deadlineTypes: { value: OfficialDeadlineType; label: string }[] = [
  { value: "proposal", label: "Proposal deliverable" },
  { value: "progress", label: "Progress deliverable" },
  { value: "final", label: "Final deliverable" },
  { value: "viva", label: "Viva / demonstration" },
  { value: "publication", label: "Result publication" },
];

type OfficialDeadlineType = DeliverableType | "viva" | "publication";

export default function SessionsPage() {
  useStoreVersion();
  const { user } = useAuth();
  const { toast } = useToast();

  const [sessionModal, setSessionModal] = useState(false);
  const [sessionForm, setSessionForm] = useState({ name: "", startDate: "", endDate: "" });
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [sessionBusy, setSessionBusy] = useState(false);

  const [deadlineModal, setDeadlineModal] = useState(false);
  const [deadlineForm, setDeadlineForm] = useState({ type: "proposal" as OfficialDeadlineType, title: "", dueDate: "", description: "" });
  const [deadlineError, setDeadlineError] = useState<string | null>(null);
  const [deadlineBusy, setDeadlineBusy] = useState(false);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const sessions = mockStore.listAsArray(mockStore.sessions).sort((a, b) => b.startDate.localeCompare(a.startDate));
  const activeSession = mockStore.activeSession();

  // DSA: min-heap urgency ordering for display
  const deadlines = orderByDateAsc(
    mockStore.listAsArray(mockStore.deadlines).filter((d) => d.sessionId === activeSession?.id),
    (d) => d.dueDate,
  );

  const saveSession = async () => {
    setSessionBusy(true);
    setSessionError(null);
    try {
      await addSession(user!.name, sessionForm);
      toast("success", "Session created", `“${sessionForm.name}” was added as an upcoming session.`);
      setSessionModal(false);
      setSessionForm({ name: "", startDate: "", endDate: "" });
    } catch (error) {
      setSessionError(error instanceof Error ? error.message : "Could not create the session.");
    } finally {
      setSessionBusy(false);
    }
  };

  const saveDeadline = async () => {
    if (!activeSession) return;
    setDeadlineBusy(true);
    setDeadlineError(null);
    try {
      await addDeadline(user!.name, {
        sessionId: activeSession.id,
        type: deadlineForm.type,
        title: deadlineForm.title,
        dueDate: new Date(deadlineForm.dueDate).toISOString(),
        description: deadlineForm.description,
      });
      toast("success", "Deadline added", `“${deadlineForm.title}” is now an official ${activeSession.name} deadline.`);
      setDeadlineModal(false);
      setDeadlineForm({ type: "proposal", title: "", dueDate: "", description: "" });
    } catch (error) {
      setDeadlineError(error instanceof Error ? error.message : "Could not add the deadline.");
    } finally {
      setDeadlineBusy(false);
    }
  };

  const confirmDeleteDeadline = async () => {
    if (!deletingId) return;
    setDeleteBusy(true);
    try {
      await removeDeadline(user!.name, deletingId);
      toast("info", "Deadline removed", "The official deadline was deleted from the session.");
      setDeletingId(null);
    } catch (error) {
      toast("error", "Could not remove", error instanceof Error ? error.message : undefined);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Sessions & official deadlines</h2>
        <p className="mt-1 text-sm text-ink-soft">Official dates only the coordinator can change. Advisors work within them.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Sessions */}
        <div className="space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-ink">Academic sessions</h3>
            <Button size="sm" variant="outline" onClick={() => { setSessionError(null); setSessionModal(true); }}>
              <Plus className="h-3.5 w-3.5" /> New session
            </Button>
          </div>
          {sessions.map((session) => (
            <Card key={session.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className={`grid h-11 w-11 place-items-center rounded-xl ${session.status === "active" ? "bg-brand-700 text-white" : "bg-stone-100 text-stone-500"}`}>
                    <CalendarClock className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-display text-lg font-semibold tracking-tight text-ink">{session.name}</p>
                    <p className="text-xs text-ink-soft">{formatDate(session.startDate)} → {formatDate(session.endDate)}</p>
                  </div>
                </div>
                <StatusBadge status={session.status} />
              </div>
            </Card>
          ))}
        </div>

        {/* Deadlines */}
        <Card className="lg:col-span-3">
          <CardHeader
            title={`Official deadlines — ${activeSession?.name ?? "no active session"}`}
            subtitle="Priority-ordered with a min-heap (earliest first)"
            action={
              <Button size="sm" onClick={() => { setDeadlineError(null); setDeadlineModal(true); }}>
                <CalendarPlus className="h-4 w-4" /> Add deadline
              </Button>
            }
          />
          <ul className="divide-y divide-line/70">
            {deadlines.map((deadline) => {
              const days = daysUntil(deadline.dueDate);
              const overdue = days < 0;
              return (
                <li key={deadline.id} className="flex items-start gap-4 px-5 py-4 sm:px-6">
                  <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${overdue ? "bg-red-50 text-red-600" : days <= 10 ? "bg-amber-50 text-amber-700" : "bg-brand-50 text-brand-700"}`}>
                    <CalendarClock className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-ink">{deadline.title}</p>
                      <Badge tone="violet">{deadline.type}</Badge>
                    </div>
                    <p className="mt-0.5 text-xs text-ink-soft">{deadline.description}</p>
                    <p className="mt-1 text-xs font-medium text-stone-500">{formatDateTime(deadline.dueDate)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Badge tone={overdue ? "red" : days <= 10 ? "amber" : "brand"}>
                      {overdue ? `${Math.abs(days)}d overdue` : days === 0 ? "Today" : `in ${days}d`}
                    </Badge>
                    <button type="button" onClick={() => setDeletingId(deadline.id)} aria-label="Delete deadline" className="rounded-lg p-2 text-ink-soft transition hover:bg-red-50 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      {/* Session modal */}
      <Modal open={sessionModal} onClose={() => setSessionModal(false)} title="New academic session">
        <div className="space-y-4">
          <Field label="Session name" required hint="e.g. Spring 2027">
            <Input value={sessionForm.name} onChange={(e) => setSessionForm({ ...sessionForm, name: e.target.value })} placeholder="Spring 2027" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starts" required>
              <Input type="date" value={sessionForm.startDate} onChange={(e) => setSessionForm({ ...sessionForm, startDate: e.target.value })} />
            </Field>
            <Field label="Ends" required>
              <Input type="date" value={sessionForm.endDate} onChange={(e) => setSessionForm({ ...sessionForm, endDate: e.target.value })} />
            </Field>
          </div>
          {sessionError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{sessionError}</p> : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => setSessionModal(false)}>Cancel</Button>
            <Button onClick={saveSession} loading={sessionBusy} disabled={!sessionForm.name || !sessionForm.startDate || !sessionForm.endDate}>Create session</Button>
          </div>
        </div>
      </Modal>

      {/* Deadline modal */}
      <Modal open={deadlineModal} onClose={() => setDeadlineModal(false)} title="Add official deadline">
        <div className="space-y-4">
          <Field label="Deliverable type" required>
            <Select value={deadlineForm.type} onChange={(e) => setDeadlineForm({ ...deadlineForm, type: e.target.value as OfficialDeadlineType })}>
              {deadlineTypes.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </Select>
          </Field>
          <Field label="Title" required>
            <Input value={deadlineForm.title} onChange={(e) => setDeadlineForm({ ...deadlineForm, title: e.target.value })} placeholder="e.g. Progress report" />
          </Field>
          <Field label="Due" required>
            <Input type="datetime-local" value={deadlineForm.dueDate} onChange={(e) => setDeadlineForm({ ...deadlineForm, dueDate: e.target.value })} />
          </Field>
          <Field label="Description">
            <Textarea rows={3} value={deadlineForm.description} onChange={(e) => setDeadlineForm({ ...deadlineForm, description: e.target.value })} placeholder="What is expected at this deadline?" />
          </Field>
          {deadlineError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{deadlineError}</p> : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => setDeadlineModal(false)}>Cancel</Button>
            <Button onClick={saveDeadline} loading={deadlineBusy} disabled={!deadlineForm.title || !deadlineForm.dueDate}>Add deadline</Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={deletingId !== null}
        onClose={() => setDeletingId(null)}
        onConfirm={confirmDeleteDeadline}
        title="Delete deadline"
        confirmLabel="Delete deadline"
        danger
        loading={deleteBusy}
        message="Delete this official deadline? Groups will no longer see it on their dashboards."
      />
    </div>
  );
}
