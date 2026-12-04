export default function Card({ className = '', children, ...props }) {
  return (
    <div className={`rounded-3xl border border-peach/80 bg-white p-5 shadow-soft md:p-6 ${className}`} {...props}>
      {children}
    </div>
  );
}
