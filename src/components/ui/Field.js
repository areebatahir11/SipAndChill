const inputClass =
  'w-full rounded-2xl border border-peach bg-blush/60 px-3.5 py-2.5 font-normal text-night transition placeholder:text-graphite/60 hover:border-taupe focus:border-falsa focus:bg-white focus:outline-none focus:ring-4 focus:ring-falsa/15';

export const Input = ({ className = '', ...props }) => <input className={`${inputClass} ${className}`} {...props} />;

export const Textarea = ({ className = '', ...props }) => <textarea className={`${inputClass} ${className}`} {...props} />;

export const Select = ({ className = '', children, ...props }) => (
  <select className={`${inputClass} ${className}`} {...props}>{children}</select>
);

/** Label + control. Usage: <Field label="Email"><Input .../></Field> */
export function Field({ label, hint, children }) {
  return (
    <label className="grid gap-1.5 text-sm font-semibold text-slate">
      {label}
      {children}
      {hint && <span className="text-xs font-normal leading-snug text-graphite">{hint}</span>}
    </label>
  );
}

export const Form = ({ className = '', ...props }) => <form className={`grid gap-4 ${className}`} {...props} />;
