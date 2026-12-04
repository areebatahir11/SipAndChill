'use client';
import { useMemo, useState } from 'react';
import { Alert, Button, ConfirmDialog, DataTable, PageHeader, Pill, Td } from '@/components/ui';
import { api } from '@/lib/api-client';
import { dateOnly } from '@/lib/format';
import { discountStatus } from '@/lib/promotions/category-discounts.mjs';
import { useSubmit } from '@/lib/use-submit';
import DiscountDialog from './DiscountDialog';

const STATUS = {
  RUNNING: ['ok', 'Running now'],
  UPCOMING: ['neutral', 'Starts later'],
  PAUSED: ['off', 'Paused'],
  ENDED: ['off', 'Ended'],
};
const ORDER = { RUNNING: 0, UPCOMING: 1, PAUSED: 2, ENDED: 3 };

/**
 * Discounts of THIS shop. The page arrives with its data already loaded (server side); after every change the list is updated
 * from the server's answer, so nothing is fetched again and the screen reacts at once.
 */
export default function DiscountsManager({ initial }) {
  const { categories, mainCategories, today } = initial;
  const [rows, setRows] = useState(initial.discounts);
  const [dialog, setDialog] = useState(null); // { type: 'form' | 'delete', discount? }
  const [notice, setNotice] = useState('');
  const [rowError, setRowError] = useState('');
  const [pausing, setPausing] = useState(null); // id of the row being paused / resumed

  // Running first, then upcoming, paused, ended; newest first inside each group. Status is worked out from today's date here, so it never goes stale.
  const list = useMemo(() => {
    const now = new Date();
    return rows.map((d) => ({ ...d, status: discountStatus(d, now) })).sort((a, b) => ORDER[a.status] - ORDER[b.status] || b.startDate.localeCompare(a.startDate));
  }, [rows]);

  const close = () => setDialog(null);
  const upsert = (row, msg) => { setRows((r) => (r.some((x) => x.id === row.id) ? r.map((x) => (x.id === row.id ? row : x)) : [row, ...r])); close(); setRowError(''); setNotice(msg); };

  async function togglePause(d) {
    setPausing(d.id); setRowError('');
    try { upsert(await api(`/api/discounts/${d.id}`, { method: 'PATCH', body: { isActive: !d.isActive } }), d.isActive ? 'Discount paused. It is off on Take Orders now.' : 'Discount resumed.'); }
    catch (e) { setRowError(e.message); }
    setPausing(null);
  }
  const remove = useSubmit(async () => {
    await api(`/api/discounts/${dialog.discount.id}`, { method: 'DELETE' });
    setRows((r) => r.filter((x) => x.id !== dialog.discount.id)); close(); setNotice('Discount deleted.');
  });

  return (
    <>
      <PageHeader title="Discounts" sub="Offers on your menu. Choose what it applies to, the percentage and the dates. It switches on and off by itself.">
        <Button variant="primary" onClick={() => { setNotice(''); setDialog({ type: 'form' }); }}>Add discount</Button>
      </PageHeader>
      {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}
      {rowError && <Alert className="mb-4">{rowError}</Alert>}

      <DataTable head={['Applies to', 'Discount', 'From', 'To', 'Status', '']} emptyText={list.length === 0 ? 'No discounts yet. Click “Add discount”.' : null}>
        {list.map((d) => {
          const [tone, label] = STATUS[d.status];
          return (
            <tr key={d.id}>
              <Td className="font-medium">
                {d.targetName}
                {d.targetType === 'MAIN' && <span className="block text-[13px] font-normal text-graphite">Main category · all its categories</span>}
                {d.targetType === 'ALL' && <span className="block text-[13px] font-normal text-graphite">Whole menu</span>}
                {d.note && <span className="block text-[13px] font-normal text-graphite">{d.note}</span>}
              </Td>
              <Td className="whitespace-nowrap font-semibold">{d.percent}%</Td>
              <Td className="whitespace-nowrap">{dateOnly(d.startDate)}</Td>
              <Td className="whitespace-nowrap">{dateOnly(d.endDate)}</Td>
              <Td><Pill tone={tone}>{label}</Pill></Td>
              <Td className="whitespace-nowrap text-right">
                <span className="inline-flex gap-1.5">
                  <Button size="sm" variant="ghost" onClick={() => { setNotice(''); setDialog({ type: 'form', discount: d }); }}>Edit</Button>
                  {d.status !== 'ENDED' && <Button size="sm" variant="ghost" disabled={pausing === d.id} onClick={() => togglePause(d)}>{d.isActive ? 'Pause' : 'Resume'}</Button>}
                  <Button size="sm" variant="danger" onClick={() => setDialog({ type: 'delete', discount: d })}>Delete</Button>
                </span>
              </Td>
            </tr>
          );
        })}
      </DataTable>

      {dialog?.type === 'form' && <DiscountDialog categories={categories} mainCategories={mainCategories} today={today} discount={dialog.discount} onSaved={upsert} onClose={close} />}
      {dialog?.type === 'delete' && (
        <ConfirmDialog title={`Delete the ${dialog.discount.percent}% discount on ${dialog.discount.targetName}?`} confirmLabel="Delete" danger busy={remove.busy} error={remove.error} onConfirm={remove.submit} onClose={close}>
          Prices go back to normal on Take Orders right away. Orders already sold keep the discount they got. To switch it off for a while instead, use Pause.
        </ConfirmDialog>
      )}
    </>
  );
}
