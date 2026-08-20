import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { cn } from '@/lib/cn';

// The web's notched ticket-corner CTA (.notchBtn on /rank): a clip-path
// polygon with 10px cuts at the top-right and bottom-left corners and a hard
// 5px drop shadow the button presses flat into (active: translate 3px, shadow
// 2px — the shadow's absolute position never moves). RN has no clip-path, so
// the face and shadow are two SVG polygons.

const NOTCH = 10;
const SHADOW = 5;
const SHADOW_PRESSED = 2;

// The <Svg> layers are react-native-svg, not NativeWind interop targets.
const styles = StyleSheet.create({
  shadowLayer: { position: 'absolute', left: SHADOW, top: SHADOW },
  faceLayer: { position: 'absolute' },
});

const points = (w: number, h: number) => `${w - NOTCH},0 ${w},${NOTCH} ${w},${h} ${NOTCH},${h} 0,${h - NOTCH} 0,0`;

export function NotchButton({
  title,
  onPress,
  color = '#f7df02',
  className,
}: {
  title: string;
  onPress?: () => void;
  color?: string;
  className?: string;
}) {
  const [pressed, setPressed] = useState(false);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const shift = pressed ? SHADOW - SHADOW_PRESSED : 0;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onPressIn={() => {
        setPressed(true);
        Haptics.selectionAsync().catch(() => {});
      }}
      onPressOut={() => setPressed(false)}
      className={cn('self-start', className)}
    >
      <View className="pr-[5px] pb-[5px]">
        {size ? (
          <Svg width={size.w} height={size.h} style={styles.shadowLayer} pointerEvents="none">
            <Polygon points={points(size.w, size.h)} fill="#222222" />
          </Svg>
        ) : null}
        <View
          onLayout={e =>
            setSize({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) })
          }
          className="items-center px-6 py-[13px]"
          // The press-flat offset is computed, so it stays a style.
          style={{ transform: [{ translateX: shift }, { translateY: shift }] }}
        >
          {size ? (
            <Svg width={size.w} height={size.h} style={styles.faceLayer} pointerEvents="none">
              <Polygon points={points(size.w, size.h)} fill={color} />
            </Svg>
          ) : null}
          <Text className="font-body-bold text-[15px] uppercase tracking-[.8px] text-[#111]">{title}</Text>
        </View>
      </View>
    </Pressable>
  );
}
