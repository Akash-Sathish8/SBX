import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { absUrl } from '@/api/config';
import { colors, font } from '@/theme/tokens';
import { FIELD_PHOTOS } from '@/lib/fieldPhotos';
import { PhotoLightbox } from './PhotoLightbox';

// Curated field-report photos for a venue as a horizontal thumb strip (the
// web surfaces these inside the Reviews card; the app gives them their own
// section). Tap → full-screen lightbox at that photo. Self-hides for the many
// venues with no curated set.

export function FieldPhotoStrip({ venueId }: { venueId: string }) {
  const [lightbox, setLightbox] = useState<{ index: number; credit: string } | null>(null);

  // Flatten authors preserving the file's curated category order per author.
  const { photos, credits } = useMemo(() => {
    const byAuthor = FIELD_PHOTOS[venueId] ?? {};
    const authors = Object.keys(byAuthor);
    return {
      photos: authors.flatMap(a => byAuthor[a]),
      credits: authors.flatMap(a => byAuthor[a].map(() => a)),
    };
  }, [venueId]);

  if (!photos.length) return null;

  return (
    <View>
      <SectionHeader eyebrow="Field report" title="Fan photos" />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 16, gap: 10, paddingBottom: 4 }}
      >
        {photos.map((p, i) => (
          <Pressable key={p.src} onPress={() => setLightbox({ index: i, credit: credits[i] })}>
            <View style={{ borderWidth: 2, borderColor: colors.ink, borderRadius: 10, overflow: 'hidden' }}>
              <Image
                source={{ uri: absUrl(p.src) }}
                style={{ width: 148, height: 111, backgroundColor: '#e9e9e6' }}
                contentFit="cover"
                cachePolicy="disk"
              />
              <View
                style={{
                  position: 'absolute',
                  left: 6,
                  bottom: 6,
                  backgroundColor: colors.brand,
                  borderWidth: 2,
                  borderColor: colors.ink,
                  borderRadius: 5,
                  paddingHorizontal: 6,
                  paddingVertical: 2,
                }}
              >
                <Text
                  style={{
                    fontFamily: font.sansX,
                    fontSize: 9,
                    textTransform: 'uppercase',
                    letterSpacing: 0.4,
                    color: colors.ink,
                  }}
                >
                  {p.area}
                </Text>
              </View>
            </View>
          </Pressable>
        ))}
      </ScrollView>

      {lightbox ? (
        <PhotoLightbox
          photos={photos}
          index={lightbox.index}
          credit={lightbox.credit}
          onClose={() => setLightbox(null)}
        />
      ) : null}
    </View>
  );
}
