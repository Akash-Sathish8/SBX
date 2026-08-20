import { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { GameStub } from '@/components/GameStub';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TicketCard } from '@/components/ui/TicketCard';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Display, Eyebrow } from '@/components/ui/Type';
import { EmptyState } from '@/components/ui/EmptyState';
import { useGames, useTeamRecords, useTeams } from '@/api/queries';
import { colors, font } from '@/theme/tokens';
import type { League } from '@/api/types';
import { LEAGUE_LABEL } from '@/api/types';

function localISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function TeamDetail() {
  const { id, league } = useLocalSearchParams<{ id: string; league: League }>();
  const teams = useTeams(league);
  const records = useTeamRecords(league);
  const team = teams.data?.find(t => t.id === id);

  const games = useGames({ league, team: team?.abbr, from: localISO(new Date()), limit: 10 });
  const upcoming = useMemo(() => (games.data ?? []).filter(g => !g.completed), [games.data]);
  const record = team ? (records.data?.records?.[team.id] ?? records.data?.records?.[team.abbr]) : undefined;

  if (!team) {
    return (
      <>
        <Stack.Screen options={{ title: 'TEAM' }} />
        <EmptyState title={teams.isLoading ? 'Loading…' : 'Team not found'} />
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: team.shortDisplayName.toUpperCase() }} />
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
        <View style={{ padding: 16 }}>
          <TicketCard style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <TeamLogo uri={team.logo} abbr={team.abbr} size={62} />
            <View style={{ flex: 1 }}>
              <Eyebrow color={colors.gold}>{league ? LEAGUE_LABEL[league] : ''}</Eyebrow>
              <Display size={19}>{team.displayName}</Display>
              {record && (
                <Text style={{ fontFamily: font.sansSemi, fontSize: 13, color: colors.muted }}>
                  {record.w}-{record.l}
                  {record.t ? `-${record.t}` : ''} · #{record.rank} of {record.teams}
                </Text>
              )}
            </View>
          </TicketCard>
        </View>

        <SectionHeader eyebrow="On the schedule" title="Upcoming" />
        {upcoming.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
          >
            {upcoming.map(g => (
              <GameStub key={`${g.league}:${g.id}`} game={g} />
            ))}
          </ScrollView>
        ) : (
          <Text style={{ paddingHorizontal: 16, fontFamily: font.sans, fontSize: 13, color: colors.muted }}>
            {games.isLoading ? 'Loading schedule…' : 'No upcoming games in the index.'}
          </Text>
        )}
      </ScrollView>
    </>
  );
}
