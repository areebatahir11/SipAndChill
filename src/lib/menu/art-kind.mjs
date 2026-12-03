// Which drawing an item without a photo gets, decided from its name first and its category second. Pure and testable.

export const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const words = (list) => new RegExp(`\\b(?:${list.join('|')})\\b`);

// ORDER MATTERS: the first rule that matches wins. What the item IS comes before its flavour or filling,
// so "Zinger Fries" and "Grill Loaded Fries" are fries, "Shawarma Bread" is bread, "Garlic Dip Fries" is not a dip.
const RULES = [
  ['deal', words(['deals?', 'combos?'])],
  ['platter', words(['platters?'])],
  ['fries', words(['fries', 'wedges', 'potato chips', 'onion rings?', 'mozzarella sticks?', 'nachos?'])],
  ['pizza', words(['pizzas?', 'calzones?'])],
  ['hotdog', words(['hot dogs?', 'hotdogs?', 'corn dogs?', 'sausages?'])],
  ['burger', words(['burgers?', 'bugers?', 'whoppers?', 'sliders?', 'bun kabab'])],
  ['sandwich', words(['sandwich(?:es)?', 'subs?'])],
  ['bread', words(['bread(?! pudding)', 'naan', 'roti', 'pita'])],
  ['wrap', words(['wraps?', '(?<!cinnamon |spring |swiss |egg )rolls?', 'shawarmas?', 'tacos?', 'burritos?', 'quesadillas?', 'gyros?', 'kathi', 'tortillas?'])],
  ['wings', words(['wings?', 'drumsticks?', 'broast', 'chicken pieces?', 'fried chicken'])],
  ['steak', words(['steaks?'])],
  ['burger', words(['zingers?', 'patty', 'krunch'])],
  ['bites', words(['nuggets?', 'tenders?', 'strips?', 'popcorn chicken', 'crispy chicken', 'kebabs?', 'kababs?', 'tikka', 'bbq', 'barbecue', 'grilled?', 'samosas?', 'pakoras?'])],
  ['bowl', words(['biryani', 'pulao', 'rice(?! pudding| kheer)', 'pasta', 'spaghetti', 'noodles?', 'chow ?mein', 'macaroni', 'lasagna', 'karahi', 'handi', 'curry', 'haleem', 'nihari', 'soup'])],
  ['cheese', /\b(?:cheese slices?|slice of cheese|extra cheese)\b|^cheese$/],
  ['dip', words(['dips?', 'sauces?', 'mayo', 'mayonnaise', 'ketchup', 'raita', 'chutney'])],
  ['can', words(['red ?bull', 'sting', 'monster', 'energy drinks?'])],
  ['bottle', words(['water(?! ?melon)', 'cold drinks?', 'soft drinks?', 'pepsi', 'coke', 'sprite', 'fanta', '7 ?up', 'mirinda', 'mountain dew'])],
];

const HAS = (text, list) => list.some((w) => text.includes(w));
function kindOfText(text) {
  const n = norm(text);
  const hit = RULES.find(([, re]) => re.test(n));
  if (hit) return hit[0];
  if (HAS(n, ['ice cream', 'icecream', 'kulfi', 'sundae', 'cone', 'gelato', 'scoop', 'falooda'])) return 'cone';
  if (HAS(n, ['cake', 'brownie', 'pastry', 'waffle', 'donut', 'doughnut', 'cookie', 'dessert'])) return 'cake';
  if (HAS(n, ['iced', 'cold coffee', 'frappe', 'frappuccino', 'cold brew', 'bubble', 'boba'])) return 'iced';
  if (HAS(n, ['tea', 'chai', 'chay', 'doodh patti', 'karak', 'coffee', 'espresso', 'americano', 'cappuccino', 'latte', 'mocha', 'macchiato', 'hot chocolate', 'kehwa'])) return 'mug';
  return null;
}

// A drink keeps the glass drawing even when it sits in a food section.
const DRINK = words(['juices?', 'shakes?', 'milkshakes?', 'lemonade', 'mojito', 'margarita', 'smoothies?', 'lassi', 'drinks?', 'mocktails?', 'slush', 'cooler', 'soda', 'milk']);
// An unrecognised item in a food section is drawn as a plate of food, never as a drink.
const FOOD_SECTION = words(['extras?', 'add ?ons?', 'sides?', 'food', 'desi', 'meals?', 'starters?', 'appetizers?', 'snacks?']);

export function artKind(name = '', category = '') {
  const byName = kindOfText(name);
  if (byName) return byName;
  if (DRINK.test(norm(name))) return 'glass';
  return kindOfText(category) ?? (FOOD_SECTION.test(norm(category)) ? 'platter' : 'glass');
}
