"use client";

import { useState } from "react";
import Link from "next/link";
import { Lightbulb, Mail, Send, UserPlus, Users } from "lucide-react";
import { invitesSentBy, inviteByRegNo, myProposal } from "@/services/student";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { formatDate, relativeTime } from "@/lib/utils";
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, Field, Input, StatusBadge } from "@/components/ui";

export default function MyGroupPage() {
  useStoreVersion();
  const { user } = useAuth();
  const { toast } = useToast();
  const [regNo, setRegNo] = useState("");
  const [busy, setBusy] = useState(false);

  const group = mockStore.activeGroupOf(user!.id);
  const proposal = myProposal(user!.id);
  const invites = invitesSentBy(user!.id);

  const sendInvite = async () => {
    if (!regNo.trim()) return;
    setBusy(true);
    try {
      const name = await inviteByRegNo(user!.id, user!.name, regNo, group ? "active-group" : "proposal-draft");
      toast("success", "Invitation sent", `${name} was notified. Membership is confirmed when the coordinator approves a group proposal.`);
      setRegNo("");
    } catch (error) {
      toast("error", "Could not invite", error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  if (!group) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">My group</h2>
        <Card className="p-8">
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No active group yet"
            body={
              proposal?.status === "pending"
                ? `Your proposal “${proposal.title}” is awaiting review — this page fills in automatically once a group is active.`
                : "Groups are either proposed by students or created by the coordinator. Start by proposing yours."
            }
            action={
              proposal?.status === "pending" ? (
                <Link href="/student/propose">
                  <Button variant="outline">Track my proposal</Button>
                </Link>
              ) : (
                <Link href="/student/propose">
                  <Button>
                    <Lightbulb className="h-4 w-4" /> Propose a group
                  </Button>
                </Link>
              )
            }
          />
        </Card>

        {/* Invites still work pre-group, for building a proposal team */}
        <Card>
          <CardHeader title="Invite teammates" subtitle="Found by registration number via the hash index" />
          <div className="space-y-4 px-5 py-5 sm:px-6">
            <Field label="Registration number" hint="e.g. FA22-BCS-044 — students already in a group cannot be invited.">
              <div className="flex gap-2">
                <Input value={regNo} onChange={(e) => setRegNo(e.target.value)} placeholder="FA22-BCS-000" onKeyDown={(e) => e.key === "Enter" && sendInvite()} />
                <Button onClick={sendInvite} loading={busy} disabled={!regNo.trim()}>
                  <UserPlus className="h-4 w-4" /> Invite
                </Button>
              </div>
            </Field>
            {invites.length > 0 ? (
              <ul className="divide-y divide-line/70 rounded-xl border border-line">
                {invites.map((invite) => (
                  <li key={invite.id} className="flex items-center gap-3 px-4 py-3">
                    <Avatar name={mockStore.displayName(invite.toStudentId)} size="xs" />
                    <span className="flex-1 text-sm font-medium text-ink">{mockStore.displayName(invite.toStudentId)}</span>
                    <Badge tone="sky">Invited</Badge>
                    <span className="text-[11px] text-stone-400">{relativeTime(invite.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </Card>
      </div>
    );
  }

  const advisor = group.advisorId ? mockStore.advisors.get(group.advisorId) : null;
  const originProposal = group.origin === "proposal" ? proposal : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">My group</h2>
          <p className="mt-1 text-sm text-ink-soft">One active group per student per session — this is yours.</p>
        </div>
        <div className="flex gap-2">
          <StatusBadge status={group.origin === "admin" ? "admin" : "proposal"} />
          <StatusBadge status={group.status} />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Group card */}
        <Card className="lg:col-span-2">
          <CardHeader
            title={
              <span>
                {group.name} <span className="font-mono text-sm font-medium text-brand-800">· {group.code}</span>
              </span>
            }
            subtitle={`Formed ${formatDate(group.createdAt)} · Spring 2026 session`}
          />
          <div className="px-5 py-5 sm:px-6">
            <h4 className="text-xs font-bold uppercase tracking-[0.1em] text-stone-400">Members ({group.memberIds.length})</h4>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {group.memberIds.map((id) => {
                const student = mockStore.students.get(id);
                const isMe = id === user!.id;
                return (
                  <div key={id} className={`flex items-center gap-3 rounded-xl border p-3.5 ${isMe ? "border-brand-300 bg-brand-50/50" : "border-line"}`}>
                    <Avatar name={mockStore.displayName(id)} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {mockStore.displayName(id)}
                        {isMe ? <span className="ml-2 rounded-full bg-brand-700 px-2 py-0.5 text-[10px] font-semibold text-white">you</span> : null}
                      </p>
                      <p className="font-mono text-[11px] text-stone-500">{student?.regNo}</p>
                      <p className="truncate text-[11px] text-ink-soft">{student?.program}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            {originProposal?.reviewNote ? (
              <p className="mt-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-[13px] leading-relaxed text-brand-900">
                <span className="font-semibold">Coordinator review note:</span> {originProposal.reviewNote}
              </p>
            ) : null}
          </div>
        </Card>

        {/* Advisor card */}
        <div className="space-y-6">
          <Card>
            <CardHeader title="Your advisor" />
            <div className="px-5 py-5 sm:px-6">
              {advisor ? (
                <>
                  <div className="flex items-center gap-3.5">
                    <Avatar name={advisor.name} size="lg" />
                    <div>
                      <p className="font-display text-lg font-semibold tracking-tight text-ink">{advisor.name}</p>
                      <p className="text-xs text-ink-soft">{advisor.designation}</p>
                    </div>
                  </div>
                  <dl className="mt-4 space-y-2.5 text-[13px]">
                    <div className="flex justify-between gap-2"><dt className="text-ink-soft">Department</dt><dd className="font-medium text-ink">{advisor.department}</dd></div>
                    <div className="flex justify-between gap-2"><dt className="text-ink-soft">Specialization</dt><dd className="text-right font-medium text-ink">{advisor.specialization}</dd></div>
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-ink-soft">Contact</dt>
                      <dd className="inline-flex items-center gap-1.5 font-medium text-brand-700"><Mail className="h-3.5 w-3.5" />{advisor.email}</dd>
                    </div>
                  </dl>
                </>
              ) : (
                <p className="text-sm text-ink-soft">Awaiting assignment by the coordinator.</p>
              )}
            </div>
          </Card>

          <Card>
            <CardHeader title="Invite a teammate" subtitle="Sent as a portal notification" />
            <div className="space-y-3 px-5 py-5 sm:px-6">
              <div className="flex gap-2">
                <Input value={regNo} onChange={(e) => setRegNo(e.target.value)} placeholder="FA22-BCS-000" onKeyDown={(e) => e.key === "Enter" && sendInvite()} />
                <Button onClick={sendInvite} loading={busy} disabled={!regNo.trim()}>
                  <Send className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-[11.5px] leading-relaxed text-stone-500">
                Invitations are saved and notify the student. Membership is confirmed when the coordinator approves a group proposal.
              </p>
              {invites.length > 0 ? (
                <ul className="space-y-2 border-t border-line pt-3">
                  {invites.slice(0, 3).map((invite) => (
                    <li key={invite.id} className="flex items-center gap-2.5 text-[13px]">
                      <Avatar name={mockStore.displayName(invite.toStudentId)} size="xs" />
                      <span className="flex-1 truncate font-medium text-ink">{mockStore.displayName(invite.toStudentId)}</span>
                      <Badge tone="sky">Invited</Badge>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
