import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Modal, PixelRatio, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import * as Haptics from 'expo-haptics';
import { Share2, X } from 'lucide-react-native';
import { Button } from '@/components/ui/Button';
import { colors, font } from '@/theme/tokens';
import { CARD_W, CARD_H } from './scaffold';

// Native counterpart of the web's ShareCardModal, simpler by construction: the
// web rasterises an offscreen DOM card up front and buttons act on the cached
// blob (Safari's transient-activation rules); natively the live card IS the
// preview — what you see is exactly what captureRef snapshots — and the iOS
// share sheet already covers Copy / Save Image / AirDrop, so one button does
// the job of the web's three.
//
// `children` is a full-size card (360x640 pt from scaffold.tsx). It renders at
// layout size and is transform-scaled to fit the screen; captureRef ignores
// ancestor transforms and re-renders at native resolution, so the export is a
// crisp 1080x1920 regardless of the preview scale.
export function ShareCardSheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const shot = useRef<View>(null);
  const [busy, setBusy] = useState(false);
  const win = useWindowDimensions();
  const scale = Math.min((win.width - 56) / CARD_W, (win.height - 220) / CARD_H);

  async function share() {
    if (busy) return;
    setBusy(true);
    try {
      // width/height are POINTS and get multiplied by the screen scale, so
      // divide it back out — the export is exactly 1080x1920 px on any device.
      const pr = PixelRatio.get();
      const uri = await captureRef(shot, { format: 'png', quality: 1, width: 1080 / pr, height: 1920 / pr });
      await Sharing.shareAsync(uri.startsWith('file://') ? uri : 'file://' + uri, {
        mimeType: 'image/png',
        UTI: 'public.png',
      });
    } catch {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(12,12,9,0.92)',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
        }}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={{ width: CARD_W * scale, height: CARD_H * scale }}>
          {/* full-size card, scale()d into the preview box (scale is about the
              center, hence the centering offsets) */}
          <View
            ref={shot}
            collapsable={false}
            style={{
              position: 'absolute',
              width: CARD_W,
              height: CARD_H,
              left: (CARD_W * scale - CARD_W) / 2,
              top: (CARD_H * scale - CARD_H) / 2,
              transform: [{ scale }],
            }}
          >
            {children}
          </View>
          <Pressable
            onPress={onClose}
            hitSlop={8}
            accessibilityLabel="Close"
            style={{
              position: 'absolute',
              top: -12,
              right: -12,
              width: 30,
              height: 30,
              borderRadius: 15,
              backgroundColor: colors.brand,
              borderWidth: 2,
              borderColor: colors.ink,
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: `2px 2px 0 0 ${colors.ink}`,
            }}
          >
            <X size={16} color={colors.ink} strokeWidth={3} />
          </Pressable>
        </View>
        <Button
          title="Share…"
          variant="punch"
          loading={busy}
          icon={<Share2 size={15} color={colors.ink} />}
          onPress={share}
          style={{ marginTop: 22, alignSelf: 'stretch' }}
        />
        <Text
          style={{
            marginTop: 10,
            fontFamily: font.sans,
            fontSize: 12,
            color: 'rgba(255,255,255,0.55)',
            textAlign: 'center',
          }}
        >
          Save, AirDrop or post it from the share sheet
        </Text>
      </View>
    </Modal>
  );
}
