import Link from 'next/link';
import { Alert, Card, DataTable, PageHeader, Pill, StatCard, Td } from '@/components/ui';
import { OrderStatusPills } from '@/features/orders/OrderStatusPills';
import OrderNo from '@/features/orders/OrderNo';
import RangeFilter from './RangeFilter';
import SalesChart from './SalesChart';
import { dateTime, money } from '@/lib/format';
import { METHOD_LABEL, PAYMENT_METHODS } from '@/lib/payments.mjs';

export default function Dashboard({ data: d, rangeError }) {
  const rangeText = d.range.from === d.range.to ? d.range.from : `${d.range.from} to ${d.range.to}`;
  const before = d.range.days === 1 ? 'the day before' : `the ${d.range.days} days before`;
  const delta = (p) => (p === null ? 'nothing earlier to compare' : `${p > 0 ? '▲ up' : p < 0 ? '▼ down' : '■ same'} ${p === 0 ? '' : `${Math.abs(p)}% `}vs ${before}`);
  const empty = d.current.orders === 0 && d.cancelled === 0;

  return (
    <>
      <PageHeader title="Sales Summary" sub={`${d.range.label} · ${rangeText}`} />
      {rangeError && <Alert className="mb-4">{rangeError} Showing today instead.</Alert>}
      <RangeFilter range={d.range} />

      <div className="mb-2 grid gap-4 sm:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <StatCard tone="jamun" label="Total sales" value={money(d.current.sales)} hint={delta(d.change.sales)} />
        <StatCard tone="pista" label="Orders" value={d.current.orders} hint={d.cancelled ? `${d.cancelled} cancelled (not counted)` : delta(d.change.orders)} />
        <StatCard tone="guava" label="Money received" value={money(d.current.received)} hint={d.current.unpaid > 0 ? `${money(d.current.unpaid)} not paid yet` : 'Everything was paid'} />
        <StatCard label="Average per order" value={money(d.current.average)} hint={`Before: ${money(d.previous.average)}`} />
      </div>
      <p className="mb-4 text-[13px] text-graphite">Cancelled orders are never counted as sales.</p>

      {d.expenses && (
        <section className="mb-6" aria-label="Money spent">
          <div className="mb-2 grid gap-4 sm:grid-cols-3">
            <StatCard label="Spent on stock" value={money(d.expenses.stock)} hint="Ingredients and supplies you bought" />
            <StatCard label="Other expenses" value={money(d.expenses.other)} hint="Rent, bills, salaries and so on" />
            <StatCard label="Received minus spent" value={money(d.expenses.left)} hint={d.expenses.cash > 0 ? `${money(d.expenses.cash)} of the spending was paid in cash` : 'Money received less money spent'} />
          </div>
          <p className="text-[13px] text-graphite">Received minus spent is a cash view, not your profit: stock you bought but have not used yet is counted as spent. <Link href="/expenses" className="font-medium underline">See all expenses →</Link></p>
        </section>
      )}

      {d.current.discount > 0 && (
        <Card className="mb-6">
          <h2 className="mb-3 text-xl font-bold">Discounts given</h2>
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ['Sales before discount', money(d.current.subtotal)],
              ['Menu discount', `− ${money(d.current.menuDiscount)}`],
              ['Special discount', `− ${money(d.current.specialDiscount)}`],
              ['Total sales after discount', money(d.current.sales)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-blush px-4 py-3">
                <dt className="text-[13px] font-semibold text-graphite">{label}</dt>
                <dd className="font-display text-2xl font-extrabold tracking-tight">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}

      {d.current.received > 0 && (
        <Card className="mb-6">
          <h2 className="mb-3 text-xl font-bold">How customers paid</h2>
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {PAYMENT_METHODS.map((m) => (
              <div key={m} className="rounded-2xl bg-blush px-4 py-3">
                <dt className="text-[13px] font-semibold text-graphite">{m === 'CASH' ? 'Cash (in the drawer)' : METHOD_LABEL[m]}</dt>
                <dd className="font-display text-2xl font-extrabold tracking-tight">{money(d.byMethod[m])}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}

      {empty ? (
        <Card className="mb-6">
          <p className="mb-2 text-graphite">No orders in this period. When you take orders, your sales and graph will show here.</p>
          <p className="font-semibold">New here? Set up in this order:</p>
          <ol className="mt-1 list-decimal pl-5">
            <li><Link href="/ingredients" className="underline">Stock</Link>: add your ingredients, cups and supplies</li>
            <li><Link href="/products" className="underline">Menu &amp; Prices</Link>: add what you sell</li>
            <li><Link href="/staff" className="underline">My Team</Link>: give your cashiers and managers their logins</li>
            <li><Link href="/pos" className="underline">Take Orders</Link>: make your first sale</li>
          </ol>
        </Card>
      ) : (
        <div className="mb-6 grid gap-5 lg:grid-cols-[2fr_1fr]">
          <Card>
            <h2 className="mb-3 text-xl font-bold">Sales {d.chart.bucket === 'hour' ? 'hour by hour' : `by ${d.chart.bucket}`}</h2>
            <SalesChart points={d.chart.points} bucket={d.chart.bucket} />
          </Card>
          <Card>
            <h2 className="mb-3 text-xl font-bold">Most sold items</h2>
            {d.bestSellers.length === 0 ? <p className="text-graphite">Nothing sold yet.</p> : (
              <ol className="grid gap-3.5">
                {d.bestSellers.map((b, i) => (
                  <li key={b.name} className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-3">
                    <b className={`grid size-9 place-items-center rounded-full font-display ${i === 0 ? 'bg-night text-sand' : i < 3 ? 'bg-sand text-night' : 'bg-blush text-graphite'}`}>{i + 1}</b>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{b.name}</span>
                      <span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-blush"><span className="block h-full rounded-full bg-falsa" style={{ width: `${Math.round((b.qty / Math.max(...d.bestSellers.map((x) => x.qty), 1)) * 100)}%` }} /></span>
                    </span>
                    <span className="text-right leading-tight"><b>{b.qty} sold</b><br /><small className="text-graphite">{money(b.revenue)}</small></span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      )}

      <h2 className="mb-3 text-xl font-bold">Orders in this period</h2>
      <DataTable head={['Order', 'Date & time', 'Total', 'Status', '']} emptyText={d.recent.length ? undefined : 'No orders in this period.'}>
        {d.recent.map((o) => (
          <tr key={o.id}>
            <Td><OrderNo no={o.orderNo} date={o.businessDate} /></Td><Td>{dateTime(o.createdAt)}</Td><Td>{money(o.total)}</Td>
            <Td><OrderStatusPills order={o} /></Td>
            <Td className="text-right"><Link href={`/orders/${o.id}`} className="font-medium underline">Details</Link></Td>
          </tr>
        ))}
      </DataTable>
      <p className="mb-8 mt-2 text-right"><Link href="/orders" className="font-medium underline">See all orders →</Link></p>

      <h2 className="mb-1 text-xl font-bold">Running low on stock</h2>
      <p className="mb-3 text-[13px] text-graphite">What you have right now. This does not change with the date you pick.</p>
      <div className="grid gap-5 md:grid-cols-2">
        <StockList title="Finished (0 left)" tone="alert" rows={d.inventory.out} count={d.inventory.outCount} empty="Nothing has run out." />
        <StockList title="Almost finished" tone="neutral" rows={d.inventory.low} count={d.inventory.lowCount} empty="Nothing is running low." />
      </div>
    </>
  );
}

function StockList({ title, tone, rows, count, empty }) {
  return (
    <Card>
      <div className="mb-2 flex items-center justify-between"><h3 className="font-semibold">{title}</h3><Pill tone={count ? tone : 'ok'}>{count}</Pill></div>
      {rows.length === 0 ? <p className="text-graphite">{empty}</p> : (
        <ul className="grid gap-1.5">
          {rows.map((r) => <li key={r.id} className="flex flex-wrap justify-between gap-x-3 rounded-xl bg-blush px-3 py-2"><span>{r.name}</span><span className="text-graphite">{r.stock} {r.unit} left (reorder at {r.minStock})</span></li>)}
        </ul>
      )}
      {count > rows.length && <p className="mt-2 text-[13px]"><Link href="/ingredients" className="underline">See all {count}</Link></p>}
    </Card>
  );
}
