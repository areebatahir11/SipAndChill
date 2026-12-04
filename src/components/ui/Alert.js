const tones = {
  error: ['border-rose bg-petal text-berry font-medium', 'bg-berry text-white'],
  success: ['border-sand bg-mint text-night', 'bg-moss text-white'],
};

export default function Alert({ tone = 'error', children, className = '' }) {
  const [box, dot] = tones[tone];
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={`m-0 rounded-2xl border px-3.5 py-2.5 ${box} ${className}`}>
      <span className={`mr-2.5 inline-grid size-5 place-items-center rounded-full text-xs font-bold ${dot}`}>
        {tone === 'error' ? '!' : '✓'}
      </span>
      {children}
    </p>
  );
}
