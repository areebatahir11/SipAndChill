// Shown instantly while the next page is being prepared on the server, so a click never looks "dead".
export default function Loading() {
  return (
    <div className="animate-pulse" role="status" aria-busy="true" aria-label="Loading">
      <div className="pour mb-6 rounded-[28px] p-6">
        <div className="mb-3 h-9 w-56 rounded-full bg-white" />
        <div className="h-4 w-80 max-w-full rounded-full bg-white/70" />
      </div>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="h-28 rounded-3xl bg-peach/60" />
        <div className="h-28 rounded-3xl bg-peach/60" />
        <div className="h-28 rounded-3xl bg-peach/60" />
      </div>
      <div className="h-72 rounded-3xl bg-peach/50" />
    </div>
  );
}
