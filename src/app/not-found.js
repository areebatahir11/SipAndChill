import Link from 'next/link';

export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center p-6">
      <div className="pour grid w-full max-w-[480px] justify-items-center gap-3 rounded-[32px] border border-white p-8 text-center shadow-soft">
        <span aria-hidden className="grid size-14 place-items-center rounded-2xl bg-night"><span className="size-6 rotate-45 rounded-[50%_0_50%_50%] bg-rose" /></span>
      <h1 className="text-3xl font-extrabold">Page not found</h1>
      <p className="text-graphite">This page does not exist, or you do not have access to it.</p>
      <Link href="/" className="font-medium underline">Go to home</Link>
      </div>
    </main>
  );
}
