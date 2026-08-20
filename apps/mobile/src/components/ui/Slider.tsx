import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import { colors } from '@/theme/tokens';

// The web rank slider's RN counterpart: brand thumb with an ink border and
// hard punch shadow riding a bordered track. Built on gesture-handler (already
// installed for expo-router) instead of @react-native-community/slider — a
// native module would force an expo run:ios rebuild + device re-sign.
// activeOffsetX/failOffsetY hand vertical drags to the surrounding ScrollView
// so the slider never hijacks the page scroll.

const THUMB = 26;
const TRACK_H = 10;
const HIT_H = 36; // touch target taller than the visuals

export function Slider({
  value,
  onChange,
  min = 1,
  max = 10,
  step = 0.1,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  const [width, setWidth] = useState(0);

  // Tick once per whole-number crossing. This lives in an effect, keyed on the
  // COMMITTED value, rather than inside the gesture callbacks: a ref reachable
  // from a closure built during render trips react(refs), and the linter cannot
  // tell that a gesture callback is deferred. Driving it from `value` also gives
  // the accessibility increment/decrement actions haptics, which the old
  // gesture-only version never fired.
  const lastWhole = useRef(Math.round(value));
  useEffect(() => {
    const whole = Math.round(value);
    if (whole !== lastWhole.current) {
      lastWhole.current = whole;
      Haptics.selectionAsync().catch(() => {});
    }
  }, [value]);

  // The thumb travels edge-to-edge inside the track, so position maps against
  // (width - THUMB) with the touch x re-centered on the thumb.
  const setFromX = (x: number) => {
    const travel = width - THUMB;
    if (travel <= 0) return;
    const ratio = Math.min(1, Math.max(0, (x - THUMB / 2) / travel));
    const raw = min + ratio * (max - min);
    const snapped = Math.min(max, Math.max(min, Math.round(raw / step) * step));
    onChange(Math.round(snapped * 10) / 10);
  };

  // Value moves only once a gesture COMMITS — pan activation (±4px horizontal)
  // or a completed tap — so a vertical scroll that merely starts on the slider
  // never jumps the score.
  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-4, 4])
    .failOffsetY([-12, 12])
    .onStart(e => setFromX(e.x))
    .onUpdate(e => setFromX(e.x));
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd(e => setFromX(e.x));

  const ratio = (Math.min(max, Math.max(min, value)) - min) / (max - min);
  const thumbLeft = width > 0 ? ratio * (width - THUMB) : 0;

  return (
    <GestureDetector gesture={Gesture.Race(pan, tap)}>
      <View
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        style={{ height: HIT_H, justifyContent: 'center' }}
        accessible
        accessibilityRole="adjustable"
        accessibilityValue={{ min, max, now: Math.round(value * 10) / 10 }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e => {
          const delta = e.nativeEvent.actionName === 'increment' ? 1 : -1;
          onChange(Math.min(max, Math.max(min, Math.round((value + delta) * 10) / 10)));
        }}
      >
        <View
          style={{
            height: TRACK_H,
            borderRadius: 6,
            borderWidth: 2,
            borderColor: '#111',
            backgroundColor: '#ececec',
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: thumbLeft,
            top: (HIT_H - THUMB) / 2,
            width: THUMB,
            height: THUMB,
            borderRadius: THUMB / 2,
            borderWidth: 3,
            borderColor: '#111',
            backgroundColor: colors.brand,
            boxShadow: '2px 2px 0 0 #111',
          }}
        />
      </View>
    </GestureDetector>
  );
}
