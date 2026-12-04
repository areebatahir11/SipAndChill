const tones = {
  plain: ['border-peach/80 bg-white', 'text-graphite'],
  jamun: ['jamun border-night text-white', 'text-sand'],
  pista: ['border-sand bg-mint', 'text-moss'],
  guava: ['border-rose bg-petal', 'text-berry'],
};

/** One headline number. `hint` is small supporting text under it. `tone`: plain | jamun | pista | guava. */
export default function StatCard({ label, value, hint, tone = 'plain', className = '' }) {
  const [box, soft] = tones[tone];
  return (
    <div className={`flex flex-col rounded-3xl border p-5 shadow-soft ${box} ${className}`}>
      <p className={`text-[13.5px] font-semibold ${soft}`}>{label}</p>
      <p className={`mt-2 break-words font-display font-extrabold leading-none tracking-tight ${tone === 'jamun' ? 'text-4xl md:text-[42px]' : 'text-[30px]'}`}>{value}</p>
      {hint && <p className={`mt-auto pt-3 text-[13px] ${tone === 'jamun' ? 'text-white/75' : 'text-graphite'}`}>{hint}</p>}
    </div>
  );
}
