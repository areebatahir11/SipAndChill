const base =
  'inline-flex items-center justify-center rounded-full border px-5 py-2 font-semibold transition cursor-pointer enabled:active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-55';

const variants = {
  secondary: 'border-peach bg-white text-night hover:border-taupe hover:bg-blush',
  primary: 'border-night bg-night text-white shadow-soft hover:border-slate hover:bg-slate',
  accent: 'border-sand bg-sand text-night hover:border-moss/40 hover:bg-mint',
  ghost: 'border-transparent bg-transparent text-graphite hover:bg-blush hover:text-night',
  danger: 'border-rose bg-petal text-berry hover:border-berry hover:bg-berry hover:text-white',
  dangerSolid: 'border-berry bg-berry text-white hover:bg-night',
  sidebar: 'w-full border-white/15 bg-white/5 text-white hover:border-rose hover:bg-rose hover:text-night',
};
const sizes = { md: '', sm: 'px-3.5 py-1 text-[13.5px]', lg: 'px-5 py-3.5 text-base' };

/** Class string shared by <Button> and <ButtonLink> so links can look exactly like buttons. */
export const buttonClass = ({ variant = 'secondary', size = 'md', className = '' } = {}) =>
  `${base} ${variants[variant]} ${sizes[size]} ${className}`;

export default function Button({ variant, size, className, type = 'button', ...props }) {
  return <button type={type} className={buttonClass({ variant, size, className })} {...props} />;
}
