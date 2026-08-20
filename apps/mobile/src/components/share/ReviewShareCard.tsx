import { Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { font } from '@/theme/tokens';
import { SC, StoryFrame, Ticket, TicketHeader, Perforation, StubFoot, PunchPill, upper, fmtCardDate } from './scaffold';

// Shareable card for a fan's OWN review — RN port of the web's
// ReviewShareCard (web ÷ 3), same ticket language as the ballot card.
// Photos are a fast-follow (the web card shows up to 2 field photos).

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
        <View style={{ maxHeight: 520 }}>
          <TicketHeader
            title={r.venueName}
            sub={`${r.venueCity ? r.venueCity + ' · ' : ''}Fan review`}
            right={typeof r.rating === 'number' ? <PunchPill text={`${r.rating}/10`} bg={SC.cream} size={15} /> : null}
          />
          <Perforation />
          <View style={{ paddingHorizontal: 15, paddingTop: 8, flexShrink: 1, overflow: 'hidden' }}>
            {/* bottom padding keeps a fitting body clear of the overflow fade */}
            <Text
              allowFontScaling={false}
              style={{
                fontFamily: font.sansSemi,
                fontSize: fs,
                lineHeight: fs * 1.42,
                color: '#22221c',
                paddingBottom: 26,
              }}
            >
              {r.body}
            </Text>
            {/* fade instead of a hard clip when a very long review overflows */}
            <Svg height={23} width="100%" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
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
              <Text allowFontScaling={false} style={{ fontFamily: font.sansX, fontSize: 10, color: SC.ink }}>
                @{r.author}
              </Text>
              <Text allowFontScaling={false} style={upper(6, SC.muted)}>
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
