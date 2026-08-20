import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { LEAGUE_LABEL, PRO_LEAGUES, type StadiumCounts, type UserRanking } from '@/api/types';

// ↔ web src/components/profile/ProfileStats.tsx + StadiumProgress.tsx — a
// 1-10 ratings histogram + per-league breakdown (both client-derived from the
// logged games) + the stadium checklist card (server-computed visited/total).
// Hidden entirely when there's nothing logged AND no stadiums visited.

const CARD = 'rounded-[10px] border border-line bg-cream px-4 py-3.5';
const CARD_TITLE = 'font-body-bold text-[11px] uppercase tracking-[.6px] text-ink';
const ROW_LABEL = 'w-11 font-body-bold text-[11px] uppercase text-muted';
const BAR_TRACK = 'h-3 flex-1 overflow-hidden rounded-[6px] border';

function CardTitle({ children }: { children: React.ReactNode }) {
  return <Text className={`mb-3 ${CARD_TITLE}`}>{children}</Text>;
}

export function ProfileStats({
  rankings,
  stadiums,
  mine,
}: {
  rankings: UserRanking[];
  stadiums?: StadiumCounts;
  mine: boolean;
}) {
  const { bins, maxBin, leagues, maxLeague } = useMemo(() => {
    const bins = Array.from({ length: 10 }, () => 0); // index 0 => score 1, index 9 => score 10
    const leagueMap = new Map<string, number>();
    for (const r of rankings) {
      const b = Math.min(10, Math.max(1, Math.round(r.score)));
      bins[b - 1]++;
      leagueMap.set(r.league, (leagueMap.get(r.league) ?? 0) + 1);
    }
    const leagues = [...leagueMap.entries()].sort((a, b) => b[1] - a[1]);
    return {
      bins,
      maxBin: Math.max(1, ...bins),
      leagues,
      maxLeague: Math.max(1, ...leagues.map(([, n]) => n)),
    };
  }, [rankings]);

  const stadiumRows = stadiums
    ? PRO_LEAGUES.map(l => ({ l, ...(stadiums[l] ?? { visited: 0, total: 0 }) })).filter(r => r.total > 0)
    : [];
  const stadiumDone = stadiumRows.reduce((s, r) => s + r.visited, 0);
  const stadiumTotal = stadiumRows.reduce((s, r) => s + r.total, 0);
  // Owner sees the all-zero checklist (invitation); public hides it (web rule).
  const showStadiums = stadiumRows.length > 0 && (stadiumDone > 0 || mine);

  if (!rankings.length && !stadiumDone) return null;

  return (
    <View>
      <SectionHeader eyebrow="By the numbers" title="Stats" />
      <View className="gap-3 px-4">
        {rankings.length ? (
          <>
            <View className={CARD}>
              <CardTitle>Ratings</CardTitle>
              <View className="h-24 flex-row items-end gap-1.5">
                {bins.map((n, i) => (
                  <View key={i} className="h-full flex-1 items-center justify-end gap-[5px]">
                    {/* Bar height is derived from the data, so it stays a style. */}
                    <View
                      className="min-h-[2px] w-full rounded-t-[2px] border border-ink bg-brand"
                      style={{ height: `${Math.round((n / maxBin) * 82)}%` }}
                    />
                    <Text className="font-body-bold text-[9px] text-muted">{i + 1}</Text>
                  </View>
                ))}
              </View>
            </View>

            <View className={CARD}>
              <CardTitle>By league</CardTitle>
              <View className="gap-[9px]">
                {leagues.map(([lg, n]) => (
                  <View key={lg} className="flex-row items-center gap-2.5">
                    <Text className={ROW_LABEL}>{LEAGUE_LABEL[lg as keyof typeof LEAGUE_LABEL] ?? lg}</Text>
                    <View className={`${BAR_TRACK} border-line bg-[#eee]`}>
                      <View className="h-full bg-ink-soft" style={{ width: `${Math.round((n / maxLeague) * 100)}%` }} />
                    </View>
                    <Text className="min-w-5 text-right font-body-bold text-[12px] text-ink">{n}</Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        ) : null}

        {showStadiums ? (
          <View className={CARD}>
            <View className="mb-3 flex-row items-center justify-between">
              <Text className={CARD_TITLE}>
                Stadiums · {stadiumDone}/{stadiumTotal}
              </Text>
              {mine ? (
                <Pressable onPress={() => router.push('/checklist')}>
                  <Text className="font-body-bold text-[12px] text-gold">View checklist →</Text>
                </Pressable>
              ) : null}
            </View>
            <View className="gap-[9px]">
              {stadiumRows.map(({ l, visited, total }) => (
                <Pressable key={l} onPress={() => router.push('/checklist')} className="flex-row items-center gap-2.5">
                  <Text className={ROW_LABEL}>{LEAGUE_LABEL[l as keyof typeof LEAGUE_LABEL] ?? l}</Text>
                  <View className={`${BAR_TRACK} border-ink-soft bg-[#efefef]`}>
                    <View
                      className="h-full bg-brand"
                      style={{ width: `${total ? Math.round((visited / total) * 100) : 0}%` }}
                    />
                  </View>
                  <Text className="min-w-11 text-right font-body-bold text-[12px] text-ink">
                    {visited}
                    <Text className="text-muted-dark">/{total}</Text>
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}
