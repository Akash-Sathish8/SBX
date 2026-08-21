import { Linking, StyleSheet, Text, View } from 'react-native';
import { cn } from '@/lib/cn';
import { Image } from '@/theme/styled';
import { useExpertNotes } from '@/api/queries';
import { absUrl } from '@/api/config';

// ↔ web src/components/ExpertNotes.tsx — Snapback's editorial notes for a
// venue/game, grouped by section with the brand left-accent cards and diamond
// bullets. Read-only and honest: renders nothing until real notes exist.

// NativeWind's `leading-*` is a unitless multiple of the font size, so this
// fixed pixel leading has no class equivalent.
const styles = StyleSheet.create({ body: { lineHeight: 19.5 } });

const LABELS: Record<string, string> = {
  'getting-there': 'Getting there',
  'best-seats': 'Best seats',
  food: 'Food',
  before: 'Before the game',
  atmosphere: 'Atmosphere',
  tips: 'Insider tips',
};
// Mirrors the WhatToKnow card order below it: Getting There + Insider Tips lead.
const ORDER = ['getting-there', 'tips', 'best-seats', 'food', 'before', 'atmosphere'];

export function ExpertNotes({ scope, targetId }: { scope: 'venue' | 'event'; targetId: string }) {
  const notes = useExpertNotes(scope, targetId);
  if (!notes.data?.length) return null;
  const groups = ORDER.map(key => ({
    key,
    label: LABELS[key] || key,
    items: notes.data!.filter(n => n.section === key),
  })).filter(g => g.items.length);

  return (
    <View className="mb-1.5 px-4">
      <View className="mb-2.5 flex-row items-center gap-[7px]">
        <Image
          source={{ uri: absUrl('/img/logo.png') }}
          className="h-[18px] w-[18px] rounded-[4px]"
          cachePolicy="disk"
        />
        <Text className="font-display text-[13px] uppercase tracking-[.6px] text-[#111]">Snapback expert notes</Text>
      </View>
      <View className="gap-2.5">
        {groups.map(g => (
          <View
            key={g.key}
            className="rounded-[4px] border-2 border-l-[6px] border-ink-soft border-l-brand bg-white px-3 py-2.5"
          >
            <Text className="mb-1 font-body-x text-[11px] uppercase tracking-[.4px] text-[#555]">{g.label}</Text>
            {g.items.map((n, i) => (
              <View key={n.id} className={cn('flex-row gap-2', i && 'mt-[7px]')}>
                {/* the web's rotated-square diamond bullet */}
                <View className="mt-1.5 h-1.5 w-1.5 rotate-45 border-[1.5px] border-[#111] bg-brand" />
                <Text className="flex-1 font-body text-[13px] text-[#2c2c2c]" style={styles.body}>
                  {n.body}
                  {n.sourceUrl ? (
                    <Text
                      className="text-[12px] text-[#888]"
                      onPress={() => Linking.openURL(n.sourceUrl!).catch(() => {})}
                    >
                      {' '}
                      ↗
                    </Text>
                  ) : null}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}
