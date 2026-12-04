import SliceArt from './SliceArt';

export default function PageHeader({ title, sub, children, compact = false }) {
  return (
    <div className={`pour relative isolate mb-6 flex flex-wrap items-center justify-between gap-4 overflow-hidden rounded-[28px] border border-white shadow-soft ${compact ? 'px-5 py-4' : 'px-5 py-5 md:px-7 md:py-7'}`}>
      <SliceArt className={`pointer-events-none absolute -z-10 ${compact ? '-right-6 -top-6 h-28 opacity-45' : '-right-4 -top-4 h-40 opacity-80'}`} />
      <div className="min-w-0">
        <h1 className={`font-extrabold leading-tight ${compact ? 'text-[26px]' : 'text-[28px] md:text-4xl'}`}>{title}</h1>
        {sub && <p className="mt-1 text-graphite">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2.5 [&>input]:!w-56 [&>input]:!bg-white [&>select]:!w-56 [&>select]:!bg-white">{children}</div>}
    </div>
  );
}
