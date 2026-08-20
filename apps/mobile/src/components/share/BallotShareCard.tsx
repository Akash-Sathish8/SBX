import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { cardImg } from '@/api/config';
import { font } from '@/theme/tokens';
import type { UserRanking } from '@/api/types';
import {
  SC,
  StoryFrame,
  Ticket,
  TicketHeader,
  Perforation,
  StubFoot,
  PunchPill,
  anton,
  upper,
  fmtCardDate,
  monthStamp,
} from './scaffold';

// "My Gameday Ballot" — RN port of the web's BallotShareCard: the fan's
// top-ranked games as one tall ADMIT ONE ticket (web dimensions ÷ 3).

export interface BallotCardRow {
  away: string;
  home: string;
  awayLogo?: string;
  homeLogo?: string;
  venue: string;
  league: string;
  date: string;
  score: number;
}

// Same mapping the web /rank page does before handing rows to the card.
export const rankingToCardRow = (r: UserRanking): BallotCardRow => ({
  away: r.away,
  home: r.home,
  awayLogo: r.awayLogo,
  homeLogo: r.homeLogo,
  venue: r.venue,
  league: r.league.toUpperCase(),
  date: r.date,
  score: r.score,
});

function Logo({ uri }: { uri?: string }) {
  if (!uri) return null;
  return (
    <Image
      source={{ uri: cardImg(uri, 96) }}
      style={{ width: 15, height: 15 }}
      contentFit="contain"
      cachePolicy="disk"
    />
  );
}

export function BallotShareCard({
  rows,
  total,
  handle,
  title = 'My Rankings',
}: {
  rows: BallotCardRow[];
  total: number;
  handle?: string | null;
  title?: string;
}) {
  const top = rows.slice(0, 5);
  // Every distinct building across the WHOLE ballot, not just the 5 shown.
  const venueCount = new Set(rows.map(r => r.venue.trim().toLowerCase()).filter(Boolean)).size;
  return (
    <StoryFrame tagline="Rank your gamedays at">
      <Ticket>
        <TicketHeader title={title} />
        <Perforation />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 15, paddingTop: 6 }}>
          <Text allowFontScaling={false} style={upper(8, SC.muted)}>
            My ballot
          </Text>
          <Text allowFontScaling={false} style={upper(8, SC.muted)}>
            {monthStamp()}
          </Text>
        </View>
        <View style={{ paddingHorizontal: 12, paddingBottom: 9 }}>
          {top.map((r, i) => (
            <View
              key={i}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 9,
                paddingVertical: 11,
                paddingHorizontal: 4,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: SC.row,
              }}
            >
              {i === 0 ? (
                <View
                  style={{
                    width: 28,
                    backgroundColor: SC.yellow,
                    borderWidth: 2,
                    borderColor: SC.ink,
                    borderRadius: 5,
                    paddingVertical: 1,
                    alignItems: 'center',
                    boxShadow: `1.5px 1.5px 0 0 ${SC.ink}`,
                  }}
                >
                  <Text allowFontScaling={false} style={anton(15, SC.ink)}>
                    1
                  </Text>
                </View>
              ) : (
                <Text allowFontScaling={false} style={[anton(15, SC.gold), { width: 28, textAlign: 'center' }]}>
                  {i + 1}
                </Text>
              )}
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Logo uri={r.awayLogo} />
                  <Text
                    allowFontScaling={false}
                    numberOfLines={1}
                    style={{ flexShrink: 1, fontFamily: font.sansX, fontSize: 10, color: SC.ink }}
                  >
                    {r.away} @ {r.home}
                  </Text>
                  <Logo uri={r.homeLogo} />
                </View>
                <Text allowFontScaling={false} numberOfLines={1} style={[upper(7, SC.muted, 0.3), { marginTop: 2 }]}>
                  {r.venue}
                  {r.league ? ` · ${r.league}` : ''} · {fmtCardDate(r.date)}
                </Text>
              </View>
              <PunchPill text={r.score.toFixed(1)} bg={i === 0 ? SC.yellow : '#fff'} size={14} />
            </View>
          ))}
        </View>
        <StubFoot>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <View>
              <Text allowFontScaling={false} style={anton(19, SC.ink)}>
                {total}
              </Text>
              <Text allowFontScaling={false} style={upper(6.5, SC.ink)}>
                {total === 1 ? 'game' : 'games'}
              </Text>
            </View>
            <View>
              <Text allowFontScaling={false} style={anton(19, SC.ink)}>
                {venueCount}
              </Text>
              <Text allowFontScaling={false} style={upper(6.5, SC.ink)}>
                {venueCount === 1 ? 'venue' : 'venues'}
              </Text>
            </View>
          </View>
          <PunchPill text={handle ? `@${handle.toUpperCase()}` : 'RANKED BY ME'} />
        </StubFoot>
      </Ticket>
    </StoryFrame>
  );
}
