'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Button, ConfirmDialog, DataTable, Input, PageHeader, Pill, Select, Td } from '@/components/ui';
import { useAuth } from '@/components/layout/AuthProvider';
import { api } from '@/lib/api-client';
import { money } from '@/lib/format';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import ProductFormDialog from './ProductFormDialog';
import RecipeDialog from './RecipeDialog';
import ProductPictureDialog from './ProductPictureDialog';
import ProductThumb from './ProductThumb';
import { dealContents, isDeal } from '@/lib/menu/deals.mjs';
import PromoBanner from '@/features/promotions/PromoBanner';
import usePromotion from '@/features/promotions/usePromotion';
import { toMinor, fromMinor } from '@/lib/money.mjs';

export default function ProductsManager({ promotion = null }) {
  const { can } = useAuth();
  const promo = usePromotion(promotion);
  const canManage = can(P.PRODUCTS_MANAGE);
  const canSeeRecipe = can(P.RECIPES_VIEW);
  const canEditRecipe = can(P.RECIPES_MANAGE);

  const [items, setItems] = useState(null);
  const [categories, setCategories] = useState([]);
  const [mains, setMains] = useState([]);
  const [main, setMain] = useState('');
  const [loadError, setLoadError] = useState('');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [dialog, setDialog] = useState(null); // { type: 'form' | 'recipe' | 'delete', product? }
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try { setItems(await api('/api/products')); setLoadError(''); } catch (e) { setLoadError(e.message); }
  }, []);
  useEffect(() => {
    load();
    if (can(P.CATEGORIES_VIEW)) {
      api('/api/categories').then(setCategories).catch(() => {});
      api('/api/main-categories').then(setMains).catch(() => {});
    }
  }, [load, can]);

  const rows = useMemo(() => (items || []).filter((p) =>
    p.name.toLowerCase().includes(q.toLowerCase()) && (!main || (main === 'none' ? !p.mainCategoryId : p.mainCategoryId === main)) && (!cat || (cat === 'none' ? !p.categoryId : p.categoryId === cat))), [items, q, main, cat]);

  const close = () => { setDialog(null); setError(''); };
  const saved = async (msg) => { close(); setNotice(msg); await load(); };

  // The success message floats over the page (the menu list is long), then clears itself.
  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  async function toggle(p) {
    try { await api(`/api/products/${p.id}`, { method: 'PATCH', body: { isActive: !p.isActive } }); await load(); }
    catch (e) { setLoadError(e.message); }
  }
  async function remove() {
    const { id, name } = dialog.product;
    setBusy(true); setError('');
    try {
      await api(`/api/products/${id}`, { method: 'DELETE' });
      setItems((list) => list?.filter((p) => p.id !== id) ?? list); // the row disappears at once
      await saved(`${name} was permanently deleted.`);
    } catch (e) { setError(e.message); load(); } // e.g. already deleted from another device: refresh the list
    setBusy(false);
  }

  const head = ['', 'Item', 'Category', 'Price', ...(canSeeRecipe ? ['Cost', 'Margin'] : []), 'Status', ''];

  return (
    <>
      <PageHeader title="Menu & Prices" sub="What you sell, its price, and the stock each serving uses.">
        <Input className="w-48" placeholder="Search menu" value={q} onChange={(e) => setQ(e.target.value)} />
        {mains.length > 0 && (
          <Select className="w-48" value={main} onChange={(e) => { setMain(e.target.value); setCat(''); }} aria-label="Filter by main category">
            <option value="">All main categories</option>
            <option value="none">Not in a main category</option>
            {mains.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </Select>
        )}
        <Select className="w-44" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filter by category">
          <option value="">All categories</option>
          <option value="none">Uncategorised</option>
          {categories.filter((c) => !main || (main === 'none' ? !c.mainCategoryId : c.mainCategoryId === main)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        {canManage && <Button variant="primary" onClick={() => setDialog({ type: 'form' })}>Add item</Button>}
      </PageHeader>
      <PromoBanner promotion={promo.promotion} upcoming={promo.upcoming} className="mb-4" />
      {notice && <Alert tone="success" className="fixed bottom-4 right-4 z-20 max-w-sm shadow-lg">{notice}</Alert>}
      {loadError && <Alert className="mb-4">{loadError}</Alert>}

      <DataTable head={head} emptyText={!items ? (loadError ? '' : 'Loading…') : rows.length === 0 ? 'No menu items found.' : null}>
        {rows.map((p) => {
          const margin = p.price > 0 && p.recipeLines > 0 ? Math.round(((p.price - p.cost) / p.price) * 100) : null;
          return (
            <tr key={p.id} className={p.isActive ? '' : '[&>td:not(:last-child)]:opacity-60'}>
              <Td className="w-16 !pr-0">
                {canManage
                  ? <button type="button" aria-label={`Picture for ${p.name}`} title={p.imageVersion ? 'Change picture' : 'Add picture'} onClick={() => setDialog({ type: 'picture', product: p })} className="block rounded-lg ring-peach hover:ring-4"><ProductThumb id={p.id} name={p.name} version={p.imageVersion} category={p.categoryName ?? ''} className="size-11 rounded-lg" /></button>
                  : <ProductThumb id={p.id} name={p.name} version={p.imageVersion} category={p.categoryName ?? ''} className="size-11 rounded-lg" />}
              </Td>
              <Td className="font-medium">
                <span className="whitespace-nowrap">{p.name}</span>
                {isDeal(p.name, p.categoryName) && dealContents(p.description).length > 0 && <span className="block min-w-[14rem] max-w-xs text-[12.5px] font-normal text-graphite">{dealContents(p.description).join(' · ')}</span>}
              </Td>
              <Td className="whitespace-nowrap">
                {p.categoryName || '—'}
                {p.mainCategoryName && <span className="block text-[12.5px] text-graphite">{p.mainCategoryName}</span>}
              </Td>
              <Td className="whitespace-nowrap">
                {promo.percent ? (
                  <span className="inline-flex items-baseline gap-2">
                    <b>{money(fromMinor(promo.salePrice(toMinor(p.price))))}</b>
                    <s className="text-[13px] text-graphite" aria-label="regular price">{money(p.price)}</s>
                  </span>
                ) : money(p.price)}
              </Td>
              {canSeeRecipe && <Td className="whitespace-nowrap">{p.recipeLines > 0 ? money(p.cost) : <Pill tone="off">No recipe</Pill>}</Td>}
              {canSeeRecipe && <Td>{margin !== null ? `${margin}%` : '—'}</Td>}
              <Td><Pill tone={p.isActive && !p.mainCategoryHidden ? 'ok' : 'off'}>{!p.isActive ? 'Hidden' : p.mainCategoryHidden ? 'Section hidden' : 'On menu'}</Pill></Td>
              <Td>
                <div className="flex justify-end gap-1.5 whitespace-nowrap">
                  {canSeeRecipe && <Button size="sm" variant="accent" onClick={() => setDialog({ type: 'recipe', product: p })}>Recipe</Button>}
                  {canManage && <Button size="sm" variant="ghost" onClick={() => toggle(p)}>{p.isActive ? 'Hide' : 'Show'}</Button>}
                  {canManage && <Button size="sm" variant="ghost" onClick={() => setDialog({ type: 'form', product: p })}>Edit</Button>}
                  {canManage && <Button size="sm" variant="danger" onClick={() => setDialog({ type: 'delete', product: p })}>Delete</Button>}
                </div>
              </Td>
            </tr>
          );
        })}
      </DataTable>

      {dialog?.type === 'form' && <ProductFormDialog product={dialog.product} categories={categories} mains={mains} onSaved={saved} onClose={close} />}
      {dialog?.type === 'picture' && <ProductPictureDialog product={dialog.product} onChanged={load} onClose={close} />}
      {dialog?.type === 'recipe' && <RecipeDialog product={dialog.product} canEdit={canEditRecipe} onSaved={saved} onClose={close} />}
      {dialog?.type === 'delete' && (
        <ConfirmDialog title={`Delete ${dialog.product.name}?`} confirmLabel="Delete permanently" danger busy={busy} error={error} onConfirm={remove} onClose={close}>
          This permanently deletes the item, its recipe and its picture. It cannot be undone. Past orders, receipts and sales figures stay as they are.
          {dialog.product.isActive && <span className="mt-2 block">To only stop selling it for now, cancel and use Hide instead.</span>}
        </ConfirmDialog>
      )}
    </>
  );
}
