import { View, Text } from 'react-native';
import { colors, font } from '@/theme/tokens';
import { Display } from './Type';

export function EmptyState({
  title,
  caption,
  icon,
  children,
}: {
  title: string;
  caption?: string;
  icon?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 32, gap: 8 }}>
      {icon}
      <Display size={18} color={colors.inkSoft}>
        {title}
      </Display>
      {caption ? (
        <Text
          style={{
            fontFamily: font.sans,
            fontSize: 14,
            color: colors.muted,
            textAlign: 'center',
            lineHeight: 20,
          }}
        >
          {caption}
        </Text>
      ) : null}
      {children}
    </View>
  );
}
