import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Image } from '@/theme/styled';
import { absUrl } from '@/api/config';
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
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2.5 px-4 pb-1">
        {photos.map((p, i) => (
          <Pressable key={p.src} onPress={() => setLightbox({ index: i, credit: credits[i] })}>
            <View className="overflow-hidden rounded-[10px] border-2 border-ink">
              <Image
                source={{ uri: absUrl(p.src) }}
                className="h-[111px] w-[148px] bg-[#e9e9e6]"
                contentFit="cover"
                cachePolicy="disk"
              />
              <View className="absolute bottom-1.5 left-1.5 rounded-[5px] border-2 border-ink bg-brand px-1.5 py-0.5">
                <Text className="font-body-x text-[9px] uppercase tracking-[.4px] text-ink">{p.area}</Text>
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
