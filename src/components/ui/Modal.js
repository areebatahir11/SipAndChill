'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Button from './Button';

/**
 * Dialog. It is drawn straight into <body> (a portal), not where it is written in the page. Page headers and cards create their own
 * stacking boxes (isolate, hover translate, overflow-hidden), and a dialog inside one of them ends up UNDER later parts of the page
 * such as the sticky filter bar of Take Orders. In <body> it is always on top, on every page and for every client.
 */
export default function Modal({ title, onClose, children, wide = false }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 grid items-end justify-items-center bg-night/60 backdrop-blur-sm sm:place-items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`rise slim-scroll max-h-[92vh] w-full ${wide ? 'sm:max-w-[860px]' : 'sm:max-w-[500px]'} overflow-auto rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pour sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-peach px-6 py-4">
          <h3 className="text-lg font-bold">{title}</h3>
          <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
        </div>
        <div className="p-6">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
