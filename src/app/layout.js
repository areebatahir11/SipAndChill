import { Bricolage_Grotesque, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

// Body text: Plus Jakarta Sans. Headings and big numbers: Bricolage Grotesque. Both are served by Next from our own domain.
const font = Plus_Jakarta_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-ui' });
const head = Bricolage_Grotesque({ subsets: ['latin'], display: 'swap', variable: '--font-head' });

export const metadata = { title: 'PearlSolutions', description: 'Orders, menu and stock software for juice and coffee shops' };
export const viewport = { themeColor: '#2c1d44' };

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${font.variable} ${head.variable}`}>
      <body>{children}</body>
    </html>
  );
}
