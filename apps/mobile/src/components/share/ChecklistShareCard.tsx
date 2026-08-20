import { Text, View } from 'react-native';
import { font } from '@/theme/tokens';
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
  monthStamp,
} from './scaffold';

// Stadium-checklist share card — RN port of the web's ChecklistShareCard:
// "5/30 MLB ballparks visited" as one tall ADMIT ONE ticket (web ÷ 3).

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
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 15, paddingTop: 6 }}>
          <Text allowFontScaling={false} style={upper(8, SC.muted)}>
            {handle ? '@' + handle : 'My checklist'}
          </Text>
          <Text allowFontScaling={false} style={upper(8, SC.muted)}>
            {monthStamp()}
          </Text>
        </View>

        <View style={{ paddingHorizontal: 15, paddingTop: 4, alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <View style={{ backgroundColor: SC.yellow, paddingHorizontal: 7, boxShadow: `3.5px 3.5px 0 0 ${SC.ink}` }}>
              <Text allowFontScaling={false} style={anton(70, SC.ink)}>
                {done}
              </Text>
            </View>
            <Text allowFontScaling={false} style={anton(70, '#b9b9ac')}>
              /{total}
            </Text>
          </View>
          <Text allowFontScaling={false} style={[upper(10, SC.ink, 1.3), { marginTop: 8 }]}>
            {leagueLabel} {noun} visited
          </Text>
          <View
            style={{
              width: '86%',
              height: 10,
              marginTop: 9,
              borderWidth: 2,
              borderColor: SC.ink,
              borderRadius: 3,
              backgroundColor: '#eceadf',
              overflow: 'hidden',
              boxShadow: '2px 2px 0 0 rgba(20,20,16,0.25)',
            }}
          >
            <View
              style={{
                width: `${pct}%`,
                height: '100%',
                backgroundColor: SC.yellow,
                borderRightWidth: pct > 0 && pct < 100 ? 2 : 0,
                borderRightColor: SC.ink,
              }}
            />
          </View>
          <Text allowFontScaling={false} style={[upper(7.5, SC.muted), { marginTop: 4 }]}>
            {pct}% of the full set
          </Text>
        </View>

        {shown.length ? (
          <View
            style={{
              paddingHorizontal: 15,
              paddingTop: 8,
              paddingBottom: 10,
              flexDirection: 'row',
              flexWrap: 'wrap',
              columnGap: 6,
              rowGap: 4,
              justifyContent: 'center',
            }}
          >
            {shown.map(n => (
              <View
                key={n}
                style={{
                  backgroundColor: '#f2f0e4',
                  borderWidth: 1,
                  borderColor: SC.ink,
                  borderRadius: 999,
                  paddingVertical: 3,
                  paddingHorizontal: 7,
                }}
              >
                <Text
                  allowFontScaling={false}
                  numberOfLines={1}
                  style={{ fontFamily: font.sansX, fontSize: 8, color: SC.ink }}
                >
                  <Text allowFontScaling={false} style={{ color: SC.gold }}>
                    ✓{' '}
                  </Text>
                  {n}
                </Text>
              </View>
            ))}
            {more > 0 ? (
              <Text
                allowFontScaling={false}
                style={{ fontFamily: font.sansX, fontSize: 8, color: SC.muted, paddingVertical: 3 }}
              >
                +{more} more
              </Text>
            ) : null}
          </View>
        ) : (
          <View style={{ height: 10 }} />
        )}

        <StubFoot>
          <Text allowFontScaling={false} style={upper(8, SC.muted)}>
            {total - done > 0 ? `${total - done} to go` : 'The full set'}
          </Text>
          <PunchPill text="PUNCH THE TICKET" />
        </StubFoot>
      </Ticket>
    </StoryFrame>
  );
}
