import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { Image } from 'expo-image';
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
import { colors, font } from '@/theme/tokens';
import { punch } from '@/theme/shadows';
import type { League, Venue } from '@/api/types';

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
    <Pressable onPress={onToggle} style={{ flex: 1, margin: 6 }}>
      <View
        style={[
          {
            borderWidth: 2,
            borderColor: visited ? colors.ink : colors.line,
            borderRadius: 10,
            overflow: 'hidden',
            backgroundColor: colors.cream,
            opacity: visited ? 1 : 0.72,
          },
          visited && punch,
        ]}
      >
        <View>
          <Image
            source={{ uri: cardImg(venue.image) }}
            style={{ width: '100%', height: 88, backgroundColor: '#e9e9e6' }}
            contentFit="cover"
            cachePolicy="disk"
          />
          {!visited && (
            <View
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: 'rgba(244,244,241,0.55)',
              }}
            />
          )}
          {visited && (
            <View
              style={{
                position: 'absolute',
                top: 6,
                right: 6,
                backgroundColor: colors.brand,
                borderWidth: 2,
                borderColor: colors.ink,
                borderRadius: 14,
                padding: 3,
              }}
            >
              <Check size={13} color={colors.ink} strokeWidth={3.5} />
            </View>
          )}
        </View>
        <View style={{ padding: 8 }}>
          <Text
            numberOfLines={1}
            style={{
              fontFamily: font.sansX,
              fontSize: 11,
              textTransform: 'uppercase',
              color: visited ? colors.ink : colors.muted,
            }}
          >
            {venue.name}
          </Text>
          <Text numberOfLines={1} style={{ fontFamily: font.sans, fontSize: 10.5, color: colors.muted }}>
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
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 16, gap: 8, paddingBottom: 12 }}
            >
              {LEAGUES.map(l => (
                <Pill key={l.key} label={l.label} active={league === l.key} onPress={() => setLeague(l.key)} />
              ))}
            </ScrollView>
            <View style={{ paddingHorizontal: 16, paddingBottom: 10, gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: font.sansX, fontSize: 13, color: colors.ink, textTransform: 'uppercase' }}>
                  {done} of {list.length} punched
                </Text>
                <Text style={{ fontFamily: font.sans, fontSize: 12, color: colors.muted }}>
                  {signedIn ? 'Synced to your profile' : 'Saved on this phone'}
                </Text>
              </View>
              <View style={{ height: 10, backgroundColor: colors.ink, borderRadius: 6, overflow: 'hidden' }}>
                <View
                  style={{
                    width: `${list.length ? Math.round((done / list.length) * 100) : 0}%`,
                    height: '100%',
                    backgroundColor: colors.brand,
                  }}
                />
              </View>
              {done > 0 && (
                <Button
                  title="Share my card"
                  variant="punch"
                  size="sm"
                  icon={<Share2 size={14} color={colors.ink} />}
                  onPress={() => setSharing(true)}
                  style={{ marginTop: 8 }}
                />
              )}
            </View>
          </View>
        }
        contentContainerStyle={{ paddingHorizontal: 10, paddingBottom: 28 }}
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
            done={done}
            total={list.length}
            visitedNames={list
              .filter(v => visited.has(v.id))
              .map(v => v.name)
              .sort()}
            handle={(user as { username?: string } | null)?.username ?? null}
          />
        </ShareCardSheet>
      ) : null}
    </>
  );
}
