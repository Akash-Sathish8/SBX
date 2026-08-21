import { Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { StyleSheet } from 'react-native';
import { cn } from '@/lib/cn';
import { SC, UPPER, StoryFrame, Ticket, TicketHeader, Perforation, StubFoot, PunchPill, fmtCardDate } from './scaffold';

// Shareable card for a fan's OWN review — RN port of the web's
// ReviewShareCard (web ÷ 3), same ticket language as the ballot card.
// Photos are a fast-follow (the web card shows up to 2 field photos).

// react-native-svg is not a NativeWind interop target.
const styles = StyleSheet.create({ fade: { position: 'absolute', left: 0, right: 0, bottom: 0 } });

export interface ReviewCardData {
  venueName: string;
  venueCity?: string;
  author: string;
  body: string;
  rating?: number;
  createdAt: string;
  net: number; // up minus down; only shown when > 0
}

// Deterministic type scaling by length (web values ÷ 3) — long reviews scale
// down instead of clipping; worst case the body fades out behind the stub.
const bodyFont = (len: number) => (len < 260 ? 14.5 : len < 550 ? 12.5 : len < 900 ? 10.5 : len < 1400 ? 9 : 7.5);

export function ReviewShareCard({ r }: { r: ReviewCardData }) {
  const fs = bodyFont(r.body.length);
  return (
    <StoryFrame tagline="Fan reviews on">
      <Ticket>
        <View className="max-h-[520px]">
          <TicketHeader
            title={r.venueName}
            sub={`${r.venueCity ? `${r.venueCity} · ` : ''}Fan review`}
            right={typeof r.rating === 'number' ? <PunchPill text={`${r.rating}/10`} bg={SC.cream} size={15} /> : null}
          />
          <Perforation />
          <View className="shrink overflow-hidden px-[15px] pt-2">
            {/* bottom padding keeps a fitting body clear of the overflow fade */}
            <Text
              allowFontScaling={false}
              className="pb-[26px] font-body-semi text-[#22221c]"
              // Body type scales with review length, so size and its matching
              // leading are computed.
              style={{ fontSize: fs, lineHeight: fs * 1.42 }}
            >
              {r.body}
            </Text>
            {/* fade instead of a hard clip when a very long review overflows */}
            <Svg height={23} width="100%" style={styles.fade}>
              <Defs>
                <LinearGradient id="bodyFade" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={SC.cream} stopOpacity="0" />
                  <Stop offset="1" stopColor={SC.cream} stopOpacity="1" />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height={23} fill="url(#bodyFade)" />
            </Svg>
          </View>
          <StubFoot>
            <View>
              <Text allowFontScaling={false} className="font-body-x text-[10px] text-sc-ink">
                @{r.author}
              </Text>
              <Text allowFontScaling={false} className={cn(UPPER, 'text-[6px] text-sc-muted')}>
                {fmtCardDate(r.createdAt)}
              </Text>
            </View>
            {r.net > 0 ? <PunchPill text={`▲ ${r.net}`} /> : null}
          </StubFoot>
        </View>
      </Ticket>
    </StoryFrame>
  );
}
