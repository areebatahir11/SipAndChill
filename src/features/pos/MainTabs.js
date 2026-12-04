'use client';

/** The counter's main category switcher: one large target per side of the menu, with how many of its items are in the order. */
export default function MainTabs({ tabs, active, onChoose, inCart }) {
  return (
    <div className="slim-scroll flex gap-1.5 overflow-x-auto rounded-[24px] border border-peach bg-white p-1.5 shadow-soft" role="group" aria-label="Main categories">
      {tabs.map((t) => {
        const on = active === t.id;
        const count = inCart(t.id);
        return (
          <button type="button" key={t.id} aria-pressed={on} onClick={() => onChoose(t.id)}
            className={`relative flex min-w-[9rem] flex-1 shrink-0 cursor-pointer items-center justify-center gap-2.5 whitespace-nowrap rounded-[18px] px-4 py-3 font-display text-[17px] font-bold transition-colors ${on ? 'jamun text-white' : 'text-night hover:bg-blush'}`}>
            <span aria-hidden className={`grid size-9 place-items-center rounded-full text-xl leading-none ${on ? 'bg-white/15' : 'bg-blush'}`}>{t.icon}</span>
            {t.name}
            {count > 0 && t.id !== 'all' && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-rose px-1.5 font-sans text-xs text-night" aria-label={`${count} in order`}>{count}</span>}
          </button>
        );
      })}
    </div>
  );
}
