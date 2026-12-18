import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useTheme } from '../../theme';

export interface InputProps extends TextInputProps {
  label: string;
  error?: string;
  hint?: string;
}

export function Input({ label, error, hint, style, ...rest }: InputProps) {
  const { palette, radius, spacing, typography, borders } = useTheme();

  return (
    <View style={{ gap: spacing[1] }}>
      <Text
        style={{
          color: palette.ink,
          fontSize: typography.size.sm,
          lineHeight: typography.lineHeight.sm,
          fontWeight: '600',
        }}
      >
        {label}
      </Text>
      <TextInput
        placeholderTextColor={palette.inkMuted}
        accessibilityLabel={label}
        style={[
          styles.input,
          {
            minHeight: spacing[12],
            borderRadius: radius.md,
            borderWidth: borders.width,
            borderColor: error ? palette.danger : palette.lineControl,
            backgroundColor: palette.surface,
            color: palette.ink,
            fontSize: typography.size.base,
            paddingHorizontal: spacing[3],
            paddingVertical: spacing[2],
          },
          style,
        ]}
        {...rest}
      />
      {hint && !error && (
        <Text
          style={{
            color: palette.inkMuted,
            fontSize: typography.size.xs,
            lineHeight: typography.lineHeight.xs,
          }}
        >
          {hint}
        </Text>
      )}
      {error && (
        <Text
          accessibilityRole="alert"
          style={{
            color: palette.danger,
            fontSize: typography.size.sm,
            lineHeight: typography.lineHeight.sm,
            fontWeight: '600',
          }}
        >
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  input: {
    width: '100%',
  },
});
