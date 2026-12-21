import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { t } from '@fieldpilot/shared/i18n';
import { ApiRequestError, getApiBaseUrl, mobileApi, NetworkError, UnauthorizedError, type MobileSession } from '../api';
import { useTheme } from '../theme';
import { Button, Card, Dialog, ErrorBanner, FieldPilotLogo, Input } from '../components/ui';

export function LoginScreen({
  onLoggedIn,
  notice,
  businessId,
  onDiscardSavedWork,
  pendingCount = 0,
}: {
  onLoggedIn: (session: MobileSession) => Promise<void>;
  notice?: string;
  businessId?: string;
  onDiscardSavedWork?: () => Promise<void>;
  pendingCount?: number;
}) {
  const { palette, spacing, typography, monoFont } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discardOpen, setDiscardOpen] = useState(false);

  async function handleLogin() {
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      const session = await mobileApi.login(email.trim(), password, businessId);
      await onLoggedIn(session);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        setError(t('auth.error.invalid'));
      } else if (err instanceof NetworkError) {
        setError(t('common.apiDownError'));
      } else if (err instanceof ApiRequestError && err.status === 429) {
        setError(t('auth.error.throttled'));
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(t('auth.error.generic'));
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: palette.canvas }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingHorizontal: spacing[4], paddingVertical: spacing[8], gap: spacing[5] },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.logoWrap}>
          <FieldPilotLogo />
        </View>

        <Card style={{ gap: spacing[4] }}>
          <View style={{ gap: spacing[1] }}>
            <Text
              style={{
                color: palette.ink,
                fontSize: typography.size['2xl'],
                lineHeight: typography.lineHeight['2xl'],
                fontWeight: '700',
              }}
            >
              {t('auth.login.title')}
            </Text>
            <Text
              style={{
                color: palette.inkMuted,
                fontSize: typography.size.sm,
                lineHeight: typography.lineHeight.sm,
              }}
            >
              {t('auth.login.subtitle')}
            </Text>
          </View>

          {notice ? <ErrorBanner message={notice} /> : null}
          {error ? <ErrorBanner message={error} /> : null}

          <Input
            label={t('auth.email.label')}
            placeholder={t('auth.email.placeholder')}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />

          <Input
            label={t('auth.password.label')}
            placeholder={t('auth.password.placeholder')}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          <Button
            variant="primary"
            fullWidth
            loading={loading}
            label={loading ? t('auth.submit.working') : t('auth.submit.login')}
            onPress={() => void handleLogin()}
          />
          {onDiscardSavedWork ? (
            <Button variant="ghost" label={t('mobile.logout.discardSaved')} disabled={loading}
              onPress={() => setDiscardOpen(true)} />
          ) : null}

          <Text
            style={{
              color: palette.inkMuted,
              fontFamily: monoFont,
              fontSize: typography.size.xs,
              textAlign: 'center',
            }}
          >
            {t('mobile.apiUrl.hint', { url: getApiBaseUrl() })}
          </Text>
        </Card>
      </ScrollView>
      <Dialog
        visible={discardOpen}
        title={pendingCount > 0 ? t('mobile.logout.unsentTitle') : t('mobile.logout.cachedTitle')}
        description={pendingCount > 0 ? t('mobile.logout.unsentBody', { count: pendingCount }) : t('mobile.logout.cachedBody')}
        onClose={() => setDiscardOpen(false)}
      >
        <Button variant="secondary" label={t('mobile.logout.stay')} onPress={() => setDiscardOpen(false)} />
        <Button variant="danger" label={t('mobile.logout.discardSaved')} onPress={() => {
          setDiscardOpen(false);
          void onDiscardSavedWork?.().catch(() => setError(t('mobile.logout.error')));
        }} />
      </Dialog>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  logoWrap: {
    alignItems: 'center',
  },
});
