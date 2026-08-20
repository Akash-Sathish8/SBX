import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { colors, font } from '@/theme/tokens';
import { punch } from '@/theme/shadows';
import { cardImg } from '@/api/config';
import type { Venue } from '@/api/types';

// Photo-ticket grid tile for a venue.
export function VenueTicket({ venue }: { venue: Venue }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/venue/[id]', params: { id: venue.id } })}
      style={{ flex: 1, margin: 6 }}
    >
      <View
        style={[
          {
            backgroundColor: colors.cream,
            borderWidth: 2,
            borderColor: colors.ink,
            borderRadius: 10,
            overflow: 'hidden',
          },
          punch,
        ]}
      >
        <Image
          source={{ uri: cardImg(venue.image) }}
          style={{ width: '100%', height: 96, backgroundColor: '#e9e9e6' }}
          contentFit="cover"
          cachePolicy="disk"
          transition={120}
        />
        <View style={{ padding: 9, gap: 1 }}>
          <Text
            numberOfLines={1}
            style={{
              fontFamily: font.sansX,
              fontSize: 12,
              textTransform: 'uppercase',
              letterSpacing: 0.3,
              color: colors.ink,
            }}
          >
            {venue.name}
          </Text>
          <Text numberOfLines={1} style={{ fontFamily: font.sans, fontSize: 11, color: colors.muted }}>
            {[venue.city, venue.state].filter(Boolean).join(', ')}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}
