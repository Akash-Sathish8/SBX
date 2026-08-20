import { Alert, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SectionHeader } from '@/components/ui/SectionHeader';
import type { ProfilePlan, Venue } from '@/api/types';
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
        <Text className="px-4 font-body text-[13px] text-muted">
          You haven't saved any guides yet. Build one from any venue page on the web.
        </Text>
      ) : (
        <View className="gap-[9px] px-4">
          {plans.map(p => {
            const v = venuesById.get(p.venueId);
            return (
              <View key={p.id} className="gap-1.5 rounded-[9px] border border-line bg-cream px-[13px] py-[11px]">
                <View className="flex-row flex-wrap items-center gap-2">
                  <Text className="font-body-bold text-[14px] text-ink">{p.name}</Text>
                  {v ? <Text className="font-body-bold text-[13px] text-gold">{v.name}</Text> : null}
                </View>
                <Text className="font-body-semi text-[11px] uppercase text-muted">
                  {p.items.length} {p.items.length === 1 ? 'item' : 'items'} · Updated {timeAgo(p.updatedAt)}
                </Text>
                <View className="mt-0.5 flex-row gap-[18px]">
                  <Pressable onPress={() => router.push({ pathname: '/venue/[id]', params: { id: p.venueId } })}>
                    <Text className="font-body-bold text-[12px] text-gold">Open venue →</Text>
                  </Pressable>
                  <Pressable
                    onPress={() =>
                      Alert.alert(`Delete "${p.name}"?`, 'This removes the guide from your profile for good.', [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Delete guide', style: 'destructive', onPress: () => onDelete(p.id) },
                      ])
                    }
                  >
                    <Text className="font-body-bold text-[12px] text-danger">Delete</Text>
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
