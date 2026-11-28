import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Internal | Nakshi',
  description: 'The private Nakshi workspace.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
