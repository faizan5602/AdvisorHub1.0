import type { Evaluation, Group, GroupProposal, Milestone, Submission } from "@/types";
import { apiRequest, refreshPortalSnapshot } from "@/services/api";
import { mockStore as db } from "./store";

export const MAX_UPLOAD_KB = Number(process.env.NEXT_PUBLIC_UPLOAD_MAX_BYTES ?? 10 * 1024 * 1024) / 1024;
export const MIN_GROUP_SIZE = Number(process.env.NEXT_PUBLIC_GROUP_MIN_SIZE ?? 2);
export const MAX_GROUP_SIZE = Number(process.env.NEXT_PUBLIC_GROUP_MAX_SIZE ?? 4);

function myGroupOrThrow(studentId: string): Group {
  const group = db.activeGroupOf(studentId);
  if (!group || !group.memberIds.includes(studentId)) {
    throw new Error("You are not a member of an active group yet.");
  }
  return group;
}

export function myProposal(studentId: string): GroupProposal | undefined {
  return db.listAsArray(db.proposals)
    .filter((proposal) => proposal.proposedById === studentId)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
}

export function submissionsForGroup(groupId: string): Submission[] {
  return db.listAsArray(db.submissions)
    .filter((submission) => submission.groupId === groupId)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function milestonesForGroup(groupId: string): Milestone[] {
  return db.listAsArray(db.milestones)
    .filter((milestone) => milestone.groupId === groupId)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export async function lookupStudentByReg(regNo: string): Promise<{ id: string; name: string; regNo: string }> {
  const query = new URLSearchParams({ regNo });
  return apiRequest(`/api/students/lookup?${query.toString()}`);
}

export async function proposeGroup(
  _studentId: string,
  _studentName: string,
  input: { title: string; domain: string; summary: string; objectives: string[]; memberRegNos: string[] },
): Promise<GroupProposal> {
  const proposal = await apiRequest<GroupProposal>("/api/groups/proposals", {
    method: "POST",
    body: JSON.stringify(input),
  });
  await refreshPortalSnapshot();
  return proposal;
}

export async function updateProject(
  studentId: string,
  _studentName: string,
  patch: { title?: string; domain?: string; description?: string; objectives?: string[] },
): Promise<void> {
  const group = myGroupOrThrow(studentId);
  const project = db.projectForGroup(group.id);
  if (!project) throw new Error("No project exists for this group yet.");
  await apiRequest<void>(`/api/projects/${project.id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
  await refreshPortalSnapshot();
}

export async function submitDocument(
  _studentId: string,
  _studentName: string,
  input: { type: Submission["type"]; file: File; note: string },
): Promise<Submission> {
  const group = myGroupOrThrow(_studentId);
  const project = db.projectForGroup(group.id);
  if (!project) throw new Error("No project exists for this group yet.");
  const extension = input.file.name.split(".").pop()?.toLowerCase();
  if (extension !== "pdf" && extension !== "docx") throw new Error("Only PDF or DOCX files are accepted.");
  if (input.file.size <= 0) throw new Error("The selected file appears to be empty.");
  if (input.file.size > MAX_UPLOAD_KB * 1024) throw new Error("Files are limited to 10 MB.");

  const form = new FormData();
  form.set("file", input.file);
  form.set("type", input.type);
  form.set("note", input.note);
  const submission = await apiRequest<Submission>(`/api/projects/${project.id}/submissions`, {
    method: "POST",
    body: form,
  });
  await refreshPortalSnapshot();
  return submission;
}

export async function inviteByRegNo(
  _studentId: string,
  _studentName: string,
  regNo: string,
  context: "active-group" | "proposal-draft",
): Promise<string> {
  const response = await apiRequest<{ name: string }>("/api/groups/invitations", {
    method: "POST",
    body: JSON.stringify({ regNo, context }),
  });
  await refreshPortalSnapshot();
  return response.name;
}

export function invitesSentBy(studentId: string) {
  return db.listAsArray(db.invites)
    .filter((invite) => invite.fromStudentId === studentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function publishedResultFor(studentId: string): Evaluation | null {
  const group = db.activeGroupOf(studentId);
  if (!group) return null;
  return db.listAsArray(db.evaluations).find((evaluation) => evaluation.groupId === group.id && evaluation.status === "published") ?? null;
}

export function evaluationExistsForGroup(groupId: string): boolean {
  return db.listAsArray(db.evaluations).some((evaluation) => evaluation.groupId === groupId);
}
