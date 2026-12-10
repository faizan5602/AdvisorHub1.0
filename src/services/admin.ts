import type {
  Advisor,
  AssignmentRecord,
  AuditLog,
  DeliverableType,
  Group,
  GroupProposal,
  Guideline,
  OfficialDeadline,
  Role,
  Student,
} from "@/types";
import { apiRequest, refreshPortalSnapshot } from "@/services/api";
import { mockStore as db } from "./store";

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

export function findStudentByReg(regNo: string): Student | undefined {
  const id = db.studentsByReg.get(regNo.trim().toUpperCase());
  return id ? db.students.get(id) : undefined;
}

export function listStudents(): Student[] {
  return db.listAsArray(db.students).sort((a, b) => a.regNo.localeCompare(b.regNo));
}

export function listAdvisors(): Advisor[] {
  return db.listAsArray(db.advisors).sort(byName);
}

export function listGroups(): Group[] {
  return db.listAsArray(db.groups).sort((a, b) => a.code.localeCompare(b.code));
}

export function listProposals(): GroupProposal[] {
  return db.listAsArray(db.proposals).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function listAssignments(): AssignmentRecord[] {
  return db.listAsArray(db.assignments).sort((a, b) => b.assignedAt.localeCompare(a.assignedAt));
}

export function assignmentForGroup(groupId: string): AssignmentRecord | undefined {
  return db.listAsArray(db.assignments).find((assignment) => assignment.groupId === groupId && !assignment.endedAt);
}

async function updateSnapshot<T>(path: string, init?: RequestInit): Promise<T> {
  const result = await apiRequest<T>(path, init);
  await refreshPortalSnapshot();
  return result;
}

export async function addStudent(
  _actor: string,
  input: { regNo: string; name: string; email: string; program: string; semester: number; password: string },
): Promise<Student> {
  return updateSnapshot<Student>("/api/admin/students", {
    method: "POST",
    body: JSON.stringify({ ...input, department: "" }),
  });
}

export async function updateStudent(
  _actor: string,
  id: string,
  patch: Partial<Pick<Student, "regNo" | "name" | "email" | "program" | "semester" | "status">>,
): Promise<void> {
  const { status, ...fields } = patch;
  await updateSnapshot<void>(`/api/admin/students/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ ...fields, ...(status ? { isActive: status === "active" } : {}) }),
  });
}

export async function removeStudent(_actor: string, id: string): Promise<void> {
  await updateSnapshot<void>(`/api/admin/students/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ isActive: false }),
  });
}

export async function addAdvisor(
  _actor: string,
  input: { name: string; email: string; designation: string; department: string; specialization: string; maxGroups: number; password: string },
): Promise<Advisor> {
  return updateSnapshot<Advisor>("/api/admin/advisors", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateAdvisor(
  _actor: string,
  id: string,
  patch: Partial<Pick<Advisor, "name" | "email" | "designation" | "department" | "specialization" | "maxGroups" | "status">>,
): Promise<void> {
  const { status, ...fields } = patch;
  await updateSnapshot<void>(`/api/admin/advisors/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ ...fields, ...(status ? { isActive: status === "active" } : {}) }),
  });
}

export async function removeAdvisor(_actor: string, id: string): Promise<void> {
  await updateSnapshot<void>(`/api/admin/advisors/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ isActive: false }),
  });
}

export async function createGroup(
  _actorId: string,
  _actorName: string,
  input: { name: string; memberIds: string[]; advisorId: string | null },
): Promise<Group> {
  return updateSnapshot<Group>("/api/admin/groups", {
    method: "POST",
    body: JSON.stringify({ ...input, memberIds: input.memberIds }),
  });
}

export async function deleteGroup(_actor: string, groupId: string): Promise<void> {
  await updateSnapshot<void>(`/api/admin/groups/${groupId}`, { method: "DELETE" });
}

export async function reviewProposal(
  _actorId: string,
  _actorName: string,
  proposalId: string,
  decision: "approved" | "rejected",
  note: string,
  advisorId?: string,
): Promise<void> {
  const route = decision === "approved" ? "approve" : "reject";
  await updateSnapshot<void>(`/api/admin/groups/${proposalId}/${route}`, {
    method: "POST",
    body: JSON.stringify({ note, advisorId: advisorId ?? null }),
  });
}

export async function assignAdvisor(
  _actorId: string,
  _actorName: string,
  groupId: string,
  advisorId: string,
  reason: string,
): Promise<void> {
  await updateSnapshot<void>(`/api/admin/groups/${groupId}/advisor`, {
    method: "PUT",
    body: JSON.stringify({ advisorId, reason }),
  });
}

export async function addDeadline(_actor: string, input: Omit<OfficialDeadline, "id">): Promise<void> {
  await updateSnapshot<void>("/api/admin/deadlines", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function removeDeadline(_actor: string, id: string): Promise<void> {
  await updateSnapshot<void>(`/api/admin/deadlines/${id}`, { method: "DELETE" });
}

export async function addSession(
  _actor: string,
  input: { name: string; startDate: string; endDate: string },
): Promise<void> {
  await updateSnapshot<void>("/api/admin/sessions", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function publishGuideline(
  _actor: string,
  input: { title: string; category: string; content: string },
): Promise<void> {
  await updateSnapshot<void>("/api/admin/guidelines", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateGuideline(_actor: string, id: string, content: string): Promise<void> {
  await updateSnapshot<void>(`/api/admin/guidelines/${id}`, {
    method: "PUT",
    body: JSON.stringify({ content }),
  });
}

export async function postAnnouncement(
  _actor: string,
  input: { audience: "all" | "students" | "advisors"; title: string; body: string },
): Promise<number> {
  const result = await apiRequest<{ recipientCount: number }>("/api/admin/announcements", {
    method: "POST",
    body: JSON.stringify(input),
  });
  await refreshPortalSnapshot();
  return result.recipientCount;
}

export async function publishEvaluation(_actor: string, evaluationId: string): Promise<void> {
  await updateSnapshot<void>(`/api/admin/results/${evaluationId}/publish`, { method: "POST" });
}

export function dashboardStats(): {
  activeStudents: number;
  advisors: number;
  activeGroups: number;
  pendingProposals: number;
  pendingReviews: number;
  awaitingPublication: number;
} {
  return {
    activeStudents: [...db.students.values()].filter((student) => student.status === "active").length,
    advisors: db.advisors.size,
    activeGroups: [...db.groups.values()].filter((group) => group.status === "active").length,
    pendingProposals: [...db.proposals.values()].filter((proposal) => proposal.status === "pending").length,
    pendingReviews: [...db.submissions.values()].filter((submission) => submission.status === "pending-review").length,
    awaitingPublication: [...db.evaluations.values()].filter((evaluation) => evaluation.status === "submitted").length,
  };
}

export function recentAudit(limit = 10): AuditLog[] {
  return db.listAsArray(db.audit).sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit);
}

export type { DeliverableType, OfficialDeadline, Role };
