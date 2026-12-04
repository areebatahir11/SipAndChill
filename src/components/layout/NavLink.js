'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import NavIcon from './NavIcon';

/** Sidebar link. `hint` is a small plain-words line under the label. `exact` (default) highlights only the exact path. */
export default function NavLink({ href, children, hint, exact = true }) {
  const pathname = usePathname();
  const active = exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={`group flex shrink-0 items-center gap-3 rounded-2xl p-1 pr-3 leading-tight transition-colors ${
        active ? 'bg-sand text-night' : 'text-white/90 hover:bg-white/10'
      }`}
    >
      <span className={`nav-icon grid size-9 flex-none place-items-center rounded-xl transition-colors ${active ? 'bg-night text-sand' : 'bg-white/8 text-taupe group-hover:text-rose'}`}>
        <NavIcon href={href} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className={active ? 'font-bold' : 'font-medium'}>{children}</span>
        {hint && <small className={`nav-hint truncate text-[12px] font-normal ${active ? 'text-slate' : 'text-taupe'}`}>{hint}</small>}
      </span>
    </Link>
  );
}
