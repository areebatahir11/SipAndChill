'use client';
import { useState } from 'react';
import { Alert, Button, Card, Field, Form, Input, Select } from '@/components/ui';

const RANGES = [
  ['thisMonth', 'This month'],
  ['prevMonth', 'Last month'],
  ['last30', 'Last 30 days'],
  ['custom', 'Choose dates...'],
];

const INCLUDED = [
  ['Orders, items sold and payments', 'for the period you choose'],
  ['Expenses', 'for the period you choose'],
  ['Stock movements', 'for the period you choose'],
  ['Menu, prices, stock levels, suppliers, recipes', 'as they are today'],
];

/** Owner's Excel copy of their own business data. The server decides which cafe it is from the sign-in, never from this form. */
export default function DataExportCard() {
  const [range, setRange] = useState('thisMonth');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  async function download(e) {
    e.preventDefault(); setError(''); setDone(''); setBusy(true);
    try {
      const res = await fetch('/api/exports/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(range === 'custom' ? { range, from, to: to || from } : { range }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error?.message || 'The download did not work. Please try again.');
      }
      const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || 'Business_Backup.xlsx';
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setDone(`Downloaded ${name}. Keep it somewhere safe on your computer.`);
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  return (
    <Card className="mt-6 max-w-[520px]">
      <h2 className="m-0 text-lg font-bold text-night">Data Export</h2>
      <p className="mb-4 mt-1 text-graphite">Download your sales, expenses and stock records as an Excel file, so you always have a copy on your own computer.</p>
      <Form onSubmit={download}>
        <Field label="Period">
          <Select value={range} onChange={(e) => { setRange(e.target.value); setDone(''); }}>
            {RANGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
        {range === 'custom' && (
          <div className="grid grid-cols-2 items-start gap-3 max-sm:grid-cols-1">
            <Field label="From"><Input type="date" required value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="To" hint="Up to 366 days"><Input type="date" required value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
        )}
        <div className="rounded-2xl border border-peach bg-wash px-4 py-3 text-sm">
          <p className="m-0 mb-1.5 font-semibold text-slate">What is in the file</p>
          <ul className="m-0 grid list-none gap-1 p-0 text-graphite">
            {INCLUDED.map(([a, b]) => <li key={a}><span className="font-medium text-night">{a}</span> ({b})</li>)}
          </ul>
          <p className="mb-0 mt-2 text-graphite">Not included: staff accounts, passwords and system settings.</p>
        </div>
        <p className="m-0 text-sm text-graphite">This is a readable copy of your records, not a full system backup. The file contains your sales figures, so keep it private.</p>
        {error && <Alert>{error}</Alert>}
        {done && <Alert tone="success">{done}</Alert>}
        <Button type="submit" variant="primary" disabled={busy || (range === 'custom' && !from)}>{busy ? 'Preparing your file…' : 'Download Excel file'}</Button>
      </Form>
    </Card>
  );
}
