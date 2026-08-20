import { useState } from 'react';
import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { font } from '@/theme/tokens';

// The web's notched ticket-corner CTA (.notchBtn on /rank): a clip-path
// polygon with 10px cuts at the top-right and bottom-left corners and a hard
// 5px drop shadow the button presses flat into (active: translate 3px, shadow
// 2px — the shadow's absolute position never moves). RN has no clip-path, so
// the face and shadow are two SVG polygons.

const NOTCH = 10;
const SHADOW = 5;
const SHADOW_PRESSED = 2;

const points = (w: number, h: number) => `${w - NOTCH},0 ${w},${NOTCH} ${w},${h} ${NOTCH},${h} 0,${h - NOTCH} 0,0`;

export function NotchButton({
  title,
  onPress,
  color = '#f7df02',
  style,
}: {
  title: string;
  onPress?: () => void;
  color?: string;
  style?: StyleProp<ViewStyle>;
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
      style={[{ alignSelf: 'flex-start' }, style]}
    >
      <View style={{ paddingRight: SHADOW, paddingBottom: SHADOW }}>
        {size ? (
          <Svg
            width={size.w}
            height={size.h}
            style={{ position: 'absolute', left: SHADOW, top: SHADOW }}
            pointerEvents="none"
          >
            <Polygon points={points(size.w, size.h)} fill="#222222" />
          </Svg>
        ) : null}
        <View
          onLayout={e =>
            setSize({ w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) })
          }
          style={{
            paddingHorizontal: 24,
            paddingVertical: 13,
            alignItems: 'center',
            transform: [{ translateX: shift }, { translateY: shift }],
          }}
        >
          {size ? (
            <Svg width={size.w} height={size.h} style={{ position: 'absolute' }} pointerEvents="none">
              <Polygon points={points(size.w, size.h)} fill={color} />
            </Svg>
          ) : null}
          <Text
            style={{
              fontFamily: font.sansBold,
              fontSize: 15,
              letterSpacing: 0.8,
              textTransform: 'uppercase',
              color: '#111',
            }}
          >
            {title}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}
