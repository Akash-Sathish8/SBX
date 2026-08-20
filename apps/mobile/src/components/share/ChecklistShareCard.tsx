import { Text, View } from 'react-native';
import { cn } from '@/lib/cn';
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
  monthStamp,
} from './scaffold';

// Stadium-checklist share card — RN port of the web's ChecklistShareCard:
// "5/30 MLB ballparks visited" as one tall ADMIT ONE ticket (web ÷ 3).

const STAMP = 'text-[8px] text-sc-muted';

export function ChecklistShareCard({
  leagueLabel,
  noun,
  done,
  total,
  visitedNames,
  handle,
}: {
  leagueLabel: string; // 'NFL'
  noun: string; // 'stadiums' | 'ballparks' | 'arenas'
  done: number;
  total: number;
  visitedNames: string[];
  handle?: string | null;
}) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const shown = visitedNames.slice(0, 10);
  const more = visitedNames.length - shown.length;
  return (
    <StoryFrame tagline="Track yours at">
      <Ticket>
        <TicketHeader title="Stadium checklist" right={<PunchPill text={leagueLabel} bg={SC.cream} size={11} />} />
        <Perforation />
        <View className="flex-row justify-between px-[15px] pt-1.5">
          <Text allowFontScaling={false} className={cn(UPPER, STAMP)}>
            {handle ? `@${handle}` : 'My checklist'}
          </Text>
          <Text allowFontScaling={false} className={cn(UPPER, STAMP)}>
            {monthStamp()}
          </Text>
        </View>

        <View className="items-center px-[15px] pt-1">
          <View className="flex-row items-center">
            <View className="bg-sc-yellow px-[7px] shadow-[3.5px_3.5px_0_0_#141410]">
              <Text allowFontScaling={false} className={cn(ANTON, 'text-[70px] text-sc-ink')}>
                {done}
              </Text>
            </View>
            <Text allowFontScaling={false} className={cn(ANTON, 'text-[70px] text-[#b9b9ac]')}>
              /{total}
            </Text>
          </View>
          <Text allowFontScaling={false} className={cn(UPPER, 'mt-2 text-[10px] tracking-[1.3px] text-sc-ink')}>
            {leagueLabel} {noun} visited
          </Text>
          <View className="mt-[9px] h-2.5 w-[86%] overflow-hidden rounded-[3px] border-2 border-sc-ink bg-[#eceadf] shadow-[2px_2px_0_0_rgba(20,20,16,0.25)]">
            {/* Fill width is the completion percentage. */}
            <View
              className={cn('h-full bg-sc-yellow', pct > 0 && pct < 100 && 'border-r-2 border-r-sc-ink')}
              style={{ width: `${pct}%` }}
            />
          </View>
          <Text allowFontScaling={false} className={cn(UPPER, 'mt-1 text-[7.5px] text-sc-muted')}>
            {pct}% of the full set
          </Text>
        </View>

        {shown.length ? (
          <View className="flex-row flex-wrap justify-center gap-x-1.5 gap-y-1 px-[15px] pt-2 pb-2.5">
            {shown.map(n => (
              <View key={n} className="rounded-full border border-sc-ink bg-[#f2f0e4] px-[7px] py-[3px]">
                <Text allowFontScaling={false} numberOfLines={1} className="font-body-x text-[8px] text-sc-ink">
                  <Text allowFontScaling={false} className="text-sc-gold">
                    ✓{' '}
                  </Text>
                  {n}
                </Text>
              </View>
            ))}
            {more > 0 ? (
              <Text allowFontScaling={false} className="py-[3px] font-body-x text-[8px] text-sc-muted">
                +{more} more
              </Text>
            ) : null}
          </View>
        ) : (
          <View className="h-2.5" />
        )}

        <StubFoot>
          <Text allowFontScaling={false} className={cn(UPPER, STAMP)}>
            {total - done > 0 ? `${total - done} to go` : 'The full set'}
          </Text>
          <PunchPill text="PUNCH THE TICKET" />
        </StubFoot>
      </Ticket>
    </StoryFrame>
  );
}
