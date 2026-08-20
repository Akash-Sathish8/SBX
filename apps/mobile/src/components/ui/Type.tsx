import { Text, type StyleProp, type TextStyle } from 'react-native';
import { colors, font } from '@/theme/tokens';

// Anton all-caps display text — headlines, section titles, tab labels.
export function Display({
  children,
  size = 22,
  color = colors.ink,
  style,
  numberOfLines,
}: {
  children: React.ReactNode;
  size?: number;
  color?: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  return (
    <Text
      numberOfLines={numberOfLines}
      // Brand display type renders at fixed size: Dynamic Type scaling makes
      // Anton overflow its line box and iOS clips the cap tops. Body text
      // (Barlow) still scales for accessibility.
      allowFontScaling={false}
      style={[
        {
          fontFamily: font.display,
          fontSize: size,
          color,
          textTransform: 'uppercase',
          letterSpacing: 0.4,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}

// Small tracked-out uppercase label — the web's eyebrow style.
export function Eyebrow({
  children,
  color = colors.mutedDark,
  style,
}: {
  children: React.ReactNode;
  color?: string;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Text
      style={[
        {
          fontFamily: font.sansSemi,
          fontSize: 11,
          color,
          textTransform: 'uppercase',
          letterSpacing: 1.4,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
