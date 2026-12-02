import { useId } from 'react';

/**
 * Menu pictures that need no upload: when an item has no photo, the tile draws a colourful illustration
 * chosen from the item's name (and its category) - an orange juice looks orange, a latte looks like a latte.
 * Pure SVG, no images to load, same result on server and browser.
 */

// bg1/bg2 = the tile's colour field, liquid = what's in the cup, fruit = slice/garnish colour.
const THEMES = {
  orange:  { bg1: '#FFB347', bg2: '#FF7A1A', liquid: '#FF8C00', fruit: '#FFD27A' },
  pink:    { bg1: '#FF9EB5', bg2: '#FF4D78', liquid: '#E8225A', fruit: '#FFC2D1' },
  green:   { bg1: '#A8E063', bg2: '#35B96B', liquid: '#4CAF50', fruit: '#D6F5A3' },
  yellow:  { bg1: '#FFE680', bg2: '#FFB800', liquid: '#FFC62E', fruit: '#FFF3B0' },
  purple:  { bg1: '#C59BFF', bg2: '#7A4DFF', liquid: '#6A3DE0', fruit: '#E3D1FF' },
  brown:   { bg1: '#D9A47A', bg2: '#8A5532', liquid: '#5B3420', fruit: '#F3DFC8' },
  cream:   { bg1: '#FFE3C8', bg2: '#F2A5A0', liquid: '#F8D9B8', fruit: '#FFF6EC' },
  aqua:    { bg1: '#7EE0F5', bg2: '#2A9FE0', liquid: '#22B8E6', fruit: '#C9F3FF' },
  // Fast food: ketchup red (pizza, spicy, pasta), golden fried (fries, nuggets, rolls), grill brown (burgers, wraps, biryani, kebabs).
  ketchup: { bg1: '#FF9B6B', bg2: '#E5392B', liquid: '#D62B1F', fruit: '#FFD9B0' },
  golden:  { bg1: '#FFD76A', bg2: '#F29A1F', liquid: '#E08A12', fruit: '#FFF0B8' },
  grill:   { bg1: '#E0A878', bg2: '#A8512A', liquid: '#8A3E1F', fruit: '#F6DDBD' },
};

const HAS = (text, words) => words.some((w) => text.includes(w));

// Fast food is matched on WHOLE WORDS, so "steak" is not mistaken for "tea" and "rice" not for "ice".
// Lists are regex fragments (plural / spelling variants spelled out). Used for the item name first, then the section name.
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const words = (list) => new RegExp(`\\b(?:${list.join('|')})\\b`);
const FAST_KINDS = [
  ['pizza', words(['pizzas?', 'calzones?'])],
  ['hotdog', words(['hot dogs?', 'hotdogs?', 'corn dogs?', 'sausages?'])],
  ['burger', words(['burgers?', 'zingers?', 'whoppers?', 'patty', 'sliders?', 'sandwich(?:es)?', 'subs?', 'bun kabab', 'krunch'])],
  ['wrap', words(['wraps?', '(?<!cinnamon |spring |swiss |egg )rolls?', 'shawarmas?', 'tacos?', 'burritos?', 'quesadillas?', 'gyros?', 'kathi', 'tortillas?'])],
  ['bites', words(['nuggets?', 'wings?', 'broast', 'drumsticks?', 'tenders?', 'strips?', 'popcorn chicken', 'fried chicken', 'chicken pieces?', 'crispy chicken', 'kebabs?', 'kababs?', 'tikka', 'bbq', 'barbecue', 'steaks?', 'grilled?', 'samosas?', 'pakoras?'])],
  ['fries', words(['fries', 'wedges', 'potato chips', 'onion rings?', 'mozzarella sticks?', 'nachos?'])],
  ['bowl', words(['biryani', 'pulao', 'rice(?! pudding| kheer)', 'pasta', 'spaghetti', 'noodles?', 'chow ?mein', 'macaroni', 'lasagna', 'karahi', 'handi', 'curry', 'haleem', 'nihari', 'soup'])],
];
const FAST_THEMES = [
  ['ketchup', words(['pizzas?', 'calzones?', 'tikka', 'bbq', 'barbecue', 'spicy', 'peri peri', 'fajita', 'tandoori', 'chill?i', 'masala', 'pasta', 'spaghetti', 'macaroni', 'lasagna', 'nachos?', 'tacos?'])],
  ['golden', words(['fries', 'wedges', 'nuggets?', 'wings?', 'broast', 'fried', 'crispy', 'strips?', 'tenders?', 'popcorn', 'onion rings?', 'samosas?', 'pakoras?', '(?<!cinnamon |swiss |egg )rolls?', 'corn dogs?', 'chicken pieces?', 'sticks?'])],
  ['grill', words(['burgers?', 'zingers?', 'sandwich(?:es)?', 'subs?', 'shawarmas?', 'wraps?', 'hot dogs?', 'hotdogs?', 'sausages?', 'kebabs?', 'kababs?', 'steaks?', 'grilled?', 'patty', 'biryani', 'pulao', 'karahi', 'handi', 'nihari', 'haleem', 'rice(?! pudding| kheer)', 'noodles?', 'chow ?mein', 'curry', 'soup', 'sliders?', 'krunch'])],
];
// A drink keeps the glass drawing even when it sits in a food section ("Pepsi" under "Burgers & Pizza").
const DRINK = words(['pepsi', 'coke', 'cola', 'sprite', 'fanta', '7 ?up', 'mirinda', 'soda', 'water', 'juices?', 'shakes?', 'lemonade', 'mojito', 'smoothies?', 'lassi', 'drinks?', 'mocktails?', 'slush', 'cooler', 'milk']);
const fastKind = (text) => FAST_KINDS.find(([, re]) => re.test(text))?.[0] ?? null;
const fastTheme = (text) => { const hit = FAST_THEMES.find(([, re]) => re.test(text)); return hit ? THEMES[hit[0]] : null; };

function themeFor(text, seed, name = '', category = '') {
  const fastByName = fastTheme(norm(name));
  if (fastByName) return fastByName;
  if (HAS(text, ['orange', 'mango', 'carrot', 'papaya', 'peach', 'apricot', 'pineapple', 'tang'])) return THEMES.orange;
  if (HAS(text, ['strawberry', 'watermelon', 'pomegranate', 'cherry', 'rose', 'berry blast', 'raspberry', 'guava', 'tomato'])) return THEMES.pink;
  if (HAS(text, ['lime', 'mint', 'kiwi', 'green', 'apple', 'avocado', 'pista', 'matcha', 'cucumber', 'mojito', 'sugarcane', 'ganna'])) return THEMES.green;
  if (HAS(text, ['banana', 'vanilla', 'lemon', 'lemonade', 'melon', 'honey', 'corn'])) return THEMES.yellow;
  if (HAS(text, ['blueberry', 'grape', 'jamun', 'falsa', 'fig', 'plum', 'blackcurrant', 'lavender', 'taro'])) return THEMES.purple;
  if (HAS(text, ['coffee', 'mocha', 'espresso', 'americano', 'cappuccino', 'latte', 'macchiato', 'chocolate', 'choco', 'oreo', 'brownie', 'caramel', 'cocoa', 'nutella', 'tea', 'chai', 'karak', 'cola', 'coke', 'pepsi'])) return THEMES.brown;
  if (HAS(text, ['milk', 'lassi', 'shake', 'cream', 'kulfi', 'falooda', 'ice cream', 'sundae', 'badam', 'rabri'])) return THEMES.cream;
  if (HAS(text, ['water', 'soda', 'blue', 'slush', 'ice', 'cooler', 'curacao'])) return THEMES.aqua;
  const fastBySection = fastTheme(norm(category));
  if (fastBySection) return fastBySection;
  const all = Object.values(THEMES).filter((t) => ![THEMES.ketchup, THEMES.golden, THEMES.grill].includes(t)); // random fallback stays as before
  return all[seed % all.length];
}

function kindOfText(text) {
  const fast = fastKind(norm(text));
  if (fast) return fast;
  if (HAS(text, ['ice cream', 'icecream', 'kulfi', 'sundae', 'cone', 'gelato', 'scoop', 'falooda'])) return 'cone';
  if (HAS(text, ['burger', 'sandwich', 'club', 'wrap', 'zinger', 'sub', 'pizza', 'fries', 'nugget'])) return 'burger';
  if (HAS(text, ['cake', 'brownie', 'pastry', 'waffle', 'donut', 'doughnut', 'cookie', 'cheesecake', 'dessert'])) return 'cake';
  if (HAS(text, ['iced', 'cold coffee', 'frappe', 'frappuccino', 'cold brew', 'bubble', 'boba'])) return 'iced';
  if (HAS(text, ['tea', 'chai', 'karak', 'coffee', 'espresso', 'americano', 'cappuccino', 'latte', 'mocha', 'macchiato', 'hot chocolate', 'kehwa', 'green tea'])) return 'mug';
  return null;
}

function kindFor(name, category) {
  const byName = kindOfText(name.toLowerCase());
  if (byName) return byName;
  if (DRINK.test(norm(name))) return 'glass';
  return kindOfText(category.toLowerCase()) ?? 'glass';
}

export function seedOf(s) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h;
}

/** A single emoji for a category button ("Fresh Juices" -> 🍊). Falls back to a generic cup. */
export function categoryEmoji(name = '') {
  const t = name.toLowerCase();
  const w = norm(name);
  // Fast food sections first (whole words), then the juice / coffee / dessert rules below.
  if (/\b(?:pizzas?|calzones?)\b/.test(w)) return '🍕';
  if (/\b(?:hot dogs?|hotdogs?|corn dogs?)\b/.test(w)) return '🌭';
  if (/\b(?:burgers?|zingers?|sliders?)\b/.test(w)) return '🍔';
  if (/\b(?:sandwich(?:es)?|subs?)\b/.test(w)) return '🥪';
  if (/\b(?:wraps?|rolls?|shawarmas?|tacos?|burritos?|paratha)\b/.test(w) && !/\b(?:cinnamon|spring)\b/.test(w)) return '🌯';
  if (/\b(?:fries|sides?|wedges|nachos?|onion rings?)\b/.test(w)) return '🍟';
  if (/\b(?:chicken|broast|wings?|nuggets?|fried|crispy|tenders?)\b/.test(w)) return '🍗';
  if (/\b(?:bbq|barbecue|grill(?:ed)?|kebabs?|kababs?|tikka|steaks?|karahi|handi)\b/.test(w)) return '🍖';
  if (/\b(?:biryani|pulao|rice|curry|nihari|haleem)\b/.test(w)) return '🍛';
  if (/\b(?:pasta|spaghetti|noodles?|chow ?mein|macaroni|lasagna)\b/.test(w)) return '🍝';
  if (/\b(?:soups?)\b/.test(w)) return '🍲';
  if (/\b(?:deals?|combos?|meals?|platters?|boxes|box)\b/.test(w)) return '🍱';
  if (/\b(?:starters?|appetizers?|snacks?)\b/.test(w)) return '🍢';
  if (HAS(t, ['juice', 'fresh', 'fruit'])) return '🍊';
  if (HAS(t, ['smoothie', 'shake', 'milkshake'])) return '🥤';
  if (HAS(t, ['coffee', 'espresso', 'latte', 'hot'])) return '☕';
  if (HAS(t, ['tea', 'chai'])) return '🍵';
  if (HAS(t, ['ice cream', 'dessert', 'sweet', 'kulfi'])) return '🍨';
  if (HAS(t, ['cake', 'bake', 'pastry', 'waffle'])) return '🍰';
  if (HAS(t, ['burger', 'sandwich', 'snack', 'fast', 'fries', 'pizza'])) return '🍔';
  if (HAS(t, ['cold', 'iced', 'soda', 'drink', 'beverage', 'mocktail'])) return '🧋';
  if (HAS(t, ['salad', 'healthy', 'bowl'])) return '🥗';
  return '🍹';
}

/** The illustration itself. `name` + `category` pick the drawing and the colours; same name = same picture, always. */
export default function ProductArt({ name = '', category = '', className = '' }) {
  const uid = useId().replace(/:/g, '');
  const text = `${name} ${category}`.toLowerCase();
  const seed = seedOf(name);
  const t = themeFor(text, seed, name, category);
  const kind = kindFor(name, category);
  const g = `g${uid}`;
  const clip = `c${uid}`;

  return (
    <svg viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false" className={className}>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={t.bg1} />
          <stop offset="1" stopColor={t.bg2} />
        </linearGradient>
        <clipPath id={clip}>
          {kind === 'glass' && <path d="M68 38H132L124 120Q123 126 117 126H83Q77 126 76 120Z" />}
          {kind === 'iced' && <path d="M72 58H128L121 122Q120 128 114 128H86Q80 128 79 122Z" />}
          {kind === 'mug' && <path d="M62 68H126V104Q126 124 106 124H82Q62 124 62 104Z" />}
        </clipPath>
      </defs>

      <rect width="200" height="150" fill={`url(#${g})`} />
      {/* soft sun + scattered bubbles so the field isn't flat */}
      <circle cx="162" cy="30" r="46" fill="#fff" opacity=".14" />
      <circle cx="30" cy="124" r="34" fill="#000" opacity=".06" />
      <circle cx="28" cy="40" r="5" fill="#fff" opacity=".35" />
      <circle cx="176" cy="104" r="7" fill="#fff" opacity=".28" />
      <circle cx="46" cy="76" r="3" fill="#fff" opacity=".4" />
      <ellipse cx="100" cy="134" rx="46" ry="6" fill="#000" opacity=".16" />

      {kind === 'glass' && (
        <g>
          <g clipPath={`url(#${clip})`}>
            <rect x="60" y="38" width="80" height="90" fill="#fff" opacity=".28" />
            <path d="M60 56Q80 49 100 56T140 56V130H60Z" fill={t.liquid} />
            <rect x="60" y="86" width="80" height="44" fill="#000" opacity=".1" />
            <rect x="82" y="64" width="17" height="17" rx="4" fill="#fff" opacity=".32" transform="rotate(-12 90 72)" />
            <rect x="106" y="82" width="15" height="15" rx="4" fill="#fff" opacity=".28" transform="rotate(14 113 89)" />
            <circle cx="94" cy="104" r="3.5" fill="#fff" opacity=".4" />
            <circle cx="108" cy="112" r="2.5" fill="#fff" opacity=".4" />
          </g>
          <path d="M72 44L75 112" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".5" />
          <path d="M68 38H132L124 120Q123 126 117 126H83Q77 126 76 120Z" fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" opacity=".9" />
          <path d="M110 16L100 86" stroke="#fff" strokeWidth="7" strokeLinecap="round" />
          <path d="M110 16L100 86" stroke={t.bg2} strokeWidth="7" strokeLinecap="round" strokeDasharray="6 7" />
          <g transform="translate(132 40) rotate(18)">
            <circle r="16" fill={t.fruit} />
            <circle r="12" fill={t.liquid} opacity=".85" />
            <path d="M0 -12V12M-12 0H12M-8.5 -8.5L8.5 8.5M8.5 -8.5L-8.5 8.5" stroke="#fff" strokeWidth="1.6" opacity=".8" />
          </g>
        </g>
      )}

      {kind === 'iced' && (
        <g>
          <path d="M104 6L110 6L104 54" stroke="#fff" strokeWidth="7" strokeLinecap="round" fill="none" />
          <g clipPath={`url(#${clip})`}>
            <rect x="66" y="58" width="68" height="74" fill="#fff" opacity=".3" />
            <rect x="66" y="76" width="68" height="56" fill={t.liquid} />
            <rect x="66" y="58" width="68" height="20" fill={t.fruit} opacity=".95" />
            <path d="M66 78Q84 70 100 78T134 78V84H66Z" fill={t.fruit} />
            <rect x="82" y="92" width="16" height="16" rx="4" fill="#fff" opacity=".3" transform="rotate(-10 90 100)" />
            <rect x="106" y="104" width="14" height="14" rx="4" fill="#fff" opacity=".26" transform="rotate(12 113 111)" />
          </g>
          <path d="M72 58H128L121 122Q120 128 114 128H86Q80 128 79 122Z" fill="none" stroke="#fff" strokeWidth="3" strokeLinejoin="round" opacity=".9" />
          <path d="M70 42Q100 30 130 42V56H70Z" fill="#fff" opacity=".85" />
          <rect x="66" y="54" width="68" height="7" rx="3.5" fill="#fff" />
          <rect x="82" y="96" width="36" height="16" rx="4" fill={t.bg2} opacity=".9" />
        </g>
      )}

      {kind === 'mug' && (
        <g>
          <path d="M82 42Q74 34 82 26T82 10" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".75" />
          <path d="M100 46Q92 38 100 30T100 14" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".75" />
          <path d="M118 42Q110 34 118 26T118 10" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".75" />
          <path d="M126 78H138Q154 78 154 94T138 110H124" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
          <path d="M62 68H126V104Q126 124 106 124H82Q62 124 62 104Z" fill="#fff" />
          <ellipse cx="94" cy="68" rx="32" ry="8" fill={t.liquid} />
          <ellipse cx="94" cy="67" rx="17" ry="4" fill={t.fruit} opacity=".9" />
          <ellipse cx="100" cy="128" rx="52" ry="7" fill="#fff" opacity=".85" />
        </g>
      )}

      {kind === 'cone' && (
        <g>
          <path d="M74 80L100 134L126 80Z" fill="#E8A752" />
          <path d="M82 92L112 92M88 106L106 106M80 80L106 126M94 80L110 112M108 80L96 106M120 80L100 128" stroke="#C57F2E" strokeWidth="2.2" opacity=".7" />
          <circle cx="100" cy="68" r="28" fill={t.fruit} />
          <path d="M72 70Q72 84 80 84Q84 94 90 84Q96 92 102 84Q110 94 114 84Q128 84 128 70Z" fill={t.fruit} />
          <circle cx="100" cy="48" r="24" fill={t.liquid} />
          <path d="M80 52Q84 66 92 56Q96 68 102 58Q110 70 116 56Q120 62 122 54L118 40H82Z" fill={t.liquid} />
          <circle cx="100" cy="22" r="7" fill="#E5173F" />
          <path d="M100 16Q104 6 112 4" stroke="#3a7d2c" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <circle cx="92" cy="44" r="3" fill="#fff" opacity=".5" />
        </g>
      )}

      {kind === 'burger' && (
        <g>
          <path d="M58 70Q58 34 100 34T142 70Z" fill="#E59A3C" />
          <circle cx="82" cy="52" r="2.4" fill="#FFE9B8" /><circle cx="100" cy="46" r="2.4" fill="#FFE9B8" /><circle cx="118" cy="54" r="2.4" fill="#FFE9B8" /><circle cx="108" cy="60" r="2.4" fill="#FFE9B8" />
          <path d="M54 70Q62 82 72 72Q82 84 92 72Q102 84 112 72Q122 84 132 72Q140 80 146 70V74H54Z" fill="#59B84A" />
          <path d="M60 78H140L134 90H66Z" fill="#FFC83D" />
          <rect x="58" y="88" width="84" height="14" rx="7" fill="#6B3B22" />
          <path d="M58 106H142Q142 124 100 124T58 106Z" fill="#E59A3C" />
        </g>
      )}

      {kind === 'cake' && (
        <g>
          <path d="M54 110L146 110L146 88L54 88Z" fill={t.fruit} />
          <path d="M54 88L146 88L130 52L70 52Z" fill={t.liquid} />
          <path d="M70 52L130 52L146 88L54 88Z" fill="none" />
          <rect x="54" y="98" width="92" height="5" fill={t.liquid} opacity=".55" />
          <path d="M60 52Q70 66 82 52Q94 68 106 52Q118 66 130 52V46H60Z" fill="#fff" opacity=".92" />
          <circle cx="100" cy="38" r="9" fill="#E5173F" />
          <path d="M100 30Q103 20 111 18" stroke="#3a7d2c" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <rect x="50" y="110" width="100" height="9" rx="4.5" fill="#fff" opacity=".9" />
        </g>
      )}

      {kind === 'pizza' && (
        <g>
          <path d="M100 130L52 56Q100 30 148 56Z" fill="#FFCB45" />
          <path d="M100 130L52 56Q100 30 148 56Z" fill="none" stroke="#E5A912" strokeWidth="2" strokeLinejoin="round" />
          <path d="M50 52Q100 24 150 52L146 66Q100 42 54 66Z" fill="#E8A752" stroke="#C57F2E" strokeWidth="2" strokeLinejoin="round" />
          <path d="M66 62Q72 76 80 64M94 56Q100 72 108 58M122 62Q128 74 136 62" stroke="#FFE08A" strokeWidth="5" strokeLinecap="round" fill="none" />
          <circle cx="86" cy="78" r="8" fill="#C62828" /><circle cx="86" cy="78" r="3" fill="#8E1B1B" opacity=".55" />
          <circle cx="116" cy="76" r="8" fill="#C62828" /><circle cx="116" cy="76" r="3" fill="#8E1B1B" opacity=".55" />
          <circle cx="101" cy="100" r="8" fill="#C62828" /><circle cx="101" cy="100" r="3" fill="#8E1B1B" opacity=".55" />
          <rect x="98" y="72" width="9" height="5" rx="2" fill="#4CAF50" transform="rotate(25 102 74)" />
          <rect x="72" y="92" width="9" height="5" rx="2" fill="#4CAF50" transform="rotate(-20 76 94)" />
          <rect x="118" y="94" width="9" height="5" rx="2" fill="#4CAF50" transform="rotate(35 122 96)" />
          <path d="M100 130L100 118" stroke="#FFCB45" strokeWidth="6" strokeLinecap="round" />
        </g>
      )}

      {kind === 'fries' && (
        <g>
          {[0, 1, 2, 3, 4, 5, 6].map((i) => (
            <rect key={i} x={68 + i * 9} y={30 + ((i * 7) % 4) * 5} width="8" height="66" rx="2.5" fill="#FFD54A" stroke="#E5A912" strokeWidth="1.5" transform={`rotate(${(i - 3) * 4} ${72 + i * 9} 96)`} />
          ))}
          <path d="M62 74H138L130 124Q129 130 123 130H77Q71 130 70 124Z" fill="#E5173F" />
          <path d="M66 92H134L132 108H68Z" fill="#fff" opacity=".92" />
          <path d="M62 74H138" stroke="#fff" strokeWidth="3" opacity=".6" />
        </g>
      )}

      {kind === 'wrap' && (
        <g>
          <path d="M72 82Q68 46 100 42Q132 46 128 82Z" fill="#F3D9A4" />
          <ellipse cx="100" cy="44" rx="24" ry="8" fill="#E8C27E" />
          <path d="M80 44Q84 28 94 38Q100 24 108 38Q116 28 120 44Z" fill="#59B84A" />
          <circle cx="92" cy="40" r="5" fill="#E5392B" /><circle cx="110" cy="38" r="4.5" fill="#E5392B" /><circle cx="101" cy="34" r="3.5" fill="#8A4B2A" />
          <path d="M84 46Q100 52 116 46" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" opacity=".9" />
          <path d="M70 80L76 72L84 80L92 72L100 80L108 72L116 80L124 72L130 80V126Q130 132 124 132H76Q70 132 70 126Z" fill="#F1E4CC" />
          <path d="M70 80L76 72L84 80L92 72L100 80L108 72L116 80L124 72L130 80" fill="none" stroke="#D9C39B" strokeWidth="2" strokeLinejoin="round" />
          <path d="M84 92V128M100 90V130M116 92V128" stroke="#D9C39B" strokeWidth="2" opacity=".7" />
          <rect x="70" y="104" width="60" height="9" fill="#E5392B" opacity=".85" />
        </g>
      )}

      {kind === 'bites' && (
        <g>
          <path d="M128 62H158L153 94H133Z" fill="#fff" />
          <ellipse cx="143" cy="62" rx="15" ry="4.5" fill="#E5392B" />
          <ellipse cx="143" cy="61" rx="8" ry="2" fill="#FF8A7A" opacity=".8" />
          <path d="M58 86Q54 62 78 58Q100 54 104 76Q108 98 82 102Q62 104 58 86Z" fill="#E0952B" />
          <path d="M66 84Q64 68 80 66Q96 64 98 78Q100 92 84 94Q68 96 66 84Z" fill="#F2B84B" />
          <circle cx="76" cy="74" r="2" fill="#C57A1A" /><circle cx="88" cy="86" r="2" fill="#C57A1A" /><circle cx="90" cy="70" r="1.8" fill="#C57A1A" />
          <g transform="translate(46 22) rotate(16 80 80)">
            <path d="M58 86Q54 62 78 58Q100 54 104 76Q108 98 82 102Q62 104 58 86Z" fill="#D88A22" />
            <path d="M66 84Q64 68 80 66Q96 64 98 78Q100 92 84 94Q68 96 66 84Z" fill="#EDAC40" />
            <circle cx="76" cy="74" r="2" fill="#C57A1A" /><circle cx="88" cy="86" r="2" fill="#C57A1A" />
          </g>
        </g>
      )}

      {kind === 'hotdog' && (
        <g>
          <rect x="48" y="80" width="104" height="32" rx="16" fill="#E59A3C" />
          <rect x="40" y="68" width="120" height="24" rx="12" fill="#B8422B" />
          <path d="M52 74H148" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".28" />
          <path d="M52 80L62 72L72 82L82 72L92 82L102 72L112 82L122 72L132 82L142 72L148 78" stroke="#FFD21F" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M50 90H150Q150 118 100 118T50 90Z" fill="#F0B04F" />
        </g>
      )}

      {kind === 'bowl' && (
        <g>
          <path d="M84 40Q76 32 84 24T84 8" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".75" />
          <path d="M102 44Q94 36 102 28T102 12" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".75" />
          <path d="M120 40Q112 32 120 24T120 8" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity=".75" />
          <path d="M60 88Q64 56 100 54T140 88Z" fill={t.liquid} />
          <circle cx="82" cy="70" r="4" fill={t.fruit} /><circle cx="102" cy="64" r="4" fill={t.fruit} /><circle cx="120" cy="74" r="4" fill={t.fruit} /><circle cx="96" cy="78" r="3" fill={t.fruit} />
          <circle cx="110" cy="58" r="4" fill="#E5392B" /><rect x="76" y="60" width="9" height="5" rx="2" fill="#59B84A" transform="rotate(-25 80 62)" />
          <path d="M50 86H150Q150 124 100 128T50 86Z" fill="#fff" />
          <path d="M53 98H147" stroke={t.bg2} strokeWidth="4" opacity=".65" />
        </g>
      )}
    </svg>
  );
}
