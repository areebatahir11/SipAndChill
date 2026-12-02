'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, Card, Textarea } from '@/components/ui';
import { api } from '@/lib/api-client';
import { useSubmit } from '@/lib/use-submit';

const MAX = 300; // same limit as the server (lib/validation/orders.js)

/** Remarks card on the order page. People who can edit get a box + Save; everyone else just reads the note. */
export default function OrderRemarks({ orderId, remarks, canEdit }) {
  const router = useRouter();
  const saved = remarks ?? '';
  const [text, setText] = useState(saved);
  const [justSaved, setJustSaved] = useState(false);
  const { busy, error, submit } = useSubmit(async () => {
    await api(`/api/orders/${orderId}/remarks`, { method: 'PUT', body: { remarks: text } });
    setJustSaved(true);
    router.refresh();
  });
  const changed = text.trim() !== saved.trim();

  if (!canEdit) {
    return (
      <Card>
        <h2 className="mb-2 text-lg font-semibold">Remarks</h2>
        {saved ? <p className="whitespace-pre-wrap break-words">{saved}</p> : <p className="text-graphite">No remarks.</p>}
      </Card>
    );
  }
  return (
    <Card>
      <h2 className="mb-2 text-lg font-semibold">Remarks</h2>
      <form onSubmit={submit} className="grid gap-3">
        <Textarea rows={4} maxLength={MAX} value={text} placeholder="Add a note about this order (optional)" aria-label="Remarks"
          onChange={(e) => { setText(e.target.value); setJustSaved(false); }} />
        {error && <Alert>{error}</Alert>}
        <div className="flex items-center justify-between gap-3">
          <small className="text-graphite">{text.length}/{MAX}{justSaved && !changed ? ' · Saved' : ''}</small>
          <Button type="submit" variant="primary" disabled={busy || !changed}>{busy ? 'Saving…' : 'Save remarks'}</Button>
        </div>
      </form>
    </Card>
  );
}
