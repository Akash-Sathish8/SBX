import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Search } from 'lucide-react-native';
import { absUrl } from '@/api/config';
import { colors, font } from '@/theme/tokens';
import { Display } from '@/components/ui/Type';

// The web homepage's rotating fan-shot gamedays (public/img/hero), served
// from the deployed site like every other asset.
const HERO_IMAGES = [
  '/img/hero/hero-kenan.jpg',
  '/img/hero/hero-2.jpg',
  '/img/hero/hero-3.jpg',
  '/img/hero/hero-4.jpg',
  '/img/hero/hero-5.jpg',
  '/img/hero/hero-6.jpg',
  '/img/hero/hero-lsu.jpg',
].map(p => absUrl(p));

// Poster hero matching the original dark web landing: photo under a heavy
// near-black wash, the whole stack (headline / search) vertically centered.
// The scrim is an SVG gradient because expo-linear-gradient isn't in this
// build and adding it would force a native rebuild.
export function HomeHero({ onSearchPress }: { onSearchPress: () => void }) {
  const { height } = useWindowDimensions();
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    Image.prefetch(HERO_IMAGES).catch(() => {});
    const t = setInterval(() => setIdx(i => (i + 1) % HERO_IMAGES.length), 7000);
    return () => clearInterval(t);
  }, []);

  const heroH = Math.min(Math.round(height * 0.6), 580);

  return (
    <View
      style={{
        height: heroH,
        backgroundColor: '#0d0d0b',
        borderBottomWidth: 3,
        borderBottomColor: colors.ink,
      }}
    >
      <Image
        source={{ uri: HERO_IMAGES[idx] }}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        transition={{ duration: 1100, effect: 'cross-dissolve' }}
        cachePolicy="disk"
      />
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id="scrim" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#0a0a08" stopOpacity="0.88" />
            <Stop offset="0.5" stopColor="#0a0a08" stopOpacity="0.74" />
            <Stop offset="1" stopColor="#0a0a08" stopOpacity="0.62" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#scrim)" />
      </Svg>

      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Display size={52} color="#fff" style={{ textAlign: 'center' }}>
          Find your
        </Display>
        <View
          style={{
            alignSelf: 'center',
            backgroundColor: colors.brand,
            paddingHorizontal: 12,
            paddingBottom: 4,
            marginTop: 10,
          }}
        >
          <Display size={52}>Experience</Display>
        </View>

        <Pressable
          onPress={onSearchPress}
          style={{
            marginTop: 26,
            marginHorizontal: 20,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            backgroundColor: '#fff',
            borderRadius: 999,
            paddingHorizontal: 18,
            paddingVertical: 15,
          }}
        >
          <Search size={18} color="#9a9a92" strokeWidth={2.5} />
          <Text style={{ fontFamily: font.sans, fontSize: 15, color: '#9a9a92' }}>
            Search any team, venue, game or city…
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
