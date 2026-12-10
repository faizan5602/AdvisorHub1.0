"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2, Users } from "lucide-react";
import { addAdvisor, listAdvisors, removeAdvisor, updateAdvisor } from "@/services/admin";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { filterRows, sortRows, useTable } from "@/hooks/use-table";
import type { Advisor } from "@/types";
import { Avatar, Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, ProgressBar, SearchInput, Select, SortableTh, StatusBadge, tdClass, thClass } from "@/components/ui";

type SortKey = "name" | "load" | "maxGroups";

interface FormState {
  id: string | null;
  name: string;
  email: string;
  designation: string;
  department: string;
  specialization: string;
  maxGroups: number;
  password: string;
}

const emptyForm: FormState = { id: null, name: "", email: "", designation: "Lecturer", department: "Computer Science", specialization: "", maxGroups: 3, password: "" };

export default function AdvisorsPage() {
  useStoreVersion();
  const { user } = useAuth();
  const { toast } = useToast();
  const table = useTable<SortKey>("name");
  const [form, setForm] = useState<FormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<Advisor | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const comparators: Record<SortKey, (a: Advisor, b: Advisor) => number> = {
    name: (a, b) => a.name.localeCompare(b.name),
    load: (a, b) => mockStore.advisorLoad(a.id) - mockStore.advisorLoad(b.id),
    maxGroups: (a, b) => a.maxGroups - b.maxGroups,
  };

  const rows = sortRows(
    filterRows(listAdvisors(), table.query, (a) => [a.name, a.email, a.specialization, a.department]),
    comparators[table.sortKey],
    table.direction,
  );

  const openAdd = () => {
    setFormError(null);
    setForm({ ...emptyForm });
  };
  const openEdit = (advisor: Advisor) => {
    setFormError(null);
    setForm({ id: advisor.id, name: advisor.name, email: advisor.email, designation: advisor.designation, department: advisor.department, specialization: advisor.specialization, maxGroups: advisor.maxGroups, password: "" });
  };

  const save = async () => {
    if (!form) return;
    setSaving(true);
    setFormError(null);
    try {
      if (form.id) {
        await updateAdvisor(user!.name, form.id, { name: form.name, email: form.email, designation: form.designation, department: form.department, specialization: form.specialization, maxGroups: Number(form.maxGroups) });
        toast("success", "Advisor updated", `${form.name}'s profile was saved.`);
      } else {
        const created = await addAdvisor(user!.name, { name: form.name, email: form.email, designation: form.designation, department: form.department, specialization: form.specialization, maxGroups: Number(form.maxGroups), password: form.password });
        toast("success", "Advisor added", `${created.name} can now be assigned groups.`);
      }
      setForm(null);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not save the advisor.");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await removeAdvisor(user!.name, deleting.id);
      toast("success", "Advisor removed", `${deleting.name} was removed from the directory.`);
      setDeleting(null);
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Could not remove the advisor.");
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Advisors</h2>
          <p className="mt-1 text-sm text-ink-soft">Capacity-aware supervision: an advisor can only accept groups up to their maximum load.</p>
        </div>
        <Button onClick={openAdd}>
          <Plus className="h-4 w-4" /> Add advisor
        </Button>
      </div>

      <Card>
        <div className="border-b border-line p-4 sm:px-5">
          <SearchInput value={table.query} onChange={table.setQuery} placeholder="Search name, specialization, department…" className="sm:w-96" />
        </div>
        <div className="scroll-slim overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-line bg-cream/70">
              <tr>
                <SortableTh label="Advisor" active={table.sortKey === "name"} direction={table.direction} onClick={() => table.toggleSort("name")} />
                <th className={thClass}>Department</th>
                <th className={thClass}>Specialization</th>
                <SortableTh label="Current load" active={table.sortKey === "load"} direction={table.direction} onClick={() => table.toggleSort("load")} />
                <SortableTh label="Max" active={table.sortKey === "maxGroups"} direction={table.direction} onClick={() => table.toggleSort("maxGroups")} />
                <th className={thClass}>Status</th>
                <th className={`${thClass} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {rows.map((advisorGoverned) => {
                const load = mockStore.advisorLoad(advisorGoverned.id);
                const pct = Math.min(100, (load / advisorGoverned.maxGroups) * 100);
                return (
                  <tr key={advisorGoverned.id} className="transition hover:bg-cream/60">
                    <td className={tdClass}>
                      <span className="flex items-center gap-3">
                        <Avatar name={advisorGoverned.name} size="sm" />
                        <span>
                          <span className="block font-medium">{advisorGoverned.name}</span>
                          <span className="block text-xs text-ink-soft">{advisorGoverned.designation} · {advisorGoverned.email}</span>
                        </span>
                      </span>
                    </td>
                    <td className={`${tdClass} text-ink-soft`}>{advisorGoverned.department}</td>
                    <td className={`${tdClass} text-ink-soft`}>{advisorGoverned.specialization}</td>
                    <td className={tdClass}>
                      <div className="flex w-40 items-center gap-2.5">
                        <ProgressBar value={pct} className="w-24" tone={load >= advisorGoverned.maxGroups ? "bg-red-500" : load / advisorGoverned.maxGroups >= 0.66 ? "bg-amber-500" : "bg-brand-600"} />
                        <span className="text-xs font-medium text-ink-soft">{load}/{advisorGoverned.maxGroups}</span>
                      </div>
                    </td>
                    <td className={tdClass}>{advisorGoverned.maxGroups}</td>
                    <td className={tdClass}><StatusBadge status={advisorGoverned.status} /></td>
                    <td className={`${tdClass} text-right`}>
                      <div className="inline-flex gap-1">
                        <button type="button" onClick={() => openEdit(advisorGoverned)} aria-label={`Edit ${advisorGoverned.name}`} className="rounded-lg p-2 text-ink-soft transition hover:bg-brand-50 hover:text-brand-700">
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => { setDeleteError(null); setDeleting(advisorGoverned); }} aria-label={`Remove ${advisorGoverned.name}`} className="rounded-lg p-2 text-ink-soft transition hover:bg-red-50 hover:text-red-600">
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
              <EmptyState icon={<Users className="h-5 w-5" />} title="No advisors match" body="Try a different search." />
            </div>
          ) : null}
        </div>
      </Card>

      <Modal open={form !== null} onClose={() => setForm(null)} title={form?.id ? "Edit advisor" : "Add advisor"}>
        {form ? (
          <div className="space-y-4">
            <Field label="Full name" required>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Dr. …" />
            </Field>
            <Field label="Email" required>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="advisor@university.edu" />
            </Field>
            {!form.id ? (
              <Field label="Initial password" required hint="Use at least 12 characters and share it with the advisor securely.">
                <Input type="password" minLength={12} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </Field>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Designation" required>
                <Select value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })}>
                  {["Professor", "Associate Professor", "Assistant Professor", "Lecturer"].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Max groups" required hint="Capacity limit for active groups">
                <Input type="number" min={1} max={10} value={form.maxGroups} onChange={(e) => setForm({ ...form, maxGroups: Number(e.target.value) })} />
              </Field>
            </div>
            <Field label="Department" required>
              <Input value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
            </Field>
            <Field label="Specialization" required>
              <Input value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value })} placeholder="e.g. Computer Vision" />
            </Field>
            {formError ? (
              <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">
                {formError}
              </p>
            ) : null}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setForm(null)}>Cancel</Button>
              <Button onClick={save} loading={saving}>{form.id ? "Save changes" : "Add advisor"}</Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        title="Remove advisor"
        confirmLabel="Remove advisor"
        danger
        loading={deleteBusy}
        message={
          <span>
            Remove <strong className="text-ink">{deleting?.name}</strong> from the directory? Assignment history is preserved but they can no longer supervise groups.
            {deleteError ? <span className="mt-2 block rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[13px] font-medium text-red-700">{deleteError}</span> : null}
          </span>
        }
      />
    </div>
  );
}
