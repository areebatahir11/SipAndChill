/** Shared frame of the public login and signup pages: the café video on one side, the form on the other. */
export default function AuthCard({ title, sub, children, footer }) {
  return (
    <div className="relative isolate min-h-screen bg-blush lg:grid lg:grid-cols-[1.05fr_1fr] lg:gap-3 lg:p-3">
      {/* Phones: the video sits behind the form. Large screens: it becomes the left panel. */}
      <div className="absolute inset-0 -z-10 overflow-hidden bg-night lg:sticky lg:inset-auto lg:top-3 lg:z-0 lg:h-[calc(100vh-1.5rem)] lg:rounded-[32px]">
        {/* Background video (muted + playsInline so it autoplays on phones too). */}
        <video className="absolute inset-0 h-full w-full object-cover" src="/media/auth-bg.mp4" poster="/media/auth-bg.jpg"
          autoPlay muted loop playsInline preload="auto" aria-hidden="true" />
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,color-mix(in_srgb,var(--color-night)_72%,transparent)_0%,color-mix(in_srgb,var(--color-falsa)_48%,transparent)_45%,color-mix(in_srgb,var(--color-night)_94%,transparent)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 hidden p-10 text-white lg:block xl:p-14">
          <h2 className="max-w-[13ch] text-5xl font-extrabold leading-[1.02] xl:text-6xl">Run your juice and coffee counter.</h2>
          <p className="mt-4 max-w-md text-[17px] text-white/80">Orders, menu, stock and receipts in one place.</p>
          <ul className="mt-7 flex flex-wrap gap-2.5 text-sm font-bold text-night">
            <li className="rounded-full bg-sand px-4 py-2">Take orders fast</li>
            <li className="rounded-full bg-rose px-4 py-2">Print receipts</li>
            <li className="rounded-full bg-white px-4 py-2">Watch your stock</li>
          </ul>
        </div>
      </div>

      <div className="grid min-h-screen place-items-center p-4 sm:p-6 lg:min-h-[calc(100vh-1.5rem)]">
        <div className="w-full max-w-[460px] overflow-hidden rounded-[32px] border border-white bg-white/95 shadow-lift backdrop-blur-md">
          <div className="pour px-7 pb-5 pt-6 sm:px-9">
            <img src="/brand/pearl-logo-light.png" alt="PearlSolutions" width={720} height={484} className="mx-auto mb-3 block h-auto w-[150px]" style={{ width: 150, height: 'auto' }} />
            <h1 className="text-[30px] font-extrabold leading-tight">{title}</h1>
            <p className="text-graphite">{sub}</p>
          </div>
          <div className="px-7 pb-7 sm:px-9">
            {children}
            <p className="mt-5 border-t border-peach pt-4 text-[13px] text-graphite">{footer}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
