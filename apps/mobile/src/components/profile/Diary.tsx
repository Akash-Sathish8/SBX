import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Share2 } from 'lucide-react-native';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Button } from '@/components/ui/Button';
import { ShareCardSheet } from '@/components/share/ShareCardSheet';
import { BallotShareCard, rankingToCardRow } from '@/components/share/BallotShareCard';
import { RANKABLE_LEAGUES, LEAGUE_LABEL, type League, type UserRanking } from '@/api/types';
import { useVenues } from '@/api/queries';
import { useTeamColors } from '@/lib/teamColors';
import { cn } from '@/lib/cn';
import { colors } from '@/theme/tokens';
import { score1 } from '@/lib/format';

// ↔ web src/components/profile/Diary.tsx — reverse-chronological diary of
// logged games (Letterboxd analog): date attended + matchup + venue + your
// score. Own rows deep-link into the rank tab's pre-filled panel to re-rate.
// Own diaries share the ballot card, honoring the active sport chip (web
// /rank parity: a filtered diary shares a per-sport leaderboard).

const MON3 = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function diaryDate(iso: string): { day: string; year: string } {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return { day: '', year: '' };
  return { day: `${MON3[d.getMonth()]} ${d.getDate()}`, year: String(d.getFullYear()) };
}

function SportChip({ label, count, on, onPress }: { label: string; count: number; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className={cn(
        'flex-row items-center gap-[5px] rounded-full border-2 border-ink px-[13px] py-[5px]',
        on ? 'bg-brand' : 'bg-cream'
      )}
    >
      <Text className="font-body-bold text-[12px] uppercase text-ink">{label}</Text>
      <Text className="font-display text-[13px] text-ink">{count}</Text>
    </Pressable>
  );
}

export function Diary({
  rankings,
  mine,
  shareHandle,
}: {
  rankings: UserRanking[];
  mine: boolean;
  shareHandle?: string | null;
}) {
  const [sharing, setSharing] = useState(false);
  // Club colours are not stored on a ranking; resolve them from the venues
  // list, and only once the share sheet is actually open.
  const shareVenues = useVenues(undefined, { enabled: sharing });
  const teamColors = useTeamColors(shareVenues.data);
  const rows = useMemo(
    () => [...rankings].sort((a, b) => (b.date < a.date ? -1 : b.date > a.date ? 1 : b.ts - a.ts)),
    [rankings]
  );

  // Sport filter chips — shown once rankings span >1 league (mirrors web).
  const [sportPick, setSportPick] = useState<'all' | League>('all');
  const sportsPresent = useMemo(() => RANKABLE_LEAGUES.filter(l => rankings.some(r => r.league === l)), [rankings]);
  // A picked league can vanish when rankings change (deleted last game of that
  // sport); fall back to "all" during render rather than in a sync effect.
  const sport = sportPick !== 'all' && sportsPresent.includes(sportPick) ? sportPick : 'all';
  const shownRows = sport === 'all' ? rows : rows.filter(r => r.league === sport);

  return (
    <View>
      <SectionHeader eyebrow="Every game you've logged" title={`Diary · ${rows.length}`} />

      {mine && rows.length > 0 ? (
        <View className="mb-3 px-4">
          <Button
            title="Share my rankings"
            variant="punch"
            size="sm"
            icon={<Share2 size={14} color={colors.ink} />}
            onPress={() => setSharing(true)}
          />
        </View>
      ) : null}

      {sportsPresent.length > 1 ? (
        <View className="mb-3 flex-row flex-wrap gap-2 px-4">
          <SportChip label="All" count={rankings.length} on={sport === 'all'} onPress={() => setSportPick('all')} />
          {sportsPresent.map(l => (
            <SportChip
              key={l}
              label={LEAGUE_LABEL[l]}
              count={rankings.filter(r => r.league === l).length}
              on={sport === l}
              onPress={() => setSportPick(l)}
            />
          ))}
        </View>
      ) : null}

      {rows.length === 0 ? (
        <Text className="px-4 font-body text-[13px] text-muted">
          {mine ? 'No games logged yet. Log your first from the Log tab.' : 'No games logged yet.'}
        </Text>
      ) : (
        <View className="gap-[9px] px-4">
          {shownRows.map(r => {
            const { day, year } = diaryDate(r.date);
            const open = mine
              ? () => router.push({ pathname: '/rank', params: { gameId: r.gameId, league: r.league } })
              : undefined;
            return (
              <Pressable
                key={r.gameId}
                onPress={open}
                disabled={!open}
                className="flex-row items-center gap-[11px] rounded-[9px] border border-line bg-cream px-[13px] py-[11px]"
              >
                <View className="w-[46px] items-center">
                  <Text className="font-display text-[13px] text-ink">{day}</Text>
                  <Text className="font-body-bold text-[10px] text-muted">{year}</Text>
                </View>
                <View className="flex-1 gap-1">
                  <View className="flex-row flex-wrap items-center gap-[5px]">
                    <TeamLogo uri={r.awayLogo} abbr={r.away} size={19} />
                    <Text className="font-body-bold text-[13px] text-ink">{r.away}</Text>
                    <Text className="font-body-bold text-[10px] text-muted">@</Text>
                    <TeamLogo uri={r.homeLogo} abbr={r.home} size={19} />
                    <Text className="font-body-bold text-[13px] text-ink">{r.home}</Text>
                  </View>
                  <Text numberOfLines={1} className="font-body-semi text-[11px] uppercase text-muted">
                    {LEAGUE_LABEL[r.league] ?? r.league} · {r.venue}
                    {r.city ? ` · ${r.city}` : ''}
                    {mine ? <Text className="text-gold"> · edit</Text> : null}
                  </Text>
                </View>
                <View className="min-w-12 items-center rounded-[7px] bg-ink-soft px-2.5 py-1.5">
                  <Text className="font-display text-[17px] text-brand">{score1(r.score)}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      {sharing ? (
        <ShareCardSheet onClose={() => setSharing(false)}>
          <BallotShareCard
            rows={[...shownRows].sort((a, b) => b.score - a.score).map(rankingToCardRow)}
            total={shownRows.length}
            handle={shareHandle ?? null}
            title={sport === 'all' ? 'My Rankings' : `My ${LEAGUE_LABEL[sport] ?? ''} Rankings`}
            colors={teamColors}
          />
        </ShareCardSheet>
      ) : null}
    </View>
  );
}
