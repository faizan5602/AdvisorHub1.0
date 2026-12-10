"use client";

import { useState } from "react";
import { GraduationCap, Pencil, Plus, Trash2 } from "lucide-react";
import { addStudent, listStudents, removeStudent, updateStudent } from "@/services/admin";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { filterRows, sortRows, useTable } from "@/hooks/use-table";
import type { Student } from "@/types";
import { Avatar, Badge, Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, SearchInput, Select, SortableTh, StatusBadge, tdClass, thClass } from "@/components/ui";

type SortKey = "regNo" | "name" | "semester";

interface FormState {
  id: string | null;
  regNo: string;
  name: string;
  email: string;
  program: string;
  semester: number;
  password: string;
}

const emptyForm: FormState = { id: null, regNo: "", name: "", email: "", program: "BS Computer Science", semester: 8, password: "" };

export default function StudentsPage() {
  useStoreVersion();
  const { user } = useAuth();
  const { toast } = useToast();
  const table = useTable<SortKey>("regNo");
  const [programFilter, setProgramFilter] = useState("all");
  const [form, setForm] = useState<FormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Student | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const programs = Array.from(new Set(listStudents().map((s) => s.program))).sort();

  const comparators: Record<SortKey, (a: Student, b: Student) => number> = {
    regNo: (a, b) => a.regNo.localeCompare(b.regNo),
    name: (a, b) => a.name.localeCompare(b.name),
    semester: (a, b) => a.semester - b.semester,
  };

  let rows = sortRows(
    filterRows(listStudents(), table.query, (s) => [s.name, s.regNo, s.email, s.program]),
    comparators[table.sortKey],
    table.direction,
  );
  if (programFilter !== "all") rows = rows.filter((s) => s.program === programFilter);

  const groupOf = (student: Student) => (student.groupId ? mockStore.groups.get(student.groupId) : undefined);

  const openAdd = () => {
    setFormError(null);
    setForm({ ...emptyForm });
  };
  const openEdit = (student: Student) => {
    setFormError(null);
    setForm({ id: student.id, regNo: student.regNo, name: student.name, email: student.email, program: student.program, semester: student.semester, password: "" });
  };

  const save = async () => {
    if (!form) return;
    setSaving(true);
    setFormError(null);
    try {
      if (form.id) {
        await updateStudent(user!.name, form.id, { regNo: form.regNo, name: form.name, email: form.email, program: form.program, semester: Number(form.semester) });
        toast("success", "Student updated", `${form.name}'s profile was saved.`);
      } else {
        const created = await addStudent(user!.name, { regNo: form.regNo, name: form.name, email: form.email, program: form.program, semester: Number(form.semester), password: form.password });
        toast("success", "Student added", `${created.name} (${created.regNo}) joined the directory.`);
      }
      setForm(null);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not save the student.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await removeStudent(user!.name, deleting.id);
      toast("success", "Student removed", `${deleting.name} was removed from the directory.`);
      setDeleting(null);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Could not remove the student.");
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Students</h2>
          <p className="mt-1 text-sm text-ink-soft">{rows.length} of {mockStore.students.size} shown · registration-number lookups run on a hash index (O(1)).</p>
        </div>
        <Button onClick={openAdd}>
          <Plus className="h-4 w-4" /> Add student
        </Button>
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:px-5">
          <SearchInput value={table.query} onChange={table.setQuery} placeholder="Search name, reg no, email…" className="sm:w-80" />
          <Select value={programFilter} onChange={(e) => setProgramFilter(e.target.value)} className="sm:w-60">
            <option value="all">All programs</option>
            {programs.map((program) => (
              <option key={program} value={program}>{program}</option>
            ))}
          </Select>
        </div>

        <div className="scroll-slim overflow-x-auto">
          <table className="w-full min-w-[780px]">
            <thead className="border-b border-line bg-cream/70">
              <tr>
                <SortableTh label="Reg. number" active={table.sortKey === "regNo"} direction={table.direction} onClick={() => table.toggleSort("regNo")} />
                <SortableTh label="Student" active={table.sortKey === "name"} direction={table.direction} onClick={() => table.toggleSort("name")} />
                <th className={thClass}>Program</th>
                <SortableTh label="Sem." active={table.sortKey === "semester"} direction={table.direction} onClick={() => table.toggleSort("semester")} />
                <th className={thClass}>Group</th>
                <th className={thClass}>Status</th>
                <th className={`${thClass} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {rows.map((student) => {
                const group = groupOf(student);
                return (
                  <tr key={student.id} className="transition hover:bg-cream/60">
                    <td className={`${tdClass} font-mono text-[13px] font-medium text-brand-800`}>{student.regNo}</td>
                    <td className={tdClass}>
                      <span className="flex items-center gap-3">
                        <Avatar name={student.name} size="sm" />
                        <span>
                          <span className="block font-medium">{student.name}</span>
                          <span className="block text-xs text-ink-soft">{student.email}</span>
                        </span>
                      </span>
                    </td>
                    <td className={`${tdClass} text-ink-soft`}>{student.program}</td>
                    <td className={tdClass}>{student.semester}</td>
                    <td className={tdClass}>{group ? <Badge tone="violet">{group.code}</Badge> : <span className="text-xs text-stone-400">No group</span>}</td>
                    <td className={tdClass}><StatusBadge status={student.status} /></td>
                    <td className={`${tdClass} text-right`}>
                      <div className="inline-flex gap-1">
                        <button type="button" onClick={() => openEdit(student)} aria-label={`Edit ${student.name}`} className="rounded-lg p-2 text-ink-soft transition hover:bg-brand-50 hover:text-brand-700">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => { setDeleteError(null); setDeleting(student); }} aria-label={`Remove ${student.name}`} className="rounded-lg p-2 text-ink-soft transition hover:bg-red-50 hover:text-red-600">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<GraduationCap className="h-5 w-5" />} title="No students match" body="Try a different search or program filter." />
            </div>
          ) : null}
        </div>
      </Card>

      {/* Add / edit modal */}
      <Modal open={form !== null} onClose={() => setForm(null)} title={form?.id ? "Edit student" : "Add student"}>
        {form ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Registration number" required hint="Format: FA22-BCS-014">
                <Input value={form.regNo} onChange={(e) => setForm({ ...form, regNo: e.target.value })} placeholder="FA22-BCS-000" />
              </Field>
              <Field label="Semester" required>
                <Input type="number" min={1} max={12} value={form.semester} onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })} />
              </Field>
            </div>
            <Field label="Full name" required>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Student name" />
            </Field>
            <Field label="Email" required>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="student@university.edu" />
            </Field>
            {!form.id ? (
              <Field label="Initial password" required hint="Use at least 12 characters and share it with the student securely.">
                <Input type="password" minLength={12} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </Field>
            ) : null}
            <Field label="Program" required>
              <Select value={form.program} onChange={(e) => setForm({ ...form, program: e.target.value })}>
                {programs.map((program) => (
                  <option key={program} value={program}>{program}</option>
                ))}
                {!programs.includes("BS Data Science") ? <option value="BS Data Science">BS Data Science</option> : null}
              </Select>
            </Field>
            {formError ? (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
                {formError}
              </p>
            ) : null}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setForm(null)}>Cancel</Button>
              <Button onClick={save} loading={saving}>{form.id ? "Save changes" : "Add student"}</Button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Delete confirmation */}
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title="Remove student"
        confirmLabel="Remove student"
        danger
        loading={deleteBusy}
        message={
          <span>
            Remove <strong className="text-ink">{deleting?.name}</strong> ({deleting?.regNo}) from the directory?
            {deleteError ? <span className="mt-2 block rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] font-medium text-red-700">{deleteError}</span> : null}
          </span>
        }
      />
    </div>
  );
}
