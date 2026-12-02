'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, Field, Form, Input, Modal } from '@/components/ui';
import PaymentPicker from '@/features/pos/PaymentPicker';
import { api } from '@/lib/api-client';
import { fromMinor, toMinor } from '@/lib/money.mjs';
import { MAX_MANUAL_DISCOUNT_PERCENT, parseManualDiscountPercent, percentText } from '@/lib/promotions/manual-discount.mjs';
import { emptyPayForm, payloadOf, readPayForm } from '@/lib/payment-form.mjs';
import { money } from '@/lib/format';
import { useSubmit } from '@/lib/use-submit';
import PrintReceiptButton from '@/features/printing/PrintReceiptButton';

export default function OrderActions({ orderId, outstanding, canPay, canDiscount = false, canCancel, canPrint }) {
  const router = useRouter();
  const [dialog, setDialog] = useState(null); // 'pay' | 'cancel'
  const done = () => { setDialog(null); router.refresh(); };

  return (
    <>
      {canPrint && <PrintReceiptButton orderId={orderId} />}
      {canPay && <Button variant="accent" onClick={() => setDialog('pay')}>Take payment</Button>}
      {canCancel && <Button variant="danger" onClick={() => setDialog('cancel')}>Cancel order</Button>}
      {dialog === 'pay' && <PayDialog orderId={orderId} outstanding={outstanding} canDiscount={canDiscount} onDone={done} onClose={() => setDialog(null)} />}
      {dialog === 'cancel' && <CancelDialog orderId={orderId} onDone={done} onClose={() => setDialog(null)} />}
    </>
  );
}

function PayDialog({ orderId, outstanding, canDiscount, onDone, onClose }) {
  const [form, setForm] = useState(emptyPayForm); // cash and/or online (JazzCash, Easypaisa, bank); both = split payment
  const [discountText, setDiscountText] = useState(''); // special discount in PERCENT (blank = none); only offered before any payment is taken
  const owedFull = toMinor(outstanding);
  // Preview only: the server re-checks the percentage against the real order when the payment is saved.
  const discount = useMemo(() => (canDiscount ? parseManualDiscountPercent(discountText, owedFull) : { percentH: 0, minor: 0, error: '' }), [canDiscount, discountText, owedFull]);
  const owed = owedFull - discount.minor;
  const res = useMemo(() => readPayForm(form, owed), [form, owed]);
  const { busy, error, submit } = useSubmit(async () => {
    await api(`/api/orders/${orderId}/payments`, { method: 'POST', body: { payments: payloadOf(res.payments), ...(discount.minor > 0 ? { discountPercent: percentText(discount.percentH) } : {}) } });
    onDone();
  });
  return (
    <Modal title="Take payment" onClose={onClose}>
      <Form onSubmit={submit}>
        <p className="text-graphite">Outstanding Amount: <b className="text-night">{money(outstanding)}</b></p>
        {canDiscount && (
          <div className="grid gap-1.5">
            <Field label="Special discount (%)" hint={discount.error ? undefined : `Optional. Percentage to take off this order, e.g. 10. Up to ${MAX_MANUAL_DISCOUNT_PERCENT}%.`}>
              <Input type="text" inputMode="decimal" autoComplete="off" maxLength={6} placeholder="0" value={discountText} aria-invalid={Boolean(discount.error)}
                onChange={(e) => { const v = e.target.value; if (/^\d{0,3}(\.\d{0,2})?$/.test(v)) setDiscountText(v); }} />
            </Field>
            {discount.error && <p role="alert" className="text-[13px] font-semibold text-graphite">{discount.error}</p>}
            {discount.minor > 0 && (
              <p className="text-graphite">Discount ({percentText(discount.percentH)}%): <b className="text-night">− {money(fromMinor(discount.minor))}</b> · To pay: <b className="text-night">{money(fromMinor(owed))}</b></p>
            )}
          </div>
        )}
        <PaymentPicker form={form} setForm={setForm} dueMinor={owed} result={res} tone="light" />
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onClose}>Close</Button>
          <Button type="submit" variant="primary" disabled={busy || res.payments.length === 0 || Boolean(res.error) || Boolean(discount.error)}>{busy ? 'Saving…' : 'Record payment'}</Button>
        </div>
      </Form>
    </Modal>
  );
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
