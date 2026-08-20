import { useCallback, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { X } from 'lucide-react-native';
import { absUrl } from '@/api/config';
import { colors, font } from '@/theme/tokens';
import type { FieldPhoto } from '@/lib/fieldPhotos';

// ↔ web src/components/PhotoLightbox.tsx — full-screen photo viewer. Swipe
// paging replaces the web's arrow keys/buttons; the footer keeps the area tag,
// counter and 📸 credit.

export function PhotoLightbox({
  photos,
  index,
  credit,
  onClose,
}: {
  photos: FieldPhoto[];
  index: number;
  credit?: string;
  onClose: () => void;
}) {
  const win = useWindowDimensions();
  const [i, setI] = useState(index);
  const listRef = useRef<FlatList<FieldPhoto>>(null);

  // initialScrollIndex needs getItemLayout or FlatList throws on far indices.
  const getItemLayout = useCallback(
    (_: ArrayLike<FieldPhoto> | null | undefined, idx: number) => ({
      length: win.width,
      offset: win.width * idx,
      index: idx,
    }),
    [win.width]
  );

  const cur = photos[i];

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: 'rgba(12,12,9,0.94)' }}>
        <FlatList
          ref={listRef}
          data={photos}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={index}
          getItemLayout={getItemLayout}
          keyExtractor={p => p.src}
          onMomentumScrollEnd={e => setI(Math.round(e.nativeEvent.contentOffset.x / win.width))}
          renderItem={({ item }) => (
            <Pressable onPress={onClose} style={{ width: win.width, justifyContent: 'center', padding: 14 }}>
              <Image
                source={{ uri: absUrl(item.src) }}
                style={{ width: '100%', height: '80%', borderWidth: 2, borderColor: '#fff', borderRadius: 6 }}
                contentFit="contain"
                cachePolicy="disk"
              />
            </Pressable>
          )}
        />
        <Pressable
          onPress={onClose}
          hitSlop={10}
          accessibilityLabel="Close"
          style={{
            position: 'absolute',
            top: 58,
            right: 18,
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: colors.brand,
            borderWidth: 2,
            borderColor: colors.ink,
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: `2px 2px 0 0 ${colors.ink}`,
          }}
        >
          <X size={18} color={colors.ink} strokeWidth={3} />
        </Pressable>
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 46,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
          }}
        >
          {cur ? (
            <View
              style={{
                backgroundColor: colors.brand,
                borderWidth: 2,
                borderColor: colors.ink,
                borderRadius: 6,
                paddingHorizontal: 8,
                paddingVertical: 3,
              }}
            >
              <Text
                style={{
                  fontFamily: font.sansX,
                  fontSize: 11,
                  textTransform: 'uppercase',
                  letterSpacing: 0.5,
                  color: colors.ink,
                }}
              >
                {cur.area}
              </Text>
            </View>
          ) : null}
          <Text style={{ fontFamily: font.sansBold, fontSize: 13, color: '#fff' }}>
            {i + 1} / {photos.length}
          </Text>
          {credit ? (
            <Text style={{ fontFamily: font.sansSemi, fontSize: 12, color: 'rgba(255,255,255,0.75)' }}>
              📸 @{credit}
            </Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
