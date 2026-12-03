import test from 'node:test';
import assert from 'node:assert/strict';
import { isEmoji, menuTabs, resolveTab, visibleProducts } from './main-categories.mjs';
import { parseMenuRows } from './import/parse-menu.mjs';
import { planMenuImport } from './import/plan.mjs';
import { resolveImportTarget } from './import/target.mjs';

const mains = [{ id: 'cafe', name: 'Cafe', icon: '☕' }, { id: 'fast', name: 'Fast Food', icon: '🍔' }];
const products = [
  { name: 'Mint Mocktail', categoryId: 'm', mainCategoryId: 'cafe' },
  { name: 'Mighty Burger', categoryId: 'b', mainCategoryId: 'fast' },
  { name: 'Chay', categoryId: null, mainCategoryId: null },
];
const view = (o) => visibleProducts(products, { tab: 'cafe', category: 'all', search: '', mainCategories: mains, ...o }).map((p) => p.name);

test('no main categories: no tabs, flat menu, search stays inside the chosen category', () => {
  assert.deepEqual(menuTabs([], products), []);
  assert.equal(view({ mainCategories: [], tab: 'all' }).length, 3);
  assert.deepEqual(view({ mainCategories: [], tab: 'all', category: 'm', search: 'burger' }), []);
});

test('tabs follow the business order; "Other" only when something is unplaced', () => {
  assert.deepEqual(menuTabs(mains, products).map((t) => t.id), ['cafe', 'fast', 'other', 'all']);
  assert.deepEqual(menuTabs(mains, products.slice(0, 2)).map((t) => t.id), ['cafe', 'fast', 'all']);
  assert.equal(resolveTab(menuTabs(mains, products), 'deleted-id'), 'cafe');
});

test('each side shows only its own items; search covers the whole menu', () => {
  assert.deepEqual(view({}), ['Mint Mocktail']);
  assert.deepEqual(view({ tab: 'fast' }), ['Mighty Burger']);
  assert.deepEqual(view({ tab: 'other' }), ['Chay']);
  assert.equal(view({ tab: 'all' }).length, 3);
  assert.deepEqual(view({ search: 'burg' }), ['Mighty Burger']);
});

const HEAD = ['Main Category (optional)', 'Category', 'Item', 'Price', 'Description (optional)'];

test('import: main category fills down, "(optional)" headings are recognised', () => {
  const { items, errors } = parseMenuRows([HEAD, ['Fast Food', 'Burgers', 'Mighty Burger', '590', 'Big'], ['', '', 'Tower Burger', '540'], ['', 'Pasta', 'Alfredo', '750'], ['Cafe', 'Shakes', 'Oreo', '500']]);
  assert.deepEqual(errors, []);
  assert.deepEqual(items.map((i) => [i.mainCategory, i.category]), [['Fast Food', 'Burgers'], ['Fast Food', 'Burgers'], ['Fast Food', 'Pasta'], ['Cafe', 'Shakes']]);
  assert.equal(items[0].description, 'Big');
});

test('import: a category cannot sit under two main categories, and a new main needs its own category', () => {
  assert.match(parseMenuRows([HEAD, ['Cafe', 'Drinks', 'Water', '60'], ['Fast Food', 'Drinks', 'Red Bull', '600']]).errors[0].message, /only one main category/);
  assert.match(parseMenuRows([HEAD, ['Cafe', 'Shakes', 'Oreo', '500'], ['Fast Food', '', 'Fries', '300']]).errors[0].message, /no category/);
});

test('import: old files without a main category column never move anything', () => {
  const { items } = parseMenuRows([['Category', 'Item', 'Price'], ['Burgers', 'Mighty Burger', '590']]);
  const plan = planMenuImport(items, { mainCategories: [{ id: 'fast', name: 'Fast Food' }], categories: [{ id: 'b', name: 'Burgers', mainCategoryId: 'fast' }], products: [] });
  assert.equal(plan.counts.categoryMoves, 0);
  assert.equal(plan.counts.newMainCategories, 0);
});

test('import: plan creates new mains, places new categories, moves existing ones; second run changes nothing', () => {
  const { items } = parseMenuRows([HEAD, ['Fast Food', 'Burgers', 'Mighty Burger', '590'], ['', 'Pasta', 'Alfredo', '750']]);
  const first = planMenuImport(items, { mainCategories: [], categories: [{ id: 'b', name: 'burgers', mainCategoryId: null }], products: [] });
  assert.deepEqual(first.mainCategoriesNew, ['Fast Food']);
  assert.deepEqual(first.categoryMain, { Pasta: 'Fast Food' });
  assert.deepEqual(first.categoryMoves.map((m) => [m.categoryId, m.to]), [['b', 'Fast Food']]);
  const again = planMenuImport(items, {
    mainCategories: [{ id: 'f', name: 'fast food' }],
    categories: [{ id: 'b', name: 'Burgers', mainCategoryId: 'f' }, { id: 'p', name: 'Pasta', mainCategoryId: 'f' }],
    products: [{ id: '1', name: 'Mighty Burger', price: 590, categoryId: 'b' }, { id: '2', name: 'Alfredo', price: 750, categoryId: 'p' }],
  });
  assert.deepEqual([again.counts.newItems, again.counts.updates, again.counts.categoryMoves, again.counts.newMainCategories], [0, 0, 0, 0]);
});

test('import target: one chosen main category covers the whole file and overrides its column', () => {
  const rows = [HEAD, ['Cafe', 'Burgers', 'Mighty Burger', '590'], ['Desi', 'Pasta', 'Alfredo', '750']];
  const { items, errors } = parseMenuRows(rows, { mainCategory: 'Fast Food' });
  assert.deepEqual(errors, []);
  assert.deepEqual(items.map((i) => [i.mainCategory, i.category]), [['Fast Food', 'Burgers'], ['Fast Food', 'Pasta']]);
  assert.match(parseMenuRows([['Item', 'Price'], ['Water', '60']], { mainCategory: 'Cafe' }).errors[0].message, /no category/);
});

test('import target: only this client\'s main categories can be chosen', () => {
  const mine = [{ id: 'a', name: 'Cafe' }, { id: 'b', name: 'cafe' }];
  assert.throws(() => resolveImportTarget({ id: 'someone-else' }, mine), /does not belong/);
  assert.throws(() => resolveImportTarget({ id: 'a', newName: 'X Food' }, mine), /not both/);
  assert.equal(resolveImportTarget({ id: 'a' }, mine).mainCategories.at(-1).id, 'a');
  assert.equal(resolveImportTarget({ newName: ' Desi   Food ' }, mine).name, 'Desi Food');
  assert.equal(resolveImportTarget({}, mine).name, null);
});

test('icon: any single emoji is allowed, text is not', () => {
  for (const ok of ['☕', '🍛', '🧃', '🇵🇰', '👨‍🍳']) assert.equal(isEmoji(ok), true, ok);
  for (const bad of ['', 'a', '12', '☕☕', '<b>', 'Tea 🍵']) assert.equal(isEmoji(bad), false, bad);
});
