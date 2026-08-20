import { Alert, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SectionHeader } from '@/components/ui/SectionHeader';
import type { ProfilePlan, Venue } from '@/api/types';
import { colors, font } from '@/theme/tokens';
import { timeAgo } from '@/lib/format';

// ↔ web src/components/profile/MyGuides.tsx — saved venue guides, PRIVATE:
// rendered only on the signed-in fan's own profile. The guide BUILDER is a v1
// deferral in the app (mobile/CLAUDE.md), so Open lands on the venue page
// rather than a native builder. Delete confirms first — a guide can't be
// re-created from thin air.
export function MyGuides({
  plans,
  venuesById,
  onDelete,
}: {
  plans: ProfilePlan[];
  venuesById: Map<string, Venue>;
  onDelete: (id: string) => void;
}) {
  return (
    <View>
      <SectionHeader eyebrow="Saved from venue pages" title={`Guides · ${plans.length}`} />
      {plans.length === 0 ? (
        <Text style={{ paddingHorizontal: 16, fontFamily: font.sans, fontSize: 13, color: colors.muted }}>
          You haven't saved any guides yet. Build one from any venue page on the web.
        </Text>
      ) : (
        <View style={{ paddingHorizontal: 16, gap: 9 }}>
          {plans.map(p => {
            const v = venuesById.get(p.venueId);
            return (
              <View
                key={p.id}
                style={{
                  backgroundColor: colors.cream,
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderRadius: 9,
                  paddingHorizontal: 13,
                  paddingVertical: 11,
                  gap: 6,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <Text style={{ fontFamily: font.sansBold, fontSize: 14, color: colors.ink }}>{p.name}</Text>
                  {v ? (
                    <Text style={{ fontFamily: font.sansBold, fontSize: 13, color: colors.gold }}>{v.name}</Text>
                  ) : null}
                </View>
                <Text
                  style={{ fontFamily: font.sansSemi, fontSize: 11, textTransform: 'uppercase', color: colors.muted }}
                >
                  {p.items.length} {p.items.length === 1 ? 'item' : 'items'} · Updated {timeAgo(p.updatedAt)}
                </Text>
                <View style={{ flexDirection: 'row', gap: 18, marginTop: 2 }}>
                  <Pressable onPress={() => router.push({ pathname: '/venue/[id]', params: { id: p.venueId } })}>
                    <Text style={{ fontFamily: font.sansBold, fontSize: 12, color: colors.gold }}>Open venue →</Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      Alert.alert(`Delete "${p.name}"?`, 'This removes the guide from your profile for good.', [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Delete guide', style: 'destructive', onPress: () => onDelete(p.id) },
                      ])
                    }
                  >
                    <Text style={{ fontFamily: font.sansBold, fontSize: 12, color: colors.danger }}>Delete</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
