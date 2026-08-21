import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Button } from '@/components/ui/Button';
import { postTip } from '@/api/queries';
import { ApiError } from '@/api/client';
import { queryClient } from '@/lib/queryClient';
import { useSession } from '@/auth/useSession';
import { cn } from '@/lib/cn';
import { colors } from '@/theme/tokens';
import type { PublicTip } from '@/api/types';

// ↔ web src/components/WhatToKnow.tsx AddTipButton/composer — fans add a tip
// to one of the What-to-know sections. Server contract (POST /api/tips):
// title 1–60, body 1–500, auth required; the response is the FULL refreshed
// tip list, adopted into the ['tips', scope, targetId] cache (no refetch
// flash, and the new tip arrives with mine: true). The web's sport-flavored
// placeholder overrides (TITLE_PH/HINT_PH) are not ported — base copy only.

const VENUE_SECTIONS = [
  {
    key: 'getting-there',
    label: 'Getting there',
    hint: 'Transit, parking, rideshare. What actually works on gameday.',
    titlePh: 'e.g. "7 train drops you at the gate"',
  },
  {
    key: 'tips',
    label: 'Insider tips',
    hint: 'The stuff only regulars know.',
    titlePh: 'e.g. "Side gate skips the lines"',
  },
  {
    key: 'best-seats',
    label: 'Best seats',
    hint: 'Where the view, the shade, or the atmosphere is best.',
    titlePh: 'e.g. "Section 109 for the best view"',
  },
  {
    key: 'food',
    label: 'Best food',
    hint: 'The must-get item, and exactly where to find it.',
    titlePh: 'e.g. "The $5 dog + beer combo"',
  },
  {
    key: 'before',
    label: 'Before the game',
    hint: 'Bars, tailgates and pregame spots nearby.',
    titlePh: 'e.g. "Pregame pint at the brewery next door"',
  },
  {
    key: 'atmosphere',
    label: 'Atmosphere',
    hint: 'What the crowd and the gameday feel are really like.',
    titlePh: 'e.g. "The 100s get loud late"',
  },
];

const EVENT_SECTIONS = [
  {
    key: 'getting-there',
    label: 'Getting there',
    hint: 'How to arrive, and when to show up.',
    titlePh: 'e.g. "Get in 45 min early for warmups"',
  },
  {
    key: 'tips',
    label: 'Insider tips',
    hint: "What you'd tell a friend going to this game.",
    titlePh: 'e.g. "Stay for the postgame show"',
  },
  {
    key: 'best-seats',
    label: 'Best seats for this one',
    hint: 'Sun, shade, sightlines and where the energy is.',
    titlePh: 'e.g. "Shade side for a day game"',
  },
  {
    key: 'before',
    label: 'Before the game',
    hint: 'Where to be beforehand.',
    titlePh: 'e.g. "Tailgate lot opens early"',
  },
];

const INPUT = 'rounded-[10px] border-2 border-line bg-cream p-[11px] font-body text-[14px] text-ink';
const COUNTER = 'self-end font-body text-[10.5px] text-muted-dark';

// textAlignVertical is a React Native-only style with no Tailwind utility.
const styles = StyleSheet.create({ multiline: { textAlignVertical: 'top' } });

export function AddTipComposer({
  scope = 'venue',
  targetId,
  onPosted,
}: {
  scope?: 'venue' | 'event';
  targetId: string;
  onPosted?: (section: string) => void;
}) {
  const SECTIONS = scope === 'event' ? EVENT_SECTIONS : VENUE_SECTIONS;
  const { signedIn } = useSession();
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState(SECTIONS[0]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [posting, setPosting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!open) {
    // The web's dark rounded-full "+ Add a tip" pill.
    return (
      <View className="px-4 pb-3.5">
        <Button
          title={signedIn ? '+ Add a tip' : '+ Sign in to add a tip'}
          variant="dark"
          size="md"
          className="self-start rounded-full px-6 py-3"
          textClassName="text-[13px] tracking-[.5px] text-white"
          onPress={() => {
            if (!signedIn) {
              router.push('/sign-in');
              return;
            }
            setOpen(true);
          }}
        />
      </View>
    );
  }

  async function submit() {
    if (!title.trim() || !body.trim()) return;
    setPosting(true);
    setErr(null);
    try {
      const list = await postTip({
        scope,
        targetId,
        section: section.key,
        title: title.trim(),
        body: body.trim(),
      });
      queryClient.setQueryData<PublicTip[]>(['tips', scope, targetId], list);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setTitle('');
      setBody('');
      setOpen(false);
      onPosted?.(section.key);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        router.push('/sign-in');
      } else {
        setErr(e instanceof ApiError ? e.message : "Couldn't post that right now — try again.");
      }
    }
    setPosting(false);
  }

  return (
    <View className="mx-4 mb-3 gap-2.5 rounded-[10px] border-2 border-ink bg-cream p-3">
      <Text className="font-body-x text-[12px] uppercase tracking-[.5px] text-ink">Add a tip</Text>
      <View className="flex-row flex-wrap gap-1.5">
        {SECTIONS.map(s => (
          <Pressable
            key={s.key}
            onPress={() => setSection(s)}
            className={cn(
              'rounded-full border-2 px-2.5 py-1',
              section.key === s.key ? 'border-ink bg-brand' : 'border-line bg-white'
            )}
          >
            <Text
              className={cn('font-body-bold text-[11px] uppercase', section.key === s.key ? 'text-ink' : 'text-muted')}
            >
              {s.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View className="gap-1">
        <TextInput
          placeholder={section.titlePh}
          placeholderTextColor={colors.mutedDark}
          value={title}
          onChangeText={setTitle}
          maxLength={60}
          className={INPUT}
        />
        <Text className={COUNTER}>{title.length}/60</Text>
      </View>
      <View className="gap-1">
        <TextInput
          placeholder={section.hint}
          placeholderTextColor={colors.mutedDark}
          value={body}
          onChangeText={setBody}
          maxLength={500}
          multiline
          className={cn(INPUT, 'min-h-[84px]')}
          style={styles.multiline}
        />
        <Text className={COUNTER}>{body.length}/500</Text>
      </View>
      {err ? <Text className="font-body-semi text-[12.5px] text-danger">{err}</Text> : null}
      <View className="flex-row gap-2">
        <Button
          title="Post tip"
          variant="brand"
          size="sm"
          loading={posting}
          disabled={!title.trim() || !body.trim()}
          onPress={submit}
          className="flex-1"
        />
        <Button title="Cancel" variant="ghost" size="sm" onPress={() => setOpen(false)} />
      </View>
    </View>
  );
}
