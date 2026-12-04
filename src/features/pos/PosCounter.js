'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Alert, Button, Modal, PageHeader, Pill } from '@/components/ui';
import { useAuth } from '@/components/layout/AuthProvider';
import { api } from '@/lib/api-client';
import { calcOrder, fromMinor, toMinor } from '@/lib/money.mjs';
import { emptyPayForm, payloadOf, readPayForm } from '@/lib/payment-form.mjs';
import { methodLabel } from '@/lib/payments.mjs';
import { PERMISSIONS as P } from '@/lib/permissions/codes.mjs';
import { money } from '@/lib/format';
import usePrinter from '@/features/printing/usePrinter';
import PrintAttentionBanner from '@/features/printing/PrintAttentionBanner';
import PrintReceiptButton from '@/features/printing/PrintReceiptButton';
import PrinterStatusButton from '@/features/printing/PrinterStatusButton';
import MainTabs from './MainTabs';
import CounterKitchenStatus from '@/features/kitchen/CounterKitchenStatus';
import { dealContents, isDeal } from '@/lib/menu/deals.mjs';
import useMainTab from './useMainTab';
import MenuTile, { MENU_GRID } from './MenuTile';
import PaymentPicker from './PaymentPicker';
import ProductArt, { categoryEmoji } from './ProductArt';
import ProductThumb from '@/features/products/ProductThumb';
import PromoBanner from '@/features/promotions/PromoBanner';
import CategoryOfferBanner from '@/features/promotions/CategoryOfferBanner';
import usePricing from '@/features/promotions/usePricing';
import { inTab, menuTabs, resolveTab, visibleProducts } from '@/lib/menu/main-categories.mjs';
import { MAX_MANUAL_DISCOUNT_PERCENT, parseManualDiscountPercent, percentText } from '@/lib/promotions/manual-discount.mjs';

/** crypto.randomUUID needs HTTPS; a tablet on the shop's local network may use plain http. */
function newRequestId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  const b = new Uint8Array(16);
  (globalThis.crypto || { getRandomValues: (a) => a.map(() => Math.floor(Math.random() * 256)) }).getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const STATUS_PILL = { PAID: ['ok', 'Paid'], PARTIAL: ['neutral', 'Partially paid'], UNPAID: ['alert', 'Unpaid'] };
const sum = (rows, key) => fromMinor(rows.reduce((t, r) => t + toMinor(r[key]), 0));

export default function PosCounter({ shopPaper = 80 }) {
  const { can } = useAuth();
  const canPay = can(P.PAYMENTS_RECORD);
  const canPrint = can(P.RECEIPTS_PRINT);

  const [menu, setMenu] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [category, setCategory] = useState('all');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]); // [{ productId, name, priceMinor, qty, max }]
  const [payForm, setPayForm] = useState(emptyPayForm); // how the customer pays: cash and/or JazzCash / Easypaisa / bank (see PaymentPicker)
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null); // confirmed order, shown in the success dialog
  const [discountText, setDiscountText] = useState(''); // special discount in PERCENT typed by the cashier (blank = none)
  const [sheet, setSheet] = useState(false); // phones/tablets: the order slides up from the bottom bar
  const pricing = usePricing(menu?.promotion ?? null, menu?.categoryDiscounts); // menu-wide promotion + this shop's category discounts
  const printerState = usePrinter();
  const requestId = useRef(newRequestId());
  // The order panel (desktop) starts level with the first menu row, i.e. just under the search + category bar.
  const filterRef = useRef(null);
  const [filterH, setFilterH] = useState(0);
  useEffect(() => {
    const el = filterRef.current;
    if (!el) return undefined;
    const measure = () => setFilterH(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const loadMenu = useCallback(async () => {
    try { setMenu(await api('/api/pos/products')); setLoadError(''); } catch (e) { setLoadError(e.message); }
  }, []);
  useEffect(() => { loadMenu(); }, [loadMenu]);

  // Same request id = the same order. Any change to the cart or the payment makes it a different order.
  useEffect(() => { requestId.current = newRequestId(); }, [cart, payForm, discountText]);

  const add = (p) => {
    setError('');
    setCart((c) => {
      const line = c.find((l) => l.productId === p.id);
      if (line) {
        if (p.maxServings !== null && line.qty >= p.maxServings) { setError(`Only ${p.maxServings} ${p.name} can be made with current stock.`); return c; }
        return c.map((l) => (l.productId === p.id ? { ...l, qty: l.qty + 1 } : l));
      }
      return [...c, { productId: p.id, name: p.name, priceMinor: toMinor(p.price), categoryId: p.categoryId, mainCategoryId: p.mainCategoryId ?? null, qty: 1, max: p.maxServings }];
    });
  };
  const setQty = (id, qty) => setCart((c) => c.flatMap((l) => {
    if (l.productId !== id) return [l];
    if (qty < 1) return [];
    if (l.max !== null && qty > l.max) { setError(`Only ${l.max} ${l.name} can be made with current stock.`); return [l]; }
    return [{ ...l, qty: Math.min(qty, 999) }];
  }));

  // Preview only: the server recalculates the discount from its own clock when the order is saved.
  const totals = useMemo(() => {
    const lines = cart.map((l) => ({ unitPriceMinor: l.priceMinor, quantity: l.qty, categoryId: l.categoryId, mainCategoryId: l.mainCategoryId }));
    const { discountMinor: promoDiscountMinor, label: offerLabel } = pricing.price(lines);
    const subtotalMinor = lines.reduce((s, l) => s + l.unitPriceMinor * l.quantity, 0);
    const manual = parseManualDiscountPercent(discountText, subtotalMinor - promoDiscountMinor); // an invalid percentage counts as 0 and blocks Confirm
    return { ...calcOrder(lines, promoDiscountMinor + manual.minor), promoDiscountMinor, offerLabel, manualMinor: manual.minor, manualPercentH: manual.percentH, discountError: manual.error };
  }, [cart, pricing, discountText]);
  // Preview of the payment (change, outstanding, status) and the rows to send. The server re-checks every rule when the order is saved.
  const payRes = useMemo(() => (canPay ? readPayForm(payForm, totals.totalMinor) : { payments: [], pay: null, error: '' }), [canPay, payForm, totals.totalMinor]);

  const catName = useMemo(() => new Map((menu?.categories ?? []).map((c) => [c.id, c.name])), [menu]);
  const inCart = useMemo(() => new Map(cart.map((l) => [l.productId, l.qty])), [cart]);
  const itemCount = cart.reduce((n, l) => n + l.qty, 0);
  const thumbOf = useMemo(() => new Map((menu?.products ?? []).map((p) => [p.id, p])), [menu]);
  // Two-level menu: main category tabs (Cafe, Fast Food...) -> that side's categories -> items. The cart is shared.
  const mainCategories = useMemo(() => menu?.mainCategories ?? [], [menu]);
  const tabs = useMemo(() => menuTabs(mainCategories, menu?.products ?? []), [mainCategories, menu]);
  const [wantedTab, rememberTab] = useMainTab();
  const tab = resolveTab(tabs, wantedTab);
  const pills = useMemo(() => (menu?.categories ?? []).filter((c) => inTab(c, tab, mainCategories)), [menu, tab, mainCategories]);
  const activeCategory = pills.some((c) => c.id === category) ? category : 'all';
  const searchingAll = tabs.length > 0 && search.trim() !== '';
  const products = useMemo(() => visibleProducts(menu?.products ?? [], { tab, category: activeCategory, search, mainCategories }), [menu, tab, activeCategory, search, mainCategories]);
  const emptySide = !search.trim() && activeCategory === 'all' ? tabs.find((t) => t.id === tab)?.name : null; // a side with nothing in it yet
  const chooseTab = (id) => { rememberTab(id); setCategory('all'); setSearch(''); };
  const tabInCart = (id) => cart.reduce((n, l) => { const p = thumbOf.get(l.productId); return p && inTab(p, id, mainCategories) ? n + l.qty : n; }, 0);

  async function confirm() {
    if (busy || cart.length === 0 || payRes.error || totals.discountError) return; // busy guard stops double taps
    setBusy(true); setError('');
    try {
      const { order } = await api('/api/orders', {
        method: 'POST',
        body: { clientRequestId: requestId.current, items: cart.map((l) => ({ productId: l.productId, quantity: l.qty })), payments: canPay ? payloadOf(payRes.payments) : [], ...(totals.manualMinor > 0 ? { discountPercent: percentText(totals.manualPercentH) } : {}) },
      });
      setDone({ order }); // figures shown come from the saved order, so a retried (duplicate) request still shows the truth
      // Receipt printer connected on this counter: print straight away (silent, no dialog). A failure never blocks the sale.
      const live = printerState.api.getSnapshot().config;
      if (canPrint && printerState.api.isDirect(live) && live.autoPrint && printerState.api.getSnapshot().link !== 'blocked') printerState.api.printOrder(order.id).catch(() => {});
      setCart([]); setPayForm(emptyPayForm()); setDiscountText(''); setSheet(false); loadMenu();
    } catch (e) {
      setError(e.message); loadMenu(); // stock may have changed: refresh availability
    }
    setBusy(false);
  }


  const cartPanel = (
    <aside aria-label="Current order" style={{ '--cart-top': `${filterH + 16}px` }} className={`${sheet ? 'fixed inset-x-0 bottom-0 z-40 flex max-h-[90vh] rounded-t-[32px]' : 'hidden'} jamun flex-col overflow-hidden text-white shadow-lift lg:sticky lg:top-[var(--cart-top)] lg:flex lg:max-h-[calc(100vh-var(--cart-top)-1rem)] lg:rounded-[32px]`}>
      <div className="slim-scroll min-h-0 flex-1 overflow-y-auto p-5 pb-3">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-[22px] font-extrabold text-white">Current order {itemCount > 0 && <span className="ml-1.5 rounded-full bg-rose px-2.5 py-0.5 align-middle text-sm font-bold text-night">{itemCount}</span>}</h2>
        <button type="button" onClick={() => setSheet(false)} className="grid h-9 w-9 cursor-pointer place-items-center rounded-full bg-white/10 text-lg lg:hidden" aria-label="Close order">✕</button>
      </div>

      {cart.length === 0 ? (
        <div className="grid justify-items-center gap-2 rounded-3xl border border-dashed border-white/20 px-4 py-8 text-center">
          <ProductArt name="Fresh juice" className="mb-1 h-28 w-28 rounded-full" />
          <p className="font-semibold text-white">Nothing here yet</p>
          <p className="text-sm text-sand/80">Tap any item on the menu to add it.</p>
        </div>
      ) : (
        <ul className="grid gap-2.5">
          {cart.map((l) => {
            const p = thumbOf.get(l.productId);
            return (
              <li key={l.productId} className="grid grid-cols-[3.5rem_1fr_auto] items-center gap-3 rounded-[20px] bg-white/10 p-2">
                <span className="block h-14 w-14 overflow-hidden rounded-xl">
                  <ProductThumb id={l.productId} name={l.name} version={p?.imageVersion} category={catName.get(p?.categoryId) ?? ''} className="h-full w-full" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-white">{l.name}</span>
                  {isDeal(l.name, catName.get(p?.categoryId) ?? '') && dealContents(p?.description).length > 0 && <span className="block break-words text-[12px] leading-snug text-sand/70">{dealContents(p.description).join(' · ')}</span>}
                  <span className="text-[13px] text-sand/80">{pricing.rateFor(l) ? <><s>{money(fromMinor(l.priceMinor))}</s> {money(fromMinor(pricing.salePrice(l.priceMinor, l)))}</> : money(fromMinor(l.priceMinor))} each</span>
                </span>
                <span className="grid justify-items-end gap-1">
                  <b className="text-white">{money(fromMinor(pricing.salePrice(l.priceMinor, l) * l.qty))}</b>
                  <span className="flex items-center rounded-full bg-night/70 p-0.5">
                    <button type="button" aria-label={l.qty === 1 ? `Remove ${l.name}` : `Decrease ${l.name}`} onClick={() => setQty(l.productId, l.qty - 1)} className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-lg hover:bg-rose hover:text-night">{l.qty === 1 ? '🗑' : '−'}</button>
                    <span className="min-w-6 text-center font-bold text-white" aria-live="polite">{l.qty}</span>
                    <button type="button" aria-label={`Increase ${l.name}`} onClick={() => setQty(l.productId, l.qty + 1)} className="grid h-8 w-8 cursor-pointer place-items-center rounded-full text-lg hover:bg-rose hover:text-night">+</button>
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <dl className="mt-4 grid gap-2 border-t border-white/10 pt-4">
        <Row label="Subtotal" value={money(fromMinor(totals.subtotalMinor))} />
        {totals.promoDiscountMinor > 0 && <Row label={`Discount (${totals.offerLabel})`} value={`− ${money(fromMinor(totals.promoDiscountMinor))}`} />}
        {totals.manualMinor > 0 && <Row label={`Special discount (${percentText(totals.manualPercentH)}%)`} value={`− ${money(fromMinor(totals.manualMinor))}`} />}
        <div className="ticket mt-1 flex items-end justify-between gap-3 rounded-2xl bg-rose px-6 py-4 text-night">
          <dt className="font-display text-base font-bold">Order Total</dt>
          <dd className="border-l-2 border-dashed border-night/25 pl-4 text-right">
            {totals.discountMinor > 0 && <span className="block text-sm font-bold leading-none">− {money(fromMinor(totals.discountMinor))}</span>}
            <span className="font-display text-[32px] font-extrabold leading-tight tracking-tight">{money(fromMinor(totals.totalMinor))}</span>
          </dd>
        </div>
      </dl>

      {cart.length > 0 && (
        <div className="mt-4 rounded-[20px] border border-dashed border-sand/40 bg-white/5 p-3.5">
          <label htmlFor="special-discount" className="flex items-center gap-2 text-sm font-semibold text-white"><span aria-hidden>🎁</span>Special discount <span className="font-normal text-sand/70">(regular customer)</span></label>
          <div className="mt-2 flex items-center gap-2">
            <span className="rounded-xl bg-sand px-3 py-2.5 text-sm font-bold text-night">%</span>
            <input id="special-discount" type="text" inputMode="decimal" autoComplete="off" maxLength={6} placeholder="0" value={discountText}
              aria-invalid={Boolean(totals.discountError)} aria-describedby="special-discount-help"
              onChange={(e) => { const v = e.target.value; if (/^\d{0,3}(\.\d{0,2})?$/.test(v)) setDiscountText(v); }}
              className="min-w-0 flex-1 rounded-xl border-2 border-transparent bg-white px-3 py-2.5 text-lg font-bold text-night placeholder:text-graphite/50 focus:border-rose focus:outline-none aria-[invalid=true]:border-rose" />
            {discountText && <button type="button" onClick={() => setDiscountText('')} className="cursor-pointer rounded-full px-2 text-sm text-sand/80 hover:text-white" aria-label="Remove special discount">✕</button>}
          </div>
          <p id="special-discount-help" role={totals.discountError ? 'alert' : undefined} className={`mt-1.5 text-[13px] ${totals.discountError ? 'font-semibold text-rose' : 'text-sand/70'}`}>
            {totals.discountError || `Percentage to take off the bill, e.g. 10. Up to ${MAX_MANUAL_DISCOUNT_PERCENT}%.`}
          </p>
        </div>
      )}

      {canPay && cart.length > 0 && <div className="mt-4"><PaymentPicker form={payForm} setForm={setPayForm} dueMinor={totals.totalMinor} result={payRes} tone="dark" /></div>}
      {!canPay && cart.length > 0 && <p className="mt-3 text-[13px] text-sand/80">Your role cannot record payments; the order will be saved as unpaid.</p>}

      {error && <Alert className="mt-3">{error}</Alert>}
      </div>
      <div className="grid gap-2 border-t border-white/10 bg-night/60 px-5 pb-3 pt-3">
        <button type="button" disabled={busy || cart.length === 0 || Boolean(payRes.error) || Boolean(totals.discountError)} onClick={confirm}
          className="cursor-pointer rounded-full bg-sand px-4 py-3.5 font-display text-lg font-extrabold text-night transition enabled:hover:bg-white enabled:active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-40">
          {busy ? 'Confirming…' : 'Confirm order'}
        </button>
        {cart.length > 0 && !busy && <button type="button" onClick={() => { setCart([]); setPayForm(emptyPayForm()); setDiscountText(''); setError(''); }} className="cursor-pointer rounded-full py-1 text-sm text-sand/80 hover:text-white">Clear order</button>}
      </div>
    </aside>
  );

  return (
    <>
      <PageHeader compact title="Take Orders" sub="Tap an item to add it. Enter the cash. Confirm.">
        {canPrint && <PrinterStatusButton shopPaper={shopPaper} />}
      </PageHeader>
      {canPrint && <PrintAttentionBanner />}
      <CounterKitchenStatus refreshKey={done?.order.id} />
      {loadError && <Alert className="mb-4">{loadError}</Alert>}
      <PromoBanner promotion={pricing.promotion} upcoming={pricing.upcoming} className="mb-4" />
      <CategoryOfferBanner running={pricing.running} upcoming={pricing.upcomingDiscounts} className="mb-4" />

      <div ref={filterRef} className="sticky top-0 z-10 -mx-1 mb-4 grid grid-cols-[minmax(0,1fr)] gap-3 bg-blush px-1 pb-2 pt-1">
        {tabs.length > 0 && <MainTabs tabs={tabs} active={searchingAll ? null : tab} onChoose={chooseTab} inCart={tabInCart} />}
        <div className="relative max-w-md">
          <span aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg">🔍</span>
          <input type="search" placeholder="Search the menu…" aria-label="Search items" value={search} onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-full border border-peach bg-white py-3 pl-12 pr-4 font-medium shadow-soft placeholder:text-graphite/60 focus:border-falsa focus:outline-none focus:ring-4 focus:ring-falsa/15" />
        </div>
        {searchingAll ? <p className="m-0 pb-2 text-sm text-graphite" role="status">Searching the whole menu. Clear the search to go back.</p> : (
        <div className="slim-scroll -mx-2 flex gap-2 overflow-x-auto px-2 pb-2 pt-1" role="group" aria-label="Categories">
          {[{ id: 'all', name: 'All' }, ...pills].map((c) => (
            <button type="button" key={c.id} aria-pressed={activeCategory === c.id} onClick={() => setCategory(c.id)}
              className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-full py-1.5 pl-1.5 pr-4 font-semibold transition-colors ${activeCategory === c.id ? 'bg-night text-white' : 'bg-white text-night ring-1 ring-peach hover:bg-mint hover:ring-sand'}`}>
              <span aria-hidden className={`grid size-8 place-items-center rounded-full text-lg leading-none ${activeCategory === c.id ? 'bg-sand' : 'bg-blush'}`}>{c.id === 'all' ? '✨' : categoryEmoji(c.name)}</span>{c.name}
            </button>
          ))}
        </div>
        )}
      </div>

      <div className="grid items-start gap-6 pb-24 lg:grid-cols-[minmax(0,1fr)_370px] lg:pb-0">
        <section aria-label="Menu">
          {!menu && !loadError && <p className="text-graphite">Loading menu…</p>}
          {menu && products.length === 0 && (
            <div className="grid justify-items-center gap-2 rounded-[28px] border border-peach bg-white p-10 text-center shadow-soft">
              <ProductArt name="Fresh juice" className="h-32 w-44 rounded-2xl" />
              <p className="font-semibold">{menu.products.length === 0 ? 'No active menu items yet' : emptySide ? `Nothing in ${emptySide} yet` : 'No items match'}</p>
              <p className="text-graphite">{menu.products.length === 0 ? 'Add items under Menu & Prices.' : emptySide ? 'Put categories under it in Menu Sections, then add items.' : 'Try another word or category.'}</p>
            </div>
          )}

          <div className={MENU_GRID}>
            {products.map((p) => <MenuTile key={p.id} p={p} category={catName.get(p.categoryId) ?? ''} rate={pricing.rateFor(p)} qty={inCart.get(p.id) ?? 0} onAdd={add} />)}
          </div>
        </section>

        {sheet && <button type="button" aria-label="Close order" onClick={() => setSheet(false)} className="fixed inset-0 z-30 bg-night/60 lg:hidden" />}
        {cartPanel}
      </div>

      {/* Phones and small tablets: the order lives in a bar at the bottom, tap to open it. */}
      {itemCount > 0 && !sheet && (
        <button type="button" onClick={() => setSheet(true)} className="jamun fixed inset-x-4 bottom-4 z-20 flex cursor-pointer items-center justify-between rounded-full px-5 py-4 text-white shadow-lift lg:hidden">
          <span className="flex items-center gap-2.5 font-semibold"><span className="grid h-8 min-w-8 place-items-center rounded-full bg-rose px-2 text-night">{itemCount}</span>View order</span>
          <b className="text-lg">{money(fromMinor(totals.totalMinor))}</b>
        </button>
      )}

      {done && (
        <Modal title={`Order #${done.order.orderNo} confirmed`} onClose={() => setDone(null)}>
          <dl className="grid gap-2">
            {Number(done.order.discount) > 0 && <Row label={done.order.discountLabel ? `Discount (${done.order.discountLabel})` : 'Discount'} value={`− ${money(done.order.discount)}`} />}
            <Row label="Order Total" value={<>{Number(done.order.discount) > 0 && <small className="mr-2 text-sm font-bold opacity-75">− {money(done.order.discount)}</small>}{money(done.order.total)}</>} big />
            {done.order.payments.map((p) => <Row key={p.id} label={`${methodLabel(p.method)}${p.reference ? ` (ID ${p.reference})` : ''}`} value={money(p.amountReceived)} />)}
            {done.order.payments.some((p) => p.method === 'CASH') && <Row label="Change Returned" value={money(sum(done.order.payments, 'changeReturned'))} big />}
            {done.order.paymentStatus !== 'PAID' && <Row label="Outstanding Amount" value={money(done.order.outstanding)} />}
            <div className="flex items-center justify-between"><dt className="text-graphite">Payment Status</dt><dd><Pill tone={STATUS_PILL[done.order.paymentStatus][0]}>{STATUS_PILL[done.order.paymentStatus][1]}</Pill></dd></div>
          </dl>
          {canPrint && printerState.direct && printerState.status.message && <p role={printerState.status.state === 'error' ? 'alert' : 'status'} className="mt-4 text-[13.5px] font-medium">{printerState.status.message}</p>}
          <div className="mt-5 flex flex-wrap justify-end gap-2.5">
            <Link href={`/orders/${done.order.id}`} className="inline-flex items-center rounded-full border border-peach px-5 py-2 font-semibold hover:bg-blush">View order</Link>
            {canPrint && <PrintReceiptButton orderId={done.order.id} autoprint label={printerState.direct ? 'Print again' : 'Print receipt'} />}
            <Button variant="accent" onClick={() => setDone(null)}>New order</Button>
          </div>
        </Modal>
      )}
    </>
  );
}

/** Label/value line. Inherits its colours, so it reads on the dark order panel and in the light dialog. */
function Row({ label, value, big }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="opacity-75">{label}</dt>
      <dd className={big ? 'text-xl font-bold' : 'font-semibold'}>{value}</dd>
    </div>
  );
}
