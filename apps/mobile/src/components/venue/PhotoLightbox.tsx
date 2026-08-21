import { useCallback, useRef, useState } from 'react';
import { FlatList, Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { X } from 'lucide-react-native';
import { Image } from '@/theme/styled';
import { absUrl } from '@/api/config';
import { colors } from '@/theme/tokens';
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
      <View className="flex-1 bg-[rgba(12,12,9,0.94)]">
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
            // One page is exactly one measured viewport wide.
            <Pressable onPress={onClose} className="justify-center p-3.5" style={{ width: win.width }}>
              <Image
                source={{ uri: absUrl(item.src) }}
                className="h-4/5 w-full rounded-[6px] border-2 border-white"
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
          className="absolute right-[18px] top-[58px] h-[34px] w-[34px] items-center justify-center rounded-full border-2 border-ink bg-brand shadow-[2px_2px_0_0_#141410]"
        >
          <X size={18} color={colors.ink} strokeWidth={3} />
        </Pressable>
        <View
          pointerEvents="none"
          className="absolute bottom-[46px] left-0 right-0 flex-row items-center justify-center gap-3"
        >
          {cur ? (
            <View className="rounded-[6px] border-2 border-ink bg-brand px-2 py-[3px]">
              <Text className="font-body-x text-[11px] uppercase tracking-[.5px] text-ink">{cur.area}</Text>
            </View>
          ) : null}
          <Text className="font-body-bold text-[13px] text-white">
            {i + 1} / {photos.length}
          </Text>
          {credit ? (
            <Text className="font-body-semi text-[12px] text-[rgba(255,255,255,0.75)]">📸 @{credit}</Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}
