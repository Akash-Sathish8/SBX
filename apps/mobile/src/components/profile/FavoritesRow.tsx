import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { cardImg } from '@/api/config';
import type { Venue } from '@/api/types';
import { colors, font } from '@/theme/tokens';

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
          style={{
            marginHorizontal: 16,
            borderWidth: 2,
            borderStyle: 'dashed',
            borderColor: '#bbb',
            borderRadius: 8,
            backgroundColor: '#fbfbfb',
            padding: 16,
          }}
        >
          <Text style={{ fontFamily: font.sansBold, fontSize: 13, color: colors.muted }}>
            Pin up to 4 favorite venues — tap to pick them.
          </Text>
        </Pressable>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: 16 }}>
          {favorites.slice(0, 4).map(id => {
            const v = venuesById.get(id);
            return (
              <Pressable
                key={id}
                onPress={() => router.push({ pathname: '/venue/[id]', params: { id } })}
                style={{
                  width: '47.5%',
                  borderRadius: 8,
                  borderWidth: 2,
                  borderColor: colors.inkSoft,
                  backgroundColor: '#111',
                  overflow: 'hidden',
                }}
              >
                {v?.image ? (
                  <Image
                    source={{ uri: cardImg(v.image, 480) }}
                    style={{ aspectRatio: 4 / 3 }}
                    contentFit="cover"
                    cachePolicy="disk"
                    transition={120}
                  />
                ) : (
                  <View style={{ aspectRatio: 4 / 3, backgroundColor: '#2a2a2a' }} />
                )}
                <Text
                  numberOfLines={1}
                  style={{
                    fontFamily: font.sansBold,
                    fontSize: 12,
                    color: '#fff',
                    paddingHorizontal: 10,
                    paddingVertical: 8,
                  }}
                >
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
