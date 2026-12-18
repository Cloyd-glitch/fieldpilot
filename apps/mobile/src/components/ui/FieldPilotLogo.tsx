import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { t } from '@fieldpilot/shared/i18n';
import { useTheme } from '../../theme';

export function FieldPilotLogo({ compact = false }: { compact?: boolean }) {
  const { palette, typography, spacing } = useTheme();

  return (
    <View style={[styles.row, { gap: spacing[2] }]} accessible accessibilityLabel={t('app.name')}>
      <Svg width={32} height={32} viewBox="0 0 32 32" fill="none">
        <Rect width={32} height={32} rx={10} fill={palette.brandTeal} />
        <Path
          d="M16 6.5C11.86 6.5 8.5 9.86 8.5 14C8.5 19.6 16 26.2 16 26.2C16 26.2 23.5 19.6 23.5 14C23.5 9.86 20.14 6.5 16 6.5Z"
          stroke={palette.onBrand}
          strokeWidth={2}
          strokeLinejoin="round"
        />
        <Path d="M18.6 11.4L16.9 15.6L12.7 17.3L14.4 13.1L18.6 11.4Z" fill={palette.onBrand} />
      </Svg>
      {!compact && (
        <Text
          style={{
            color: palette.ink,
            fontSize: typography.size.lg,
            lineHeight: typography.lineHeight.lg,
            fontWeight: '700',
          }}
        >
          {t('app.name')}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
