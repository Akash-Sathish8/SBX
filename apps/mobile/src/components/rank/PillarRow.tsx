import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { cn } from '@/lib/cn';
import { Slider } from '@/components/ui/Slider';

// One pillar: a slider plus a tap-to-edit number badge, ported from the web
// RatePanel's PillarRow. They share one value, so typing an exact score moves
// the slider and dragging updates the number. The badge keeps a raw text draft
// while focused so partial input ("7." or an empty field) isn't clobbered; the
// value is clamped to 1–10 (one decimal) on commit. `fanAvg`/`sbx` render as
// reference chips beside your score — what fans here averaged and what
// Snapback's experts gave it — so you rate with context. The "?" toggles the
// rubric copy inline (no popover primitive on mobile).

// NativeWind's `leading-*` is a unitless multiple of the font size, so this
// fixed pixel leading has no class equivalent.
const styles = StyleSheet.create({ desc: { lineHeight: 18 } });

const CHIP_LABEL = 'font-body-x text-[9px] uppercase tracking-[.6px]';

const clamp = (n: number) => Math.min(10, Math.max(1, Math.round(n * 10) / 10));

function BenchChip({ label, value, dark }: { label: string; value: number; dark?: boolean }) {
  return (
    <View className="items-center gap-[3px]">
      <Text className={cn(CHIP_LABEL, dark ? 'text-[#111]' : 'text-muted')}>{label}</Text>
      <View
        className={cn(
          'min-w-[52px] rounded-[6px] border-2 px-2 py-1',
          dark ? 'border-[#111] bg-ink-soft' : 'border-[#d7d7d7] bg-white'
        )}
      >
        {/* No lineHeight pin: Anton's glyphs overshoot the em box and iOS
            clips them when the line box is forced to fontSize. */}
        <Text
          allowFontScaling={false}
          className={cn('text-center font-display text-[17px]', dark ? 'text-brand' : 'text-[#333]')}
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
    <View className="gap-[9px]">
      <View className="flex-row flex-wrap items-end justify-between gap-2.5">
        <View className="flex-row items-center gap-[7px]">
          <Text className="font-body-bold text-[15px] text-ink-soft">{label}</Text>
          <Pressable
            onPress={() => setShowDesc(v => !v)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`What "${label}" means`}
            className={cn(
              'h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-[#111]',
              showDesc ? 'bg-brand' : 'bg-white'
            )}
          >
            <Text className={cn('font-body-x text-[11.5px]', showDesc ? 'text-[#111]' : 'text-[#444]')}>?</Text>
          </Pressable>
        </View>
        <View className="flex-row items-end gap-3">
          {fanAvg != null ? <BenchChip label="Fan avg" value={fanAvg} /> : null}
          {sbx != null ? <BenchChip label="Snapback" value={sbx} dark /> : null}
          <View className="items-center gap-[3px]">
            <Text className={cn(CHIP_LABEL, 'text-[#111]')}>You</Text>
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
              className={cn(
                'w-16 rounded-[6px] border-2 border-[#111] px-2 py-[7px] text-center font-display text-[20px] text-[#111]',
                focused ? 'bg-white shadow-[3px_3px_0_0_#111]' : 'bg-brand shadow-none'
              )}
            />
          </View>
        </View>
      </View>
      {showDesc ? (
        <View className="rounded-[7px] bg-ink-soft px-3 py-[9px] shadow-[3px_3px_0_0_rgba(0,0,0,.85)]">
          <Text className="font-body-semi text-[12.5px] text-[#f2f2f2]" style={styles.desc}>
            {desc}
          </Text>
        </View>
      ) : null}
      <Slider value={value} onChange={onChange} />
    </View>
  );
}
