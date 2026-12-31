'use client';
import { useState } from 'react';
import { Alert, Field, Form, FormActions, Input, Modal, Select } from '@/components/ui';
import { api } from '@/lib/api-client';
import { money } from '@/lib/format';
import { useSubmit } from '@/lib/use-submit';

/** Fix a wrong stock purchase: undo it completely, or keep the stock and correct only the money. */
export default function ReversePurchaseDialog({ expense, onSaved, onClose }) {
  const [mode, setMode] = useState('REVERSE');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');

  const { busy, error, submit } = useSubmit(async () => {
    await api(`/api/expenses/${expense.id}/reverse`, { method: 'POST', body: { mode, reason, ...(mode === 'AMOUNT' ? { amount } : {}) } });
    onSaved(mode === 'REVERSE' ? 'Purchase reversed: the stock and the money were removed.' : 'Amount corrected.');
  });

  return (
    <Modal title="Reverse this purchase?" onClose={onClose}>
      <Form onSubmit={submit}>
        <p>{expense.categoryName}: <b>{money(expense.amount)}</b>{expense.note ? ` (${expense.note})` : ''}</p>
        <Field label="What is wrong?">
          <Select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="REVERSE">Whole purchase: remove the stock and the money</option>
            <option value="AMOUNT">Correct the amount only</option>
          </Select>
        </Field>
        <p className="text-graphite">
          {mode === 'REVERSE'
            ? 'The stock added by this purchase is taken out and the amount is no longer counted. You can then record it again correctly.'
            : 'Stock stays the same. The old amount is voided and the correct one is saved. Item cost is not changed: if it is wrong, edit it on the Stock page.'}
        </p>
        {mode === 'AMOUNT' && (
          <Field label="Correct amount (Rs)"><Input type="number" inputMode="decimal" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        )}
        <Field label="Reason"><Input required minLength={3} maxLength={180} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Wrong amount, entered twice…" /></Field>
        {error && <Alert>{error}</Alert>}
        <FormActions variant="dangerSolid" onCancel={onClose} busy={busy} label={busy ? 'Saving…' : mode === 'REVERSE' ? 'Reverse purchase' : 'Save amount'} />
      </Form>
    </Modal>
  );
}
