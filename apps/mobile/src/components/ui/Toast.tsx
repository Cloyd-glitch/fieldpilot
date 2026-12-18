import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertCircle, CheckCircle2, X } from 'lucide-react-native';
import { t } from '@fieldpilot/shared/i18n';
import { useTheme } from '../../theme';

type ToastTone = 'success' | 'danger';

interface ToastState {
  id: number;
  message: string;
  tone: ToastTone;
}

const ToastContext = createContext<{
  showToast: (message: string, tone?: ToastTone) => void;
} | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const { palette, radius, spacing, typography, borders } = useTheme();
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = useCallback((message: string, tone: ToastTone = 'success') => {
    const id = Date.now();
    setToast({ id, message, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 4000);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      <View style={styles.container}>
        {children}
        {toast && (
          <View
            accessibilityLiveRegion="polite"
            style={[
              styles.toast,
              {
                backgroundColor: palette.surface,
                borderColor: palette.lineControl,
                borderWidth: borders.width,
                borderRadius: radius.md,
                padding: spacing[3],
              },
            ]}
          >
            {toast.tone === 'danger' ? (
              <AlertCircle size={18} color={palette.danger} />
            ) : (
              <CheckCircle2 size={18} color={palette.success} />
            )}
            <Text
              style={{
                flex: 1,
                color: palette.ink,
                fontSize: typography.size.sm,
                lineHeight: typography.lineHeight.sm,
                fontWeight: '500',
              }}
            >
              {toast.message}
            </Text>
            <Pressable
              onPress={() => setToast(null)}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              style={styles.closeHit}
            >
              <X size={18} color={palette.inkMuted} />
            </Pressable>
          </View>
        )}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 92,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 50,
  },
  closeHit: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
