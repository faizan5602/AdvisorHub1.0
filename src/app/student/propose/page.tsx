"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Plus, Send, Trash2, X } from "lucide-react";
import { lookupStudentByReg, MAX_GROUP_SIZE, MIN_GROUP_SIZE, myProposal, proposeGroup } from "@/services/student";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { formatDate } from "@/lib/utils";
import { Avatar, Badge, Button, Card, CardHeader, Field, Input, Select, StatusBadge, Tabs, Textarea } from "@/components/ui";

const DOMAINS = [
  "Algorithms & Optimisation",
  "Artificial Intelligence",
  "Computer Vision",
  "Data Analytics",
  "Distributed Systems",
  "Mobile & Ubiquitous Computing",
  "NLP & FinTech",
  "Security & Privacy",
  "Web Applications",
];

export default function ProposeGroupPage() {
  useStoreVersion();
  const { user } = useAuth();
  const { toast } = useToast();

  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState(DOMAINS[0]);
  const [summary, setSummary] = useState("");
  const [objectives, setObjectives] = useState<string[]>(["", ""]);
  const [regInput, setRegInput] = useState("");
  const [members, setMembers] = useState<{ id: string; name: string; regNo: string }[]>([]);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const group = mockStore.activeGroupOf(user!.id);
  const proposal = myProposal(user!.id);
  const blocked = Boolean(group) || proposal?.status === "pending";

  const addMember = async () => {
    const reg = regInput.trim();
    if (!reg) return;
    setMemberError(null);
    setLooking(true);
    try {
      const student = await lookupStudentByReg(reg);
      if (members.some((member) => member.id === student.id)) {
        setMemberError(`${student.name} is already on the list.`);
        return;
      }
      if (members.length + 1 >= MAX_GROUP_SIZE) {
        setMemberError(`Groups are capped at ${MAX_GROUP_SIZE} students including you.`);
        return;
      }
      setMembers([...members, student]);
      setRegInput("");
    } catch (error) {
      setMemberError(error instanceof Error ? error.message : `No eligible student found with registration number ${reg.toUpperCase()}.`);
    } finally {
      setLooking(false);
    }
  };

  const setObjective = (index: number, value: string) => {
    const next = [...objectives];
    next[index] = value;
    setObjectives(next);
  };

  const submit = async () => {
    setBusy(true);
    setFormError(null);
    try {
      const created = await proposeGroup(user!.id, user!.name, {
        title,
        domain,
        summary,
        objectives,
        memberRegNos: members.map((m) => m.regNo),
      });
      toast("success", "Proposal submitted", `“${created.title}” is now awaiting coordinator review.`);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not submit the proposal.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Propose a group</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Groups of {MIN_GROUP_SIZE}–{MAX_GROUP_SIZE} students, reviewed by the coordinator before activation. One active group per student per session.
        </p>
      </div>

      {/* Existing proposal status */}
      {proposal ? (
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="font-display text-lg font-semibold tracking-tight text-ink">{proposal.title}</h3>
                <StatusBadge status={proposal.status} />
              </div>
              <p className="mt-1 text-xs text-stone-500">
                {proposal.domain} · submitted {formatDate(proposal.submittedAt)}
                {proposal.reviewedAt ? ` · reviewed ${formatDate(proposal.reviewedAt)}` : ""}
              </p>
            </div>
            <Badge tone="stone">{proposal.memberIds.length} members</Badge>
          </div>
          {proposal.reviewNote ? (
            <p className={`mt-3 rounded-xl border px-4 py-3 text-[13px] leading-relaxed ${proposal.status === "rejected" ? "border-red-200 bg-red-50 text-red-700" : "border-brand-200 bg-brand-50 text-brand-900"}`}>
              <span className="font-semibold">Review note:</span> {proposal.reviewNote}
            </p>
          ) : null}
        </Card>
      ) : null}

      {group ? (
        <Card className="flex items-start gap-3.5 border-brand-200 bg-brand-50/60 p-5">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
          <p className="text-sm leading-relaxed text-brand-900">
            You are already in active group <strong>{group.code} ({group.name})</strong> — a student cannot belong to two
            active groups in the same session, so proposing another is disabled.
          </p>
        </Card>
      ) : proposal?.status === "pending" ? (
        <Card className="flex items-start gap-3.5 border-amber-200 bg-amber-50/70 p-5">
          <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-amber-700" style={{ animationDuration: "3s" }} />
          <p className="text-sm leading-relaxed text-amber-900">
            Your proposal above is awaiting review. You will be notified the moment the coordinator decides.
          </p>
        </Card>
      ) : null}

      {/* Form */}
      <Card aria-disabled={blocked} className={blocked ? "pointer-events-none opacity-50" : ""}>
        <CardHeader title={proposal?.status === "rejected" ? "Resubmit with improvements" : "New group proposal"} subtitle="Everything here becomes your project draft on approval" />
        <div className="space-y-5 px-5 py-5 sm:px-6">
          <Field label="Project title" required hint="Name the system and its purpose, e.g. “FleetIQ — route optimisation for campus shuttles”.">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Project title" />
          </Field>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Domain" required>
              <Select value={domain} onChange={(e) => setDomain(e.target.value)}>
                {DOMAINS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </Select>
            </Field>
            <Field label={`Teammates (${members.length}/3 added)`} required hint="Added by registration number — hash-index lookup.">
              <div className="flex gap-2">
                <Input value={regInput} onChange={(e) => setRegInput(e.target.value)} placeholder="FA22-BCS-000" onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addMember())} />
                <Button type="button" variant="outline" onClick={addMember} loading={looking}>
                  <Plus className="h-4 w-4" /> Add
                </Button>
              </div>
            </Field>
          </div>

          {memberError ? <p role="alert" className="-mt-2 text-xs font-medium text-red-600">{memberError}</p> : null}

          {members.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-2 rounded-full border border-brand-300 bg-brand-50 py-1 pl-1 pr-3 text-xs font-medium text-brand-900">
                <Avatar name={user!.name} size="xs" /> {user!.name} (you)
              </span>
              {members.map((member) => (
                <span key={member.id} className="inline-flex items-center gap-2 rounded-full border border-line bg-cream py-1 pl-1 pr-2 text-xs font-medium text-ink">
                  <Avatar name={member.name} size="xs" />
                  {member.name}
                  <span className="font-mono text-[10px] text-stone-400">{member.regNo}</span>
                  <button type="button" onClick={() => setMembers(members.filter((m) => m.id !== member.id))} aria-label={`Remove ${member.name}`} className="rounded-full p-0.5 text-stone-400 hover:bg-red-100 hover:text-red-600">
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          <Field label="Summary" required hint={`${summary.trim().length}/40 characters minimum — what does the system do, for whom, and why is it interesting?`}>
            <Textarea rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Describe the project in a short paragraph…" />
          </Field>

          <Field label={`Objectives (${objectives.length})`} required hint="2–6 measurable objectives. Add a metric and a way to verify each.">
            <div className="space-y-2">
              {objectives.map((objective, index) => (
                <div key={index} className="flex gap-2">
                  <span className="grid h-10 w-8 shrink-0 place-items-center font-display text-sm font-semibold italic text-brand-700">{index + 1}.</span>
                  <Input value={objective} onChange={(e) => setObjective(index, e.target.value)} placeholder={`Objective ${index + 1}`} />
                  {objectives.length > 2 ? (
                    <button type="button" onClick={() => setObjectives(objectives.filter((_, i) => i !== index))} aria-label="Remove objective" className="rounded-lg p-2 text-stone-400 hover:bg-red-50 hover:text-red-600">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              ))}
              {objectives.length < 6 ? (
                <Button type="button" variant="ghost" size="sm" onClick={() => setObjectives([...objectives, ""])}>
                  <Plus className="h-3.5 w-3.5" /> Add objective
                </Button>
              ) : null}
            </div>
          </Field>

          {formError ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{formError}</p>
          ) : null}

          <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-[11.5px] leading-relaxed text-stone-500">
              Submitting notifies the coordinator. Under review you cannot propose a second group.
            </p>
            <Button onClick={submit} loading={busy} disabled={members.length === 0}>
              <Send className="h-4 w-4" /> Submit for review
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
