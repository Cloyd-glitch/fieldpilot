import { StyleSheet, Text, View } from 'react-native';
import {
  CalendarCheck,
  CheckCircle2,
  FileEdit,
  Navigation,
  UserCheck,
  Wrench,
  XCircle,
} from 'lucide-react-native';
import type { BookingStatus } from '@fieldpilot/shared';
import { t, type TranslationKey } from '@fieldpilot/shared/i18n';
import { useTheme } from '../../theme';

const STATUS_LABEL_KEY: Record<BookingStatus, TranslationKey> = {
  draft: 'status.draft',
  booked: 'status.booked',
  assigned: 'status.assigned',
  en_route: 'status.en_route',
  in_progress: 'status.in_progress',
  done: 'status.done',
  cancelled: 'status.cancelled',
};

function renderStatusIcon(status: BookingStatus, color: string) {
  const props = { size: 14, color };
  switch (status) {
    case 'draft':
      return <FileEdit {...props} />;
    case 'booked':
      return <CalendarCheck {...props} />;
    case 'assigned':
      return <UserCheck {...props} />;
    case 'en_route':
      return <Navigation {...props} />;
    case 'in_progress':
      return <Wrench {...props} />;
    case 'done':
      return <CheckCircle2 {...props} />;
    case 'cancelled':
      return <XCircle {...props} />;
  }
}

export function StatusChip({ status }: { status: BookingStatus }) {
  const { mode, palette, stageTokens, radius, spacing, typography, borders } = useTheme();
  const stage = stageTokens[status];
  const color = mode === 'dark' ? stage.darkColor : stage.color;
  const bg = mode === 'dark' ? stage.darkBg : stage.bg;

  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: bg,
          borderColor: palette.line,
          borderWidth: borders.width,
          borderRadius: radius.sm,
          paddingHorizontal: spacing[2] + 2,
          paddingVertical: spacing[1],
        },
      ]}
    >
      {renderStatusIcon(status, color)}
      <Text
        style={{
          color,
          fontSize: typography.size.xs,
          lineHeight: typography.lineHeight.xs,
          fontWeight: '700',
        }}
      >
        {t(STATUS_LABEL_KEY[status])}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
});
