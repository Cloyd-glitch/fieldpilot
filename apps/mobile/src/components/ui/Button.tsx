import { ActivityIndicator, Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';
import type { ReactNode } from 'react';
import { useTheme } from '../../theme';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  icon?: ReactNode;
  style?: ViewStyle;
  accessibilityLabel?: string;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  fullWidth = false,
  icon,
  style,
  accessibilityLabel,
}: ButtonProps) {
  const { palette, radius, spacing, typography, borders } = useTheme();
  const isDisabled = disabled || loading;

  const bg =
    variant === 'primary'
      ? palette.brandTeal
      : variant === 'danger'
        ? palette.danger
        : variant === 'secondary'
          ? palette.surface
          : 'transparent';

  const textColor =
    variant === 'primary' || variant === 'danger' ? palette.onBrand : palette.ink;

  const borderColor = variant === 'secondary' ? palette.lineControl : 'transparent';

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: spacing[12], // 48 dp minimum touch target
          borderRadius: radius.md,
          paddingHorizontal: spacing[4],
          paddingVertical: spacing[3],
          backgroundColor: bg,
          borderWidth: borders.width,
          borderColor,
          opacity: isDisabled ? 0.55 : pressed ? 0.85 : 1,
        },
        fullWidth && styles.fullWidth,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : (
        icon
      )}
      <Text
        style={{
          color: textColor,
          fontSize: typography.size.base,
          lineHeight: typography.lineHeight.base,
          fontWeight: '600',
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  fullWidth: {
    width: '100%',
  },
});
