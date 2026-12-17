import type { Metadata } from 'next';
import { t } from '@fieldpilot/shared';
import './globals.css';

export const metadata: Metadata = {
  title: `${t('app.name')} — ${t('app.tagline')}`,
  description: t('app.tagline'),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full">
      <body className="min-h-full flex flex-col bg-[var(--fp-canvas)] text-[var(--fp-ink)]">
        {children}
      </body>
    </html>
  );
}
