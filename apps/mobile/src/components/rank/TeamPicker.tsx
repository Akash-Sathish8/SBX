import { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Search } from 'lucide-react-native';
import { colors, font } from '@/theme/tokens';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { useTeams } from '@/api/queries';
import type { League, TeamInfo } from '@/api/types';
import { LeagueTabs } from './LeagueTabs';
import { SearchBox, cardShadow, cardShadowLift, emptyText, loadingText, stepText } from './webParity';

// Step 1 of the log funnel — a pixel port of the web TeamPicker (rank.tsx):
// league tabs, the bordered search box, and a grid of white team cards
// (34px logo + 14px extrabold name, 2.5px ink-soft border, 4px punch shadow
// that lifts yellow on press = the web's hover). Two per row: that's the web
// app's own phone-width rendering (grid-cols-2; 3-up starts at 640px).

export function TeamPicker({
  league,
  onLeague,
  onPick,
}: {
  league: League;
  onLeague: (l: League) => void;
  onPick: (t: TeamInfo) => void;
}) {
  const teams = useTeams(league);
  const [q, setQ] = useState('');

  const ql = q.trim().toLowerCase();
  const list = useMemo(
    () =>
      (teams.data ?? []).filter(
        t => !ql || (t.displayName + ' ' + t.location + ' ' + t.abbr).toLowerCase().includes(ql)
      ),
    [teams.data, ql]
  );

  // Explicit rows so a short last row keeps the same card widths.
  const rows = useMemo(() => {
    const out: TeamInfo[][] = [];
    for (let i = 0; i < list.length; i += 2) out.push(list.slice(i, i + 2));
    return out;
  }, [list]);

  return (
    <View style={{ gap: 14 }}>
      <Text style={stepText}>Step 1 · Which team did you go see?</Text>
      <LeagueTabs league={league} onLeague={onLeague} />
      <SearchBox value={q} onChangeText={setQ} placeholder="Search a team…" />

      {teams.isLoading ? <Text style={loadingText}>Loading teams…</Text> : null}
      {teams.isError ? <Text style={emptyText}>Couldn't load teams. Try again.</Text> : null}

      {teams.data ? (
        <View style={{ gap: 10 }}>
          {rows.map((row, ri) => (
            <View key={ri} style={{ flexDirection: 'row', gap: 10 }}>
              {row.map(t => (
                <TeamCard key={t.id} team={t} onPress={() => onPick(t)} />
              ))}
              {row.length < 2 ? <View style={{ flex: 1 }} /> : null}
            </View>
          ))}
          {list.length === 0 ? <Text style={emptyText}>No teams match “{q.trim()}”.</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

// One team card — web: rounded-lg border-[2.5px] border-ink-soft bg-white
// px-3 py-[11px] gap-[10px] shadow-[4px_4px_0_0_#222], hover lift + yellow.
function TeamCard({ team, onPress }: { team: TeamInfo; onPress: () => void }) {
  const [pressed, setPressed] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[
        {
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          backgroundColor: '#fff',
          borderWidth: 2.5,
          borderColor: colors.inkSoft,
          borderRadius: 8,
          paddingHorizontal: 12,
          paddingVertical: 11,
        },
        pressed ? cardShadowLift : cardShadow,
      ]}
    >
      <TeamLogo uri={team.logo} abbr={team.abbr} size={34} />
      <Text
        style={{
          flex: 1,
          fontFamily: font.sansX,
          fontSize: 14,
          lineHeight: 17,
          color: colors.inkSoft,
        }}
        numberOfLines={2}
      >
        {team.displayName}
      </Text>
    </Pressable>
  );
}
