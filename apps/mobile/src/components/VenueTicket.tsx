import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Image } from '@/theme/styled';
import { cardImg } from '@/api/config';
import type { Venue } from '@/api/types';

// Photo-ticket grid tile for a venue.
export function VenueTicket({ venue }: { venue: Venue }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/venue/[id]', params: { id: venue.id } })}
      className="m-1.5 flex-1"
    >
      <View className="overflow-hidden rounded-[10px] border-2 border-ink bg-cream shadow-punch">
        <Image
          source={{ uri: cardImg(venue.image) }}
          className="h-24 w-full bg-[#e9e9e6]"
          contentFit="cover"
          cachePolicy="disk"
          transition={120}
        />
        <View className="gap-px p-[9px]">
          <Text numberOfLines={1} className="font-body-x text-[12px] uppercase tracking-[.3px] text-ink">
            {venue.name}
          </Text>
          <Text numberOfLines={1} className="font-body text-[11px] text-muted">
            {[venue.city, venue.state].filter(Boolean).join(', ')}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}
