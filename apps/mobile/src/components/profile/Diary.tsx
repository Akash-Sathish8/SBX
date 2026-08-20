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
import { colors, font } from '@/theme/tokens';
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
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        borderWidth: 2,
        borderColor: colors.ink,
        borderRadius: 999,
        backgroundColor: on ? colors.brand : colors.cream,
        paddingHorizontal: 13,
        paddingVertical: 5,
      }}
    >
      <Text style={{ fontFamily: font.sansBold, fontSize: 12, textTransform: 'uppercase', color: colors.ink }}>
        {label}
      </Text>
      <Text style={{ fontFamily: font.display, fontSize: 13, color: colors.ink }}>{count}</Text>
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
        <View style={{ paddingHorizontal: 16, marginBottom: 12 }}>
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
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16, marginBottom: 12 }}>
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
        <Text style={{ paddingHorizontal: 16, fontFamily: font.sans, fontSize: 13, color: colors.muted }}>
          {mine ? 'No games logged yet. Log your first from the Log tab.' : 'No games logged yet.'}
        </Text>
      ) : (
        <View style={{ paddingHorizontal: 16, gap: 9 }}>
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
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 11,
                  backgroundColor: colors.cream,
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderRadius: 9,
                  paddingHorizontal: 13,
                  paddingVertical: 11,
                }}
              >
                <View style={{ width: 46, alignItems: 'center' }}>
                  <Text style={{ fontFamily: font.display, fontSize: 13, color: colors.ink }}>{day}</Text>
                  <Text style={{ fontFamily: font.sansBold, fontSize: 10, color: colors.muted }}>{year}</Text>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5 }}>
                    <TeamLogo uri={r.awayLogo} abbr={r.away} size={19} />
                    <Text style={{ fontFamily: font.sansBold, fontSize: 13, color: colors.ink }}>{r.away}</Text>
                    <Text style={{ fontFamily: font.sansBold, fontSize: 10, color: colors.muted }}>@</Text>
                    <TeamLogo uri={r.homeLogo} abbr={r.home} size={19} />
                    <Text style={{ fontFamily: font.sansBold, fontSize: 13, color: colors.ink }}>{r.home}</Text>
                  </View>
                  <Text
                    numberOfLines={1}
                    style={{ fontFamily: font.sansSemi, fontSize: 11, textTransform: 'uppercase', color: colors.muted }}
                  >
                    {LEAGUE_LABEL[r.league] ?? r.league} · {r.venue}
                    {r.city ? ` · ${r.city}` : ''}
                    {mine ? <Text style={{ color: colors.gold }}> · edit</Text> : null}
                  </Text>
                </View>
                <View
                  style={{
                    minWidth: 48,
                    alignItems: 'center',
                    backgroundColor: colors.inkSoft,
                    borderRadius: 7,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                  }}
                >
                  <Text style={{ fontFamily: font.display, fontSize: 17, color: colors.brand }}>{score1(r.score)}</Text>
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
          />
        </ShareCardSheet>
      ) : null}
    </View>
  );
}
