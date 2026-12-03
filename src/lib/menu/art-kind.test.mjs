import test from 'node:test';
import assert from 'node:assert/strict';
import { artKind } from './art-kind.mjs';
import { dealContents, isDeal } from './deals.mjs';
import { planMenuImport } from './import/plan.mjs';

test('each item gets the drawing of what it is', () => {
  const cases = [
    ['CHEESE SLICE', 'EXTRAS', 'cheese'], ['EXTRA DIP', 'EXTRAS', 'dip'], ['SHAWARMA BREAD', 'EXTRAS', 'bread'],
    ['COLD DRINK (350 ML)', 'DRINKS', 'bottle'], ['COLD DRINK (1.5 L)', 'DRINKS', 'bottle'], ['WATER (500 ML)', 'DRINKS', 'bottle'], ['RED BULL', 'DRINKS', 'can'],
    ['LOADED ZINGER FRIES', 'FRIES', 'fries'], ['GRILL LOADED FRIES', 'FRIES', 'fries'], ['GARLIC DIP FRIES', 'FRIES', 'fries'],
    ['STEAK & GRILL SPECIAL', 'STEAKS', 'steak'], ['MUSHROOM STEAK', 'STEAKS', 'steak'], ['STEAK & GRILL SPECIAL BURGER', 'BURGERS', 'burger'], ['PATTI BUGER', 'BURGERS', 'burger'],
    ['STEAK & GRILL SPECIAL SANDWICH', 'SANDWICH', 'sandwich'], ['CLUB SANDWICH', 'SANDWICH', 'sandwich'],
    ['GRILL SHAWARMA', 'SHAWARMA', 'wrap'], ['SHAWARMA PLATTER', 'SHAWARMA', 'platter'], ['GRILL PLATTER', 'SHAWARMA', 'platter'], ['CHEESY QUESADILLA WRAP', 'WRAPS', 'wrap'],
    ['BAR B.Q WINGS (5PC)', 'WINGS & NUGGETS', 'wings'], ['INJECTED NUGGETS (5PC/10PC)', 'WINGS & NUGGETS', 'bites'], ['ALFREDO PASTA', 'PASTA', 'bowl'],
    ['DEAL 1', 'SPECIAL DEALS', 'deal'], ['Extra Patty Thing', 'EXTRAS', 'burger'], ['Mystery Add', 'EXTRAS', 'platter'],
    ['chay', '', 'mug'], ['Caramel Cappuccino', 'Hot Bar', 'mug'], ['Blueberry Smoothie', 'Chill Blends (Smoothies)', 'glass'], ['Watermelon Juice', 'Fresh Juices', 'glass'], ['Wild Berry Chiller', 'Glaciar Sips', 'glass'],
  ];
  for (const [name, category, kind] of cases) assert.equal(artKind(name, category), kind, name);
});

test('deals: contents come from the description', () => {
  assert.equal(isDeal('DEAL 2', ''), true);
  assert.equal(isDeal('Family Box', 'Special Deals'), true);
  assert.equal(isDeal('Ideal Shake', 'Shakes'), false);
  assert.deepEqual(dealContents('4 Burgers, Nuggets (5PC) + 1 Cold Drink (1.5 L),'), ['4 Burgers', 'Nuggets (5PC)', '1 Cold Drink (1.5 L)']);
  assert.deepEqual(dealContents(null), []);
});

test('import: adding contents to an existing deal is an update; a blank cell changes nothing', () => {
  const existing = { categories: [], products: [{ id: '1', name: 'DEAL 1', price: 1899, description: null, categoryId: null }] };
  const row = { row: 2, name: 'DEAL 1', price: 1899, category: null, mainCategory: null };
  assert.equal(planMenuImport([{ ...row, description: 'Fries, Drink' }], existing).counts.updates, 1);
  assert.equal(planMenuImport([{ ...row, description: null }], existing).counts.unchanged, 1);
});
