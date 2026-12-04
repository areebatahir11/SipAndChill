'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

/**
 * Frame around both sidebars. Large screens: a floating jamun panel that stays in view.
 * Phones and tablets: a slim top bar with a Menu button that slides the same panel in, so pages start with their own content.
 */
export default function NavShell({ title, children }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => { setOpen(false); }, [pathname]); // a tapped link closes the menu
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="min-w-0 lg:sticky lg:top-0 lg:h-screen lg:p-3 lg:pr-0">
      <div className="jamun m-3 mb-0 flex items-center justify-between gap-3 rounded-[22px] px-4 py-3 text-white lg:hidden">
        <b className="min-w-0 truncate font-display text-lg">{title}</b>
        <button type="button" onClick={() => setOpen(true)} aria-expanded={open} className="flex cursor-pointer items-center gap-2 rounded-full bg-sand px-4 py-2 text-sm font-bold text-night">
          <span aria-hidden className="grid gap-[3px]"><i className="block h-0.5 w-4 rounded bg-night" /><i className="block h-0.5 w-4 rounded bg-night" /><i className="block h-0.5 w-4 rounded bg-night" /></span>
          Menu
        </button>
      </div>
      {open && <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-night/60 backdrop-blur-sm lg:hidden" />}
      <aside className={`jamun flex-col gap-3 rounded-[28px] p-4 text-white/85 shadow-lift lg:static lg:flex lg:h-full lg:w-auto ${open ? 'slide-in fixed inset-y-2 left-2 z-50 flex w-[min(290px,calc(100vw-3.5rem))]' : 'hidden'}`}>
        <button type="button" onClick={() => setOpen(false)} className="cursor-pointer self-end rounded-full bg-white/10 px-3 py-1 text-sm font-semibold text-white lg:hidden">Close</button>
        {children}
      </aside>
    </div>
  );
}
