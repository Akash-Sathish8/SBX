import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { cardImg } from '@/api/config';
import { cn } from '@/lib/cn';
import { Image } from '@/theme/styled';
import { Image as RawImage } from 'expo-image';
import { SC, ANTON, UPPER, StoryFrame, Ticket, Perforation, StubFoot, PunchPill, monthStamp } from './scaffold';
import type { Venue } from '@/api/types';

// Stadium-checklist share card: the venue you punched most recently fills the
// top as a real photo, and every building in the league runs underneath as a
// team-mark roll call — colour for punched, ghosted for the ones still owed.
// Replaces the earlier number-and-progress-bar card, which carried no photo
// and no club colour at all.

const HERO_H = 210;

// ~7% of venues have no ESPN photo (2 pro arenas, 43 college). The hero falls
// back to the club's colour so the card still reads as that building's team
// rather than showing a grey hole.
const heroFallback = (v?: Venue) => v?.teams?.[0]?.color ?? SC.ink;

function Hero({ venue }: { venue: Venue }) {
  const uri = cardImg(venue.image, 720);
  const team = venue.teams?.[0];
  return (
    <View className="overflow-hidden" style={{ height: HERO_H, backgroundColor: heroFallback(venue) }}>
      {uri ? <RawImage source={{ uri }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" /> : null}
      <Svg height={HERO_H} width="100%" style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="clScrim" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#141410" stopOpacity="0.15" />
            <Stop offset="0.45" stopColor="#141410" stopOpacity="0.55" />
            <Stop offset="1" stopColor="#141410" stopOpacity="0.94" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height={HERO_H} fill="url(#clScrim)" />
      </Svg>
      <View className="absolute bottom-0 left-0 right-0 flex-row items-center gap-[5px] p-[13px]">
        {team?.logo ? (
          <Image
            source={{ uri: cardImg(team.logo, 64) }}
            className="h-[15px] w-[15px]"
            contentFit="contain"
            cachePolicy="disk"
          />
        ) : null}
        <View className="shrink">
          <Text allowFontScaling={false} numberOfLines={1} className={cn(ANTON, 'text-[13px] text-white')}>
            {venue.name.toUpperCase()}
          </Text>
          <Text allowFontScaling={false} numberOfLines={1} className={cn(UPPER, 'text-[7px] text-sc-faint')}>
            {[venue.city, venue.state].filter(Boolean).join(', ')} · most recent punch
          </Text>
        </View>
      </View>
    </View>
  );
}

export function ChecklistShareCard({
  leagueLabel,
  noun,
  venues,
  visitedIds,
  heroId,
  handle,
}: {
  leagueLabel: string; // 'MLB'
  noun: string; // 'stadiums' | 'ballparks' | 'arenas'
  venues: Venue[];
  visitedIds: Set<string>;
  /** The venue to lead with; falls back to the first punched one. */
  heroId?: string;
  handle?: string | null;
}) {
  const punched = venues.filter(v => visitedIds.has(v.id));
  const done = punched.length;
  const total = venues.length;
  const hero = venues.find(v => v.id === heroId) ?? punched[0] ?? venues[0];
  if (!hero) return null;
  return (
    <StoryFrame tagline="Track yours at">
      <Ticket>
        <View style={{ height: HERO_H }}>
          <Hero venue={hero} />
          {/* stamps ride over the hero rather than taking their own band */}
          <View className="absolute left-0 right-0 top-0 flex-row items-start justify-between p-[13px]">
            <Text allowFontScaling={false} className={cn(UPPER, 'text-[8px] text-white opacity-80')}>
              {handle ? `@${handle}` : 'My checklist'}
            </Text>
            <Text allowFontScaling={false} className={cn(UPPER, 'text-[8px] text-white opacity-80')}>
              {monthStamp()}
            </Text>
          </View>
          <View className="absolute left-[13px] top-[52px] flex-row items-end gap-[5px]">
            <Text allowFontScaling={false} className={cn(ANTON, 'text-[64px] leading-[62px] text-sc-yellow')}>
              {done}
            </Text>
            <Text allowFontScaling={false} className={cn(ANTON, 'pb-[9px] text-[26px] leading-[26px] text-white')}>
              /{total}
            </Text>
            <Text allowFontScaling={false} className={cn(UPPER, 'pb-[13px] text-[9px] tracking-[1px] text-white')}>
              {leagueLabel} {noun}
            </Text>
          </View>
        </View>

        <Perforation />

        {/* roll call: every building in the league, colour = been there */}
        <View className="flex-row flex-wrap justify-center gap-[5px] px-[13px] pt-2 pb-2.5">
          {venues.map(v => {
            const on = visitedIds.has(v.id);
            const team = v.teams?.[0];
            return (
              <View
                key={v.id}
                className={cn(
                  'h-[34px] w-[34px] items-center justify-center rounded-full border-2',
                  on ? 'border-sc-ink' : 'border-[#e2e2d6]'
                )}
                style={{ backgroundColor: on && team?.color ? `${team.color}1a` : '#f4f2e8' }}
              >
                {team?.logo ? (
                  <Image
                    source={{ uri: cardImg(team.logo, 64) }}
                    className={cn('h-[22px] w-[22px]', !on && 'opacity-[.22]')}
                    contentFit="contain"
                    cachePolicy="disk"
                  />
                ) : (
                  // No club mark (shared or tenant-less building) — initials keep
                  // the slot from reading as a loading failure.
                  <Text
                    allowFontScaling={false}
                    className={cn(ANTON, 'text-[10px]', on ? 'text-sc-ink' : 'text-sc-faint')}
                  >
                    {v.name.slice(0, 2).toUpperCase()}
                  </Text>
                )}
              </View>
            );
          })}
        </View>

        <StubFoot>
          <Text allowFontScaling={false} className={cn(UPPER, 'text-[8px] text-sc-muted')}>
            {total - done > 0 ? `${total - done} to go` : 'The full set'}
          </Text>
          <PunchPill text="PUNCH THE TICKET" />
        </StubFoot>
      </Ticket>
    </StoryFrame>
  );
}
