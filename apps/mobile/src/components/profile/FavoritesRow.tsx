import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Image } from '@/theme/styled';
import { cardImg } from '@/api/config';
import type { Venue } from '@/api/types';

// ↔ web src/components/profile/FavoritesRow.tsx — the 4 pinned favorite-venue
// posters. Favorite ids resolve to a venue photo (or a dark fallback) via the
// venue index. Empty + mine => a pin prompt (opens the in-app profile
// editor); empty + public => hidden.
export function FavoritesRow({
  favorites,
  venuesById,
  mine,
}: {
  favorites: string[];
  venuesById: Map<string, Venue>;
  mine: boolean;
}) {
  if (!favorites.length && !mine) return null;

  return (
    <View>
      <SectionHeader eyebrow="Pinned" title="Favorite venues" />
      {!favorites.length ? (
        <Pressable
          onPress={() => router.push('/edit-profile')}
          className="mx-4 rounded-lg border-2 border-dashed border-[#bbb] bg-[#fbfbfb] p-4"
        >
          <Text className="font-body-bold text-[13px] text-muted">Pin up to 4 favorite venues — tap to pick them.</Text>
        </Pressable>
      ) : (
        <View className="flex-row flex-wrap gap-3 px-4">
          {favorites.slice(0, 4).map(id => {
            const v = venuesById.get(id);
            return (
              <Pressable
                key={id}
                onPress={() => router.push({ pathname: '/venue/[id]', params: { id } })}
                className="w-[47.5%] overflow-hidden rounded-lg border-2 border-ink-soft bg-[#111]"
              >
                {v?.image ? (
                  <Image
                    source={{ uri: cardImg(v.image, 480) }}
                    className="aspect-[4/3]"
                    contentFit="cover"
                    cachePolicy="disk"
                    transition={120}
                  />
                ) : (
                  <View className="aspect-[4/3] bg-[#2a2a2a]" />
                )}
                <Text numberOfLines={1} className="px-2.5 py-2 font-body-bold text-[12px] text-white">
                  {v?.name ?? 'Venue'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}
