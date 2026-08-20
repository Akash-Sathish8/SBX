import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { colors, font } from '@/theme/tokens';
import { punch, punchNone } from '@/theme/shadows';

type Variant = 'brand' | 'punch' | 'outline' | 'ghost' | 'dark';
type Size = 'sm' | 'md' | 'lg';

const base: ViewStyle = {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  borderRadius: 9,
};

const sizes: Record<Size, ViewStyle> = {
  sm: { paddingVertical: 7, paddingHorizontal: 12 },
  md: { paddingVertical: 11, paddingHorizontal: 18 },
  lg: { paddingVertical: 14, paddingHorizontal: 22 },
};

const textSizes: Record<Size, number> = { sm: 12, md: 14, lg: 16 };

const variants: Record<Variant, { view: ViewStyle; text: TextStyle }> = {
  brand: {
    view: { backgroundColor: colors.brand },
    text: { color: colors.ink },
  },
  // The web's ticket-language CTA: yellow, 2px ink border, hard punch shadow
  // that flattens on press (the whole button translates into its shadow).
  punch: {
    view: { backgroundColor: colors.brand, borderWidth: 2, borderColor: colors.ink, ...punch },
    text: { color: colors.ink },
  },
  outline: {
    view: { backgroundColor: colors.cream, borderWidth: 2, borderColor: colors.ink },
    text: { color: colors.ink },
  },
  ghost: {
    view: { backgroundColor: 'transparent' },
    text: { color: colors.ink },
  },
  dark: {
    view: { backgroundColor: colors.ink },
    text: { color: colors.brand },
  },
};

export function Button({
  title,
  onPress,
  variant = 'brand',
  size = 'md',
  disabled,
  loading,
  icon,
  style,
  textStyle,
}: {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}) {
  const [pressed, setPressed] = useState(false);
  const v = variants[variant];
  const pressedStyle: ViewStyle =
    variant === 'punch' && pressed
      ? { transform: [{ translateX: 3 }, { translateY: 3 }], ...punchNone }
      : pressed
        ? { opacity: 0.82 }
        : {};
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      onPressIn={() => {
        setPressed(true);
        Haptics.selectionAsync().catch(() => {});
      }}
      onPressOut={() => setPressed(false)}
      style={[base, sizes[size], v.view, pressedStyle, (disabled || loading) && { opacity: 0.45 }, style]}
    >
      {loading ? <ActivityIndicator size="small" color={String(v.text.color)} /> : icon}
      <Text
        style={[
          {
            fontFamily: font.sansX,
            fontSize: textSizes[size],
            letterSpacing: 0.6,
            textTransform: 'uppercase',
          },
          v.text,
          textStyle,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}
