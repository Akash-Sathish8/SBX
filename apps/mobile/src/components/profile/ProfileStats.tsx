import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { LEAGUE_LABEL, PRO_LEAGUES, type StadiumCounts, type UserRanking } from '@/api/types';
import { colors, font } from '@/theme/tokens';

// ↔ web src/components/profile/ProfileStats.tsx + StadiumProgress.tsx — a
// 1-10 ratings histogram + per-league breakdown (both client-derived from the
// logged games) + the stadium checklist card (server-computed visited/total).
// Hidden entirely when there's nothing logged AND no stadiums visited.

const cardStyle = {
  backgroundColor: colors.cream,
  borderWidth: 1,
  borderColor: colors.line,
  borderRadius: 10,
  paddingHorizontal: 16,
  paddingVertical: 14,
} as const;

function CardTitle({ children }: { children: React.ReactNode }) {
  return (
    <Text
      style={{
        fontFamily: font.sansBold,
        fontSize: 11,
        letterSpacing: 0.6,
        textTransform: 'uppercase',
        color: colors.ink,
        marginBottom: 12,
      }}
    >
      {children}
    </Text>
  );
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
      <View style={{ paddingHorizontal: 16, gap: 12 }}>
        {rankings.length ? (
          <>
            <View style={cardStyle}>
              <CardTitle>Ratings</CardTitle>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 96 }}>
                {bins.map((n, i) => (
                  <View
                    key={i}
                    style={{ flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center', gap: 5 }}
                  >
                    <View
                      style={{
                        width: '100%',
                        minHeight: 2,
                        height: `${Math.round((n / maxBin) * 82)}%`,
                        backgroundColor: colors.brand,
                        borderWidth: 1,
                        borderColor: colors.ink,
                        borderTopLeftRadius: 2,
                        borderTopRightRadius: 2,
                      }}
                    />
                    <Text style={{ fontFamily: font.sansBold, fontSize: 9, color: colors.muted }}>{i + 1}</Text>
                  </View>
                ))}
              </View>
            </View>

            <View style={cardStyle}>
              <CardTitle>By league</CardTitle>
              <View style={{ gap: 9 }}>
                {leagues.map(([lg, n]) => (
                  <View key={lg} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <Text
                      style={{
                        width: 44,
                        fontFamily: font.sansBold,
                        fontSize: 11,
                        textTransform: 'uppercase',
                        color: colors.muted,
                      }}
                    >
                      {LEAGUE_LABEL[lg as keyof typeof LEAGUE_LABEL] ?? lg}
                    </Text>
                    <View
                      style={{
                        flex: 1,
                        height: 12,
                        borderRadius: 6,
                        borderWidth: 1,
                        borderColor: colors.line,
                        backgroundColor: '#eee',
                        overflow: 'hidden',
                      }}
                    >
                      <View
                        style={{
                          height: '100%',
                          width: `${Math.round((n / maxLeague) * 100)}%`,
                          backgroundColor: colors.inkSoft,
                        }}
                      />
                    </View>
                    <Text
                      style={{
                        minWidth: 20,
                        textAlign: 'right',
                        fontFamily: font.sansBold,
                        fontSize: 12,
                        color: colors.ink,
                      }}
                    >
                      {n}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        ) : null}

        {showStadiums ? (
          <View style={cardStyle}>
            <View
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}
            >
              <Text
                style={{
                  fontFamily: font.sansBold,
                  fontSize: 11,
                  letterSpacing: 0.6,
                  textTransform: 'uppercase',
                  color: colors.ink,
                }}
              >
                Stadiums · {stadiumDone}/{stadiumTotal}
              </Text>
              {mine ? (
                <Pressable onPress={() => router.push('/checklist')}>
                  <Text style={{ fontFamily: font.sansBold, fontSize: 12, color: colors.gold }}>View checklist →</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={{ gap: 9 }}>
              {stadiumRows.map(({ l, visited, total }) => (
                <Pressable
                  key={l}
                  onPress={() => router.push('/checklist')}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}
                >
                  <Text
                    style={{
                      width: 44,
                      fontFamily: font.sansBold,
                      fontSize: 11,
                      textTransform: 'uppercase',
                      color: colors.muted,
                    }}
                  >
                    {LEAGUE_LABEL[l as keyof typeof LEAGUE_LABEL] ?? l}
                  </Text>
                  <View
                    style={{
                      flex: 1,
                      height: 12,
                      borderRadius: 6,
                      borderWidth: 1,
                      borderColor: colors.inkSoft,
                      backgroundColor: '#efefef',
                      overflow: 'hidden',
                    }}
                  >
                    <View
                      style={{
                        height: '100%',
                        width: `${total ? Math.round((visited / total) * 100) : 0}%`,
                        backgroundColor: colors.brand,
                      }}
                    />
                  </View>
                  <Text
                    style={{
                      minWidth: 44,
                      textAlign: 'right',
                      fontFamily: font.sansBold,
                      fontSize: 12,
                      color: colors.ink,
                    }}
                  >
                    {visited}
                    <Text style={{ color: colors.mutedDark }}>/{total}</Text>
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
