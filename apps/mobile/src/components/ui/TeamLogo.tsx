import { useState } from 'react';
import { View, Text } from 'react-native';
import { Image } from 'expo-image';
import { colors, font } from '@/theme/tokens';
import { cardImg } from '@/api/config';

// Team logo with an initials fallback — shown when there's no URL AND when
// the CDN fetch fails (a failed expo-image load never retries on its own,
// so without this a flaky request rendered as a permanent blank square).
export function TeamLogo({ uri, abbr, size = 40 }: { uri?: string; abbr?: string; size?: number }) {
  // 192px covers the largest render (64px @3x); one bucket = one cached URL.
  const src = cardImg(uri, 192);
  // Remember WHICH url failed, not just that one did: on recycle (FlashList
  // reuses mounted components with new props) a new src is simply != the
  // failed one, so the fallback clears during render with no reset effect.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  if (!src || failedSrc === src) {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.paper,
          borderWidth: 1,
          borderColor: colors.line,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Text style={{ fontFamily: font.sansBold, fontSize: size * 0.32, color: colors.muted }}>
          {(abbr || '?').slice(0, 3).toUpperCase()}
        </Text>
      </View>
    );
  }
  return (
    <Image
      source={{ uri: src }}
      style={{ width: size, height: size }}
      contentFit="contain"
      cachePolicy="memory-disk"
      transition={120}
      onError={() => setFailedSrc(src)}
    />
  );
}
