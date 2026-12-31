// Turns plain database rows into the readable sheets of the owner's data copy. PURE: no database, no Next.js.
// Only fields that exist in the schema are used. Nothing sensitive is accepted here: no password hashes, tokens, e-mails of staff.
// Input rows are plain objects (money as numbers, dates as Date objects); the service (modules/exports/service.js) fetches them.

const dayText = (d) => d.toISOString().slice(0, 10);
const LABEL = {
  order: { COMPLETED: 'Completed', CANCELLED: 'Cancelled' },
  pay: { PAID: 'Paid', PARTIAL: 'Partly paid', UNPAID: 'Unpaid' },
  method: { CASH: 'Cash', JAZZCASH: 'JazzCash', EASYPAISA: 'Easypaisa', BANK_TRANSFER: 'Bank transfer' },
  source: { MANUAL: 'Entered by hand', STOCK_PURCHASE: 'Stock purchase' },
  kind: { INGREDIENT: 'Ingredient', MATERIAL: 'Supply / material' },
  move: { OPENING: 'Opening stock', PURCHASE: 'Purchase', USAGE: 'Used in a sale', WASTAGE: 'Wastage', ADJUSTMENT: 'Stock count correction', ORDER_CANCEL: 'Returned (cancelled order)', PURCHASE_REVERSAL: 'Purchase reversed' },
};
const nice = (map, v) => map[v] ?? (v ? String(v) : '');
const yesNo = (b) => (b ? 'Yes' : 'No');
const minor = (n) => Math.round(Number(n || 0) * 100); // exact paisa, so sums never drift
const fromMinor = (m) => m / 100;

export function buildSheets({ business, generatedAt, range, data, offsetMin = 300 }) {
  const { orders, items, payments, expenses, products, categories, mainCategories, ingredients, movements, suppliers, recipes } = data;
  const orderByNo = new Map(orders.map((o) => [o.id, o]));

  // ---- Orders -------------------------------------------------------------------------------------------------------------
  const itemsByOrder = new Map();
  for (const it of items) { if (!orderByNo.has(it.orderId)) continue; (itemsByOrder.get(it.orderId) ?? itemsByOrder.set(it.orderId, []).get(it.orderId)).push(it); }
  const ordersSheet = {
    name: 'Orders', title: `Orders - ${business.name}`, totalLabel: 'Total of the rows shown',
    note: `${range.label}. Tip: click the Status filter and untick "Cancelled" so the Total row shows real sales. Order # restarts at 1 every day.`,
    columns: [
      { header: 'Order #', type: 'id', width: 9 }, { header: 'Date', type: 'date', width: 14 }, { header: 'Time', type: 'datetime', width: 19 },
      { header: 'Status', type: 'status', width: 12 }, { header: 'Payment', type: 'status', width: 12 }, { header: 'Cashier', type: 'text', width: 16 },
      { header: 'Items', type: 'text', width: 46 }, { header: 'Subtotal', type: 'money', width: 13, total: true }, { header: 'Discount', type: 'money', width: 11, total: true },
      { header: 'Discount name', type: 'text', width: 16 }, { header: 'Total', type: 'money', width: 13, total: true }, { header: 'Paid', type: 'money', width: 13, total: true },
      { header: 'Balance due', type: 'money', width: 13, total: true }, { header: 'Remarks', type: 'text', width: 30 }, { header: 'Cancel reason', type: 'text', width: 24 }, { header: 'System order no.', type: 'id', width: 11 },
    ],
    rows: orders.map((o) => {
      const lines = (itemsByOrder.get(o.id) ?? []).map((i) => `${i.quantity} x ${i.name}`).join(', ');
      const cancelled = o.status === 'CANCELLED';
      return [o.dailyNo, o.businessDate, o.createdAt, nice(LABEL.order, o.status), nice(LABEL.pay, o.paymentStatus), o.cashierName, lines,
        o.subtotal, o.discount, o.discountLabel, o.total, o.amountPaid, cancelled ? 0 : Math.max(0, fromMinor(minor(o.total) - minor(o.amountPaid))), o.remarks, o.cancelReason, o.orderNo];
    }),
  };

  // ---- Order items ----------------------------------------------------------------------------------------------------------
  const itemsSheet = {
    name: 'Order Items', title: `Items sold - ${business.name}`, note: `${range.label}. One row per item on each order.`,
    columns: [{ header: 'Date', type: 'date', width: 14 }, { header: 'Order #', type: 'id', width: 9 }, { header: 'Order status', type: 'status', width: 13 }, { header: 'Item', type: 'text', width: 34 }, { header: 'Unit price', type: 'money', width: 13 }, { header: 'Quantity', type: 'int', width: 10, total: true }, { header: 'Line total', type: 'money', width: 14, total: true }],
    rows: items.filter((i) => orderByNo.has(i.orderId)).map((i) => { const o = orderByNo.get(i.orderId); return [o.businessDate, o.dailyNo, nice(LABEL.order, o.status), i.name, i.unitPrice, i.quantity, i.lineTotal]; })
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]),
  };

  // ---- Payments -------------------------------------------------------------------------------------------------------------
  const paymentsSheet = {
    name: 'Payments', title: `Payments received - ${business.name}`, note: `${range.label}. How customers paid (cash or online transfers into your own accounts).`,
    columns: [{ header: 'Date', type: 'date', width: 14 }, { header: 'Time', type: 'datetime', width: 19 }, { header: 'Order #', type: 'id', width: 9 }, { header: 'Method', type: 'status', width: 15 }, { header: 'Transaction ID', type: 'text', width: 22 }, { header: 'Handed over', type: 'money', width: 14, total: true }, { header: 'Counted for order', type: 'money', width: 16, total: true }, { header: 'Change given', type: 'money', width: 13, total: true }],
    rows: payments.filter((p) => orderByNo.has(p.orderId)).map((p) => { const o = orderByNo.get(p.orderId); return [o.businessDate, p.createdAt, o.dailyNo, nice(LABEL.method, p.method), p.reference, p.amountReceived, p.amountApplied, p.changeReturned]; })
      .sort((a, b) => a[1] - b[1]),
  };

  // ---- Expenses -------------------------------------------------------------------------------------------------------------
  const expensesSheet = {
    name: 'Expenses', title: `Expenses - ${business.name}`, note: `${range.label}. Tip: untick "Voided" in the Status filter so the Total row shows real spending.`,
    columns: [{ header: 'Date', type: 'date', width: 14 }, { header: 'Category', type: 'text', width: 22 }, { header: 'Amount', type: 'money', width: 14, total: true }, { header: 'Paid by', type: 'status', width: 15 }, { header: 'Source', type: 'text', width: 17 }, { header: 'Note', type: 'text', width: 34 }, { header: 'Supplier', type: 'text', width: 22 }, { header: 'Entered by', type: 'text', width: 18 }, { header: 'Status', type: 'status', width: 10 }, { header: 'Void reason', type: 'text', width: 28 }, { header: 'Voided on', type: 'datetime', width: 19 }],
    rows: expenses.map((e) => [e.businessDate, e.categoryName, e.amount, nice(LABEL.method, e.method), nice(LABEL.source, e.source), e.note, e.supplierName, e.createdByName, e.voidedAt ? 'Voided' : 'Active', e.voidReason, e.voidedAt]),
  };

  // ---- Menu -----------------------------------------------------------------------------------------------------------------
  const catById = new Map(categories.map((c) => [c.id, c])), mainById = new Map(mainCategories.map((m) => [m.id, m]));
  const productsSheet = {
    name: 'Menu Items', title: `Menu and prices - ${business.name}`, note: 'Your menu as it is today (not limited to the date range).',
    columns: [{ header: 'Item', type: 'text', width: 34 }, { header: 'Menu section', type: 'text', width: 22 }, { header: 'Main section', type: 'text', width: 20 }, { header: 'Price', type: 'money', width: 13 }, { header: 'On the menu', type: 'status', width: 12 }, { header: 'Description', type: 'text', width: 40 }, { header: 'Added on', type: 'date', width: 14 }],
    rows: products.map((p) => { const c = catById.get(p.categoryId); const m = c ? mainById.get(c.mainCategoryId) : null; return [p.name, c?.name ?? '', m?.name ?? '', p.price, yesNo(p.isActive), p.description, p.createdAt]; }),
  };
  const sectionsSheet = {
    name: 'Menu Sections', title: `Menu sections - ${business.name}`, note: 'Your menu groups as they are today.',
    columns: [{ header: 'Main section', type: 'text', width: 24 }, { header: 'Menu section', type: 'text', width: 26 }, { header: 'Active', type: 'status', width: 10 }],
    rows: [
      ...categories.map((c) => { const m = mainById.get(c.mainCategoryId); return [m?.name ?? '', c.name, yesNo(c.isActive && (m ? m.isActive : true))]; }),
      ...mainCategories.filter((m) => !categories.some((c) => c.mainCategoryId === m.id)).map((m) => [m.name, '', yesNo(m.isActive)]),
    ].sort((a, b) => String(a[0]).localeCompare(String(b[0])) || String(a[1]).localeCompare(String(b[1]))),
  };

  // ---- Stock ----------------------------------------------------------------------------------------------------------------
  const stockSheet = {
    name: 'Stock Items', title: `Stock on hand - ${business.name}`, note: 'Quantities at the moment this file was made.',
    columns: [{ header: 'Item', type: 'text', width: 28 }, { header: 'Type', type: 'text', width: 17 }, { header: 'Unit', type: 'status', width: 8 }, { header: 'In stock', type: 'qty', width: 12 }, { header: 'Reorder level', type: 'qty', width: 13 }, { header: 'Cost per unit', type: 'money', width: 13 }, { header: 'Stock value', type: 'money', width: 14, total: true }, { header: 'Expiry date', type: 'date', width: 14 }, { header: 'Supplier', type: 'text', width: 22 }, { header: 'Active', type: 'status', width: 9 }],
    rows: ingredients.map((g) => [g.name, nice(LABEL.kind, g.kind), g.unit, g.stock, g.minStock, g.costPerUnit, fromMinor(Math.round(Number(g.stock) * minor(g.costPerUnit))), g.expiryDate, g.supplierName, yesNo(g.isActive)]),
  };
  const movementsSheet = {
    name: 'Stock Movements', title: `Stock movements - ${business.name}`, note: `${range.label}. Minus (-) means stock went out.`,
    columns: [{ header: 'Time', type: 'datetime', width: 19 }, { header: 'Item', type: 'text', width: 28 }, { header: 'What happened', type: 'text', width: 26 }, { header: 'Quantity', type: 'qty', width: 12 }, { header: 'Unit', type: 'status', width: 8 }, { header: 'Cost per unit', type: 'money', width: 13 }, { header: 'Note', type: 'text', width: 34 }, { header: 'By', type: 'text', width: 18 }],
    rows: movements.map((m) => [m.createdAt, m.ingredientName, nice(LABEL.move, m.type), m.quantity, m.unit, m.unitCost, m.note, m.userName]),
  };
  const suppliersSheet = {
    name: 'Suppliers', title: `Suppliers - ${business.name}`, note: 'Who you buy from.',
    columns: [{ header: 'Name', type: 'text', width: 26 }, { header: 'Phone', type: 'text', width: 18 }, { header: 'Email', type: 'text', width: 28 }, { header: 'Address', type: 'text', width: 34 }, { header: 'Notes', type: 'text', width: 34 }, { header: 'Active', type: 'status', width: 9 }],
    rows: suppliers.map((s) => [s.name, s.phone, s.email, s.address, s.notes, yesNo(s.isActive)]),
  };
  const recipesSheet = {
    name: 'Recipes', title: `Recipes - ${business.name}`, note: 'What each menu item uses from stock (per 1 item sold).',
    columns: [{ header: 'Menu item', type: 'text', width: 32 }, { header: 'Ingredient', type: 'text', width: 28 }, { header: 'Quantity used', type: 'qty', width: 14 }, { header: 'Unit', type: 'status', width: 8 }],
    rows: recipes.map((r) => [r.productName, r.ingredientName, r.quantity, r.unit]),
  };

  const tables = [ordersSheet, itemsSheet, paymentsSheet, expensesSheet, productsSheet, sectionsSheet, stockSheet, movementsSheet, suppliersSheet, recipesSheet];

  // ---- Read Me (first sheet) ------------------------------------------------------------------------------------------------
  const done = orders.filter((o) => o.status !== 'CANCELLED'), cancelled = orders.filter((o) => o.status === 'CANCELLED');
  const sum = (list, f) => fromMinor(list.reduce((s, x) => s + minor(f(x)), 0));
  const activeExp = expenses.filter((e) => !e.voidedAt);
  const description = {
    Orders: 'One row per order: date, time, cashier, items, totals, payment state.', 'Order Items': 'One row per item sold.', Payments: 'Cash and online payments received.',
    Expenses: 'Money spent (rent, bills, stock purchases ...).', 'Menu Items': 'Menu and prices today.', 'Menu Sections': 'Your menu groups.', 'Stock Items': 'Ingredients and supplies on hand.',
    'Stock Movements': 'Every stock in/out in the period.', Suppliers: 'Supplier contact details.', Recipes: 'What each menu item uses from stock.',
  };
  const cur = business.currency;
  const lines = [
    [`${business.name} - business data copy`, '', '', 'title'],
    ['Made on', generatedAt, '', 'kv'],
    ['Period', range.label, '', 'kv'],
    ...((business.phone || business.address) ? [['Shop details', [business.phone, business.address].filter(Boolean).join(' | '), '', 'kv']] : []),
    ['', '', ''],
    ['Please read', '', '', 'section'],
    ['This is a readable copy of your business records, so you always have your sales and expenses on your own computer. It is NOT a full system backup and it cannot be loaded back into the software by itself. Staff accounts, passwords and system settings are not included. Keep this file private: it contains your sales figures.', '', '', 'para'],
    ['Orders, payments, expenses and stock movements are limited to the period above. Menu, stock levels, suppliers and recipes show today\'s situation.', '', '', 'para'],
    ['', '', ''],
    ['Quick figures for this period', '', '', 'section'],
    ['Orders (not cancelled)', done.length, ''],
    ['Cancelled orders', cancelled.length, ''],
    ['Sales (after discounts, not cancelled)', sum(done, (o) => o.total), cur, 'money'],
    ['Discounts given (not cancelled)', sum(done, (o) => o.discount), cur, 'money'],
    ['Received from customers', sum(done, (o) => o.amountPaid), cur, 'money'],
    ['Still to be collected', sum(done, (o) => Math.max(0, fromMinor(minor(o.total) - minor(o.amountPaid)))), cur, 'money'],
    ['Expenses (not voided)', sum(activeExp, (e) => e.amount), cur, 'money'],
    ['', '', ''],
    ['What is in this file', 'Rows', 'About', 'section'],
    ...tables.map((t) => [t.name, t.rows.length, description[t.name] ?? '']),
  ];

  return [{ name: 'Read Me', lines, widths: [38, 18, 62] }, ...tables];
}
