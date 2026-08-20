import { Pressable, Text, View } from 'react-native';
import { font } from '@/theme/tokens';
import { LEAGUE_LABEL, RANKABLE_LEAGUES, type League } from '@/api/types';

// The log funnel's sport switcher — the web LeagueTabs (rank.tsx) squeezed
// onto one phone row: same square-cornered 2px #111 chips with a brand-yellow
// active fill, sized down and evenly split so all six leagues fit a single
// line on any device.
export function LeagueTabs({ league, onLeague }: { league: League; onLeague: (l: League) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {RANKABLE_LEAGUES.map(l => (
        <Pressable
          key={l}
          onPress={() => onLeague(l)}
          style={{
            flex: 1,
            alignItems: 'center',
            borderWidth: 2,
            borderColor: '#111',
            backgroundColor: l === league ? '#f7df02' : '#fff',
            paddingVertical: 7,
          }}
        >
          <Text
            style={{
              fontFamily: font.sansX,
              fontSize: 11.5,
              letterSpacing: 0.4,
              textTransform: 'uppercase',
              color: '#111',
            }}
          >
            {LEAGUE_LABEL[l]}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
