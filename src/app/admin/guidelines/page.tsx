"use client";

import { useState } from "react";
import { BookOpen, Megaphone, Pencil, Plus, Send } from "lucide-react";
import { postAnnouncement, publishGuideline, updateGuideline } from "@/services/admin";
import { mockStore } from "@/services/store";
import { useStoreVersion } from "@/hooks/use-store";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { formatDate } from "@/lib/utils";
import type { Guideline } from "@/types";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, Modal, Select, Textarea } from "@/components/ui";

export default function GuidelinesPage() {
  useStoreVersion();
  const { user } = useAuth();
  const { toast } = useToast();

  const [editor, setEditor] = useState<Guideline | null>(null);
  const [editorContent, setEditorContent] = useState("");
  const [publisher, setPublisher] = useState(false);
  const [publishForm, setPublishForm] = useState({ title: "", category: "General", content: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [announcement, setAnnouncement] = useState({ audience: "all" as "all" | "students" | "advisors", title: "", body: "" });
  const [annError, setAnnError] = useState<string | null>(null);
  const [annBusy, setAnnBusy] = useState(false);

  const guidelines = mockStore
    .listAsArray(mockStore.guidelines)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  const saveEdit = async () => {
    if (!editor) return;
    setBusy(true);
    setFormError(null);
    try {
      await updateGuideline(user!.name, editor.id, editorContent);
      toast("success", "Guideline updated", `“${editor.title}” was revised.`);
      setEditor(null);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  const saveNew = async () => {
    setBusy(true);
    setFormError(null);
    try {
      await publishGuideline(user!.name, publishForm);
      toast("success", "Guideline published", `“${publishForm.title}” is now visible to all portals.`);
      setPublisher(false);
      setPublishForm({ title: "", category: "General", content: "" });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not publish.");
    } finally {
      setBusy(false);
    }
  };

  const sendAnnouncement = async () => {
    setAnnBusy(true);
    setAnnError(null);
    try {
      const count = await postAnnouncement(user!.name, announcement);
      toast("success", "Announcement sent", `Delivered to ${count} ${announcement.audience === "all" ? "users" : announcement.audience} via the notification queue.`);
      setAnnouncement({ audience: "all", title: "", body: "" });
    } catch (error) {
      setAnnError(error instanceof Error ? error.message : "Could not send.");
    } finally {
      setAnnBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold tracking-tight text-ink">Guidelines & announcements</h2>
          <p className="mt-1 text-sm text-ink-soft">Official documents every portal reads, plus broadcast notices.</p>
        </div>
        <Button onClick={() => { setFormError(null); setPublisher(true); }}>
          <Plus className="h-4 w-4" /> Publish guideline
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Guidelines */}
        <div className="space-y-4 lg:col-span-3">
          {guidelines.map((guideline) => (
            <Card key={guideline.id} className="p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                    <BookOpen className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="font-display text-[17px] font-semibold leading-snug tracking-tight text-ink">{guideline.title}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <Badge tone="violet">{guideline.category}</Badge>
                      <span className="text-xs text-stone-400">Updated {formatDate(guideline.updatedAt)}</span>
                    </div>
                  </div>
                </div>
                <Button size="sm" variant="ghost" onClick={() => { setEditor(guideline); setEditorContent(guideline.content); setFormError(null); }}>
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </Button>
              </div>
              <p className="mt-3.5 text-sm leading-relaxed text-ink-soft">{guideline.content}</p>
            </Card>
          ))}
        </div>

        {/* Announcement composer */}
        <Card className="h-fit lg:col-span-2">
          <CardHeader title="Broadcast announcement" subtitle="Delivered through the notification queue" />
          <div className="space-y-4 px-5 py-5 sm:px-6">
            <Field label="Audience" required>
              <Select value={announcement.audience} onChange={(e) => setAnnouncement({ ...announcement, audience: e.target.value as "all" | "students" | "advisors" })}>
                <option value="all">Everyone (students + advisors)</option>
                <option value="students">Students only</option>
                <option value="advisors">Advisors only</option>
              </Select>
            </Field>
            <Field label="Title" required>
              <Input value={announcement.title} onChange={(e) => setAnnouncement({ ...announcement, title: e.target.value })} placeholder="e.g. Viva schedule released" />
            </Field>
            <Field label="Message" required>
              <Textarea rows={4} value={announcement.body} onChange={(e) => setAnnouncement({ ...announcement, body: e.target.value })} placeholder="Write the announcement…" />
            </Field>
            {annError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{annError}</p> : null}
            <Button className="w-full" onClick={sendAnnouncement} loading={annBusy} disabled={!announcement.title.trim() || !announcement.body.trim()}>
              <Send className="h-4 w-4" /> Send announcement
            </Button>
            <p className="text-[11.5px] leading-relaxed text-stone-500">
              Recipients receive the announcement in their portal notification bell.
            </p>
          </div>
        </Card>
      </div>

      {/* Edit modal */}
      <Modal open={editor !== null} onClose={() => setEditor(null)} title={editor ? `Edit — ${editor.title}` : ""} wide>
        <div className="space-y-4">
          <Field label="Content" required>
            <Textarea rows={9} value={editorContent} onChange={(e) => setEditorContent(e.target.value)} />
          </Field>
          {formError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{formError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setEditor(null)}>Cancel</Button>
            <Button onClick={saveEdit} loading={busy} disabled={!editorContent.trim()}>Save changes</Button>
          </div>
        </div>
      </Modal>

      {/* Publish modal */}
      <Modal open={publisher} onClose={() => setPublisher(false)} title="Publish new guideline" wide>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" required>
              <Input value={publishForm.title} onChange={(e) => setPublishForm({ ...publishForm, title: e.target.value })} placeholder="e.g. Final report template" />
            </Field>
            <Field label="Category" required>
              <Select value={publishForm.category} onChange={(e) => setPublishForm({ ...publishForm, category: e.target.value })}>
                {["General", "Submissions", "Policy", "Assessment", "Groups"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Content" required>
            <Textarea rows={8} value={publishForm.content} onChange={(e) => setPublishForm({ ...publishForm, content: e.target.value })} placeholder="Write the guideline…" />
          </Field>
          {formError ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-medium text-red-700">{formError}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPublisher(false)}>Cancel</Button>
            <Button onClick={saveNew} loading={busy} disabled={!publishForm.title.trim() || !publishForm.content.trim()}>Publish guideline</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
