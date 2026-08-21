import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Shuffle } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useExperiences } from '@/api/queries';
import { cardImg } from '@/api/config';
import { Image } from '@/theme/styled';
import { colors } from '@/theme/tokens';
import type { Experience } from '@/api/types';

// "I don't know where to start" — a handful of Snapback's highest-rated
// experiences you can tap straight into. Drawn from the top of the ranking
// rather than the whole list, so a shuffle never serves something mediocre,
// and re-rollable so it reads as a starting point rather than a fixed chart.
//
// Every row goes straight to its venue page: experiences carry venue_id since
// they moved into D1, so there's no name-matching hop in between.

const POOL = 40; // how deep into the ranking a shuffle reaches
const SHOWN = 6;

/** Deterministic per-render pick: shuffling is an event, never a render. */
function pick(all: Experience[], seed: number): Experience[] {
  const pool = all.filter(e => e.venueId).slice(0, POOL);
  if (pool.length <= SHOWN) return pool;
  // Rotate by the seed and stride through, so consecutive shuffles don't
  // repeat the same faces — cheap, and avoids a random call during render.
  const stride = 7;
  const out: Experience[] = [];
  for (let i = 0; out.length < SHOWN && i < pool.length; i++) {
    out.push(pool[(seed + i * stride) % pool.length]);
  }
  return [...new Map(out.map(e => [e.id, e])).values()].slice(0, SHOWN);
}

function ExperienceCard({ exp }: { exp: Experience }) {
  return (
    <Pressable
      onPress={() => exp.venueId && router.push({ pathname: '/venue/[id]', params: { id: exp.venueId } })}
      className="w-[168px]"
    >
      <View className="overflow-hidden rounded-[10px] border-2 border-ink bg-cream shadow-punch">
        <Image
          source={{ uri: cardImg(exp.image ?? undefined) }}
          style={{ width: '100%', height: 92, backgroundColor: '#101010' }}
          contentFit="cover"
          cachePolicy="disk"
        />
        <View className="gap-0.5 px-2.5 py-2">
          <Text className="font-body-x text-[10px] uppercase tracking-[0.8px] text-gold">#{exp.rank} in America</Text>
          <Text numberOfLines={2} className="font-body-x text-[13px] leading-[17px] text-ink">
            {exp.name}
          </Text>
          <Text numberOfLines={1} className="font-body-semi text-[11px] text-muted">
            {exp.location}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

export function FindYourExperience() {
  const experiences = useExperiences();
  const [seed, setSeed] = useState(0);

  const picks = useMemo(() => pick(experiences.data ?? [], seed), [experiences.data, seed]);

  if (!picks.length) return null;

  return (
    <View>
      <View className="flex-row items-end justify-between pr-4">
        <View className="flex-1">
          <SectionHeader eyebrow="Not sure where to start" title="Find your experience" />
        </View>
        <Pressable
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            setSeed(s => s + 1);
          }}
          hitSlop={8}
          accessibilityLabel="Show me different experiences"
          className="mb-2 flex-row items-center gap-1.5"
        >
          <Shuffle size={14} color={colors.ink} strokeWidth={2.5} />
          <Text className="font-body-x text-[11px] uppercase tracking-[0.5px] text-ink">Shuffle</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2.5 px-4 pb-1">
        {picks.map(e => (
          <ExperienceCard key={e.id} exp={e} />
        ))}
      </ScrollView>
    </View>
  );
}
