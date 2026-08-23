import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Line, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';
import { absUrl } from '@/api/config';
import { cn } from '@/lib/cn';
import { Image } from '@/theme/styled';

// The shared ticket language for share cards — the RN port of the web's
// BallotShareCard / ReviewShareCard / ChecklistShareCard frame. The web renders
// offscreen at 1080x1920 and rasterises DOM; here the card IS the preview,
// laid out at 1/3 scale (360x640 pt) and captured by ShareCardSheet at native
// pixel density, so every dimension below is the web value ÷ 3.

export const CARD_W = 360;
export const CARD_H = 640;

// Card-local palette (web hex constants, not app chrome tokens — these must
// match the web export pixel-for-pixel). Classes use the `sc-*` colour
// namespace in global.css; this object is the mirror the SVG fills need, since
// react-native-svg takes colours as props rather than styles.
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

// The two card typefaces. Size and colour are per call site — Tailwind only
// generates classes it can see literally, so they cannot be built from args.
export const ANTON = 'font-display';
export const UPPER = 'font-body-x uppercase tracking-[.7px]';

// react-native-svg elements are not NativeWind interop targets.
const styles = StyleSheet.create({ rightNotch: { position: 'absolute', right: -7 } });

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
    // The frame size stays in the style prop so CARD_W/CARD_H remain the one
    // source of truth — ShareCardSheet scales its capture by the same numbers.
    <View className="overflow-hidden bg-sc-ink px-[23px] py-[25px]" style={{ width: CARD_W, height: CARD_H }}>
      <Backdrop />
      <View className="mb-[13px] flex-row items-center gap-[7px]">
        {/* boxShadow lives on a wrapper — expo-image's ImageStyle doesn't type it */}
        <View className="rounded-[5px] bg-sc-yellow shadow-[2px_2px_0_0_#000]">
          <Image
            source={{ uri: absUrl('/img/logo.png') }}
            className="h-[23px] w-[23px] rounded-[5px]"
            cachePolicy="disk"
          />
        </View>
        <Text allowFontScaling={false} className={cn(ANTON, 'text-[15px] tracking-[1.3px] text-white')}>
          SNAPBACK
        </Text>
      </View>
      <View className="flex-1 justify-center">{children}</View>
      <Text
        allowFontScaling={false}
        className={cn(UPPER, 'mt-[13px] text-center text-[9px] tracking-[1px] text-sc-faint')}
      >
        {tagline}{' '}
        <Text allowFontScaling={false} className="text-sc-yellow">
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
    <View className="overflow-hidden rounded-[11px] border-[3px] border-[#000] bg-sc-cream shadow-[7px_7px_0_0_rgba(0,0,0,0.55)]">
      {children}
    </View>
  );
}

/** Yellow header band. `sub` renders under the title (city · Fan review). */
export function TicketHeader({ title, sub, right }: { title: string; sub?: string; right?: ReactNode }) {
  return (
    <View className="flex-row items-center justify-between gap-[7px] border-b-[3px] border-b-sc-ink bg-sc-yellow px-[15px] py-[11px]">
      <View className="shrink">
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          className={cn(ANTON, 'text-[16px] tracking-[.7px] text-sc-ink')}
        >
          {title.toUpperCase()}
        </Text>
        {sub ? (
          <Text allowFontScaling={false} numberOfLines={1} className={cn(UPPER, 'text-[7px] text-sc-meta')}>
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
    <View className="h-3.5 justify-center">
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
      <Svg height={h} width={h} style={styles.rightNotch}>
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
      <View className="flex-row items-center justify-between gap-[7px] px-[15px] py-[9px]">{children}</View>
    </View>
  );
}

/** Bordered pill with a hard punch shadow — score chips, "RANKED BY ME", net votes. */
export function PunchPill({ text, bg = SC.yellow, size = 10 }: { text: string; bg?: string; size?: number }) {
  return (
    // Fill and type scale are props, so they stay in the style prop.
    <View
      className="rounded-[5px] border-2 border-sc-ink px-2 py-[3px] shadow-[1.5px_1.5px_0_0_#141410]"
      style={{ backgroundColor: bg }}
    >
      <Text allowFontScaling={false} className={cn(ANTON, 'tracking-[.7px] text-sc-ink')} style={{ fontSize: size }}>
        {text}
      </Text>
    </View>
  );
}

export const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Ranking dates are stored date-only ("2025-09-14" — see rank.tsx's
// `game.date.slice(0, 10)`), and `new Date('2025-09-14')` parses as UTC
// MIDNIGHT. Reading it back with local getters west of UTC lands on the
// previous day, so every card showed gamedays one day early. Anchoring a
// date-only string at local noon puts it safely inside the intended day in
// every timezone; strings that already carry a time are parsed as given.
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export const fmtCardDate = (iso: string): string => {
  const d = new Date(DATE_ONLY.test(iso) ? `${iso}T12:00:00` : iso);
  return isNaN(d.getTime()) ? '' : `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
};

/** "Aug 2026" issue stamp, as on the web cards. */
export const monthStamp = (): string => {
  const now = new Date();
  return `${MON[now.getMonth()]} ${now.getFullYear()}`;
};
