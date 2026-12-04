// Status is shown by icon + label, not hue alone.
const tones = {
  neutral: 'bg-peach text-slate',
  ok: 'bg-sand text-night before:content-["✓"] before:font-bold',
  off: 'bg-blush text-graphite ring-1 ring-inset ring-peach before:content-["–"] before:font-bold',
  alert: 'bg-rose text-berry before:content-["!"] before:font-extrabold',
};

export default function Pill({ tone = 'neutral', children }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-0.5 text-[13px] font-semibold ${tones[tone]}`}>
      {children}
    </span>
  );
}
