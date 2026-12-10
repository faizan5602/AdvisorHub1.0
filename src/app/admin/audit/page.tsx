"use client";

import { useState } from "react";
import { ScrollText } from "lucide-react";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { filterRows } from "@/hooks/use-table";
import { formatDateTime } from "@/lib/utils";
import type { Role } from "@/types";
import { Badge, Card, EmptyState, SearchInput, Select, tdClass, thClass } from "@/components/ui";

const roleTone: Record<Role, "brand" | "sky" | "violet"> = {
  admin: "brand",
  advisor: "sky",
  student: "violet",
};

export default function AuditPage() {
  useStoreVersion();
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");

  let rows = filterRows(
    mockStore.listAsArray(mockStore.audit).sort((a, b) => b.at.localeCompare(a.at)),
    query,
    (e) => [e.actorName, e.action, e.entity, e.details],
  );
  if (roleFilter !== "all") rows = rows.filter((e) => e.actorRole === roleFilter);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Audit log</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Append-only record of consequential actions — proposals, reviews, reassignments, and result publication.
        </p>
      </div>

      <Card>
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:px-5">
          <SearchInput value={query} onChange={setQuery} placeholder="Search actor, action, details…" className="sm:w-96" />
          <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="sm:w-48">
            <option value="all">All roles</option>
            <option value="admin">Administrators</option>
            <option value="advisor">Advisors</option>
            <option value="student">Students</option>
          </Select>
          <span className="ml-auto text-xs text-ink-soft">{rows.length} entries</span>
        </div>
        <div className="scroll-slim overflow-x-auto">
          <table className="w-full min-w-[880px]">
            <thead className="border-b border-line bg-cream/70">
              <tr>
                <th className={thClass}>When</th>
                <th className={thClass}>Actor</th>
                <th className={thClass}>Action</th>
                <th className={thClass}>Entity</th>
                <th className={thClass}>Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line/70">
              {rows.map((entry) => (
                <tr key={entry.id} className="transition hover:bg-cream/60">
                  <td className={`${tdClass} whitespace-nowrap text-ink-soft`}>{formatDateTime(entry.at)}</td>
                  <td className={tdClass}>
                    <span className="block font-medium">{entry.actorName}</span>
                    <Badge tone={roleTone[entry.actorRole]} className="mt-1">{entry.actorRole}</Badge>
                  </td>
                  <td className={`${tdClass} font-medium`}>{entry.action}</td>
                  <td className={`${tdClass} font-mono text-xs text-ink-soft`}>{entry.entity}</td>
                  <td className={`${tdClass} max-w-[360px] text-[13px] leading-snug text-ink-soft`}>{entry.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 ? (
            <div className="p-6">
              <EmptyState icon={<ScrollText className="h-5 w-5" />} title="No log entries match" body="Adjust the search or role filter." />
            </div>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
