import { Text, View } from 'react-native';
import { cardImg } from '@/api/config';
import { cn } from '@/lib/cn';
import { Image } from '@/theme/styled';
import type { UserRanking } from '@/api/types';
import { colorFor, type TeamColors } from '@/lib/teamColors';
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
} from './scaffold';

// "My Rankings" — the fan's top gamedays, each as its own ticket stub: a split
// bar in the two clubs' real colours, both marks, and the score capped in the
// HOME club's colour. No photos, so it stays sharp at thumbnail size and never
// depends on whether ESPN has a good venue shot. Replaces the earlier flat
// ranked-row list, which carried no club colour at all.

const ROWS_SHOWN = 6;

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

// Relative luminance (WCAG). Club primaries run from near-black navy to the
// Marlins' light blue and college gold, so the numeral colour on the score cap
// has to be derived rather than assumed white.
function readableOn(hex: string): string {
  const h = hex.replace('#', '');
  const full =
    h.length === 3
      ? h
          .split('')
          .map(c => c + c)
          .join('')
      : h;
  if (full.length !== 6) return '#ffffff';
  const [r, g, b] = [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16) / 255);
  if ([r, g, b].some(Number.isNaN)) return '#ffffff';
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return L > 0.45 ? SC.ink : '#ffffff';
}

function Logo({ uri }: { uri?: string }) {
  if (!uri) return null;
  return (
    <Image source={{ uri: cardImg(uri, 64) }} className="h-[14px] w-[14px]" contentFit="contain" cachePolicy="disk" />
  );
}

function Stub({ r, place, colors }: { r: BallotCardRow; place: number; colors: TeamColors }) {
  const top = place === 1;
  // Unknown club (neutral site, missing tenant row) falls back to the card's
  // gold rather than a colour that would read as a real team's.
  const awayColor = colorFor(colors, r.awayLogo, SC.gold);
  const homeColor = colorFor(colors, r.homeLogo, SC.ink);
  const capFg = readableOn(homeColor);
  return (
    <View
      className={cn(
        'mb-[6px] flex-row items-stretch overflow-hidden rounded-[6px] border-2 border-sc-ink',
        top && 'shadow-[2px_2px_0_0_#141410]'
      )}
    >
      <View className="w-[26px] items-center justify-center bg-[#f2f0e4]">
        <Text allowFontScaling={false} className={cn(ANTON, 'text-[15px]')} style={{ color: top ? SC.ink : SC.gold }}>
          {place}
        </Text>
      </View>

      {/* the two-colour matchup spine */}
      <View className="w-[7px]">
        <View className="flex-1" style={{ backgroundColor: awayColor }} />
        <View className="flex-1" style={{ backgroundColor: homeColor }} />
      </View>

      <View className="min-w-0 flex-1 justify-center bg-sc-cream px-[7px] py-[6px]">
        <View className="flex-row items-center gap-[4px]">
          <Logo uri={r.awayLogo} />
          <Text allowFontScaling={false} numberOfLines={1} className={cn(ANTON, 'shrink text-[11px] text-sc-ink')}>
            {r.away.toUpperCase()} @ {r.home.toUpperCase()}
          </Text>
          <Logo uri={r.homeLogo} />
        </View>
        <Text allowFontScaling={false} numberOfLines={1} className={cn(UPPER, 'mt-[2px] text-[6.5px] text-sc-muted')}>
          {r.venue}
          {r.league ? ` · ${r.league}` : ''} · {fmtCardDate(r.date)}
        </Text>
      </View>

      {/* score end, in the home club's colour */}
      <View className="w-[46px] items-center justify-center" style={{ backgroundColor: homeColor }}>
        <Text allowFontScaling={false} className={cn(ANTON, 'text-[17px]')} style={{ color: capFg }}>
          {r.score.toFixed(1)}
        </Text>
      </View>
    </View>
  );
}

export function BallotShareCard({
  rows,
  total,
  handle,
  title = 'My Rankings',
  colors,
}: {
  rows: BallotCardRow[];
  total: number;
  handle?: string | null;
  title?: string;
  /** Logo->colour map from the venues list; empty is fine, stubs fall back. */
  colors: TeamColors;
}) {
  const top = rows.slice(0, ROWS_SHOWN);
  // Every distinct building across the WHOLE ballot, not just the ones shown.
  const venueCount = new Set(rows.map(r => r.venue.trim().toLowerCase()).filter(Boolean)).size;
  return (
    <StoryFrame tagline="Rank your gamedays at">
      <Ticket>
        <TicketHeader title={title} sub={handle ? `@${handle} · my ballot` : 'my ballot'} />
        <Perforation />
        <View className="px-[11px] pb-[7px] pt-2">
          {top.map((r, i) => (
            <Stub key={i} r={r} place={i + 1} colors={colors} />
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
