// Pure rules for the two-level menu (main category -> category -> item). No database, no React: shared and testable.

/** Quick picks only: a business may type any other emoji. */
export const MAIN_CATEGORY_ICONS = ['☕', '🥤', '🍔', '🍕', '🍛', '🍖', '🌯', '🍝', '🍰', '🍨', '🍳', '🥗', '🍽️'];
export const DEFAULT_ICON = '🍽️';

const PICTURE = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
/** Exactly one emoji (family or flag sequences count as one). Keeps tabs tidy whatever the business types. */
export function isEmoji(value) {
  const s = String(value ?? '');
  return s.length <= 16 && PICTURE.test(s) && [...new Intl.Segmenter().segment(s)].length === 1;
}

export const OTHER_TAB = 'other'; // items that are not under any main category yet
export const ALL_TAB = 'all';

/**
 * The counter's top tabs, in the business's own order. Returns [] when there are no main categories (flat menu, no tabs).
 * "Other" appears only when something would otherwise be unreachable from the main tabs.
 */
export function menuTabs(mainCategories, products) {
  if (!mainCategories.length) return [];
  const known = new Set(mainCategories.map((m) => m.id));
  const hasOther = products.some((p) => !known.has(p.mainCategoryId));
  return [
    ...mainCategories.map((m) => ({ id: m.id, name: m.name, icon: m.icon || DEFAULT_ICON })),
    ...(hasOther ? [{ id: OTHER_TAB, name: 'Other', icon: DEFAULT_ICON }] : []),
    { id: ALL_TAB, name: 'Everything', icon: '✨' },
  ];
}

/** Does a category or product (anything with mainCategoryId) belong under this tab? */
export function inTab(row, tab, mainCategories) {
  if (!mainCategories.length || tab === ALL_TAB) return true;
  if (tab === OTHER_TAB) return !mainCategories.some((m) => m.id === row.mainCategoryId);
  return row.mainCategoryId === tab;
}

/** The tab to show: the one asked for if it still exists, otherwise the first. */
export const resolveTab = (tabs, wanted) => (tabs.some((t) => t.id === wanted) ? wanted : tabs[0]?.id ?? ALL_TAB);

/**
 * What the counter lists. With main categories, a search looks through the whole menu, so a cashier never has to
 * guess the side first. A flat menu keeps searching inside the chosen category.
 */
export function visibleProducts(products, { tab, category, search, mainCategories }) {
  const q = search.trim().toLowerCase();
  const matches = (p) => p.name.toLowerCase().includes(q);
  if (q && mainCategories.length) return products.filter(matches);
  return products.filter((p) => matches(p) && inTab(p, tab, mainCategories) && (category === 'all' || p.categoryId === category));
}
