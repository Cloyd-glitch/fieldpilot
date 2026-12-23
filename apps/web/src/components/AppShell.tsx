'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Calendar, FileText, LogOut, Palette, Plus, Sparkles, Users } from 'lucide-react';
import { t, type TranslationKey } from '@fieldpilot/shared';
import { authApi, type SessionInfo } from '@/lib/api';
import { Button, FieldPilotLogo, OfflineBanner } from '@/components/ui';

const NAV_ITEMS: { href: string; labelKey: TranslationKey; icon: typeof Calendar }[] = [
  { href: '/bookings', labelKey: 'nav.bookings', icon: Calendar },
  { href: '/bookings/new', labelKey: 'nav.newBooking', icon: Plus },
  { href: '/customers', labelKey: 'nav.customers', icon: Users },
  { href: '/styleguide', labelKey: 'nav.styleguide', icon: Palette },
];

export function AppShell({
  session,
  children,
}: {
  session?: SessionInfo | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [isOffline, setIsOffline] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const sync = () => setIsOffline(!navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await authApi.logout();
    } catch {
      // Clear navigation state regardless
    } finally {
      setSigningOut(false);
      router.replace('/login');
    }
  }

  return (
    <div className="min-h-screen bg-[var(--fp-canvas)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[12px] focus:bg-[var(--fp-brand-teal)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--fp-on-brand)]"
      >
        {t('nav.skipToContent')}
      </a>

      <header className="border-b border-[var(--fp-line)] bg-[var(--fp-surface)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/bookings" className="rounded-[12px]">
              <FieldPilotLogo />
            </Link>
            {session && (
              <span className="rounded-[8px] bg-[var(--fp-teal-tint)] px-2.5 py-1 text-xs font-semibold text-[var(--fp-brand-teal)]">
                {t('nav.businessRole', {
                  business: session.business.name,
                  role: session.role,
                })}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <nav aria-label={t('nav.menu')} className="flex flex-wrap items-center gap-1">
              {session?.role === 'owner' && <Link href="/developer"
                className="inline-flex min-h-10 items-center rounded-[12px] px-3 py-2 text-sm font-medium text-[var(--fp-ink)]">Developer</Link>}
              {session?.role === 'owner' && (
                <Link href="/settings/reminders" aria-current={pathname === '/settings/reminders' ? 'page' : undefined}
                  className="inline-flex min-h-10 items-center rounded-[12px] px-3 py-2 text-sm font-medium text-[var(--fp-ink)] hover:bg-[var(--fp-canvas)]">
                  {t('finance.notifications')}
                </Link>
              )}
              {session && session.role !== 'technician' && (
                <Link href="/finance" aria-current={pathname === '/finance' ? 'page' : undefined}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-[12px] px-3 py-2 text-sm font-medium text-[var(--fp-ink)] hover:bg-[var(--fp-canvas)]">
                  <FileText className="h-4 w-4" aria-hidden="true" />{t('finance.title')}
                </Link>
              )}
              {session && session.role !== 'technician' && (
                <Link href="/assistant" aria-current={pathname === '/assistant' ? 'page' : undefined}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-[12px] px-3 py-2 text-sm font-medium text-[var(--fp-ink)] hover:bg-[var(--fp-canvas)]">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />{t('ai.title')}
                </Link>
              )}
              {session?.role === 'owner' && (
                <Link href="/settings/prices" aria-current={pathname === '/settings/prices' ? 'page' : undefined}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-[12px] px-3 py-2 text-sm font-medium text-[var(--fp-ink)] hover:bg-[var(--fp-canvas)]">
                  {t('ai.prices')}
                </Link>
              )}
              {session?.role === 'owner' && (
                <Link href="/settings/branding" aria-current={pathname === '/settings/branding' ? 'page' : undefined}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-[12px] px-3 py-2 text-sm font-medium text-[var(--fp-ink)] hover:bg-[var(--fp-canvas)]">
                  <Palette className="h-4 w-4" aria-hidden="true" />{t('live.branding')}
                </Link>
              )}
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href ||
                  (item.href === '/bookings' && pathname === '/');

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={[
                      'inline-flex min-h-10 items-center gap-1.5 rounded-[12px] px-3 py-2 text-sm font-medium transition-colors',
                      active
                        ? 'bg-[var(--fp-teal-tint)] text-[var(--fp-brand-teal)]'
                        : 'text-[var(--fp-ink)] hover:bg-[var(--fp-canvas)]',
                    ].join(' ')}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t(item.labelKey)}</span>
                  </Link>
                );
              })}
            </nav>

            {session && (
              <Button
                variant="ghost"
                size="sm"
                loading={signingOut}
                onClick={handleSignOut}
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{t('nav.signOut')}</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6"
      >
        {isOffline && <OfflineBanner />}
        {children}
      </main>
    </div>
  );
}
