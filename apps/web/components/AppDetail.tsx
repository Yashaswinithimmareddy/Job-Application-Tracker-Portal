'use client';

import { useEffect, useState } from 'react';

const STAGES = ['SAVED', 'APPLIED', 'OA', 'SCREEN', 'TECH', 'HM', 'OFFER', 'REJECT'];

export function AppDetail({
  appId,
  onClose,
  onUpdated,
}: {
  appId: string;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const [app, setApp] = useState<any>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState('');
  const [noteText, setNoteText] = useState('');
  const [docKind, setDocKind] = useState('resume');
  const [resumeText, setResumeText] = useState('');

  async function load() {
    const res = await fetch(`/api/applications/${appId}`, { credentials: 'include' });
    if (res.ok) {
      setApp(await res.json());
    }
  }

  useEffect(() => {
    load();
  }, [appId]);

  async function updateStage(stage: string) {
    await fetch(`/api/applications/${appId}/stage`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ stage }),
    });
    await load();
    onUpdated();
  }

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle || !taskDue) return;
    await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        applicationId: appId,
        title: taskTitle,
        dueAt: new Date(taskDue).toISOString(),
      }),
    });
    setTaskTitle('');
    setTaskDue('');
    await load();
  }

  async function toggleTask(taskId: string, done: boolean) {
    await fetch(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ done: !done }),
    });
    await load();
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteText.trim()) return;
    await fetch('/api/notes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ applicationId: appId, content: noteText }),
    });
    setNoteText('');
    await load();
  }

  async function uploadDoc(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('applicationId', appId);
    form.append('kind', docKind);
    form.append('file', file);
    await fetch('/api/docs', {
      method: 'POST',
      credentials: 'include',
      body: form,
    });
    await load();
  }

  async function extractSkills() {
    await fetch(`/api/applications/${appId}/extract-skills`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ resumeText: resumeText || undefined }),
    });
    await load();
    onUpdated();
  }

  if (!app) {
    return (
      <aside className="w-full md:w-[440px] border-l bg-white p-5">
        <p className="text-sm text-slate-500">Loading application details...</p>
      </aside>
    );
  }

  return (
    <aside className="w-full md:w-[440px] border-l bg-white p-5 overflow-y-auto max-h-[calc(100vh-3.5rem)] space-y-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-bold text-lg text-slate-900">{app.roleTitle}</h3>
          <p className="text-sm text-slate-500">
            {app.company?.name || 'Company'} • {app.location || 'Unspecified'}
          </p>
        </div>
        <button
          onClick={onClose}
          className="text-xs px-2 py-1 border rounded hover:bg-slate-50"
        >
          Close
        </button>
      </div>

      <div>
        <label className="text-xs font-semibold text-slate-600 block mb-1">Stage</label>
        <select
          value={app.stage}
          onChange={(e) => updateStage(e.target.value)}
          className="w-full border rounded-lg px-2.5 py-1.5 text-sm"
        >
          {STAGES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      <section className="border-t pt-4">
        <div className="flex items-center justify-between mb-2">
          <h4 className="font-semibold text-sm">JD Keywords & Resume Match</h4>
          {app.matchScore != null && (
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
              Match: {app.matchScore}%
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {(app.skills || []).map((sk: string) => (
            <span
              key={sk}
              className="text-xs px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-100"
            >
              {sk}
            </span>
          ))}
        </div>
        <textarea
          rows={2}
          placeholder="Paste resume snippet (optional) to compute match score..."
          value={resumeText}
          onChange={(e) => setResumeText(e.target.value)}
          className="w-full border rounded-lg p-2 text-xs mb-2"
        />
        <button
          type="button"
          onClick={extractSkills}
          className="text-xs bg-slate-900 text-white px-3 py-1.5 rounded-lg"
        >
          Extract Skills & Score
        </button>
      </section>

      <section className="border-t pt-4">
        <h4 className="font-semibold text-sm mb-2">Tasks & ICS Reminders</h4>
        <ul className="space-y-1.5 mb-3">
          {(app.tasks || []).map((t: any) => (
            <li key={t.id} className="flex items-center justify-between text-xs border rounded p-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={t.done}
                  onChange={() => toggleTask(t.id, t.done)}
                />
                <span className={t.done ? 'line-through text-slate-400' : ''}>
                  {t.title} ({new Date(t.dueAt).toLocaleString()})
                </span>
              </label>
              <a
                href={`/api/tasks/${t.id}/ics`}
                className="text-blue-600 hover:underline"
              >
                .ics
              </a>
            </li>
          ))}
        </ul>
        <form onSubmit={addTask} className="space-y-2">
          <input
            type="text"
            placeholder="Task title (e.g., Technical Screen Prep)"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
            className="w-full border rounded-lg px-2.5 py-1.5 text-xs"
          />
          <div className="flex gap-2">
            <input
              type="datetime-local"
              value={taskDue}
              onChange={(e) => setTaskDue(e.target.value)}
              className="flex-1 border rounded-lg px-2.5 py-1.5 text-xs"
            />
            <button className="bg-blue-600 text-white px-3 py-1.5 rounded-lg text-xs">
              Add Task
            </button>
          </div>
        </form>
      </section>

      <section className="border-t pt-4">
        <h4 className="font-semibold text-sm mb-2">Documents</h4>
        <ul className="space-y-1 mb-2 text-xs">
          {(app.docs || []).map((d: any) => (
            <li key={d.id} className="flex justify-between border rounded p-1.5">
              <span>
                [{d.kind}] {d.filename}
              </span>
              <span className="text-slate-400">{d.url}</span>
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-2 text-xs">
          <select
            value={docKind}
            onChange={(e) => setDocKind(e.target.value)}
            className="border rounded px-2 py-1"
          >
            <option value="resume">Resume</option>
            <option value="cover">Cover Letter</option>
            <option value="portfolio">Portfolio</option>
          </select>
          <input type="file" onChange={uploadDoc} className="text-xs" />
        </div>
      </section>

      <section className="border-t pt-4">
        <h4 className="font-semibold text-sm mb-2">Notes</h4>
        <ul className="space-y-1.5 mb-2">
          {(app.notes || []).map((n: any) => (
            <li key={n.id} className="text-xs bg-slate-50 border rounded p-2">
              {n.content}
            </li>
          ))}
        </ul>
        <form onSubmit={addNote} className="flex gap-2">
          <input
            type="text"
            placeholder="Add call or interview note..."
            value={noteText}
            onChange={(e) => setNoteText(e.target.value)}
            className="flex-1 border rounded-lg px-2.5 py-1.5 text-xs"
          />
          <button className="bg-slate-800 text-white px-3 py-1.5 rounded-lg text-xs">
            Save
          </button>
        </form>
      </section>
    </aside>
  );
}
