import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { absUrl } from '@/api/config';
import { colors, font } from '@/theme/tokens';

// The app-mode cousin of the web's SiteNav: dark charcoal bar, logo, Anton
// wordmark, 3px brand-yellow rule underneath.
export function AppHeader({ right }: { right?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        backgroundColor: colors.inkSoft,
        paddingTop: insets.top + 6,
        paddingBottom: 10,
        paddingHorizontal: 16,
        borderBottomWidth: 3,
        borderBottomColor: colors.brand,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
      }}
    >
      <Image
        source={{ uri: absUrl('/img/logo.png') }}
        style={{ width: 34, height: 34, borderRadius: 8 }}
        cachePolicy="disk"
      />
      <Text
        style={{
          fontFamily: font.display,
          fontSize: 20,
          color: '#fff',
          letterSpacing: 1,
        }}
      >
        SNAPBACK
      </Text>
      <View
        style={{
          backgroundColor: colors.brand,
          borderRadius: 5,
          paddingHorizontal: 5,
          paddingVertical: 1,
        }}
      >
        <Text style={{ fontFamily: font.display, fontSize: 12, color: colors.ink }}>SBX</Text>
      </View>
      <View style={{ flex: 1 }} />
      {right}
    </View>
  );
}
