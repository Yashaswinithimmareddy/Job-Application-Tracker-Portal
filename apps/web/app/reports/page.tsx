'use client';

import { useEffect, useState } from 'react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export default function ReportsPage() {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetch('/api/reports/summary', { credentials: 'include' })
      .then((r) => r.json())
      .then(setData);
  }, []);

  if (!data) {
    return <div className="max-w-5xl mx-auto p-4 text-sm text-slate-500">Loading reports...</div>;
  }

  return (
    <div className="max-w-5xl mx-auto p-4 space-y-6">
      <h1 className="text-xl font-bold">Reports & Analytics</h1>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-xl border">
          <div className="text-xs text-slate-500">Total Applications</div>
          <div className="text-2xl font-bold">{data.totalApplications}</div>
        </div>
        <div className="bg-white p-4 rounded-xl border">
          <div className="text-xs text-slate-500">Response Rate</div>
          <div className="text-2xl font-bold">{data.metrics?.responseRatePct ?? 0}%</div>
        </div>
        <div className="bg-white p-4 rounded-xl border">
          <div className="text-xs text-slate-500">Offer Rate</div>
          <div className="text-2xl font-bold">{data.metrics?.offerRatePct ?? 0}%</div>
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-white p-4 border rounded-xl">
          <h2 className="font-semibold text-sm mb-3">Applications per Week</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.perWeek || []}>
                <XAxis dataKey="week" />
                <YAxis />
                <Tooltip />
                <Line type="monotone" dataKey="cnt" stroke="#2563eb" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="bg-white p-4 border rounded-xl">
          <h2 className="font-semibold text-sm mb-3">Stage Funnel</h2>
          <ul className="space-y-1.5 text-sm">
            {Object.entries(data.funnel || {}).map(([stage, count]) => (
              <li key={stage} className="flex justify-between border-b pb-1">
                <span>{stage}</span>
                <b>{count as number}</b>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
