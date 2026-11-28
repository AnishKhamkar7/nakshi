import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Nakshi | Make room for what matters',
  description: 'A thoughtful home for your next big idea.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
