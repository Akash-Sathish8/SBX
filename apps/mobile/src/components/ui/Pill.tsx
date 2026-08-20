import { Pressable, Text, type StyleProp, type ViewStyle } from 'react-native';
import { colors, font } from '@/theme/tokens';

export function Pill({
  label,
  active,
  onPress,
  style,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        {
          paddingVertical: 7,
          paddingHorizontal: 14,
          borderRadius: 50,
          borderWidth: 2,
          borderColor: active ? colors.ink : colors.line,
          backgroundColor: active ? colors.brand : colors.cream,
        },
        style,
      ]}
    >
      <Text
        style={{
          fontFamily: font.sansBold,
          fontSize: 12,
          letterSpacing: 0.5,
          textTransform: 'uppercase',
          color: active ? colors.ink : colors.muted,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
