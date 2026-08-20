import { Linking, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useExpertNotes } from '@/api/queries';
import { absUrl } from '@/api/config';
import { colors, font } from '@/theme/tokens';

// ↔ web src/components/ExpertNotes.tsx — Snapback's editorial notes for a
// venue/game, grouped by section with the brand left-accent cards and diamond
// bullets. Read-only and honest: renders nothing until real notes exist.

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
    <View style={{ paddingHorizontal: 16, marginBottom: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 10 }}>
        <Image
          source={{ uri: absUrl('/img/logo.png') }}
          style={{ width: 18, height: 18, borderRadius: 4 }}
          cachePolicy="disk"
        />
        <Text
          style={{
            fontFamily: font.display,
            fontSize: 13,
            letterSpacing: 0.6,
            textTransform: 'uppercase',
            color: '#111',
          }}
        >
          Snapback expert notes
        </Text>
      </View>
      <View style={{ gap: 10 }}>
        {groups.map(g => (
          <View
            key={g.key}
            style={{
              backgroundColor: '#fff',
              borderWidth: 2,
              borderColor: colors.inkSoft,
              borderLeftWidth: 6,
              borderLeftColor: colors.brand,
              borderRadius: 4,
              paddingHorizontal: 12,
              paddingVertical: 10,
            }}
          >
            <Text
              style={{
                fontFamily: font.sansX,
                fontSize: 11,
                letterSpacing: 0.4,
                textTransform: 'uppercase',
                color: '#555',
                marginBottom: 4,
              }}
            >
              {g.label}
            </Text>
            {g.items.map((n, i) => (
              <View key={n.id} style={{ flexDirection: 'row', gap: 8, marginTop: i ? 7 : 0 }}>
                {/* the web's rotated-square diamond bullet */}
                <View
                  style={{
                    width: 6,
                    height: 6,
                    marginTop: 6,
                    backgroundColor: colors.brand,
                    borderWidth: 1.5,
                    borderColor: '#111',
                    transform: [{ rotate: '45deg' }],
                  }}
                />
                <Text style={{ flex: 1, fontFamily: font.sans, fontSize: 13, lineHeight: 19.5, color: '#2c2c2c' }}>
                  {n.body}
                  {n.sourceUrl ? (
                    <Text
                      style={{ fontSize: 12, color: '#888' }}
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
