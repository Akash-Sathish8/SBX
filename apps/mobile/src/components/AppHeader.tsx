import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { absUrl } from '@/api/config';
import { Image } from '@/theme/styled';

// The app-mode cousin of the web's SiteNav: dark charcoal bar, logo, Anton
// wordmark, 3px brand-yellow rule underneath.
export function AppHeader({ right }: { right?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      className="flex-row items-center gap-2.5 border-b-[3px] border-b-brand bg-ink-soft px-4 pb-2.5"
      // Safe-area inset is measured at runtime, so the top pad stays a style.
      style={{ paddingTop: insets.top + 6 }}
    >
      <Image source={{ uri: absUrl('/img/logo.png') }} className="h-[34px] w-[34px] rounded-lg" cachePolicy="disk" />
      <Text className="font-display text-[20px] tracking-[1px] text-white">SNAPBACK</Text>
      <View className="rounded-[5px] bg-brand px-[5px] py-px">
        <Text className="font-display text-[12px] text-ink">SBX</Text>
      </View>
      <View className="flex-1" />
      {right}
    </View>
  );
}
