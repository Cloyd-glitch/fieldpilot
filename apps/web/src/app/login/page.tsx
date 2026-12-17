'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { t } from '@fieldpilot/shared';
import { ApiError, authApi } from '@/lib/api';
import { Button, Card, ErrorBanner, FieldPilotLogo, Input } from '@/components/ui';

type AuthMode = 'login' | 'signup';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>('login');
  const [businessName, setBusinessName] = useState('');
  const [timezone, setTimezone] = useState('Asia/Manila');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setErrorMessage(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await authApi.login({ email, password });
      } else {
        await authApi.signup({
          businessName,
          timezone,
          email,
          password,
        });
      }
      router.replace('/bookings');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setErrorMessage(t('auth.error.invalid'));
        } else if (err.status === 429) {
          setErrorMessage(t('auth.error.throttled'));
        } else if (err.status === 409) {
          setErrorMessage(t('auth.error.conflict'));
        } else if (err.isConnectionError || err.status >= 500) {
          setErrorMessage(t('common.apiDownError'));
        } else {
          setErrorMessage(err.message || t('auth.error.generic'));
        }
      } else {
        setErrorMessage(t('auth.error.generic'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[var(--fp-canvas)] px-4 py-8">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <FieldPilotLogo />
        </div>

        <Card className="p-6">
          <h1 className="text-xl font-bold text-[var(--fp-ink)]">
            {mode === 'login' ? t('auth.login.title') : t('auth.signup.title')}
          </h1>
          <p className="mt-1 text-sm text-[var(--fp-ink-muted)]">
            {mode === 'login' ? t('auth.login.subtitle') : t('auth.signup.subtitle')}
          </p>

          <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-4" noValidate>
            {errorMessage && <ErrorBanner message={errorMessage} />}

            {mode === 'signup' && (
              <>
                <Input
                  label={t('auth.businessName.label')}
                  placeholder={t('auth.businessName.placeholder')}
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  required
                />
                <Input
                  label={t('auth.timezone.label')}
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  required
                />
              </>
            )}

            <Input
              label={t('auth.email.label')}
              type="email"
              autoComplete="email"
              placeholder={t('auth.email.placeholder')}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />

            <Input
              label={t('auth.password.label')}
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder={t('auth.password.placeholder')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <Button type="submit" variant="primary" fullWidth loading={submitting}>
              {submitting
                ? t('auth.submit.working')
                : mode === 'login'
                  ? t('auth.submit.login')
                  : t('auth.submit.signup')}
            </Button>
          </form>

          <div className="mt-5 border-t border-[var(--fp-line)] pt-4 text-center">
            <button
              type="button"
              onClick={() => {
                setMode((prev) => (prev === 'login' ? 'signup' : 'login'));
                setErrorMessage(null);
              }}
              className="rounded-[8px] px-2 py-1 text-sm font-medium text-[var(--fp-brand-teal)] hover:underline"
            >
              {mode === 'login' ? t('auth.switch.toSignup') : t('auth.switch.toLogin')}
            </button>
          </div>
        </Card>
      </div>
    </main>
  );
}
