import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { colors, font } from '@/theme/tokens';
import { Slider } from '@/components/ui/Slider';

// One pillar: a slider plus a tap-to-edit number badge, ported from the web
// RatePanel's PillarRow. They share one value, so typing an exact score moves
// the slider and dragging updates the number. The badge keeps a raw text draft
// while focused so partial input ("7." or an empty field) isn't clobbered; the
// value is clamped to 1–10 (one decimal) on commit. `fanAvg`/`sbx` render as
// reference chips beside your score — what fans here averaged and what
// Snapback's experts gave it — so you rate with context. The "?" toggles the
// rubric copy inline (no popover primitive on mobile).

const clamp = (n: number) => Math.min(10, Math.max(1, Math.round(n * 10) / 10));

function BenchChip({ label, value, dark }: { label: string; value: number; dark?: boolean }) {
  return (
    <View style={{ alignItems: 'center', gap: 3 }}>
      <Text
        style={{
          fontFamily: font.sansX,
          fontSize: 9,
          letterSpacing: 0.6,
          textTransform: 'uppercase',
          color: dark ? '#111' : colors.muted,
        }}
      >
        {label}
      </Text>
      <View
        style={{
          minWidth: 52,
          borderRadius: 6,
          borderWidth: 2,
          borderColor: dark ? '#111' : '#d7d7d7',
          backgroundColor: dark ? colors.inkSoft : '#fff',
          paddingHorizontal: 8,
          paddingVertical: 4,
        }}
      >
        {/* No lineHeight pin: Anton's glyphs overshoot the em box and iOS
            clips them when the line box is forced to fontSize. */}
        <Text
          allowFontScaling={false}
          style={{ fontFamily: font.display, fontSize: 17, textAlign: 'center', color: dark ? colors.brand : '#333' }}
        >
          {value.toFixed(1)}
        </Text>
      </View>
    </View>
  );
}

export function PillarRow({
  label,
  desc,
  value,
  fanAvg,
  sbx,
  onChange,
}: {
  label: string;
  desc: string;
  value: number;
  fanAvg?: number;
  sbx?: number;
  onChange: (n: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const [showDesc, setShowDesc] = useState(false);

  const onText = (raw: string) => {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    setDraft(cleaned);
    const n = parseFloat(cleaned);
    if (!isNaN(n) && n >= 1 && n <= 10) onChange(clamp(n)); // slider tracks valid input live
  };
  const commit = () => {
    if (draft !== null) {
      const n = parseFloat(draft);
      if (!isNaN(n)) onChange(clamp(n));
    }
    setDraft(null);
  };

  return (
    <View style={{ gap: 9 }}>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <Text style={{ fontFamily: font.sansBold, fontSize: 15, color: colors.inkSoft }}>{label}</Text>
          <Pressable
            onPress={() => setShowDesc(v => !v)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`What "${label}" means`}
            style={{
              width: 22,
              height: 22,
              borderRadius: 11,
              borderWidth: 2,
              borderColor: '#111',
              backgroundColor: showDesc ? colors.brand : '#fff',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontFamily: font.sansX, fontSize: 11.5, color: showDesc ? '#111' : '#444' }}>?</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
          {fanAvg != null ? <BenchChip label="Fan avg" value={fanAvg} /> : null}
          {sbx != null ? <BenchChip label="Snapback" value={sbx} dark /> : null}
          <View style={{ alignItems: 'center', gap: 3 }}>
            <Text
              style={{
                fontFamily: font.sansX,
                fontSize: 9,
                letterSpacing: 0.6,
                textTransform: 'uppercase',
                color: '#111',
              }}
            >
              You
            </Text>
            <TextInput
              value={draft ?? value.toFixed(1)}
              onChangeText={onText}
              onFocus={() => setFocused(true)}
              onBlur={() => {
                setFocused(false);
                commit();
              }}
              onSubmitEditing={commit}
              keyboardType="decimal-pad"
              returnKeyType="done"
              selectTextOnFocus
              accessibilityLabel={`${label} score, 1 to 10`}
              style={{
                width: 64,
                borderRadius: 6,
                borderWidth: 2,
                borderColor: '#111',
                backgroundColor: focused ? '#fff' : colors.brand,
                boxShadow: focused ? '3px 3px 0 0 #111' : '0 0 0 0 rgba(0,0,0,0)',
                paddingHorizontal: 8,
                paddingVertical: 7,
                fontFamily: font.display,
                fontSize: 20,
                textAlign: 'center',
                color: '#111',
              }}
            />
          </View>
        </View>
      </View>
      {showDesc ? (
        <View
          style={{
            borderRadius: 7,
            backgroundColor: colors.inkSoft,
            paddingHorizontal: 12,
            paddingVertical: 9,
            boxShadow: '3px 3px 0 0 rgba(0,0,0,.85)',
          }}
        >
          <Text style={{ fontFamily: font.sansSemi, fontSize: 12.5, lineHeight: 18, color: '#f2f2f2' }}>{desc}</Text>
        </View>
      ) : null}
      <Slider value={value} onChange={onChange} />
    </View>
  );
}
