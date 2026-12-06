'use client';

import { useState } from 'react';

export default function ImportPage() {
  const [url, setUrl] = useState('');
  const [jdText, setJdText] = useState('');
  const [message, setMessage] = useState('');

  async function handleQuickAdd(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/import/quick-add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ url, jdText }),
    });
    if (res.ok) {
      const app = await res.json();
      setMessage(`Created: ${app.roleTitle} @ ${app.company?.name || 'Company'}`);
      setUrl('');
      setJdText('');
    }
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/import/csv', {
      method: 'POST',
      credentials: 'include',
      body: form,
    });
    if (res.ok) {
      const data = await res.json();
      setMessage(`Imported ${data.imported} applications from CSV`);
    }
  }

  return (
    <div className="max-w-3xl mx-auto p-4 space-y-6">
      <h1 className="text-xl font-bold">Import & Quick Add</h1>
      {message && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
          {message}
        </div>
      )}

      <form onSubmit={handleQuickAdd} className="bg-white p-5 rounded-xl border space-y-3">
        <h2 className="font-semibold text-sm">Quick Add (Paste Job URL + JD)</h2>
        <input
          type="url"
          required
          placeholder="https://company.com/careers/role"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          className="w-full border rounded-lg px-3 py-2 text-sm"
        />
        <textarea
          rows={5}
          placeholder="Paste job description text to auto-detect role, company, location, and skills..."
          value={jdText}
          onChange={(e) => setJdText(e.target.value)}
          className="w-full border rounded-lg p-3 text-sm"
        />
        <button className="bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-medium">
          Auto-Fill & Save Application
        </button>
      </form>

      <div className="bg-white p-5 rounded-xl border space-y-2">
        <h2 className="font-semibold text-sm">Bulk CSV Import</h2>
        <p className="text-xs text-slate-500">
          Headers: company, roleTitle, url, stage, location, source, salaryNote
        </p>
        <input type="file" accept=".csv" onChange={handleCsvUpload} className="text-sm" />
      </div>
    </div>
  );
}
