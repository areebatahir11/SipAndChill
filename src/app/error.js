'use client';
import { Button } from '@/components/ui';

/** Shown when a page crashes unexpectedly. Technical details are only in the server log, never on screen. */
export default function ErrorPage({ reset }) {
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="pour grid w-full max-w-[480px] justify-items-center gap-3 rounded-[32px] border border-white p-8 text-center shadow-soft">
        <span aria-hidden className="grid size-14 place-items-center rounded-2xl bg-night"><span className="size-6 rotate-45 rounded-[50%_0_50%_50%] bg-rose" /></span>
      <h1 className="text-3xl font-extrabold">Something went wrong</h1>
      <p className="text-graphite">The page could not be loaded. Your data is safe. Please try again, and contact support if it keeps happening.</p>
      <div className="flex justify-center gap-2">
        <Button variant="primary" onClick={() => reset()}>Try again</Button>
        <Button onClick={() => { window.location.href = '/'; }}>Go to home</Button>
      </div>
      </div>
    </main>
  );
}
