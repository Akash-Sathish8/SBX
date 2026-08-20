import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Button } from '@/components/ui/Button';
import { postTip } from '@/api/queries';
import { ApiError } from '@/api/client';
import { queryClient } from '@/lib/queryClient';
import { useSession } from '@/auth/useSession';
import { colors, font } from '@/theme/tokens';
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

const inputStyle = {
  backgroundColor: colors.cream,
  borderWidth: 2,
  borderColor: colors.line,
  borderRadius: 10,
  padding: 11,
  fontFamily: font.sans,
  fontSize: 14,
  color: colors.ink,
} as const;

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
      <View style={{ paddingHorizontal: 16, paddingBottom: 14 }}>
        <Button
          title={signedIn ? '+ Add a tip' : '+ Sign in to add a tip'}
          variant="dark"
          size="md"
          style={{ borderRadius: 999, alignSelf: 'flex-start', paddingHorizontal: 24, paddingVertical: 12 }}
          textStyle={{ fontSize: 13, letterSpacing: 0.5, color: '#fff' }}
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
    <View
      style={{
        marginHorizontal: 16,
        marginBottom: 12,
        backgroundColor: colors.cream,
        borderWidth: 2,
        borderColor: colors.ink,
        borderRadius: 10,
        padding: 12,
        gap: 10,
      }}
    >
      <Text
        style={{
          fontFamily: font.sansX,
          fontSize: 12,
          textTransform: 'uppercase',
          letterSpacing: 0.5,
          color: colors.ink,
        }}
      >
        Add a tip
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {SECTIONS.map(s => (
          <Pressable
            key={s.key}
            onPress={() => setSection(s)}
            style={{
              borderWidth: 2,
              borderColor: section.key === s.key ? colors.ink : colors.line,
              backgroundColor: section.key === s.key ? colors.brand : '#fff',
              borderRadius: 999,
              paddingHorizontal: 10,
              paddingVertical: 4,
            }}
          >
            <Text
              style={{
                fontFamily: font.sansBold,
                fontSize: 11,
                textTransform: 'uppercase',
                color: section.key === s.key ? colors.ink : colors.muted,
              }}
            >
              {s.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={{ gap: 4 }}>
        <TextInput
          placeholder={section.titlePh}
          placeholderTextColor={colors.mutedDark}
          value={title}
          onChangeText={setTitle}
          maxLength={60}
          style={inputStyle}
        />
        <Text style={{ alignSelf: 'flex-end', fontFamily: font.sans, fontSize: 10.5, color: colors.mutedDark }}>
          {title.length}/60
        </Text>
      </View>
      <View style={{ gap: 4 }}>
        <TextInput
          placeholder={section.hint}
          placeholderTextColor={colors.mutedDark}
          value={body}
          onChangeText={setBody}
          maxLength={500}
          multiline
          style={[inputStyle, { minHeight: 84, textAlignVertical: 'top' }]}
        />
        <Text style={{ alignSelf: 'flex-end', fontFamily: font.sans, fontSize: 10.5, color: colors.mutedDark }}>
          {body.length}/500
        </Text>
      </View>
      {err ? <Text style={{ fontFamily: font.sansSemi, fontSize: 12.5, color: colors.danger }}>{err}</Text> : null}
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Button
          title="Post tip"
          variant="brand"
          size="sm"
          loading={posting}
          disabled={!title.trim() || !body.trim()}
          onPress={submit}
          style={{ flex: 1 }}
        />
        <Button title="Cancel" variant="ghost" size="sm" onPress={() => setOpen(false)} />
      </View>
    </View>
  );
}
