import type { ReactNode } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme';

export function Dialog({
  visible,
  title,
  description,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { palette, radius, spacing, typography, borders, reduceMotion } = useTheme();

  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          accessibilityViewIsModal
          style={[
            styles.panel,
            {
              backgroundColor: palette.surface,
              borderColor: palette.line,
              borderWidth: borders.width,
              borderRadius: radius.lg,
              padding: spacing[5],
              gap: spacing[3],
            },
          ]}
        >
          <Text
            style={{
              color: palette.ink,
              fontSize: typography.size.lg,
              lineHeight: typography.lineHeight.lg,
              fontWeight: '700',
            }}
          >
            {title}
          </Text>
          {description ? (
            <Text
              style={{
                color: palette.inkMuted,
                fontSize: typography.size.sm,
                lineHeight: typography.lineHeight.sm,
              }}
            >
              {description}
            </Text>
          ) : null}
          <View style={{ gap: spacing[2], marginTop: spacing[2] }}>{children}</View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 20, 27, 0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  panel: {
    width: '100%',
  },
});
