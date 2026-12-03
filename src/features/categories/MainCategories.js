'use client';
import { useState } from 'react';
import { Alert, Button, Card, ConfirmDialog, Field, Form, Input, Modal, Pill } from '@/components/ui';
import { api } from '@/lib/api-client';
import { DEFAULT_ICON, MAIN_CATEGORY_ICONS } from '@/lib/menu/main-categories.mjs';

function MainCategoryDialog({ main, mains, categories, onSaved, onClose }) {
  const editing = !!main;
  const [name, setName] = useState(main?.name ?? '');
  const [icon, setIcon] = useState(main?.icon ?? DEFAULT_ICON);
  const [picked, setPicked] = useState(() => new Set(main?.categories.map((c) => c.id) ?? []));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const mainName = new Map(mains.map((m) => [m.id, m.name]));
  const toggle = (id) => setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });

  async function submit(e) {
    e.preventDefault(); setBusy(true); setError('');
    try {
      await api(editing ? `/api/main-categories/${main.id}` : '/api/main-categories', { method: editing ? 'PATCH' : 'POST', body: { name, icon: icon.trim() || null, categoryIds: [...picked] } });
      onSaved(editing ? 'Main category updated.' : `${name.trim()} added.`);
    } catch (err) { setError(err.message); setBusy(false); }
  }

  return (
    <Modal title={editing ? `Edit ${main.name}` : 'Add main category'} onClose={onClose}>
      <Form onSubmit={submit}>
        <Field label="Name"><Input required value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Type any name you like" /></Field>
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-1.5 text-sm font-medium text-slate">Icon on the counter tab</legend>
          <div className="flex flex-wrap gap-1.5">
            {MAIN_CATEGORY_ICONS.map((i) => (
              <button type="button" key={i} aria-pressed={icon === i} aria-label={`Icon ${i}`} onClick={() => setIcon(i)}
                className={`grid size-10 cursor-pointer place-items-center rounded-xl text-xl ${icon === i ? 'bg-night ring-2 ring-night' : 'bg-blush ring-1 ring-peach hover:ring-taupe'}`}>{i}</button>
            ))}
          </div>
          <label className="mt-2 flex items-center gap-2 text-sm text-graphite">
            Or type your own emoji
            <Input className="!w-24 text-center text-xl" aria-label="Your own emoji" maxLength={16} value={icon} onChange={(e) => setIcon(e.target.value)} onFocus={(e) => e.target.select()} />
          </label>
        </fieldset>
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-1.5 text-sm font-medium text-slate">Categories inside it ({picked.size} selected)</legend>
          {categories.length === 0 ? <p className="m-0 text-sm text-graphite">No categories yet. You can add them afterwards.</p> : (
            <div className="grid max-h-56 gap-0.5 overflow-auto rounded-xl border border-peach p-2">
              {categories.map((c) => (
                <label key={c.id} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-blush">
                  <input type="checkbox" checked={picked.has(c.id)} onChange={() => toggle(c.id)} className="size-4 accent-night" />
                  <span className="font-medium">{c.name}</span>
                  {c.mainCategoryId && c.mainCategoryId !== main?.id && <span className="ml-auto text-xs text-graphite">now in {mainName.get(c.mainCategoryId)}</span>}
                </label>
              ))}
            </div>
          )}
        </fieldset>
        {error && <Alert>{error}</Alert>}
        <div className="flex justify-end gap-2.5">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </div>
      </Form>
    </Modal>
  );
}

/** The top level of the menu: each business creates, renames and deletes its own, and puts categories in them. */
export default function MainCategories({ mains, categories, canManage, onChanged }) {
  const [dialog, setDialog] = useState(null); // { type: 'form' | 'delete', main? }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');

  const close = () => { setDialog(null); setError(''); };
  const saved = async (msg) => { close(); await onChanged(msg); };

  async function run(fn, msg) {
    setBusy(true); setActionError('');
    try { await fn(); await onChanged(msg); } catch (e) { setActionError(e.message); await onChanged(''); }
    setBusy(false);
  }
  const move = (index, step) => {
    const ids = mains.map((m) => m.id);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    return run(() => api('/api/main-categories', { method: 'PUT', body: { ids } }), 'Tab order saved.');
  };
  async function remove() {
    setBusy(true); setError('');
    try { await api(`/api/main-categories/${dialog.main.id}`, { method: 'DELETE' }); await saved('Main category deleted.'); }
    catch (e) { setError(e.message); }
    setBusy(false);
  }

  const unplaced = categories.filter((c) => !c.mainCategoryId).length;

  return (
    <section aria-labelledby="main-categories" className="mb-8">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="main-categories" className="text-xl font-semibold">Main categories</h2>
          <p className="m-0 text-graphite">The big sides of your menu. They become the large tabs on Take Orders.</p>
        </div>
        {canManage && <Button variant="primary" onClick={() => setDialog({ type: 'form' })}>Add main category</Button>}
      </div>
      {actionError && <Alert className="mb-3">{actionError}</Alert>}

      {mains.length === 0 ? (
        <Card>
          <p className="m-0 font-medium">No main categories yet. Your counter shows one single menu.</p>
          {canManage && <p className="mb-0 mt-1 text-graphite">Press “Add main category” to create your own.</p>}
        </Card>
      ) : (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(280px,1fr))]">
          {mains.map((m, i) => (
            <Card key={m.id} className="flex flex-col gap-3">
              <div className="flex items-start gap-3">
                <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-2xl bg-blush text-2xl ring-1 ring-peach">{m.icon || DEFAULT_ICON}</span>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-[17px] font-semibold">{m.name}</h3>
                  <p className="m-0 text-sm text-graphite">{m.categories.length} categor{m.categories.length === 1 ? 'y' : 'ies'} · {m.productCount} item{m.productCount === 1 ? '' : 's'}</p>
                </div>
                <Pill tone={m.isActive ? 'ok' : 'off'}>{m.isActive ? 'On counter' : 'Hidden'}</Pill>
              </div>
              <div className="flex flex-1 flex-wrap content-start gap-1.5">
                {m.categories.length === 0 ? <span className="text-sm text-graphite">Empty. Press Edit to add categories.</span>
                  : m.categories.map((c) => <span key={c.id} className="rounded-full bg-blush px-2.5 py-0.5 text-[13px] ring-1 ring-peach">{c.name}</span>)}
              </div>
              {canManage && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-blush pt-3">
                  <Button size="sm" variant="ghost" aria-label={`Move ${m.name} earlier`} disabled={busy || i === 0} onClick={() => move(i, -1)}>←</Button>
                  <Button size="sm" variant="ghost" aria-label={`Move ${m.name} later`} disabled={busy || i === mains.length - 1} onClick={() => move(i, 1)}>→</Button>
                  <span className="flex-1" />
                  <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => api(`/api/main-categories/${m.id}`, { method: 'PATCH', body: { isActive: !m.isActive } }), m.isActive ? `${m.name} is now off the counter.` : `${m.name} is back on the counter.`)}>{m.isActive ? 'Hide' : 'Show'}</Button>
                  <Button size="sm" variant="ghost" onClick={() => setDialog({ type: 'form', main: m })}>Edit</Button>
                  <Button size="sm" variant="danger" onClick={() => setDialog({ type: 'delete', main: m })}>Delete</Button>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
      {mains.length > 0 && unplaced > 0 && <p className="mb-0 mt-3 text-sm text-graphite">{unplaced} categor{unplaced === 1 ? 'y is' : 'ies are'} not in any main category yet. Their items appear under “Other” on the counter.</p>}

      {dialog?.type === 'form' && <MainCategoryDialog main={dialog.main} mains={mains} categories={categories} onSaved={saved} onClose={close} />}
      {dialog?.type === 'delete' && (
        <ConfirmDialog title={`Delete ${dialog.main.name}?`} confirmLabel="Delete" danger busy={busy} error={error} onConfirm={remove} onClose={close}>
          Only this main category is deleted. Its {dialog.main.categories.length} categor{dialog.main.categories.length === 1 ? 'y' : 'ies'} and all menu items are kept.
        </ConfirmDialog>
      )}
    </section>
  );
}
