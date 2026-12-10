"use client";

import { useState } from "react";
import { FolderKanban, Plus, Save, Trash2 } from "lucide-react";
import { updateProject } from "@/services/student";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { formatDateTime } from "@/lib/utils";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Select, StatusBadge, Textarea } from "@/components/ui";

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
  "To be decided",
];

export default function ProjectPage() {
  useStoreVersion();
  const { user } = useAuth();
  const { toast } = useToast();

  const group = mockStore.activeGroupOf(user!.id);
  const project = group ? mockStore.projectForGroup(group.id) : undefined;

  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [domain, setDomain] = useState(DOMAINS[0]);
  const [description, setDescription] = useState("");
  const [objectives, setObjectives] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  if (!group || !project) {
    return (
      <div className="mx-auto max-w-4xl">
        <Card className="p-8">
          <EmptyState
            icon={<FolderKanban className="h-5 w-5" />}
            title="No project yet"
            body="Once your group is active, its project details live here — editable by any member."
          />
        </Card>
      </div>
    );
  }

  const startEdit = () => {
    setTitle(project.title);
    setDomain(DOMAINS.includes(project.domain) ? project.domain : DOMAINS[0]);
    setDescription(project.description);
    setObjectives(project.objectives.length ? [...project.objectives] : [""]);
    setEditing(true);
  };

  const save = async () => {
    setBusy(true);
    try {
      await updateProject(user!.id, user!.name, { title, domain, description, objectives });
      toast("success", "Project updated", "Your advisor was notified of the changes.");
      setEditing(false);
    } catch (error) {
      toast("error", "Could not save", error instanceof Error ? error.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const setObjective = (index: number, value: string) => {
    const next = [...objectives];
    next[index] = value;
    setObjectives(next);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Project details</h2>
          <p className="mt-1 text-sm text-ink-soft">{group.code} · {group.name} · last updated {formatDateTime(project.updatedAt)}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={project.stage} />
          {!editing ? <Button variant="outline" size="sm" onClick={startEdit}>Edit details</Button> : null}
        </div>
      </div>

      {!editing ? (
        <Card>
          <CardHeader title={project.title} subtitle={<Badge tone="violet">{project.domain}</Badge>} />
          <div className="space-y-6 px-5 py-6 sm:px-7">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-[0.1em] text-stone-400">Description</h4>
              <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-ink-soft">{project.description || "No description yet — add one so your advisor always sees the current framing."}</p>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase tracking-[0.1em] text-stone-400">Objectives ({project.objectives.length})</h4>
              {project.objectives.length === 0 ? (
                <p className="mt-2 text-sm text-ink-soft">No objectives recorded yet.</p>
              ) : (
                <ol className="mt-3 space-y-2.5">
                  {project.objectives.map((objective, index) => (
                    <li key={index} className="flex items-start gap-3 rounded-xl border border-line bg-cream/50 px-4 py-3">
                      <span className="font-display text-sm font-semibold italic text-brand-700">{String(index + 1).padStart(2, "0")}</span>
                      <span className="text-sm leading-relaxed text-ink">{objective}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </Card>
      ) : (
        <Card>
          <CardHeader title="Edit project" subtitle="Changes notify your advisor and appear in the audit trail" />
          <div className="space-y-5 px-5 py-5 sm:px-6">
            <Field label="Title" required>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </Field>
            <Field label="Domain" required>
              <Select value={domain} onChange={(e) => setDomain(e.target.value)}>
                {DOMAINS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </Select>
            </Field>
            <Field label="Description">
              <Textarea rows={5} value={description} onChange={(e) => setDescription(e.target.value)} />
            </Field>
            <Field label={`Objectives (${objectives.length})`}>
              <div className="space-y-2">
                {objectives.map((objective, index) => (
                  <div key={index} className="flex gap-2">
                    <span className="grid h-10 w-8 shrink-0 place-items-center font-display text-sm font-semibold italic text-brand-700">{index + 1}.</span>
                    <Input value={objective} onChange={(e) => setObjective(index, e.target.value)} />
                    {objectives.length > 1 ? (
                      <button type="button" onClick={() => setObjectives(objectives.filter((_, i) => i !== index))} aria-label="Remove objective" className="rounded-lg p-2 text-stone-400 hover:bg-red-50 hover:text-red-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                ))}
                {objectives.length < 8 ? (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setObjectives([...objectives, ""])}>
                    <Plus className="h-3.5 w-3.5" /> Add objective
                  </Button>
                ) : null}
              </div>
            </Field>
            <div className="flex justify-end gap-2 border-t border-line pt-4">
              <Button variant="outline" onClick={() => setEditing(false)}>Cancel</Button>
              <Button onClick={save} loading={busy} disabled={!title.trim()}>
                <Save className="h-4 w-4" /> Save changes
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
