import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { Check, Share2 } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Button } from '@/components/ui/Button';
import { Pill } from '@/components/ui/Pill';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { ShareCardSheet } from '@/components/share/ShareCardSheet';
import { ChecklistShareCard } from '@/components/share/ChecklistShareCard';
import { useVenues, useVisits } from '@/api/queries';
import { useSession } from '@/auth/useSession';
import { toggleMyVisit, useMyLocalVisits } from '@/lib/myVisits';
import { useMyRankings } from '@/lib/myRankings';
import { cardImg } from '@/api/config';
import { cn } from '@/lib/cn';
import { Image } from '@/theme/styled';
import { colors } from '@/theme/tokens';
import type { League, Venue } from '@/api/types';

// FlashList is not a NativeWind interop target, so its content padding is a
// StyleSheet rather than a contentContainerClassName.
const styles = StyleSheet.create({ listContent: { paddingHorizontal: 10, paddingBottom: 28 } });

// The personal stadium checklist — punch the buildings you've been to, league
// by league. Lived on the Stadiums tab until the venues-focus restructure
// (2026-08): the tab now browses venues; this screen is reached from You.

const LEAGUES: { key: League; label: string }[] = [
  { key: 'mlb', label: 'MLB' },
  { key: 'nfl', label: 'NFL' },
  { key: 'nba', label: 'NBA' },
  { key: 'nhl', label: 'NHL' },
];

// Mirrors the web's LEAGUE_NOUN (checklist/StadiumChecklist.tsx).
const LEAGUE_NOUN: Partial<Record<League, string>> = {
  nfl: 'stadiums',
  mlb: 'ballparks',
  nba: 'arenas',
  nhl: 'arenas',
};

function StadiumTile({ venue, visited, onToggle }: { venue: Venue; visited: boolean; onToggle: () => void }) {
  return (
    <Pressable onPress={onToggle} className="m-1.5 flex-1">
      <View
        className={cn(
          'overflow-hidden rounded-[10px] border-2 bg-cream',
          visited ? 'border-ink shadow-punch' : 'border-line opacity-[.72]'
        )}
      >
        <View>
          <Image
            source={{ uri: cardImg(venue.image) }}
            className="h-[88px] w-full bg-[#e9e9e6]"
            contentFit="cover"
            cachePolicy="disk"
          />
          {!visited && <View className="absolute inset-0 bg-[rgba(244,244,241,0.55)]" />}
          {visited && (
            <View className="absolute right-1.5 top-1.5 rounded-[14px] border-2 border-ink bg-brand p-[3px]">
              <Check size={13} color={colors.ink} strokeWidth={3.5} />
            </View>
          )}
        </View>
        <View className="p-2">
          <Text
            numberOfLines={1}
            className={cn('font-body-x text-[11px] uppercase', visited ? 'text-ink' : 'text-muted')}
          >
            {venue.name}
          </Text>
          <Text numberOfLines={1} className="font-body text-[10.5px] text-muted">
            {[venue.city, venue.state].filter(Boolean).join(', ')}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

export default function Checklist() {
  const [league, setLeague] = useState<League>('mlb');
  const [sharing, setSharing] = useState(false);
  const { signedIn, user } = useSession();
  const venues = useVenues(league);
  const serverVisits = useVisits(signedIn);
  const localVisits = useMyLocalVisits();
  const myRankings = useMyRankings();

  // Visited = manual checks (server when signed in, this phone otherwise)
  // plus the diary (venues from logged games — derived, can't be unchecked).
  const { visited, diary } = useMemo(() => {
    const diarySet = new Set<string>(
      signedIn
        ? (serverVisits.data?.diary ?? [])
        : (myRankings.data ?? []).map(r => r.venueId).filter((x): x is string => Boolean(x))
    );
    const manual = signedIn
      ? (serverVisits.data?.manual ?? []).map(v => v.venueId)
      : (localVisits.data ?? []).map(v => v.venueId);
    return { visited: new Set([...diarySet, ...manual]), diary: diarySet };
  }, [signedIn, serverVisits.data, localVisits.data, myRankings.data]);

  const list = venues.data ?? [];
  const done = list.filter(v => visited.has(v.id)).length;

  // The share card leads with the building you punched most recently. Manual
  // visits and logged rankings both carry a `ts`; take the newest across both,
  // and fall back to whatever is visited when nothing is timestamped.
  const heroVenueId = useMemo(() => {
    const stamped: { id: string; ts: number }[] = [
      ...(signedIn ? (serverVisits.data?.manual ?? []) : (localVisits.data ?? [])).map(v => ({
        id: v.venueId,
        ts: v.ts ?? 0,
      })),
      ...(myRankings.data ?? []).filter(r => r.venueId).map(r => ({ id: r.venueId as string, ts: r.ts ?? 0 })),
    ];
    const newest = stamped.filter(x => visited.has(x.id)).sort((a, b) => b.ts - a.ts)[0];
    return newest?.id;
  }, [signedIn, serverVisits.data, localVisits.data, myRankings.data, visited]);

  return (
    <>
      <Stack.Screen options={{ title: 'STADIUM CHECKLIST' }} />
      <FlashList<Venue>
        data={list}
        keyExtractor={v => v.id}
        numColumns={2}
        renderItem={({ item }) => (
          <StadiumTile
            venue={item}
            visited={visited.has(item.id)}
            onToggle={() => {
              // Diary venues come from logged games — remove the ranking to clear them.
              if (diary.has(item.id) && visited.has(item.id)) {
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
                return;
              }
              Haptics.selectionAsync().catch(() => {});
              toggleMyVisit(item.id, { sync: signedIn });
            }}
          />
        )}
        ListHeaderComponent={
          <View>
            <SectionHeader eyebrow="Punch the ticket" title="The checklist" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2 px-4 pb-3">
              {LEAGUES.map(l => (
                <Pill key={l.key} label={l.label} active={league === l.key} onPress={() => setLeague(l.key)} />
              ))}
            </ScrollView>
            <View className="gap-1.5 px-4 pb-2.5">
              <View className="flex-row justify-between">
                <Text className="font-body-x text-[13px] uppercase text-ink">
                  {done} of {list.length} punched
                </Text>
                <Text className="font-body text-[12px] text-muted">
                  {signedIn ? 'Synced to your profile' : 'Saved on this phone'}
                </Text>
              </View>
              <View className="h-2.5 overflow-hidden rounded-[6px] bg-ink">
                {/* Fill width is the completion percentage. */}
                <View
                  className="h-full bg-brand"
                  style={{ width: `${list.length ? Math.round((done / list.length) * 100) : 0}%` }}
                />
              </View>
              {done > 0 && (
                <Button
                  title="Share my card"
                  variant="punch"
                  size="sm"
                  icon={<Share2 size={14} color={colors.ink} />}
                  onPress={() => setSharing(true)}
                  className="mt-2"
                />
              )}
            </View>
          </View>
        }
        contentContainerStyle={styles.listContent}
        refreshing={venues.isRefetching}
        onRefresh={() => {
          venues.refetch();
          if (signedIn) serverVisits.refetch();
        }}
      />

      {sharing ? (
        <ShareCardSheet onClose={() => setSharing(false)}>
          <ChecklistShareCard
            leagueLabel={league.toUpperCase()}
            noun={LEAGUE_NOUN[league] ?? 'stadiums'}
            venues={list}
            visitedIds={visited}
            heroId={heroVenueId}
            handle={(user as { username?: string } | null)?.username ?? null}
          />
        </ShareCardSheet>
      ) : null}
    </>
  );
}
