// Turns spreadsheet rows (from CSV or XLSX) into validated menu items. Pure: no database, no file access.
//
// Accepted layouts (headers are found automatically, in any column order, in any of these words):
//   A) Category | Item | Price | Description        a blank Category cell means "same as the row above" (merged cells work)
//   Either may add a Main Category column (Cafe, Fast Food...). Blank means "same as above", like Category.
//   B) Item | Price                                  a row with only a name and no price is a section heading ("Hot Bar") for the items below it

export const MAX_MENU_ROWS = 500;
const NAME_MAX = 80, DESC_MAX = 200, PRICE_MAX = 9_999_999;

const HEADER_WORDS = {
  mainCategory: ['main category', 'main categories', 'main section', 'main menu', 'department'],
  category: ['category', 'categories', 'section', 'sections', 'group', 'menu section', 'menu category', 'type'],
  name: ['item', 'items', 'item name', 'name', 'product', 'product name', 'drink', 'dish', 'menu item'],
  price: ['price', 'prices', 'rate', 'rs', 'price rs', 'price pkr', 'amount', 'cost'],
  description: ['description', 'details', 'detail', 'notes', 'note'],
};

/** Case/space/punctuation-insensitive key, used to match names ("Cafe  Latte" = "cafe latte"). */
export const nameKey = (s) => String(s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const headerOf = (cell) => { const k = nameKey(cell).replace(/ optional$/, ''); // "Description (optional)" is still Description
  return Object.keys(HEADER_WORDS).find((h) => HEADER_WORDS[h].includes(k)) ?? null; };

/** "Rs 1,200", "500/-", 550.5 -> 1200 | 500 | 550.5 ; null when it is not a usable price. */
export function parsePrice(raw) {
  const s = String(raw ?? '').trim().replace(/^(rs\.?|pkr)\s*/i, '').replace(/(\/-|rs\.?|pkr)\s*$/i, '').replace(/[,\s]/g, '');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s), cents = Math.round(n * 100);
  if (Math.abs(n * 100 - cents) > 1e-6) return null; // more than 2 decimals
  return cents / 100;
}

function findHeader(rows) {
  for (let i = 0; i < Math.min(rows.length, 15); i += 1) {
    const cols = {};
    (rows[i] ?? []).forEach((c, ci) => { const h = headerOf(c); if (h && cols[h] === undefined) cols[h] = ci; });
    if (cols.name !== undefined && cols.price !== undefined) return { index: i, cols };
  }
  return null;
}

/**
 * options.mainCategory: put every item (and its category) under this main category.
 * @returns {{ items: {row:number, mainCategory:string|null, category:string|null, name:string, price:number, description:string|null}[], errors: {row:number, message:string}[] }}
 * `row` is the row number the user sees in Excel. Throws Error(plain message) when the sheet cannot be understood at all.
 */
export function parseMenuRows(rows, { mainCategory: target = null } = {}) {
  const header = findHeader(rows);
  if (!header) throw new Error('Could not find the column headings. The first row must say Item and Price (and Category, if the sheet has sections). Use the template.');
  const { index } = header;
  // A main category chosen on the import screen wins over the file: the file's own column is then ignored completely.
  const { mainCategory: fileMain, ...otherCols } = header.cols;
  const cols = target || fileMain === undefined ? otherCols : header.cols;
  const hasCategoryColumn = cols.category !== undefined;
  const body = rows.slice(index + 1);
  if (body.length > MAX_MENU_ROWS + 200) throw new Error(`This sheet has too many rows. Import at most ${MAX_MENU_ROWS} items at a time.`);

  const items = [], errors = [], seen = new Map();
  let currentCategory = null, currentMain = target;
  const categoryMain = new Map(); // category key -> { main, row }: a category sits under one main category only
  const fail = (row, message) => errors.push({ row, message });

  body.forEach((cells = [], i) => {
    const row = index + 2 + i;
    const get = (k) => (cols[k] === undefined ? '' : clean(cells[cols[k]]));
    const name = get('name'), priceText = get('price');
    const main = get('mainCategory');
    if (main) {
      // A new main category starts a new block: the category above belongs to the previous one.
      if (currentMain !== null && nameKey(main) !== nameKey(currentMain)) currentCategory = null;
      currentMain = main;
    }
    if (hasCategoryColumn && get('category')) currentCategory = get('category');
    if (!name && !priceText && !get('description') && !(hasCategoryColumn && get('category'))) return; // blank row
    if (!hasCategoryColumn && name && !priceText && !get('description')) { currentCategory = name; return; } // layout B: a section heading
    if (!name) return fail(row, 'Item name is missing.');
    if (!priceText) return fail(row, `"${name}" has no price.`);
    const price = parsePrice(priceText);
    if (price === null) return fail(row, `"${name}": price "${priceText}" is not a valid amount (use numbers, at most 2 decimals).`);
    if (price > PRICE_MAX) return fail(row, `"${name}": price is too large.`);
    if (name.length < 2 || name.length > NAME_MAX) return fail(row, `"${name}": item name must be 2 to ${NAME_MAX} characters.`);
    const category = currentCategory;
    const mainCategory = currentMain;
    if (mainCategory) {
      if (mainCategory.length < 2 || mainCategory.length > NAME_MAX) return fail(row, `"${name}": main category name must be 2 to ${NAME_MAX} characters.`);
      if (!category) return fail(row, `"${name}" has a main category (${mainCategory}) but no category. Fill in the Category too.`);
    }
    if (category && (category.length < 2 || category.length > NAME_MAX)) return fail(row, `"${name}": section name must be 2 to ${NAME_MAX} characters.`);
    const description = get('description') || null;
    if (description && description.length > DESC_MAX) return fail(row, `"${name}": description is longer than ${DESC_MAX} characters.`);
    const key = nameKey(name);
    if (seen.has(key)) return fail(row, `"${name}" is already listed on row ${seen.get(key)}. Each item must appear once.`);
    if (mainCategory) {
      const placed = categoryMain.get(nameKey(category));
      if (placed && nameKey(placed.main) !== nameKey(mainCategory)) return fail(row, `Category "${category}" is under "${placed.main}" on row ${placed.row} and under "${mainCategory}" here. A category can belong to only one main category: give one of them a different name.`);
      if (!placed) categoryMain.set(nameKey(category), { main: mainCategory, row });
    }
    seen.set(key, row);
    items.push({ row, mainCategory, category, name, price, description });
  });

  if (items.length + errors.length === 0) throw new Error('The sheet has headings but no items under them.');
  if (items.length > MAX_MENU_ROWS) throw new Error(`This sheet has ${items.length} items. Import at most ${MAX_MENU_ROWS} at a time.`);
  return { items, errors };
}
