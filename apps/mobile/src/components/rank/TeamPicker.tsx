import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { cn } from '@/lib/cn';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { useTeams } from '@/api/queries';
import type { League, TeamInfo } from '@/api/types';
import { LeagueTabs } from './LeagueTabs';
import { SearchBox, CARD_SHADOW, CARD_SHADOW_LIFT, EMPTY_TEXT, LOADING_TEXT, STEP_TEXT } from './webParity';

// Step 1 of the log funnel — a pixel port of the web TeamPicker (rank.tsx):
// league tabs, the bordered search box, and a grid of white team cards
// (34px logo + 14px extrabold name, 2.5px ink-soft border, 4px punch shadow
// that lifts yellow on press = the web's hover). Two per row: that's the web
// app's own phone-width rendering (grid-cols-2; 3-up starts at 640px).

// NativeWind's `leading-*` is a unitless multiple of the font size, so this
// fixed pixel leading has no class equivalent.
const styles = StyleSheet.create({ cardName: { lineHeight: 17 } });

export function TeamPicker({
  league,
  onLeague,
  onPick,
}: {
  league: League | null;
  onLeague: (l: League) => void;
  onPick: (t: TeamInfo) => void;
}) {
  // No league picked yet = nothing fetched. Opening the tab should cost zero
  // requests; the roster for a sport only loads once you choose that sport.
  const teams = useTeams(league ?? undefined, { enabled: Boolean(league) });
  const [q, setQ] = useState('');

  const ql = q.trim().toLowerCase();
  const list = useMemo(
    () => (teams.data ?? []).filter(t => !ql || `${t.displayName} ${t.location} ${t.abbr}`.toLowerCase().includes(ql)),
    [teams.data, ql]
  );

  // Explicit rows so a short last row keeps the same card widths.
  const rows = useMemo(() => {
    const out: TeamInfo[][] = [];
    for (let i = 0; i < list.length; i += 2) out.push(list.slice(i, i + 2));
    return out;
  }, [list]);

  return (
    <View className="gap-3.5">
      <Text className={STEP_TEXT}>{league ? 'Step 1 · Which team did you go see?' : 'Step 1 · Pick a sport'}</Text>
      <LeagueTabs league={league} onLeague={onLeague} />
      {league ? <SearchBox value={q} onChangeText={setQ} placeholder="Search a team…" /> : null}

      {teams.isLoading ? <Text className={LOADING_TEXT}>Loading teams…</Text> : null}
      {teams.isError ? <Text className={EMPTY_TEXT}>Couldn't load teams. Try again.</Text> : null}

      {teams.data ? (
        <View className="gap-2.5">
          {rows.map((row, ri) => (
            <View key={ri} className="flex-row gap-2.5">
              {row.map(t => (
                <TeamCard key={t.id} team={t} onPress={() => onPick(t)} />
              ))}
              {row.length < 2 ? <View className="flex-1" /> : null}
            </View>
          ))}
          {list.length === 0 ? <Text className={EMPTY_TEXT}>No teams match “{q.trim()}”.</Text> : null}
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
      className={cn(
        'flex-1 flex-row items-center gap-2.5 rounded-lg border-[2.5px] border-ink-soft bg-white px-3 py-[11px]',
        pressed ? CARD_SHADOW_LIFT : CARD_SHADOW
      )}
    >
      <TeamLogo uri={team.logo} abbr={team.abbr} size={34} />
      <Text className="flex-1 font-body-x text-[14px] text-ink-soft" style={styles.cardName} numberOfLines={2}>
        {team.displayName}
      </Text>
    </Pressable>
  );
}
