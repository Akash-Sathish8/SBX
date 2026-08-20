import { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useVenueAmenities } from '@/api/queries';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { cn } from '@/lib/cn';
import type { VenueAmenity } from '@/api/types';

// ↔ web src/components/StadiumAmenities.tsx — in-stadium amenity intel
// (restrooms, food, charging, gates by concourse + nearest section), curated
// editorial from official venue guides. Honest like ExpertNotes: renders
// nothing until a venue has curated rows. v1 ports the flat grouped list only
// — the web's schematic bowl diagram is popover-per-marker interaction the
// web itself degrades away from; the list is the canonical surface.

// NativeWind's `leading-*` is a unitless multiple of the font size, so this
// fixed pixel leading has no class equivalent.
const styles = StyleSheet.create({ row: { lineHeight: 20 } });

const TYPE_META: Record<string, { label: string; glyph: string }> = {
  restroom: { label: 'Restrooms', glyph: '🚻' },
  food: { label: 'Food', glyph: '🍔' },
  drink: { label: 'Drinks', glyph: '🥤' },
  charging: { label: 'Charging', glyph: '🔌' },
  gate: { label: 'Gates', glyph: '🚪' },
  'guest-services': { label: 'Guest services', glyph: 'ℹ️' },
  'first-aid': { label: 'First aid', glyph: '⛑️' },
  atm: { label: 'ATM / cash', glyph: '💳' },
  water: { label: 'Water', glyph: '💧' },
  merch: { label: 'Merch', glyph: '🧢' },
  other: { label: 'More', glyph: '📍' },
};
const TYPE_ORDER = Object.keys(TYPE_META);
const meta = (t: string) => TYPE_META[t] ?? TYPE_META.other;

// Sections number sequentially around the bowl, so sorting by leading integer
// preserves real-world adjacency; non-numeric ("Suite A") sort after, A-Z.
function secNum(s: string): number {
  const n = parseInt(s.replace(/^\D*/, ''), 10);
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
}
const bySection = (a: string, b: string) => secNum(a) - secNum(b) || a.localeCompare(b);

function FilterChip({ text, active, onPress }: { text: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      className={cn('rounded-full border-2 border-ink-soft px-3 py-[5px]', active ? 'bg-ink-soft' : 'bg-white')}
    >
      <Text
        className={cn('font-body-x text-[11px] uppercase tracking-[.4px]', active ? 'text-white' : 'text-ink-soft')}
      >
        {text}
      </Text>
    </Pressable>
  );
}

export function StadiumAmenities({ venueId, venueName }: { venueId: string; venueName: string }) {
  const amenities = useVenueAmenities(venueId);
  const [filter, setFilter] = useState('all');

  // Memoized so the derived memos below don't rebuild on every render (the
  // `?? []` fallback is a fresh array each time).
  const rows = useMemo(() => amenities.data?.amenities ?? [], [amenities.data]);
  const typesPresent = useMemo(() => TYPE_ORDER.filter(t => rows.some(r => r.type === t)), [rows]);
  const shown = filter === 'all' ? rows : rows.filter(r => r.type === filter);

  // Level labels by rank, from ALL rows (stable while filtering).
  const levels = useMemo(() => {
    const seen = new Map<number, string>();
    for (const r of rows) if (r.levelRank != null && r.level && !seen.has(r.levelRank)) seen.set(r.levelRank, r.level);
    return [...seen.entries()].sort((a, b) => a[0] - b[0]).map(([rank, label]) => ({ rank, label }));
  }, [rows]);

  const groups = useMemo(() => {
    const byLevel = new Map<number | null, VenueAmenity[]>();
    for (const a of shown) {
      const k = a.levelRank ?? null;
      if (!byLevel.has(k)) byLevel.set(k, []);
      byLevel.get(k)!.push(a);
    }
    const label = (rank: number | null) =>
      rank == null ? 'Around the stadium' : levels.find(l => l.rank === rank)?.label || `Level ${rank}`;
    return [...byLevel.entries()]
      .sort((a, b) => (a[0] ?? Infinity) - (b[0] ?? Infinity))
      .map(([rank, items]) => ({
        key: String(rank),
        label: label(rank),
        items: items.sort((a, b) => bySection(a.section ?? '', b.section ?? '') || a.type.localeCompare(b.type)),
      }));
  }, [shown, levels]);

  if (!rows.length) return null;

  return (
    <View>
      <SectionHeader eyebrow="In the stadium" title="Find your way around" />
      <View className="gap-3 px-4">
        <View className="-mt-1.5 flex-row items-center justify-between gap-2.5">
          <Text className="shrink font-body-semi text-[12px] uppercase tracking-[.5px] text-muted">
            Restrooms, food, charging & gates at {venueName}
          </Text>
          {amenities.data?.officialMapUrl ? (
            <Pressable onPress={() => Linking.openURL(amenities.data!.officialMapUrl!).catch(() => {})} hitSlop={6}>
              <Text className="font-body-x text-[11px] uppercase tracking-[.4px] text-ink-soft underline">
                Official map ↗
              </Text>
            </Pressable>
          ) : null}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
          {['all', ...typesPresent].map(t => (
            <FilterChip
              key={t}
              text={t === 'all' ? 'All' : `${meta(t).glyph} ${meta(t).label}`}
              active={filter === t}
              onPress={() => setFilter(t)}
            />
          ))}
        </ScrollView>

        {groups.length === 0 ? (
          <Text className="font-body-semi text-[13px] text-muted">
            No {filter === 'all' ? 'amenities' : meta(filter).label.toLowerCase()} listed here yet.
          </Text>
        ) : (
          groups.map(g => (
            <View key={g.key}>
              <Text className="mb-[7px] border-b-2 border-b-ink-soft pb-1 font-body-x text-[11.5px] uppercase tracking-[.6px] text-ink-soft">
                {g.label}
              </Text>
              <View className="gap-1.5">
                {g.items.map(a => (
                  <Text key={a.id} className="font-body text-[13.5px] text-[#2c2c2c]" style={styles.row}>
                    {meta(a.type).glyph}
                    {'  '}
                    <Text className="font-body-bold">{a.name || meta(a.type).label}</Text>
                    {a.section ? (
                      <Text className="font-body-bold text-[11.5px] tracking-[.3px] text-muted">
                        {'  '}NEAR SEC {a.section}
                      </Text>
                    ) : null}
                    {a.note ? <Text className="text-muted"> — {a.note}</Text> : null}
                    {a.sourceUrl ? (
                      <Text
                        className="text-[12px] text-[#888]"
                        onPress={() => Linking.openURL(a.sourceUrl!).catch(() => {})}
                      >
                        {' '}
                        ↗
                      </Text>
                    ) : null}
                  </Text>
                ))}
              </View>
            </View>
          ))
        )}
      </View>
    </View>
  );
}
