import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { cardImg } from '@/api/config';
import { cn } from '@/lib/cn';
import { Image } from '@/theme/styled';
import { Image as RawImage } from 'expo-image';
import { ANTON, UPPER, StoryFrame, PunchPill, fmtCardDate } from './scaffold';

// A fan's own review, as a photographic print: the venue photo mounted with the
// review written in the white margin below it and the score stamped into the
// corner. Deliberately NOT the ticket the other two cards use — the picture
// outranks the type here, which is the whole idea.
//
// The image is the venue photo, at the same 720 bucket the checklist hero uses,
// so one venue resolves to one cached URL across both cards. Fan-supplied
// photos are out of scope until there's an upload path.

const FRAME_W = 300;
const PHOTO_H = 300;

export interface ReviewCardData {
  venueName: string;
  venueCity?: string;
  /** ESPN venue photo. Absent for ~7% of venues — the frame handles it. */
  venueImage?: string;
  /** Home club's mark, stamped on the print like a photo-lab watermark. */
  teamLogo?: string;
  /** Home club's colour, used as the backdrop when there is no photo. */
  teamColor?: string;
  author: string;
  body: string;
  rating?: number;
  createdAt: string;
  net: number; // up minus down; only shown when > 0
}

// Deterministic type scaling by length — long reviews scale down instead of
// clipping, so the margin never overflows the print.
const bodyFont = (len: number) => (len < 120 ? 12 : len < 240 ? 10.5 : len < 400 ? 9 : len < 700 ? 7.5 : 6.5);

// Layered shadows cannot be expressed as Tailwind classes here: global.css
// documents that react-native-css keeps only the single hard "punch" layer and
// drops the rest, so anything soft must come through the style prop. This is
// the print's lighting, not app chrome — the punch shadow deliberately does not
// apply to a photograph.
const styles = StyleSheet.create({
  lift: {
    boxShadow: '0px 2px 3px rgba(0,0,0,0.32), 0px 14px 24px rgba(0,0,0,0.42), 0px 30px 55px rgba(0,0,0,0.32)',
  },
  // pointerEvents belongs in the style, not as a prop (RN deprecation).
  fill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, pointerEvents: 'none' },
});

/** Diagonal sheen — light falling across the print from the top-left.
 * Percentage-sized, not fixed: the print grows with the review body, and a
 * hardcoded height leaves the bottom of a long print unlit. Safe here because
 * the SVG is absolutely positioned on all four insets, so it has a definite box
 * to resolve against (unlike a percentage-height SVG in a flex row). */
function Sheen() {
  return (
    <Svg width="100%" height="100%" style={styles.fill}>
      <Defs>
        <LinearGradient id="rvSheen" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#ffffff" stopOpacity="0.42" />
          <Stop offset="0.42" stopColor="#ffffff" stopOpacity="0.05" />
          <Stop offset="1" stopColor="#000000" stopOpacity="0.10" />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#rvSheen)" />
    </Svg>
  );
}

/** Inner vignette so the photo sits INSIDE the frame rather than on it. */
function Vignette() {
  return (
    <Svg width="100%" height="100%" style={styles.fill}>
      <Defs>
        <RadialGradient id="rvVig" cx="50%" cy="45%" rx="72%" ry="68%">
          <Stop offset="0.55" stopColor="#000000" stopOpacity="0" />
          <Stop offset="1" stopColor="#000000" stopOpacity="0.30" />
        </RadialGradient>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#rvVig)" />
    </Svg>
  );
}

export function ReviewShareCard({ r }: { r: ReviewCardData }) {
  const uri = cardImg(r.venueImage, 720);
  const fs = bodyFont(r.body.length);
  return (
    <StoryFrame tagline="Fan reviews on">
      <View className="flex-1 items-center justify-center">
        {/* a couple of degrees off-square: it should look placed, not printed */}
        <View style={[styles.lift, { transform: [{ rotate: '-1.5deg' }] }]}>
          <View className="rounded-[3px] border-2 border-sc-ink bg-white p-[11px] pb-[13px]" style={{ width: FRAME_W }}>
            <View className="overflow-hidden" style={{ height: PHOTO_H, backgroundColor: r.teamColor ?? '#e9e9e6' }}>
              {uri ? (
                <RawImage
                  source={{ uri }}
                  style={{ width: '100%', height: '100%' }}
                  contentFit="cover"
                  cachePolicy="disk"
                />
              ) : null}
              <Vignette />
              {/* top edge catches the light, bottom edge falls into shade */}
              <View className="absolute left-0 right-0 top-0 h-[1px] bg-[rgba(255,255,255,0.5)]" />
              <View className="absolute bottom-0 left-0 right-0 h-[1px] bg-[rgba(0,0,0,0.28)]" />
              {r.teamLogo ? (
                <View className="absolute bottom-[7px] left-[7px] h-[26px] w-[26px] items-center justify-center rounded-full border-2 border-sc-ink bg-white">
                  <Image
                    source={{ uri: cardImg(r.teamLogo, 64) }}
                    className="h-[17px] w-[17px]"
                    contentFit="contain"
                    cachePolicy="disk"
                  />
                </View>
              ) : null}
            </View>

            {typeof r.rating === 'number' ? (
              <View className="absolute right-[18px] top-[18px]">
                <PunchPill text={`${r.rating}/10`} size={14} />
              </View>
            ) : null}

            <View className="pt-[9px]">
              <Text allowFontScaling={false} numberOfLines={1} className={cn(ANTON, 'text-[15px] text-sc-ink')}>
                {r.venueName.toUpperCase()}
              </Text>
              <Text allowFontScaling={false} numberOfLines={1} className={cn(UPPER, 'text-[6.5px] text-sc-muted')}>
                {r.venueCity ? `${r.venueCity} · ` : ''}
                {fmtCardDate(r.createdAt)}
              </Text>
              <Text
                allowFontScaling={false}
                className="mt-[6px] font-body-semi text-[#22221c]"
                style={{ fontSize: fs, lineHeight: fs * 1.42 }}
              >
                {r.body}
              </Text>
              <View className="mt-[9px] flex-row items-center justify-between border-t border-t-sc-row pt-[6px]">
                <Text allowFontScaling={false} className="font-body-x text-[9px] text-sc-ink">
                  @{r.author}
                </Text>
                {r.net > 0 ? (
                  <Text allowFontScaling={false} className={cn(UPPER, 'text-[7px] text-sc-gold')}>
                    ▲ {r.net} found this useful
                  </Text>
                ) : (
                  <Text allowFontScaling={false} className={cn(UPPER, 'text-[7px] text-sc-faint')}>
                    Fan review
                  </Text>
                )}
              </View>
            </View>

            {/* sheen sits above everything so it reads as light ON the print */}
            <Sheen />
          </View>
        </View>
      </View>
    </StoryFrame>
  );
}
