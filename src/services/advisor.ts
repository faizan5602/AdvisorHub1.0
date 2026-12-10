import type { Evaluation, Group, Milestone, ReviewAction, Submission } from "@/types";
import { evaluationRubric } from "@/data/academics";
import { apiRequest, refreshPortalSnapshot } from "@/services/api";
import { mockStore as db } from "./store";

function assignedGroups(advisorId: string): Group[] {
  return db.listAsArray(db.groups)
    .filter((group) => group.advisorId === advisorId && group.status === "active")
    .sort((a, b) => a.code.localeCompare(b.code));
}

function assertAssigned(advisorId: string, groupId: string): Group {
  const group = db.groups.get(groupId);
  if (!group) throw new Error("Group not found.");
  if (group.advisorId !== advisorId) throw new Error("This group is not assigned to you.");
  return group;
}

export const listAssignedGroups = assignedGroups;

export function assignedGroupIds(advisorId: string): Set<string> {
  return new Set(assignedGroups(advisorId).map((group) => group.id));
}

export function listSubmissionsForAdvisor(advisorId: string): Submission[] {
  const ids = assignedGroupIds(advisorId);
  return db.listAsArray(db.submissions)
    .filter((submission) => ids.has(submission.groupId))
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function listMilestonesForAdvisor(advisorId: string): Milestone[] {
  const ids = assignedGroupIds(advisorId);
  return db.listAsArray(db.milestones)
    .filter((milestone) => ids.has(milestone.groupId))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
}

export function evaluationsByAdvisor(advisorId: string): Evaluation[] {
  return db.listAsArray(db.evaluations)
    .filter((evaluation) => evaluation.advisorId === advisorId)
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

export function evaluationForGroup(groupId: string): Evaluation | undefined {
  return db.listAsArray(db.evaluations).find((evaluation) => evaluation.groupId === groupId);
}

export async function reviewSubmission(
  advisorId: string,
  _advisorName: string,
  submissionId: string,
  action: ReviewAction,
  comment: string,
): Promise<void> {
  const submission = db.submissions.get(submissionId);
  if (!submission) throw new Error("Submission not found.");
  assertAssigned(advisorId, submission.groupId);
  if (!comment.trim()) throw new Error("Written comments are required for every review decision.");
  await apiRequest<void>(`/api/submissions/${submissionId}/reviews`, {
    method: "POST",
    body: JSON.stringify({ decision: action, comment }),
  });
  await refreshPortalSnapshot();
}

export async function addMilestone(
  advisorId: string,
  _advisorName: string,
  input: { groupId: string; title: string; description: string; dueDate: string },
): Promise<void> {
  const group = assertAssigned(advisorId, input.groupId);
  const project = db.projectForGroup(group.id);
  if (!project) throw new Error("No project exists for this group yet.");
  await apiRequest(`/api/projects/${project.id}/milestones`, {
    method: "POST",
    body: JSON.stringify({ ...input, dueDate: new Date(input.dueDate).toISOString() }),
  });
  await refreshPortalSnapshot();
}

export async function setMilestoneCompleted(
  advisorId: string,
  _advisorName: string,
  milestoneId: string,
  completed: boolean,
): Promise<void> {
  const milestone = db.milestones.get(milestoneId);
  if (!milestone) throw new Error("Milestone not found.");
  assertAssigned(advisorId, milestone.groupId);
  await apiRequest<void>(`/api/milestones/${milestoneId}`, {
    method: "PATCH",
    body: JSON.stringify({ completed }),
  });
  await refreshPortalSnapshot();
}

export async function saveEvaluation(
  advisorId: string,
  _advisorName: string,
  input: { groupId: string; scores: Record<string, number>; remarks: string },
): Promise<Evaluation> {
  const group = assertAssigned(advisorId, input.groupId);
  const project = db.projectForGroup(group.id);
  if (!project) throw new Error("No project exists for this group yet.");
  for (const criterion of evaluationRubric) {
    const score = input.scores[criterion.id];
    if (!Number.isInteger(score) || score < 0 || score > criterion.maxMarks)
      throw new Error(`Score for “${criterion.name}” must be between 0 and ${criterion.maxMarks}.`);
  }
  if (!input.remarks.trim()) throw new Error("Overall remarks are required.");
  const saved = await apiRequest<{ id: string }>(`/api/projects/${project.id}/evaluations`, {
    method: "POST",
    body: JSON.stringify(input),
  });
  await apiRequest<void>(`/api/evaluations/${saved.id}/submit`, { method: "POST" });
  await refreshPortalSnapshot();
  const evaluation = db.evaluations.get(saved.id);
  if (!evaluation) throw new Error("The API saved the evaluation but did not return it in the refreshed portal data.");
  return evaluation;
}
