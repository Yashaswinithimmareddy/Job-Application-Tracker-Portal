'use client';

import { useEffect, useState } from 'react';
import { AppDetail } from '../../components/AppDetail';

const STAGES = ['SAVED', 'APPLIED', 'OA', 'SCREEN', 'TECH', 'HM', 'OFFER', 'REJECT'];

export default function DashboardPage() {
  const [cols, setCols] = useState<Record<string, any[]>>({});
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  async function loadBoard(q = '') {
    const url = q
      ? `/api/applications?q=${encodeURIComponent(q)}`
      : '/api/applications';
    const res = await fetch(url, { credentials: 'include' });
    if (!res.ok) return;
    const list = await res.json();
    const grouped: Record<string, any[]> = {};
    STAGES.forEach((s) => (grouped[s] = []));
    list.forEach((a: any) => {
      if (!grouped[a.stage]) grouped[a.stage] = [];
      grouped[a.stage].push(a);
    });
    setCols(grouped);
  }

  useEffect(() => {
    loadBoard(query);
  }, [query]);

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)]">
      <div className="flex-1 p-4 max-w-7xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h1 className="text-xl font-bold">Application Pipeline</h1>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Quick search role, company, location..."
            className="w-full sm:w-80 border rounded-lg px-3 py-1.5 text-sm bg-white"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {STAGES.map((stage) => (
            <div key={stage} className="bg-slate-100 rounded-xl p-3">
              <div className="font-semibold text-xs tracking-wide text-slate-700 mb-2">
                {stage} ({cols[stage]?.length || 0})
              </div>
              <div className="space-y-2">
                {(cols[stage] || []).map((a) => (
                  <button
                    key={a.id}
                    onClick={() => setSelectedId(a.id)}
                    className={`w-full text-left p-3 bg-white rounded-lg border hover:shadow-sm transition ${
                      selectedId === a.id ? 'ring-2 ring-blue-500' : ''
                    }`}
                  >
                    <div className="font-medium text-sm text-slate-900">
                      {a.roleTitle}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {a.company?.name || 'Company'} • {a.location || '-'}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {selectedId && (
        <AppDetail
          appId={selectedId}
          onClose={() => setSelectedId(null)}
          onUpdated={() => loadBoard(query)}
        />
      )}
    </div>
  );
}
