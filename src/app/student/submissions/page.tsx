"use client";

import { useRef, useState } from "react";
import { CloudUpload, Download, FileText, FileUp, Inbox, MessageSquareText, X } from "lucide-react";
import { MAX_UPLOAD_KB, submissionsForGroup, submitDocument } from "@/services/student";
import { downloadSubmission } from "@/services/api";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { formatDate, formatDateTime, formatFileSize } from "@/lib/utils";
import type { DeliverableType, Submission } from "@/types";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Modal, Select, StatusBadge, Tabs, Textarea, tdClass, thClass } from "@/components/ui";

const deliverables: { type: DeliverableType; title: string; blurb: string }[] = [
  { type: "proposal", title: "Proposal report", blurb: "The approved framing: problem, objectives, methodology." },
  { type: "progress", title: "Progress report", blurb: "Mid-semester evidence against your milestones." },
  { type: "final", title: "Final report", blurb: "The complete document, ready for the panel." },
];

interface PickedFile {
  file: File;
  name: string;
  sizeKB: number;
}

export default function SubmissionsPage() {
  useStoreVersion();
  const { user } = useAuth();
  const { toast } = useToast();
  const fileInput = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [type, setType] = useState<DeliverableType>("proposal");
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<PickedFile | null>(null);
  const [pickError, setPickError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const group = mockStore.activeGroupOf(user!.id);
  const submissions = group ? submissionsForGroup(group.id) : [];
  const session = mockStore.activeSession();
  const deadlines = mockStore.listAsArray(mockStore.deadlines).filter((d) => d.sessionId === session?.id);

  const latestOf = (deliverable: DeliverableType) =>
    submissions.filter((s) => s.type === deliverable).sort((a, b) => b.version - a.version)[0] ?? null;
  const versionsOf = (deliverable: DeliverableType) => submissions.filter((s) => s.type === deliverable).length;
  const deadlineOf = (deliverable: DeliverableType) => deadlines.find((d) => d.type === deliverable);

  const openModal = (deliverable: DeliverableType) => {
    setType(deliverable);
    setNote("");
    setPicked(null);
    setPickError(null);
    setOpen(true);
  };

  const onPickFile = (file: File | undefined) => {
    if (!file) return;
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "pdf" && ext !== "docx") {
      setPickError("Only PDF or DOCX files are accepted.");
      setPicked(null);
      return;
    }
    const sizeKB = file.size / 1024;
    if (sizeKB > MAX_UPLOAD_KB) {
      setPickError(`“${file.name}” is ${formatFileSize(sizeKB)} — the limit is ${formatFileSize(MAX_UPLOAD_KB)}.`);
      setPicked(null);
      return;
    }
    if (sizeKB <= 0) {
      setPickError("That file appears to be empty.");
      setPicked(null);
      return;
    }
    setPickError(null);
    setPicked({ file, name: file.name, sizeKB });
  };

  const submit = async () => {
    if (!picked) return;
    setBusy(true);
    try {
      const created = await submitDocument(user!.id, user!.name, { type, file: picked.file, note });
      toast("success", `Submitted as v${created.version}`, `${picked.name} is awaiting your advisor's review.`);
      setOpen(false);
    } catch (error) {
      toast("error", "Could not submit", error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  if (!group) {
    return (
      <div className="mx-auto max-w-4xl">
        <Card className="p-8">
          <EmptyState icon={<FileUp className="h-5 w-5" />} title="No group yet" body="Submissions open once your group is active." />
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Submissions</h2>
        <p className="mt-1 text-sm text-ink-soft">PDF or DOCX, up to {formatFileSize(MAX_UPLOAD_KB)}. Every submission is a new version — history is never overwritten.</p>
      </div>

      {/* Deliverable cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {deliverables.map((deliverable) => {
          const latest = latestOf(deliverable.type);
          const versions = versionsOf(deliverable.type);
          const deadline = deadlineOf(deliverable.type);
          return (
            <Card key={deliverable.type} hover className="flex flex-col p-5">
              <div className="flex items-center justify-between">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-red-50 text-red-700">
                  <FileText className="h-5 w-5" />
                </span>
                {latest ? <StatusBadge status={latest.status} /> : <Badge tone="stone">Not submitted</Badge>}
              </div>
              <h3 className="mt-3.5 font-display text-lg font-semibold tracking-tight text-ink">{deliverable.title}</h3>
              <p className="mt-1 flex-1 text-[13px] leading-relaxed text-ink-soft">{deliverable.blurb}</p>
              <div className="mt-3 space-y-1 text-xs text-ink-soft">
                {deadline ? <p>Official deadline: <span className="font-medium text-ink">{formatDate(deadline.dueDate)}</span></p> : null}
                {latest ? (
                  <p>
                    Latest: <span className="font-medium text-ink">v{latest.version}</span> · {formatFileSize(latest.fileSizeKB)} · {versions} version{versions === 1 ? "" : "s"}
                  </p>
                ) : (
                  <p>No versions yet.</p>
                )}
              </div>
              <Button size="sm" variant={latest ? "outline" : "primary"} className="mt-4" onClick={() => openModal(deliverable.type)}>
                <CloudUpload className="h-4 w-4" /> {latest ? "Submit new version" : "Submit"}
              </Button>
            </Card>
          );
        })}
      </div>

      {/* History */}
      <Card>
        <CardHeader title="Version history" subtitle="Submissions for your group, newest first — reviews stay attached to each version" />
        <div className="scroll-slim overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-line bg-cream/70">
              <tr>
                <th className={thClass}>Document</th>
                <th className={thClass}>Type</th>
                <th className={thClass}>Version</th>
                <th className={thClass}>Submitted by</th>
                <th className={thClass}>When</th>
                <th className={thClass}>Status</th>
                <th className={thClass}>Feedback</th>
                <th className={`${thClass} text-right`}>File</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {submissions.map((submission) => (
                <tr key={submission.id} className="transition hover:bg-cream/60">
                  <td className={tdClass}>
                    <span className="flex items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-red-50 text-red-700">
                        <FileText className="h-4 w-4" />
                      </span>
                      <span>
                        <span className="block max-w-[240px] truncate font-medium">{submission.fileName}</span>
                        <span className="block text-xs text-ink-soft">{submission.fileType.toUpperCase()} · {formatFileSize(submission.fileSizeKB)}</span>
                      </span>
                    </span>
                  </td>
                  <td className={`${tdClass} capitalize`}>{submission.type}</td>
                  <td className={tdClass}><Badge tone="violet">v{submission.version}</Badge></td>
                  <td className={`${tdClass} text-ink-soft`}>{mockStore.displayName(submission.submittedById)}</td>
                  <td className={`${tdClass} whitespace-nowrap text-ink-soft`}>{formatDateTime(submission.submittedAt)}</td>
                  <td className={tdClass}><StatusBadge status={submission.status} /></td>
                  <td className={tdClass}>
                    {submission.feedback.length > 0 ? (
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-700">
                        <MessageSquareText className="h-3.5 w-3.5" /> {submission.feedback.length}
                      </span>
                    ) : (
                      <span className="text-xs text-stone-400">—</span>
                    )}
                  </td>
                  <td className={`${tdClass} text-right`}>
                    <Button size="sm" variant="outline" onClick={() => void downloadSubmission(submission.id, submission.fileName).catch((error: unknown) =>
                      toast("error", "Could not download file", error instanceof Error ? error.message : undefined))}>
                      <Download className="h-3.5 w-3.5" /> Download
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {submissions.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<Inbox className="h-5 w-5" />} title="Nothing submitted yet" body="Use a deliverable card above to submit your first document." />
            </div>
          ) : null}
        </div>
      </Card>

      {/* Submit modal */}
      <Modal open={open} onClose={() => setOpen(false)} title={`New ${type} submission`}>
        <div className="space-y-4">
          <Field label="Deliverable" required>
            <Select value={type} onChange={(e) => setType(e.target.value as DeliverableType)}>
              {deliverables.map((d) => (
                <option key={d.type} value={d.type}>{d.title}</option>
              ))}
            </Select>
          </Field>

          <Field label={`Document (PDF or DOCX, max ${formatFileSize(MAX_UPLOAD_KB)})`} required>
            {picked ? (
              <div className="flex items-center gap-3 rounded-xl border border-brand-300 bg-brand-50 px-4 py-3">
                <FileText className="h-5 w-5 shrink-0 text-brand-700" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{picked.name}</p>
                  <p className="text-xs text-brand-800">{formatFileSize(picked.sizeKB)} · ready to register</p>
                </div>
                <button type="button" onClick={() => setPicked(null)} aria-label="Remove file" className="rounded-lg p-1.5 text-brand-700 hover:bg-brand-100">
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-line bg-cream/60 px-4 py-8 text-center transition hover:border-brand-400 hover:bg-brand-50/40"
              >
                <CloudUpload className="h-7 w-7 text-stone-400" />
                <span className="text-sm font-medium text-ink">Choose a file from your device</span>
                <span className="text-xs text-stone-400">.pdf or .docx only</span>
              </button>
            )}
            <input
              ref={fileInput}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => {
                onPickFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </Field>
          {pickError ? <p role="alert" className="-mt-1 text-xs font-medium text-red-600">{pickError}</p> : null}

          <Field label="Note for your advisor">
            <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What should your advisor know about this version?" />
          </Field>

          <p className="rounded-xl border border-dashed border-line px-4 py-2.5 text-[11.5px] leading-relaxed text-stone-500">
            Prototype notice: selecting a file does NOT upload it anywhere. Only its name and size are registered as a
            Each version is stored privately and is available only to authorized group members and the assigned advisor.
          </p>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit} loading={busy} disabled={!picked}>
              <FileUp className="h-4 w-4" /> Register version
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
