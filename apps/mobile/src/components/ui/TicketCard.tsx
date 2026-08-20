import { View, type StyleProp, type ViewStyle } from 'react-native';
import { colors } from '@/theme/tokens';
import { punch } from '@/theme/shadows';

// Cream ticket stock with a 2px ink border and hard punch shadow — the base
// surface of the Snapback ticket language.
export function TicketCard({
  children,
  style,
  shadow = true,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  shadow?: boolean;
}) {
  return (
    <View
      style={[
        {
          backgroundColor: colors.cream,
          borderWidth: 2,
          borderColor: colors.ink,
          borderRadius: 10,
        },
        shadow && punch,
        style,
      ]}
    >
      {children}
    </View>
  );
}
