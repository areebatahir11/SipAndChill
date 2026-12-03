'use client';

/** The counter's main category switcher: one large target per side of the menu, with how many of its items are in the order. */
export default function MainTabs({ tabs, active, onChoose, inCart }) {
  return (
    <div className="slim-scroll -mx-2 flex gap-2.5 overflow-x-auto px-2 py-1" role="group" aria-label="Main categories">
      {tabs.map((t) => {
        const on = active === t.id;
        const count = inCart(t.id);
        return (
          <button type="button" key={t.id} aria-pressed={on} onClick={() => onChoose(t.id)}
            className={`relative flex min-w-[9rem] flex-1 shrink-0 cursor-pointer items-center justify-center gap-2.5 whitespace-nowrap rounded-2xl px-4 py-3.5 text-base font-extrabold tracking-tight transition-colors ${on ? 'bg-night text-white shadow-lg' : 'bg-white text-night ring-2 ring-peach hover:ring-rose'}`}>
            <span aria-hidden className="text-2xl leading-none">{t.icon}</span>
            {t.name}
            {count > 0 && t.id !== 'all' && <span className={`grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs ${on ? 'bg-rose text-night' : 'bg-night text-white'}`} aria-label={`${count} in order`}>{count}</span>}
          </button>
        );
      })}
    </div>
  );
}
