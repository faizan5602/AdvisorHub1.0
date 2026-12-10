"use client";

import { useState } from "react";
import { Archive, ClipboardList, Plus, Users } from "lucide-react";
import { deleteGroup, listAdvisors, listGroups, listProposals, reviewProposal, createGroup, assignmentForGroup } from "@/services/admin";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import type { GroupProposal } from "@/types";
import { Avatar, AvatarStack, Badge, Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, SearchInput, Select, StatusBadge, Tabs, Textarea, tdClass, thClass } from "@/components/ui";
import { filterRows } from "@/hooks/use-table";
import { formatDate } from "@/lib/utils";

export default function GroupsPage() {
  useStoreVersion();
  const { user } = useAuth();
  const { toast } = useToast();
  const [tab, setTab] = useState("groups");
  const [query, setQuery] = useState("");

  // create group state
  const [createOpen, setCreateOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [advisorId, setAdvisorId] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // archive state
  const [archiving, setArchiving] = useState<string | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);

  // proposal review state
  const [reviewing, setReviewing] = useState<GroupProposal | null>(null);
  const [decision, setDecision] = useState<"approved" | "rejected">("approved");
  const [reviewNote, setReviewNote] = useState("");
  const [reviewAdvisor, setReviewAdvisor] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);

  const proposals = listProposals();
  const pendingCount = proposals.filter((p) => p.status === "pending").length;
  const groups = filterRows(listGroups(), query, (g) => [g.code, g.name, mockStore.projectForGroup(g.id)?.title ?? ""]);
  const eligibleStudents = mockStore
    .listAsArray(mockStore.students)
    .filter((s) => s.status === "active" && !mockStore.activeGroupOf(s.id))
    .sort((a, b) => a.regNo.localeCompare(b.regNo));
  const advisors = listAdvisors();

  const memberNames = (ids: string[]) => ids.map((id) => mockStore.displayName(id));

  const toggleMember = (id: string) => {
    setSelectedMembers((list) => (list.includes(id) ? list.filter((m) => m !== id) : list.length >= 4 ? list : [...list, id]));
  };

  const submitCreate = async () => {
    setCreating(true);
    setCreateError(null);
    try {
      const group = await createGroup(user!.id, user!.name, { name: groupName, memberIds: selectedMembers, advisorId: advisorId || null });
      toast("success", "Group created", `${group.code} (${group.name}) is now active with ${selectedMembers.length} members.`);
      setCreateOpen(false);
      setGroupName("");
      setSelectedMembers([]);
      setAdvisorId("");
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : "Could not create the group.");
    } finally {
      setCreating(false);
    }
  };

  const confirmArchive = async () => {
    if (!archiving) return;
    setArchiveBusy(true);
    setArchiveError(null);
    try {
      await deleteGroup(user!.name, archiving);
      toast("success", "Group archived", "Members were released and the record moved to archived status.");
      setArchiving(null);
    } catch (error) {
      setArchiveError(error instanceof Error ? error.message : "Could not archive the group.");
    } finally {
      setArchiveBusy(false);
    }
  };

  const openReview = (proposal: GroupProposal) => {
    setReviewing(proposal);
    setDecision("approved");
    setReviewNote("");
    setReviewAdvisor("");
    setReviewError(null);
  };

  const submitReview = async () => {
    if (!reviewing) return;
    setReviewBusy(true);
    setReviewError(null);
    try {
      await reviewProposal(user!.id, user!.name, reviewing.id, decision, reviewNote, reviewAdvisor || undefined);
      toast(
        decision === "approved" ? "success" : "info",
        decision === "approved" ? "Proposal approved" : "Proposal rejected",
        decision === "approved" ? "A new active group was created and members notified." : "The proposing student was notified with your note.",
      );
      setReviewing(null);
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : "Could not complete the review.");
    } finally {
      setReviewBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Groups & proposals</h2>
          <p className="mt-1 text-sm text-ink-soft">Student-proposed groups become active only after your review.</p>
        </div>
        <Button onClick={() => { setCreateError(null); setCreateOpen(true); }}>
          <Plus className="h-4 w-4" /> Create group
        </Button>
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "groups", label: `Active groups (${listGroups().filter((g) => g.status === "active").length})` },
          {
            id: "proposals",
            label: (
              <span className="inline-flex items-center gap-2">
                Proposals
                {pendingCount > 0 ? <span className="grid h-5 min-w-5 place-items-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white">{pendingCount}</span> : null}
              </span>
            ),
          },
        ]}
      />

      {tab === "groups" ? (
        <Card>
          <div className="border-b border-line p-4 sm:px-5">
            <SearchInput value={query} onChange={setQuery} placeholder="Search code, name, project…" className="sm:w-80" />
          </div>
          <div className="scroll-slim overflow-x-auto">
            <table className="w-full min-w-[860px]">
              <thead className="border-b border-line bg-cream/70">
                <tr>
                  <th className={thClass}>Code</th>
                  <th className={thClass}>Group & project</th>
                  <th className={thClass}>Members</th>
                  <th className={thClass}>Advisor</th>
                  <th className={thClass}>Origin</th>
                  <th className={thClass}>Stage</th>
                  <th className={thClass}>Status</th>
                  <th className={`${thClass} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70">
                {groups.map((group) => {
                  const project = mockStore.projectForGroup(group.id);
                  const advisor = group.advisorId ? mockStore.advisors.get(group.advisorId) : null;
                  return (
                    <tr key={group.id} className="transition hover:bg-cream/60">
                      <td className={`${tdClass} font-mono text-[13px] font-medium text-brand-800`}>{group.code}</td>
                      <td className={tdClass}>
                        <span className="block font-medium">{group.name}</span>
                        <span className="line-clamp-1 block max-w-[280px] text-xs text-ink-soft">{project?.title ?? "—"}</span>
                      </td>
                      <td className={tdClass}>
                        <span className="flex items-center gap-2.5">
                          <AvatarStack names={memberNames(group.memberIds)} />
                          <span className="text-xs text-ink-soft">{group.memberIds.length}</span>
                        </span>
                      </td>
                      <td className={tdClass}>{advisor ? advisor.name : <span className="text-xs text-amber-700">Unassigned</span>}</td>
                      <td className={tdClass}><StatusBadge status={group.origin === "admin" ? "admin" : "proposal"} /></td>
                      <td className={tdClass}>{project ? <StatusBadge status={project.stage} /> : "—"}</td>
                      <td className={tdClass}><StatusBadge status={group.status} /></td>
                      <td className={`${tdClass} text-right`}>
                        <button
                          type="button"
                          onClick={() => { setArchiveError(null); setArchiving(group.id); }}
                          aria-label={`Archive ${group.name}`}
                          className="rounded-lg p-2 text-ink-soft transition hover:bg-red-50 hover:text-red-600"
                        >
                          <Archive className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {groups.length === 0 ? (
              <div className="p-6">
                <EmptyState icon={<Users className="h-5 w-5" />} title="No groups match" body="Try a different search, or create a group." />
              </div>
            ) : null}
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {proposals.length === 0 ? (
            <Card className="p-6">
              <EmptyState icon={<ClipboardList className="h-5 w-5" />} title="No proposals yet" body="Student-proposed groups will appear here for review." />
            </Card>
          ) : (
            proposals.map((proposal) => (
              <Card key={proposal.id} className="p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="font-display text-lg font-semibold tracking-tight text-ink">{proposal.title}</h3>
                      <StatusBadge status={proposal.status} />
                    </div>
                    <p className="mt-1 text-xs font-medium uppercase tracking-wide text-stone-400">
                      {proposal.domain} · proposed by {mockStore.displayName(proposal.proposedById)} · {formatDate(proposal.submittedAt)}
                    </p>
                  </div>
                  {proposal.status === "pending" ? (
                    <Button size="sm" onClick={() => openReview(proposal)}>Review proposal</Button>
                  ) : null}
                </div>
                <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-soft">{proposal.summary}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {proposal.memberIds.map((id) => {
                    const student = mockStore.students.get(id);
                    return (
                      <span key={id} className="inline-flex items-center gap-2 rounded-full border border-line bg-cream py-1 pl-1 pr-3 text-xs font-medium text-ink">
                        <Avatar name={mockStore.displayName(id)} size="xs" />
                        {mockStore.displayName(id)}
                        <span className="font-mono text-[10px] text-stone-400">{student?.regNo}</span>
                      </span>
                    );
                  })}
                </div>
                {proposal.reviewNote ? (
                  <p className={`mt-4 rounded-xl border px-3.5 py-2.5 text-[13px] leading-relaxed ${proposal.status === "rejected" ? "border-red-200 bg-red-50 text-red-700" : "border-brand-200 bg-brand-50 text-brand-800"}`}>
                    <span className="font-semibold">Review note:</span> {proposal.reviewNote}
                  </p>
                ) : null}
              </Card>
            ))
          )}
        </div>
      )}

      {/* Create group modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create a group" wide>
        <div className="space-y-4">
          <Field label="Group name" required hint="The official code is generated automatically (e.g. FYP-26-06).">
            <Input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="e.g. CodeForge" />
          </Field>
          <Field label={`Members (${selectedMembers.length}/4 selected — groups need 2–4)`} required hint="Only students without an active group are eligible.">
            <div className="scroll-slim max-h-56 space-y-1.5 overflow-y-auto rounded-xl border border-line p-2">
              {eligibleStudents.length === 0 ? (
                <p className="px-2 py-3 text-sm text-ink-soft">Every active student already belongs to a group.</p>
              ) : (
                eligibleStudents.map((student) => {
                  const selected = selectedMembers.includes(student.id);
                  return (
                    <button
                      key={student.id}
                      type="button"
                      onClick={() => toggleMember(student.id)}
                      className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2 text-left transition ${selected ? "border-brand-500 bg-brand-50" : "border-transparent hover:bg-cream"}`}
                    >
                      <span className={`grid h-4.5 w-4.5 place-items-center rounded border text-[10px] font-bold ${selected ? "border-brand-600 bg-brand-600 text-white" : "border-stone-300 text-transparent"}`}>✓</span>
                      <Avatar name={student.name} size="xs" />
                      <span className="flex-1 text-sm font-medium text-ink">{student.name}</span>
                      <span className="font-mono text-xs text-stone-400">{student.regNo}</span>
                    </button>
                  );
                })
              )}
            </div>
          </Field>
          <Field label="Assign advisor (optional)" hint="Capacity limits are enforced; you can also assign later.">
            <Select value={advisorId} onChange={(e) => setAdvisorId(e.target.value)}>
              <option value="">Assign later</option>
              {advisors.map((advisor) => {
                const load = mockStore.advisorLoad(advisor.id);
                return (
                  <option key={advisor.id} value={advisor.id} disabled={load >= advisor.maxGroups}>
                    {advisor.name} — {load}/{advisor.maxGroups} groups{load >= advisor.maxGroups ? " (full)" : ""}
                  </option>
                );
              })}
            </Select>
          </Field>
          {createError ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{createError}</p>
          ) : null}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={submitCreate} loading={creating} disabled={selectedMembers.length < 2 || !groupName.trim()}>Create group</Button>
          </div>
        </div>
      </Modal>

      {/* Archive confirmation */}
      <ConfirmDialog
        open={archiving !== null}
        onClose={() => setArchiving(null)}
        onConfirm={confirmArchive}
        title="Archive group"
        confirmLabel="Archive group"
        danger
        loading={archiveBusy}
        message={
          <span>
            Archive this group? Members will be released and the group becomes read-only history.
            {archiveError ? <span className="mt-2 block rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] font-medium text-red-700">{archiveError}</span> : null}
          </span>
        }
      />

      {/* Proposal review modal */}
      <Modal open={reviewing !== null} onClose={() => setReviewing(null)} title="Review group proposal" wide>
        {reviewing ? (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-cream/70 p-4">
              <p className="text-sm font-semibold text-ink">{reviewing.title}</p>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">{reviewing.summary}</p>
              <ul className="mt-3 space-y-1.5">
                {reviewing.objectives.map((objective) => (
                  <li key={objective} className="flex items-start gap-2 text-[13px] text-ink-soft">
                    <span className="mt-[6px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" /> {objective}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-stone-500">
                Members: {memberNames(reviewing.memberIds).join(", ")} · proposed {formatDate(reviewing.submittedAt)}
              </p>
            </div>
            <Field label="Decision" required>
              <div className="grid grid-cols-2 gap-2">
                {(["approved", "rejected"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setDecision(option)}
                    className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${decision === option ? (option === "approved" ? "border-brand-600 bg-brand-50 text-brand-800" : "border-red-500 bg-red-50 text-red-700") : "border-line bg-white text-ink-soft hover:border-stone-300"}`}
                  >
                    {option === "approved" ? "Approve & activate group" : "Reject proposal"}
                  </button>
                ))}
              </div>
            </Field>
            {decision === "approved" ? (
              <Field label="Assign advisor now (optional)" hint="You can also assign from the Advisor Assignment screen.">
                <Select value={reviewAdvisor} onChange={(e) => setReviewAdvisor(e.target.value)}>
                  <option value="">Assign later</option>
                  {advisors.map((advisor) => {
                    const load = mockStore.advisorLoad(advisor.id);
                    return (
                      <option key={advisor.id} value={advisor.id} disabled={load >= advisor.maxGroups}>
                        {advisor.name} — {load}/{advisor.maxGroups} groups{load >= advisor.maxGroups ? " (full)" : ""}
                      </option>
                    );
                  })}
                </Select>
              </Field>
            ) : null}
            <Field label="Review note" required hint="Recorded in the audit trail and sent to the proposing student.">
              <Textarea value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} placeholder={decision === "approved" ? "e.g. Clear scope and measurable objectives — approved." : "e.g. Scope too narrow; strengthen the technical contribution and resubmit."} />
            </Field>
            {reviewError ? (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{reviewError}</p>
            ) : null}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setReviewing(null)}>Cancel</Button>
              <Button variant={decision === "rejected" ? "danger" : "primary"} onClick={submitReview} loading={reviewBusy} disabled={!reviewNote.trim()}>
                {decision === "approved" ? "Approve & create group" : "Reject proposal"}
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
