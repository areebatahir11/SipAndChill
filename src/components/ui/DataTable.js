import Card from './Card';

export function DataTable({ head, children, emptyText, colSpan }) {
  return (
    <Card className="slim-scroll overflow-x-auto !p-2">
      <table className="w-full border-separate border-spacing-0">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} className="whitespace-nowrap bg-blush px-3 py-3 text-left text-[13px] font-bold text-slate first:rounded-l-2xl first:pl-5 last:rounded-r-2xl last:pr-5">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr:last-child>td]:border-b-0 [&>tr:hover>td]:bg-mint/50 [&>tr>td]:transition-colors [&_td_a.rounded-full]:px-3 [&_td_a.rounded-full]:py-1.5 [&_td_a.rounded-full]:text-[13px] [&_td_button.rounded-full]:px-3 [&_td_button.rounded-full]:py-1.5 [&_td_button.rounded-full]:text-[13px]">
          {children}
          {emptyText && <tr><td colSpan={colSpan || head.length} className="p-10 text-center text-graphite">{emptyText}</td></tr>}
        </tbody>
      </table>
    </Card>
  );
}

export const Td = ({ className = '', ...props }) => (
  <td className={`border-b border-peach/70 px-3 py-3 align-middle first:pl-5 last:pr-5 ${className}`} {...props} />
);
