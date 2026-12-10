"use client";

import { useState } from "react";
import { FolderKanban } from "lucide-react";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { filterRows } from "@/hooks/use-table";
import { formatDate } from "@/lib/utils";
import { Avatar, AvatarStack, Badge, Card, EmptyState, ProgressBar, SearchInput, StatusBadge, Tabs } from "@/components/ui";
import type { ProjectStage } from "@/types";

const stageProgress: Record<ProjectStage, number> = { proposal: 25, mid: 55, final: 85, completed: 100 };

export default function ProjectsPage() {
  useStoreVersion();
  const [stage, setStage] = useState("all");
  const [query, setQuery] = useState("");

  const projects = filterRows(
    mockStore.listAsArray(mockStore.projects).sort((a, b) => a.title.localeCompare(b.title)),
    query,
    (p) => [p.title, p.domain, mockStore.groups.get(p.groupId)?.name ?? ""],
  );
  const visible = stage === "all" ? projects : projects.filter((p) => p.stage === stage);

  const submissionsFor = (groupId: string) => mockStore.listAsArray(mockStore.submissions).filter((s) => s.groupId === groupId);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Project oversight</h2>
        <p className="mt-1 text-sm text-ink-soft">Every registered project with its stage and submission tracking.</p>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          active={stage}
          onChange={setStage}
          tabs={[
            { id: "all", label: "All" },
            { id: "proposal", label: "Proposal" },
            { id: "mid", label: "In progress" },
            { id: "final", label: "Final stage" },
            { id: "completed", label: "Completed" },
          ]}
        />
        <SearchInput value={query} onChange={setQuery} placeholder="Search title, domain, group…" className="sm:w-72" />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {visible.map((project) => {
          const group = mockStore.groups.get(project.groupId);
          const advisor = group?.advisorId ? mockStore.advisors.get(group.advisorId) : null;
          const subs = submissionsFor(project.groupId);
          const latestByType = (["proposal", "progress", "final"] as const).map((type) => {
            const ofType = subs.filter((s) => s.type === type).sort((a, b) => b.version - a.version);
            return { type, latest: ofType[0] ?? null, count: ofType.length };
          });
          return (
            <Card key={project.id} hover className="flex flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <Badge tone="stone">{project.domain}</Badge>
                <StatusBadge status={project.stage} />
              </div>
              <h3 className="mt-3 font-display text-[17px] font-semibold leading-snug tracking-tight text-ink">{project.title}</h3>
              <p className="mt-1.5 line-clamp-2 text-[13px] leading-relaxed text-ink-soft">{project.description}</p>

              <div className="mt-4">
                <div className="flex items-center justify-between text-xs font-medium text-ink-soft">
                  <span>Semester progress</span>
                  <span className="text-brand-700">{stageProgress[project.stage]}%</span>
                </div>
                <ProgressBar value={stageProgress[project.stage]} className="mt-1.5" />
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {latestByType.map(({ type, latest, count }) => (
                  <div key={type} className="rounded-xl border border-line bg-cream/60 px-3 py-2.5 text-center">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-stone-500">{type}</p>
                    {latest ? (
                      <>
                        <p className="mt-1"><StatusBadge status={latest.status} /></p>
                        <p className="mt-1 text-[10px] text-stone-400">{count} version{count === 1 ? "" : "s"}</p>
                      </>
                    ) : (
                      <p className="mt-1.5 text-xs text-stone-400">—</p>
                    )}
                  </div>
                ))}
              </div>

              {group ? (
                <div className="mt-4 flex items-center justify-between border-t border-line pt-3.5">
                  <span className="flex items-center gap-2.5">
                    <AvatarStack names={group.memberIds.map((id) => mockStore.displayName(id))} max={3} />
                    <span className="text-xs font-medium text-ink">{group.code} · {group.name}</span>
                  </span>
                  {advisor ? (
                    <span className="flex items-center gap-1.5 text-xs text-ink-soft">
                      <Avatar name={advisor.name} size="xs" /> {advisor.name}
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-amber-700">No advisor</span>
                  )}
                </div>
              ) : null}
              <p className="mt-2 text-[11px] text-stone-400">Last updated {formatDate(project.updatedAt)}</p>
            </Card>
          );
        })}
      </div>

      {visible.length === 0 ? (
        <Card className="p-6">
          <EmptyState icon={<FolderKanban className="h-5 w-5" />} title="No projects match" body="Adjust the stage filter or search." />
        </Card>
      ) : null}
    </div>
  );
}
