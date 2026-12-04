'use client';
import { useState } from 'react';
import { Alert, Field, Form, FormActions, Input, Modal, Select } from '@/components/ui';
import { api } from '@/lib/api-client';
import { useSubmit } from '@/lib/use-submit';

// "Applies to" travels as one value: 'ALL' | 'MAIN:<id>' | 'CATEGORY:<id>'.
const encode = (d) => (d ? (d.targetType === 'ALL' ? 'ALL' : `${d.targetType}:${d.targetId}`) : 'ALL');

/** Add a discount, or edit one (what it applies to cannot change: delete it and add a new one). */
export default function DiscountDialog({ categories, mainCategories, today, discount, onSaved, onClose }) {
  const editing = Boolean(discount);
  const [form, setForm] = useState({
    target: encode(discount),
    percent: discount?.percent ?? '',
    startDate: discount?.startDate ?? today,
    endDate: discount?.endDate ?? '',
    note: discount?.note ?? '',
  });
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const { busy, error, submit } = useSubmit(async () => {
    if (!form.percent.trim()) throw new Error('Enter the discount percentage.');
    if (!form.startDate || !form.endDate) throw new Error('Choose both dates.');
    const body = { percent: form.percent.trim(), startDate: form.startDate, endDate: form.endDate, note: form.note };
    let row;
    if (editing) row = await api(`/api/discounts/${discount.id}`, { method: 'PATCH', body });
    else {
      const [targetType, targetId] = form.target.split(':');
      row = await api('/api/discounts', { method: 'POST', body: { ...body, targetType, ...(targetId ? { targetId } : {}) } });
    }
    onSaved(row, editing ? 'Discount updated.' : 'Discount added. It switches on by itself on the start date.');
  });

  return (
    <Modal title={editing ? `Edit discount: ${discount.targetName}` : 'New discount'} onClose={onClose}>
      <Form onSubmit={submit}>
        <Field label="Applies to" hint={editing ? 'To move a discount to something else, delete it and add a new one.' : 'All = every item on your menu. Or pick one main category, or one category.'}>
          <Select value={form.target} onChange={set('target')} disabled={editing}>
            <option value="ALL">All categories (whole menu)</option>
            {mainCategories.length > 0 && (
              <optgroup label="Main categories">
                {mainCategories.map((m) => <option key={m.id} value={`MAIN:${m.id}`}>{m.icon ? `${m.icon} ` : ''}{m.name} (all its categories){m.isActive ? '' : ' (hidden)'}</option>)}
              </optgroup>
            )}
            {categories.length > 0 && (
              <optgroup label="Categories">
                {categories.map((c) => <option key={c.id} value={`CATEGORY:${c.id}`}>{c.mainCategory ? `${c.mainCategory} › ` : ''}{c.name}{c.isActive ? '' : ' (hidden)'}</option>)}
              </optgroup>
            )}
          </Select>
        </Field>
        <Field label="Discount (%)" hint="Percentage off the item price, for example 10 or 12.5. Up to 90%.">
          <Input type="text" inputMode="decimal" autoComplete="off" maxLength={6} placeholder="10" value={form.percent}
            onChange={(e) => { if (/^\d{0,3}(\.\d{0,2})?$/.test(e.target.value)) setForm((f) => ({ ...f, percent: e.target.value })); }} required />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From date"><Input type="date" value={form.startDate} onChange={set('startDate')} required /></Field>
          <Field label="To date (included)"><Input type="date" value={form.endDate} min={form.startDate || undefined} onChange={set('endDate')} required /></Field>
        </div>
        <Field label="Note (only you see it)" hint="Optional, for example “Eid offer”."><Input maxLength={80} value={form.note} onChange={set('note')} /></Field>
        <p className="text-[13px] text-graphite">
          It starts at 12:00 am on the first day and ends at midnight after the last day, Pakistan time. Take Orders applies it by itself.
          If two offers cover the same item, the bigger percentage applies (they never add up). Orders already sold keep the price they were sold at.
        </p>
        {error && <Alert>{error}</Alert>}
        <FormActions onCancel={onClose} busy={busy} label={busy ? 'Saving…' : editing ? 'Save changes' : 'Add discount'} />
      </Form>
    </Modal>
  );
}
