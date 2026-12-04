'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Alert, Button, ButtonLink, Card, ConfirmDialog, Field, Form, Input, Modal, PageHeader, Pill } from '@/components/ui';
import { api } from '@/lib/api-client';

function StationDialog({ station, data, onSaved, onClose }) {
  const [form, setForm] = useState(() => ({ name: station?.name ?? '', isActive: station?.isActive ?? true, warnAfterMin: station?.warnAfterMin ?? 5, lateAfterMin: station?.lateAfterMin ?? 10 }));
  const [mains, setMains] = useState(() => new Set(station?.mainCategoryIds ?? []));
  const [cats, setCats] = useState(() => new Set(station?.categoryIds ?? []));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const flip = (setter) => (id) => setter((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const ownerOf = (key, id) => data.stations.find((s) => s.id !== station?.id && s[key].includes(id))?.name;

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api(station ? `/api/kitchen/stations/${station.id}` : '/api/kitchen/stations', { method: station ? 'PATCH' : 'POST', body: { ...form, mainCategoryIds: [...mains], categoryIds: [...cats] } });
      onSaved(station ? 'Station updated.' : `${form.name.trim()} added. New orders for its items will now reach the kitchen screen.`);
    } catch (err) { setError(err.message); setBusy(false); }
  }

  const row = (id, label, checked, onChange, note, disabled) => (
    <label key={id} className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-blush ${disabled ? 'opacity-60' : ''}`}>
      <input type="checkbox" className="size-5 accent-night" checked={checked} disabled={disabled} onChange={() => onChange(id)} />
      <span className="font-medium">{label}</span>
      {note && <span className="ml-auto text-right text-xs text-graphite">{note}</span>}
    </label>
  );

  return (
    <Modal title={station ? `Edit ${station.name}` : 'Add kitchen station'} onClose={onClose}>
      <Form onSubmit={submit}>
        <Field label="Station name"><Input required minLength={2} maxLength={80} value={form.name} onChange={set('name')} placeholder="For example: Grill Kitchen" /></Field>
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-1.5 text-sm font-semibold text-slate">What does this station cook?</legend>
          <div className="slim-scroll grid max-h-64 gap-0.5 overflow-auto rounded-xl border border-peach p-2">
            {data.mainCategories.length === 0 && data.categories.length === 0 && <p className="m-0 p-2 text-sm text-graphite">Your menu has no sections yet. Add them under Menu Sections first.</p>}
            {data.mainCategories.map((m) => {
              const other = ownerOf('mainCategoryIds', m.id);
              return row(m.id, `${m.icon ?? ''} ${m.name} (whole main category)`.trim(), mains.has(m.id), flip(setMains), !mains.has(m.id) && other ? `now at ${other}` : '');
            })}
            {data.categories.map((c) => {
              const covered = c.mainCategoryId && mains.has(c.mainCategoryId);
              const other = ownerOf('categoryIds', c.id);
              return row(c.id, c.name, cats.has(c.id), flip(setCats), !cats.has(c.id) && other ? `now at ${other}` : covered ? 'already included above' : '');
            })}
          </div>
          <p className="m-0 mt-1.5 text-xs text-graphite">Anything not ticked on any station does not go to a kitchen screen. A single category ticked on another station is cooked there.</p>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Timer turns amber after (min)"><Input type="number" min={1} max={239} required value={form.warnAfterMin} onChange={set('warnAfterMin')} /></Field>
          <Field label="Timer turns red after (min)"><Input type="number" min={2} max={240} required value={form.lateAfterMin} onChange={set('lateAfterMin')} /></Field>
        </div>
        <label className="flex cursor-pointer items-center gap-2.5 font-semibold">
          <input type="checkbox" className="size-5 accent-night" checked={form.isActive} onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))} />
          Station is on (receives new orders)
        </label>
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2.5"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving…' : 'Save station'}</Button></div>
      </Form>
    </Modal>
  );
}

export default function KitchenSetup() {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [dialog, setDialog] = useState(null); // { type: 'edit' | 'delete', station? }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setData(await api('/api/kitchen/stations')); setLoadError(''); } catch (e) { setLoadError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const saved = async (message) => { setDialog(null); setNotice(message); await load(); router.refresh(); }; // refresh: the sidebar and counter learn the shop now has a kitchen
  const open = (type, station) => { setError(''); setNotice(''); setDialog({ type, station }); };

  async function remove() {
    setBusy(true); setError('');
    try { await api(`/api/kitchen/stations/${dialog.station.id}`, { method: 'DELETE' }); await saved('Station deleted.'); } catch (e) { setError(e.message); }
    setBusy(false);
  }

  async function assign(person, stationId, on) {
    const stationIds = on ? [...person.stationIds, stationId] : person.stationIds.filter((id) => id !== stationId);
    setBusy(true); setNotice(''); setLoadError('');
    try { await api(`/api/kitchen/staff/${person.userId}`, { method: 'PUT', body: { stationIds } }); await load(); setNotice(`Saved for ${person.name}.`); } catch (e) { setLoadError(e.message); }
    setBusy(false);
  }

  const names = (s) => [...data.mainCategories.filter((m) => s.mainCategoryIds.includes(m.id)).map((m) => m.name), ...data.categories.filter((c) => s.categoryIds.includes(c.id)).map((c) => c.name)];

  return (
    <>
      <PageHeader title="Kitchen setup" sub="Choose which kitchens need a screen and what each one cooks.">
        <ButtonLink href="/kitchen">← Kitchen screen</ButtonLink>
        <Button variant="primary" disabled={!data} onClick={() => open('edit')}>Add station</Button>
      </PageHeader>
      {notice && <Alert tone="success" className="mb-4">{notice}</Alert>}
      {loadError && <Alert className="mb-4">{loadError}</Alert>}
      {!data && !loadError && <p className="text-graphite">Loading…</p>}

      {data && data.stations.length === 0 && (
        <Card className="grid justify-items-center gap-2 py-12 text-center">
          <p className="m-0 text-xl font-semibold">No kitchen station yet</p>
          <p className="m-0 max-w-md text-graphite">Add one only for a kitchen that is away from the counter. Items made at the counter need no station.</p>
        </Card>
      )}

      {data && data.stations.length > 0 && (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))]">
          {data.stations.map((s) => (
            <Card key={s.id} className="grid content-start gap-3">
              <div className="flex items-start justify-between gap-3"><h2 className="m-0 break-words text-xl font-bold">{s.name}</h2><Pill tone={s.isActive ? 'ok' : 'off'}>{s.isActive ? 'On' : 'Off'}</Pill></div>
              <div>
                <p className="m-0 mb-1.5 text-sm font-semibold text-slate">Cooks</p>
                {names(s).length ? <div className="flex flex-wrap gap-1.5">{names(s).map((n, i) => <Pill key={`${n}-${i}`}>{n}</Pill>)}</div> : <p className="m-0 text-sm font-semibold text-berry">Nothing chosen yet, so no order reaches this station.</p>}
              </div>
              <p className="m-0 text-sm text-graphite">Timer: amber after {s.warnAfterMin} min, red after {s.lateAfterMin} min</p>
              <div className="flex gap-2"><Button size="sm" onClick={() => open('edit', s)}>Edit</Button><Button size="sm" variant="danger" onClick={() => open('delete', s)}>Delete</Button></div>
            </Card>
          ))}
        </div>
      )}

      {data && (
        <>
          <h2 className="mb-3 mt-9 text-xl font-semibold">Kitchen team</h2>
          {data.staff.length === 0 ? (
            <Card><p className="m-0">No kitchen login yet. Go to <Link className="font-semibold underline" href="/staff">My Team</Link>, press <b>Add staff</b> and choose the role <b>Kitchen Staff</b>. Use that login on the kitchen phone, tablet or screen.</p></Card>
          ) : (
            <div className="grid gap-3">
              {data.staff.map((person) => (
                <Card key={person.userId} className="flex flex-wrap items-center gap-x-6 gap-y-2">
                  <b className="min-w-40">{person.name}</b>
                  {data.stations.map((s) => (
                    <label key={s.id} className="flex cursor-pointer items-center gap-2">
                      <input type="checkbox" className="size-5 accent-night" disabled={busy} checked={person.stationIds.includes(s.id)} onChange={(e) => assign(person, s.id, e.target.checked)} />{s.name}
                    </label>
                  ))}
                  <small className="text-graphite">{person.stationIds.length === 0 ? 'Nothing ticked: sees all stations' : 'Sees only the ticked stations'}</small>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      {dialog?.type === 'edit' && <StationDialog station={dialog.station} data={data} onSaved={saved} onClose={() => setDialog(null)} />}
      {dialog?.type === 'delete' && (
        <ConfirmDialog title={`Delete ${dialog.station.name}?`} confirmLabel="Delete station" danger busy={busy} error={error} onConfirm={remove} onClose={() => setDialog(null)}>
          New orders will no longer reach this kitchen. Menu items and past orders are not touched. Staff limited only to this station will then see all stations.
        </ConfirmDialog>
      )}
    </>
  );
}
