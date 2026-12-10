'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, Field, Form, Input, Modal } from '@/components/ui';
import PaymentPicker from '@/features/pos/PaymentPicker';
import { api } from '@/lib/api-client';
import { fromMinor, toMinor } from '@/lib/money.mjs';
import { MAX_MANUAL_DISCOUNT_PERCENT, laterDiscount, maxLaterDiscountMinor, percentText, toPercentH } from '@/lib/promotions/manual-discount.mjs';
import { emptyPayForm, payloadOf, readPayForm } from '@/lib/payment-form.mjs';
import { money } from '@/lib/format';
import { useSubmit } from '@/lib/use-submit';
import PrintReceiptButton from '@/features/printing/PrintReceiptButton';

export default function OrderActions({ orderId, outstanding, total, paid, canPay, canDiscount = false, canCancel, canPrint }) {
  const router = useRouter();
  const [dialog, setDialog] = useState(null); // 'pay' | 'cancel'
  const done = () => { setDialog(null); router.refresh(); };

  return (
    <>
      {canPrint && <PrintReceiptButton orderId={orderId} />}
      {canPay && <Button variant="accent" onClick={() => setDialog('pay')}>Take payment</Button>}
      {canCancel && <Button variant="danger" onClick={() => setDialog('cancel')}>Cancel order</Button>}
      {dialog === 'pay' && <PayDialog orderId={orderId} outstanding={outstanding} total={total} paid={paid} canDiscount={canDiscount} onDone={done} onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && <CancelDialog orderId={orderId} onDone={done} onClose={() => setDialog(null)} />}
    </>
  );
}

function PayDialog({ orderId, outstanding, total, paid, canDiscount, onDone, onClose }) {
  const [form, setForm] = useState(emptyPayForm); // cash and/or online (JazzCash, Easypaisa, bank); both = split payment
  const owedFull = toMinor(outstanding);
  const totalMinor = toMinor(total);
  const paidMinor = toMinor(paid);
  const [mode, setMode] = useState(paidMinor > 0 ? 'amount' : 'percent'); // a small leftover is easier to type in rupees
  const [discountText, setDiscountText] = useState(''); // blank = no discount
  // Preview only: the server re-checks the discount against the real order when it is saved.
  const discount = useMemo(() => readDiscount(canDiscount ? discountText : '', mode, totalMinor, paidMinor), [canDiscount, discountText, mode, totalMinor, paidMinor]);
  const owed = owedFull - discount.minor;
  const settled = discount.minor > 0 && owed === 0; // the discount clears the balance: no money to take
  const res = useMemo(() => (settled ? { payments: [], pay: null, error: '' } : readPayForm(form, owed)), [form, owed, settled]);
  const canWriteOff = canDiscount && paidMinor > 0 && owedFull <= maxLaterDiscountMinor(totalMinor);
  const { busy, error, submit } = useSubmit(async () => {
    const given = discount.minor > 0 ? (mode === 'percent' ? { discountPercent: percentText(discount.percentH) } : { discountAmount: fromMinor(discount.minor) }) : {};
    await api(`/api/orders/${orderId}/payments`, { method: 'POST', body: { payments: payloadOf(res.payments), ...given } });
    onDone();
  });
  const pickMode = (m) => { setMode(m); setDiscountText(''); };
  const blocked = busy || Boolean(res.error) || Boolean(discount.error) || (!settled && res.payments.length === 0);

  return (
    <Modal title="Take payment" onClose={onClose}>
      <Form onSubmit={submit}>
        <p className="text-graphite">Outstanding Amount: <b className="text-night">{money(outstanding)}</b>{paidMinor > 0 && <> · Already paid: <b className="text-night">{money(paid)}</b></>}</p>
        {canDiscount && (
          <div className="grid gap-1.5">
            <div className="flex gap-2" role="group" aria-label="Discount type">
              {[['percent', 'Discount in %'], ['amount', 'Discount in Rs']].map(([m, label]) => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => pickMode(m)}
                  className={`cursor-pointer rounded-full px-4 py-1.5 text-sm font-semibold ${mode === m ? 'bg-night text-white' : 'bg-blush text-night hover:bg-sand'}`}>{label}</button>
              ))}
            </div>
            <Field label={mode === 'percent' ? 'Special discount (%)' : 'Special discount (Rs)'}
              hint={discount.error ? undefined : mode === 'percent' ? `Optional. Percentage of the order total, up to ${MAX_MANUAL_DISCOUNT_PERCENT}%.` : `Optional. Up to ${money(fromMinor(Math.min(owedFull, maxLaterDiscountMinor(totalMinor))))}.`}>
              <Input type="text" inputMode="decimal" autoComplete="off" maxLength={mode === 'percent' ? 6 : 9} placeholder="0" value={discountText} aria-invalid={Boolean(discount.error)}
                onChange={(e) => { const v = e.target.value; if (/^\d{0,6}(\.\d{0,2})?$/.test(v)) setDiscountText(v); }} />
            </Field>
            {canWriteOff && !settled && (
              <button type="button" onClick={() => { setMode('amount'); setDiscountText(fromMinor(owedFull).replace(/\.00$/, '')); }}
                className="w-fit cursor-pointer rounded-full bg-blush px-4 py-1.5 text-sm font-semibold text-night hover:bg-sand">Give remaining {money(outstanding)} as discount</button>
            )}
            {discount.error && <p role="alert" className="text-[13px] font-semibold text-graphite">{discount.error}</p>}
            {discount.minor > 0 && (
              <p className="text-graphite">Discount: <b className="text-night">− {money(fromMinor(discount.minor))}</b> · To pay: <b className="text-night">{money(fromMinor(owed))}</b></p>
            )}
          </div>
        )}
        {!settled && <PaymentPicker form={form} setForm={setForm} dueMinor={owed} result={res} tone="light" />}
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onClose}>Close</Button>
          <Button type="submit" variant="primary" disabled={blocked}>{busy ? 'Saving…' : settled ? 'Apply discount & close bill' : 'Record payment'}</Button>
        </div>
      </Form>
    </Modal>
  );
}

/** What was typed -> { percentH, minor, error }, with the same rules the server uses. */
function readDiscount(text, mode, totalMinor, paidMinor) {
  const none = { percentH: 0, minor: 0, error: '' };
  const s = text.trim();
  if (s === '') return none;
  let typed;
  try { typed = mode === 'percent' ? { percentH: toPercentH(s) } : { amountMinor: toMinor(s) }; }
  catch { return { ...none, error: mode === 'percent' ? 'Enter a plain percentage, for example 10.' : 'Enter a plain amount, for example 20.' }; }
  return { percentH: typed.percentH ?? 0, ...laterDiscount({ ...typed, totalMinor, paidMinor }) };
}

function CancelDialog({ orderId, onDone, onClose }) {
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState(false);
  const { busy, error, submit } = useSubmit(async () => { await api(`/api/orders/${orderId}/cancel`, { method: 'POST', body: { reason, restock } }); onDone(); });
  return (
    <Modal title="Cancel this order?" onClose={onClose}>
      <Form onSubmit={submit}>
        <p className="text-graphite">A cancelled order is removed from sales. This cannot be undone.</p>
        <Field label="Reason"><Input required minLength={3} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <label className="flex items-start gap-2.5">
          <input type="checkbox" className="mt-1 size-4" checked={restock} onChange={(e) => setRestock(e.target.checked)} />
          <span>Put the ingredients back in stock <small className="block text-graphite">Tick only if nothing was prepared.</small></span>
        </label>
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onClose}>Keep order</Button>
          <Button type="submit" variant="dangerSolid" disabled={busy}>{busy ? 'Cancelling…' : 'Cancel order'}</Button>
        </div>
      </Form>
    </Modal>
  );
}
