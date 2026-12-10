import type {
  AcademicSession,
  Advisor,
  AssignmentRecord,
  AuditLog,
  Evaluation,
  Group,
  GroupProposal,
  Guideline,
  Milestone,
  NotificationItem,
  OfficialDeadline,
  Project,
  Student,
  Submission,
} from "@/types";
/**
 * Role-filtered API snapshot cached in memory so existing portal selectors
 * remain synchronous. Writes are sent to the API and refresh this snapshot.
 */

function indexById<T extends { id: string }>(rows: T[]): Map<string, T> {
  return new Map(rows.map((row) => [row.id, { ...row } as T]));
}

class MockStore {
  private listeners = new Set<() => void>();
  private counters = new Map<string, number>();
  version = 0;

  readonly students = new Map<string, Student>();
  readonly studentsByReg = new Map<string, string>();
  readonly advisors = new Map<string, Advisor>();
  readonly groups = new Map<string, Group>();
  readonly proposals = new Map<string, GroupProposal>();
  readonly projects = new Map<string, Project>();
  readonly submissions = new Map<string, Submission>();
  readonly milestones = new Map<string, Milestone>();
  readonly evaluations = new Map<string, Evaluation>();
  readonly assignments = new Map<string, AssignmentRecord>();
  readonly sessions = new Map<string, AcademicSession>();
  readonly deadlines = new Map<string, OfficialDeadline>();
  readonly guidelines = new Map<string, Guideline>();
  readonly notifications = new Map<string, NotificationItem>();
  readonly audit = new Map<string, AuditLog>();
  readonly invites = new Map<string, { id: string; fromStudentId: string; toStudentId: string; groupId: string | null; context: string; createdAt: string }>();

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getVersion = (): number => this.version;

  nextId(prefix: string): string {
    const n = (this.counters.get(prefix) ?? 0) + 1;
    this.counters.set(prefix, n);
    return `${prefix}-n${n}`;
  }

  commit(): void {
    this.version += 1;
    this.listeners.forEach((listener) => listener());
  }

  clear(): void {
    for (const map of this.dataMaps()) map.clear();
    this.studentsByReg.clear();
    this.commit();
  }

  hydrate(data: Record<string, unknown>): void {
    const replace = <T extends { id: string }>(key: string, map: Map<string, T>) => {
      const rows = Array.isArray(data[key]) ? (data[key] as T[]) : [];
      map.clear();
      for (const row of rows) map.set(row.id, row);
    };
    replace("students", this.students);
    this.studentsByReg.clear();
    for (const student of this.students.values()) this.studentsByReg.set(student.regNo.toUpperCase(), student.id);
    replace("advisors", this.advisors);
    replace("groups", this.groups);
    replace("proposals", this.proposals);
    replace("projects", this.projects);
    replace("submissions", this.submissions);
    replace("milestones", this.milestones);
    replace("evaluations", this.evaluations);
    replace("assignments", this.assignments);
    replace("sessions", this.sessions);
    replace("deadlines", this.deadlines);
    replace("guidelines", this.guidelines);
    replace("notifications", this.notifications);
    replace("audit", this.audit);
    replace("invites", this.invites);
    this.commit();
  }

  private dataMaps(): Map<string, unknown>[] {
    return [this.students, this.advisors, this.groups, this.proposals, this.projects, this.submissions,
      this.milestones, this.evaluations, this.assignments, this.sessions, this.deadlines,
      this.guidelines, this.notifications, this.audit, this.invites];
  }

  // ---- shared read helpers (least-privilege selectors) ----

  listAsArray<T>(map: Map<string, T>): T[] {
    return Array.from(map.values());
  }

  displayName(id: string): string {
    return (
      this.students.get(id)?.name ??
      this.advisors.get(id)?.name ??
      "Unknown user"
    );
  }

  notificationsFor(userId: string): NotificationItem[] {
    return this.listAsArray(this.notifications)
      .filter((n) => n.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  unreadCount(userId: string): number {
    let count = 0;
    for (const n of this.notifications.values()) if (n.userId === userId && !n.read) count += 1;
    return count;
  }

  activeSession(): AcademicSession | undefined {
    return this.listAsArray(this.sessions).find((s) => s.status === "active");
  }

  activeGroupOf(studentId: string): Group | undefined {
    const student = this.students.get(studentId);
    if (!student?.groupId) return undefined;
    const group = this.groups.get(student.groupId);
    return group?.status === "active" ? group : undefined;
  }

  projectForGroup(groupId: string): Project | undefined {
    return this.listAsArray(this.projects).find((p) => p.groupId === groupId);
  }

  advisorLoad(advisorId: string): number {
    let load = 0;
    for (const g of this.groups.values()) if (g.advisorId === advisorId && g.status === "active") load += 1;
    return load;
  }
}

export const mockStore = new MockStore();

export function hydratePortalData(data: unknown): void {
  if (!data || typeof data !== "object") throw new Error("The API returned an invalid portal snapshot.");
  mockStore.hydrate(data as Record<string, unknown>);
}
