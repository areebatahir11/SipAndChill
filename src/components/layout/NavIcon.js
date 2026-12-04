/** Small line icons for the sidebar, chosen by link address. Unknown address = a simple dot. */
const PATHS = {
  '/': 'M4 20V11M10 20V4M16 20v-6M22 20H2',
  '/pos': 'M6 8h12l-1.2 11.2a2 2 0 0 1-2 1.8H9.200a2 2 0 0 1-2-1.800zM5 8h14M12 8l2-5h3',
  '/orders': 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  '/kitchen': 'M6 14a4 4 0 0 1-1-7.9A4 4 0 0 1 12 4a4 4 0 0 1 7 2.1A4 4 0 0 1 18 14v6H6zM6 17h12',
  '/products': 'M4 5a2 2 0 0 1 2-2h13v18H6a2 2 0 0 1-2-2zM4 18a2 2 0 0 1 2-2h13M9 8h6',
  '/categories': 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  '/discounts': 'M3 12V4h8l10 10-8 8zM7.500 8.500h.01',
  '/ingredients': 'M12 3l9 4.500v9L12 21l-9-4.500v-9zM3 7.500l9 4.500 9-4.500M12 12v9',
  '/suppliers': 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19.500a1.500 1.500 0 1 0 0-.01M17 19.500a1.500 1.500 0 1 0 0-.01',
  '/expenses': 'M3 7a2 2 0 0 1 2-2h12v3M3 7v11a2 2 0 0 0 2 2h15V8H5a2 2 0 0 1-2-1M16 14h.01',
  '/staff': 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21a7 7 0 0 1 14 0M16 4a3.500 3.500 0 0 1 0 7M18 14a6 6 0 0 1 4 6',
  '/settings': 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  '/billing': 'M3 6h18v12H3zM3 10h18M7 15h4',
  '/account': 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0',
  '/platform': 'M4 20V11M10 20V4M16 20v-6M22 20H2',
  '/platform/clients': 'M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-5h4v5',
  '/platform/usage': 'M3 12h4l3-8 4 16 3-8h4',
  '/platform/account': 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21a8 8 0 0 1 16 0',
};

export default function NavIcon({ href }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className="size-[19px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[href] ?? 'M12 12h.01'} />
    </svg>
  );
}
