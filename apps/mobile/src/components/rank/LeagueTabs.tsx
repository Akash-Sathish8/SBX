import { Pressable, Text, View } from 'react-native';
import { cn } from '@/lib/cn';
import { LEAGUE_LABEL, RANKABLE_LEAGUES, type League } from '@/api/types';

// The log funnel's sport switcher — the web LeagueTabs (rank.tsx) squeezed
// onto one phone row: same square-cornered 2px #111 chips with a brand-yellow
// active fill, sized down and evenly split so all six leagues fit a single
// line on any device.
export function LeagueTabs({ league, onLeague }: { league: League | null; onLeague: (l: League) => void }) {
  return (
    <View className="flex-row gap-1.5">
      {RANKABLE_LEAGUES.map(l => (
        <Pressable
          key={l}
          onPress={() => onLeague(l)}
          className={cn('flex-1 items-center border-2 border-[#111] py-[7px]', l === league ? 'bg-brand' : 'bg-white')}
        >
          <Text className="font-body-x text-[11.5px] uppercase tracking-[.4px] text-[#111]">{LEAGUE_LABEL[l]}</Text>
        </Pressable>
      ))}
    </View>
  );
}
