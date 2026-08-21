import { Text, View } from 'react-native';
import { Image } from '@/theme/styled';
import { colors } from '@/theme/tokens';
import { initials } from '@/lib/format';

// users.avatar is 'data:image/...' | 'preset:N' | null (see web schema).
// ↔ web src/components/profile/types.ts AVATAR_PRESETS / presetColor — keep
// the palette in sync or a preset picked on one platform renders wrong on the
// other. Null/invalid falls back to the web's #2c2c2c chip.
export const AVATAR_PRESETS = ['#F7DF02', '#1f9d4d', '#e0533d', '#3d7be0', '#9b59b6', '#e08f3d', '#16a3a3', '#d4488f'];

export function presetColor(key: string | null | undefined): string {
  if (typeof key === 'string' && key.startsWith('preset:')) {
    const n = parseInt(key.slice(7), 10);
    if (Number.isFinite(n) && n >= 0 && n < AVATAR_PRESETS.length) return AVATAR_PRESETS[n]!;
  }
  return '#2c2c2c';
}

export function Avatar({ avatar, name, size = 44 }: { avatar?: string | null; name?: string | null; size?: number }) {
  if (avatar?.startsWith('data:')) {
    return (
      <Image
        source={{ uri: avatar }}
        className="rounded-full bg-paper"
        style={{ width: size, height: size }}
        cachePolicy="memory"
      />
    );
  }
  // Both the box and its type scale off the `size` prop, and the chip colour is
  // data (a preset hex), so those three stay in the style prop.
  const bg = presetColor(avatar);
  return (
    <View
      className="items-center justify-center rounded-full border-2 border-ink"
      style={{ width: size, height: size, backgroundColor: bg }}
    >
      <Text
        className="font-display"
        style={{ fontSize: size * 0.42, color: bg === AVATAR_PRESETS[0] ? colors.ink : '#fff' }}
      >
        {initials(name)}
      </Text>
    </View>
  );
}
