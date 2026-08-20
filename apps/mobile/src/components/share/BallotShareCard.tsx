import { Text, View } from 'react-native';
import { cardImg } from '@/api/config';
import { cn } from '@/lib/cn';
import { Image } from '@/theme/styled';
import type { UserRanking } from '@/api/types';
import {
  SC,
  ANTON,
  UPPER,
  StoryFrame,
  Ticket,
  TicketHeader,
  Perforation,
  StubFoot,
  PunchPill,
  fmtCardDate,
  monthStamp,
} from './scaffold';

// "My Gameday Ballot" — RN port of the web's BallotShareCard: the fan's
// top-ranked games as one tall ADMIT ONE ticket (web dimensions ÷ 3).

const STAMP = 'text-[8px] text-sc-muted';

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
    <Image source={{ uri: cardImg(uri, 96) }} className="h-[15px] w-[15px]" contentFit="contain" cachePolicy="disk" />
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
        <View className="flex-row justify-between px-[15px] pt-1.5">
          <Text allowFontScaling={false} className={cn(UPPER, STAMP)}>
            My ballot
          </Text>
          <Text allowFontScaling={false} className={cn(UPPER, STAMP)}>
            {monthStamp()}
          </Text>
        </View>
        <View className="px-3 pb-[9px]">
          {top.map((r, i) => (
            <View
              key={i}
              className={cn('flex-row items-center gap-[9px] px-1 py-[11px]', i && 'border-t border-t-sc-row')}
            >
              {i === 0 ? (
                <View className="w-7 items-center rounded-[5px] border-2 border-sc-ink bg-sc-yellow py-px shadow-[1.5px_1.5px_0_0_#141410]">
                  <Text allowFontScaling={false} className={cn(ANTON, 'text-[15px] text-sc-ink')}>
                    1
                  </Text>
                </View>
              ) : (
                <Text allowFontScaling={false} className={cn(ANTON, 'w-7 text-center text-[15px] text-sc-gold')}>
                  {i + 1}
                </Text>
              )}
              <View className="min-w-0 flex-1">
                <View className="flex-row items-center gap-1">
                  <Logo uri={r.awayLogo} />
                  <Text
                    allowFontScaling={false}
                    numberOfLines={1}
                    className="shrink font-body-x text-[10px] text-sc-ink"
                  >
                    {r.away} @ {r.home}
                  </Text>
                  <Logo uri={r.homeLogo} />
                </View>
                <Text
                  allowFontScaling={false}
                  numberOfLines={1}
                  className={cn(UPPER, 'mt-0.5 text-[7px] tracking-[.3px] text-sc-muted')}
                >
                  {r.venue}
                  {r.league ? ` · ${r.league}` : ''} · {fmtCardDate(r.date)}
                </Text>
              </View>
              <PunchPill text={r.score.toFixed(1)} bg={i === 0 ? SC.yellow : '#fff'} size={14} />
            </View>
          ))}
        </View>
        <StubFoot>
          <View className="flex-row gap-4">
            <View>
              <Text allowFontScaling={false} className={cn(ANTON, 'text-[19px] text-sc-ink')}>
                {total}
              </Text>
              <Text allowFontScaling={false} className={cn(UPPER, 'text-[6.5px] text-sc-ink')}>
                {total === 1 ? 'game' : 'games'}
              </Text>
            </View>
            <View>
              <Text allowFontScaling={false} className={cn(ANTON, 'text-[19px] text-sc-ink')}>
                {venueCount}
              </Text>
              <Text allowFontScaling={false} className={cn(UPPER, 'text-[6.5px] text-sc-ink')}>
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
