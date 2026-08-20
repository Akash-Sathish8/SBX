import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { TextStyle } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Circle, Defs, Line, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';
import { absUrl } from '@/api/config';
import { font } from '@/theme/tokens';

// The shared ticket language for share cards — the RN port of the web's
// BallotShareCard / ReviewShareCard / ChecklistShareCard frame. The web renders
// offscreen at 1080x1920 and rasterises DOM; here the card IS the preview,
// laid out at 1/3 scale (360x640 pt) and captured by ShareCardSheet at native
// pixel density, so every dimension below is the web value ÷ 3.

export const CARD_W = 360;
export const CARD_H = 640;

// Card-local palette (web hex constants, not app tokens — these must match the
// web export pixel-for-pixel, not the app chrome).
export const SC = {
  ink: '#141410',
  yellow: '#F7DF02',
  cream: '#fffdf4', // ticket paper (warmer than tokens.cream)
  metaOnYellow: '#5d5308',
  muted: '#8a8a7c',
  faint: '#cfcfc2',
  gold: '#b6a900',
  row: '#ecece0',
} as const;

export const anton = (fontSize: number, color: string, letterSpacing = 0): TextStyle => ({
  fontFamily: font.display,
  fontSize,
  color,
  letterSpacing,
});

export const upper = (fontSize: number, color: string, letterSpacing = 0.7): TextStyle => ({
  fontFamily: font.sansX,
  fontSize,
  color,
  letterSpacing,
  textTransform: 'uppercase',
});

// Web bg: radial glow at the top + a faint 56px grid. One SVG, absolutely filled.
function Backdrop() {
  return (
    <Svg width={CARD_W} height={CARD_H} style={StyleSheet.absoluteFill}>
      <Defs>
        <RadialGradient id="glow" cx="50%" cy="-20%" rx="140%" ry="90%">
          <Stop offset="0" stopColor="#2a2a22" />
          <Stop offset="0.6" stopColor="#141410" />
        </RadialGradient>
        <Pattern id="grid" width={19} height={19} patternUnits="userSpaceOnUse">
          <Path d="M 19 0 L 0 0 0 19" fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth={1} />
        </Pattern>
      </Defs>
      <Rect width={CARD_W} height={CARD_H} fill="url(#glow)" />
      <Rect width={CARD_W} height={CARD_H} fill="url(#grid)" />
    </Svg>
  );
}

/** The 9:16 story frame: dark backdrop, SNAPBACK wordmark, centered ticket,
 * footer tagline ("Rank your gamedays at sbx.snapbacksports.com"). */
export function StoryFrame({ tagline, children }: { tagline: string; children: ReactNode }) {
  return (
    <View
      style={{
        width: CARD_W,
        height: CARD_H,
        backgroundColor: SC.ink,
        overflow: 'hidden',
        paddingVertical: 25,
        paddingHorizontal: 23,
      }}
    >
      <Backdrop />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 13 }}>
        {/* boxShadow lives on a wrapper — expo-image's ImageStyle doesn't type it */}
        <View style={{ borderRadius: 5, backgroundColor: SC.yellow, boxShadow: '2px 2px 0 0 #000' }}>
          <Image
            source={{ uri: absUrl('/img/logo.png') }}
            style={{ width: 23, height: 23, borderRadius: 5 }}
            cachePolicy="disk"
          />
        </View>
        <Text allowFontScaling={false} style={anton(15, '#fff', 1.3)}>
          SNAPBACK
        </Text>
      </View>
      <View style={{ flex: 1, justifyContent: 'center' }}>{children}</View>
      <Text allowFontScaling={false} style={[upper(9, SC.faint, 1), { marginTop: 13, textAlign: 'center' }]}>
        {tagline}{' '}
        <Text allowFontScaling={false} style={{ color: SC.yellow }}>
          sbx.snapbacksports.com
        </Text>
      </Text>
    </View>
  );
}

/** The cream ADMIT-ONE ticket body. overflow hidden clips the perforation
 * notches into semicircular cut-outs, exactly like the web card. */
export function Ticket({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        backgroundColor: SC.cream,
        borderWidth: 3,
        borderColor: '#000',
        borderRadius: 11,
        boxShadow: '7px 7px 0 0 rgba(0,0,0,0.55)',
        overflow: 'hidden',
      }}
    >
      {children}
    </View>
  );
}

/** Yellow header band. `sub` renders under the title (city · Fan review). */
export function TicketHeader({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <View
      style={{
        backgroundColor: SC.yellow,
        borderBottomWidth: 3,
        borderBottomColor: SC.ink,
        paddingVertical: 11,
        paddingHorizontal: 15,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 7,
      }}
    >
      <View style={{ flexShrink: 1 }}>
        <Text allowFontScaling={false} numberOfLines={1} style={anton(16, SC.ink, 0.7)}>
          {title.toUpperCase()}
        </Text>
        {sub ? (
          <Text allowFontScaling={false} numberOfLines={1} style={upper(7, SC.metaOnYellow)}>
            {sub}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

// SVG like StubEdge (RN's dashed borderStyle is unreliable on partial borders);
// right notch is its own absolutely-positioned Svg because percentage cx clips.
const NOTCH_R = 7;

/** Ticket tear line: dashes + edge notches (fill = the dark backdrop). */
export function Perforation() {
  const h = NOTCH_R * 2;
  return (
    <View style={{ height: h, justifyContent: 'center' }}>
      <Svg height={h} width="100%">
        <Line
          x1={NOTCH_R + 4}
          y1={NOTCH_R}
          x2="100%"
          y2={NOTCH_R}
          stroke={SC.ink}
          strokeWidth={2}
          strokeDasharray="7 5"
        />
        <Circle cx={0} cy={NOTCH_R} r={NOTCH_R} fill={SC.ink} stroke="#000" strokeWidth={2} />
      </Svg>
      <Svg height={h} width={h} style={{ position: 'absolute', right: -NOTCH_R }}>
        <Circle cx={NOTCH_R} cy={NOTCH_R} r={NOTCH_R} fill={SC.ink} stroke="#000" strokeWidth={2} />
      </Svg>
    </View>
  );
}

/** Ticket stub footer: dashed rule + a space-between row. */
export function StubFoot({ children }: { children: ReactNode }) {
  return (
    <View>
      <Svg height={2} width="100%">
        <Line x1={0} y1={1} x2="100%" y2={1} stroke={SC.ink} strokeWidth={2} strokeDasharray="7 5" />
      </Svg>
      <View
        style={{
          paddingVertical: 9,
          paddingHorizontal: 15,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 7,
        }}
      >
        {children}
      </View>
    </View>
  );
}

/** Bordered pill with a hard punch shadow — score chips, "RANKED BY ME", net votes. */
export function PunchPill({ text, bg = SC.yellow, size = 10 }: { text: string; bg?: string; size?: number }) {
  return (
    <View
      style={{
        backgroundColor: bg,
        borderWidth: 2,
        borderColor: SC.ink,
        borderRadius: 5,
        paddingVertical: 3,
        paddingHorizontal: 8,
        boxShadow: `1.5px 1.5px 0 0 ${SC.ink}`,
      }}
    >
      <Text allowFontScaling={false} style={anton(size, SC.ink, 0.7)}>
        {text}
      </Text>
    </View>
  );
}

export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const fmtCardDate = (iso: string): string => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
};

/** "Aug 2026" issue stamp, as on the web cards. */
export const monthStamp = (): string => {
  const now = new Date();
  return `${MON[now.getMonth()]} ${now.getFullYear()}`;
};
