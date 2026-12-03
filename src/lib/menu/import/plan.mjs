// Decides, WITHOUT touching the database, what an import would do to a business's existing menu. Pure and testable.
// Items are matched by name (ignoring capitals/spacing). An import only adds or updates; it never deletes or hides anything.
import { nameKey } from './parse-menu.mjs';

/**
 * existing: { mainCategories?: [{id, name}], categories: [{id, name, mainCategoryId?}], products: [{id, name, price, categoryId, categoryName}] }
 * Returns { mainCategoriesNew: [name], categoriesNew: [name], categoryMain: {categoryName: mainName}, categoryMoves: [{categoryId, name, from, to}], rows: [{row,name,mainCategory,category,price,description,status:'new'|'update'|'same', productId?, oldPrice?, oldCategory?}], counts }
 */
export function planMenuImport(items, existing) {
  const catByKey = new Map(existing.categories.map((c) => [nameKey(c.name), c]));
  const productByKey = new Map(existing.products.map((p) => [nameKey(p.name), p]));
  const categoriesNew = new Map(); // key -> display name (first spelling wins)
  const mains = existing.mainCategories ?? [];
  const mainByKey = new Map(mains.map((m) => [nameKey(m.name), m]));
  const mainName = new Map(mains.map((m) => [m.id, m.name]));
  const mainCategoriesNew = new Map();
  const wanted = new Map(); // category key -> main category name asked for by the file

  // A row without a main category never moves anything.
  for (const it of items) {
    if (!it.mainCategory || !it.category) continue;
    const key = nameKey(it.mainCategory);
    if (!mainByKey.has(key) && !mainCategoriesNew.has(key)) mainCategoriesNew.set(key, it.mainCategory);
    if (!wanted.has(nameKey(it.category))) wanted.set(nameKey(it.category), mainByKey.get(key)?.name ?? mainCategoriesNew.get(key));
  }

  const rows = items.map((it) => {
    const catKey = it.category ? nameKey(it.category) : null;
    if (catKey && !catByKey.has(catKey) && !categoriesNew.has(catKey)) categoriesNew.set(catKey, it.category);
    const found = productByKey.get(nameKey(it.name));
    const base = { row: it.row, name: it.name, mainCategory: it.mainCategory ?? null, category: it.category, price: it.price, description: it.description };
    if (!found) return { ...base, status: 'new' };
    const sameCategory = catKey === null || found.categoryId === (catByKey.get(catKey)?.id ?? '__new__'); // a row with no section never changes the item's current section
    const samePrice = Math.round(Number(found.price) * 100) === Math.round(it.price * 100);
    const newDescription = Boolean(it.description) && it.description !== (found.description ?? ''); // a blank cell never clears one
    return { ...base, productId: found.id, newDescription, status: sameCategory && samePrice && !newDescription ? 'same' : 'update', oldPrice: Number(found.price), oldCategory: found.categoryName ?? null };
  });

  const categoryMain = {}; // new category name -> the main category it is created under
  for (const [key, name] of categoriesNew) if (wanted.has(key)) categoryMain[name] = wanted.get(key);

  // Existing categories that the file places somewhere else.
  const categoryMoves = [];
  for (const [key, to] of wanted) {
    const c = catByKey.get(key);
    if (!c) continue;
    const target = mainByKey.get(nameKey(to));
    if (target && c.mainCategoryId === target.id) continue;
    categoryMoves.push({ categoryId: c.id, name: c.name, from: mainName.get(c.mainCategoryId) ?? null, to });
  }

  const count = (s) => rows.filter((r) => r.status === s).length;
  return {
    mainCategoriesNew: [...mainCategoriesNew.values()], categoriesNew: [...categoriesNew.values()], categoryMain, categoryMoves, rows,
    counts: { newItems: count('new'), updates: count('update'), unchanged: count('same'), newCategories: categoriesNew.size, newMainCategories: mainCategoriesNew.size, categoryMoves: categoryMoves.length },
  };
}
