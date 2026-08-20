import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronDown } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import Animated, { FadeIn } from 'react-native-reanimated';
import { AddTipComposer } from './AddTipComposer';
import { PhotoLightbox } from './PhotoLightbox';
import { Display } from '@/components/ui/Type';
import { deleteTip, useInvalidate, useSectionSynopses, useTips, voteTip } from '@/api/queries';
import { absUrl } from '@/api/config';
import { queryClient } from '@/lib/queryClient';
import { useSession } from '@/auth/useSession';
import { photosForAuthor, type FieldPhoto } from '@/lib/fieldPhotos';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/cn';
import { Image } from '@/theme/styled';
import { colors } from '@/theme/tokens';
import type { PublicTip, SectionSynopsis } from '@/api/types';

// NativeWind's `leading-*` is a unitless multiple of the font size, so these
// fixed pixel leadings have no class equivalent and stay in a StyleSheet.
const styles = StyleSheet.create({
  synopsisBody: { lineHeight: 20 },
  legBody: { lineHeight: 19 },
  verifiedTick: { lineHeight: 11 },
  deleteX: { lineHeight: 20 },
  tipTitle: { lineHeight: 19.5 },
  tipBody: { lineHeight: 21.5 },
});

// ↔ web src/components/WhatToKnow.tsx — the crowdsourced "what do I need to
// know?" layer as collapsible section cards: Anton headers with tip/fan counts
// and avatar stacks, fan-consensus synopsis blocks, pinned/verified tips with
// bound field-report photos, net-vote pills and "+N more" truncation. Single
// column (phone) instead of the web's 2-up masonry, so the meta line (counts +
// avatars) sits UNDER the Anton title — side-by-side clips once real data
// arrives ("15 tips · 12 fans" + 5 avatars).
// The composer form lives in AddTipComposer; voting keeps the mobile sign-in
// gate (no anon device cookie).

type Section = { key: string; label: string };

const VENUE_SECTIONS: Section[] = [
  { key: 'getting-there', label: 'Getting there' },
  { key: 'tips', label: 'Insider tips' },
  { key: 'best-seats', label: 'Best seats' },
  { key: 'food', label: 'Best food' },
  { key: 'before', label: 'Before the game' },
  { key: 'atmosphere', label: 'Atmosphere' },
];

const EVENT_SECTIONS: Section[] = [
  { key: 'getting-there', label: 'Getting there' },
  { key: 'tips', label: 'Insider tips' },
  { key: 'best-seats', label: 'Best seats for this one' },
  { key: 'before', label: 'Before the game' },
];

// "Pinned" has no DB column — the top verified/official voice's tip per
// section (by net votes) sorts first and wears the badge.
const isPinned = (t: PublicTip) => !!(t.verified || t.official);
const net = (t: PublicTip) => t.up - t.down;

// A distinct contributor, for the header/footer avatar stacks.
interface AuthorChip {
  author: string;
  avatar?: string | null;
  verified: boolean;
}

// Distinct contributors in display order, verified voices first.
function uniqueAuthors(list: PublicTip[]): AuthorChip[] {
  const seen = new Map<string, AuthorChip>();
  for (const t of list) {
    const key = (t.verified ? 'v:' : 'u:') + t.author;
    if (!seen.has(key)) seen.set(key, { author: t.author, avatar: t.avatar ?? null, verified: !!t.verified });
  }
  return [...seen.values()].sort((a, b) => (b.verified ? 1 : 0) - (a.verified ? 1 : 0));
}

// When binding a photo to a tip, prefer one whose field-report category fits
// the section before falling back to any of that author's photos.
const SECTION_PHOTO_CATEGORY: Record<string, string> = {
  'best-seats': 'Views',
  food: 'Food',
  'getting-there': 'Stadium',
  before: 'Lounges',
  atmosphere: 'Stadium',
  tips: 'Stadium',
};

// Non-verified fans get a stable initials bubble in one of the web's hues —
// derived from the name, purely decorative and deterministic.
const AV_COLORS = [
  '#c0392b',
  '#2b6cb0',
  '#6b46c1',
  '#b7791f',
  '#2f855a',
  '#c53030',
  '#285e61',
  '#97266d',
  '#4a5568',
  '#9c4221',
  '#1a365d',
  '#702459',
  '#22543d',
];
function hashHue(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return AV_COLORS[h % AV_COLORS.length];
}
// First+last initials (the profile Avatar's 1-char initials() is a different look).
function initials2(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// One avatar for the stacks and tip meta rows. Verified voices show their
// logo; everyone else shows initials on their derived hue.
function TipAvatar({
  author,
  avatar,
  verified,
  size,
  fontSize,
  borderWidth = 1.5,
  borderColor = colors.ink,
}: {
  author: string;
  avatar?: string | null;
  verified: boolean;
  size: number;
  fontSize: number;
  borderWidth?: number;
  borderColor?: string;
}) {
  if (verified) {
    return (
      // Size and ring are props, so the box stays in the style prop.
      <Image
        source={{ uri: absUrl(avatar || '/img/logo.png') }}
        className="rounded-full bg-cream"
        style={{ width: size, height: size, borderWidth, borderColor }}
        contentFit="cover"
        cachePolicy="disk"
      />
    );
  }
  return (
    <View
      className="items-center justify-center rounded-full"
      style={{ width: size, height: size, borderWidth, borderColor, backgroundColor: hashHue(author) }}
    >
      <Text className="font-body-x text-white" style={{ fontSize }}>
        {initials2(author)}
      </Text>
    </View>
  );
}

// Overlapping-stack avatar: nested views build the web's ink ring + light
// inner border (boxShadow spread on rounded views is less predictable).
function StackAvatar({
  a,
  size,
  fontSize,
  overlap,
  ringPad = 1.5,
  innerBorder = 2,
  innerColor = colors.cream,
}: {
  a: AuthorChip;
  size: number;
  fontSize: number;
  overlap: boolean;
  ringPad?: number;
  innerBorder?: number;
  innerColor?: string;
}) {
  return (
    <View
      className="rounded-full bg-ink"
      style={{ marginLeft: overlap ? -Math.round(size * 0.3) : 0, padding: ringPad }}
    >
      <TipAvatar
        author={a.author}
        avatar={a.avatar}
        verified={a.verified}
        size={size}
        fontSize={fontSize}
        borderWidth={innerBorder}
        borderColor={innerColor}
      />
    </View>
  );
}

// RN renders a top-only dashed border as solid — clip a full dashed box down
// to its top edge instead.
function DashedRule({ color = '#e0ddcf' }: { color?: string }) {
  return (
    <View className="h-px overflow-hidden">
      {/* colour is a prop, so it stays in the style prop. */}
      <View className="h-0.5 border border-dashed" style={{ borderColor: color }} />
    </View>
  );
}

// The consensus block at the top of a section card — the distilled read before
// the raw tips. Section chips tolerate a "Section 141"-style value.
function SynopsisBlock({ s }: { s: SectionSynopsis }) {
  const legs = [
    { label: 'From the city', text: s.extra?.fromCity },
    { label: 'From the airport', text: s.extra?.fromAirport },
  ].filter((l): l is { label: string; text: string } => Boolean(l.text));
  return (
    <View className="mb-2 rounded-[10px] border-[1.5px] border-[#e7dca0] bg-tip px-4 py-3">
      <Text className="font-body-x text-[10px] uppercase tracking-[.6px] text-gold">Fan consensus</Text>
      <Text className="mt-1 font-body-semi text-[14px] text-ink" style={styles.synopsisBody}>
        {s.body}
      </Text>
      {legs.length ? (
        <View className="mt-2 gap-1.5">
          {legs.map(l => (
            <View key={l.label}>
              <Text className="font-body-x text-[10px] uppercase tracking-[.5px] text-[#8a8a7a]">{l.label}</Text>
              <Text className="font-body-md text-[13.5px] text-[#2a2a2a]" style={styles.legBody}>
                {l.text}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {s.extra?.items?.length ? (
        <View className="mt-2 gap-1.5">
          {s.extra.items.map((it, i) => (
            <View key={i} className="flex-row flex-wrap items-center gap-x-2 gap-y-1">
              <Text className="font-body-x text-[13.5px] text-ink">{it.item}</Text>
              {it.vendor && it.vendor.toLowerCase() !== it.item.toLowerCase() ? (
                <Text className="font-body-semi text-[13.5px] text-muted">· {it.vendor}</Text>
              ) : null}
              {it.sectionNumber ? (
                <View className="rounded-[4px] border-[1.5px] border-ink bg-brand px-1.5 py-px">
                  <Text className="font-body-x text-[9px] uppercase tracking-[.4px] text-ink">
                    Sec {it.sectionNumber.replace(/^sec(tion)?\.?\s*/i, '')}
                  </Text>
                </View>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// Compact ▲ net ▼ pill — quiet until pressed: yellow up, red-washed down.
function VotePill({ tip, onVote }: { tip: PublicTip; onVote: (t: PublicTip, dir: 1 | -1) => void }) {
  return (
    <View className="mt-2 flex-row self-start overflow-hidden rounded-full border-[1.5px] border-[rgba(20,20,20,0.13)]">
      <Pressable
        onPress={() => onVote(tip, 1)}
        hitSlop={6}
        accessibilityLabel="Upvote tip"
        className={cn('px-[9px] py-[5px]', tip.myVote === 1 ? 'bg-brand' : 'bg-transparent')}
      >
        <Text className={cn('font-body-x text-[10px]', tip.myVote === 1 ? 'text-[#141414]' : 'text-[#9a9a90]')}>▲</Text>
      </Pressable>
      <Text className="min-w-4 self-center text-center font-body-x text-[11.5px] text-[#3a3a34]">
        {tip.up - tip.down}
      </Text>
      <Pressable
        onPress={() => onVote(tip, -1)}
        hitSlop={6}
        accessibilityLabel="Downvote tip"
        className={cn('px-[9px] py-[5px]', tip.myVote === -1 ? 'bg-[rgba(226,72,61,0.14)]' : 'bg-transparent')}
      >
        <Text className={cn('font-body-x text-[10px]', tip.myVote === -1 ? 'text-danger' : 'text-[#9a9a90]')}>▼</Text>
      </Pressable>
    </View>
  );
}

// One tip as a media object: the author's bound photo (when there is one) on
// the left, their words + attribution + vote pill on the right.
function TipRow({
  tip,
  photo,
  pinned,
  first,
  onVote,
  onDelete,
  onPhoto,
}: {
  tip: PublicTip;
  photo: FieldPhoto | null;
  pinned: boolean;
  first: boolean;
  onVote: (t: PublicTip, dir: 1 | -1) => void;
  onDelete: (t: PublicTip) => void;
  onPhoto: (t: PublicTip, photo: FieldPhoto) => void;
}) {
  return (
    <View>
      {!first ? <DashedRule /> : null}
      <View className="flex-row gap-4 py-4">
        {photo ? (
          <Pressable
            onPress={() => onPhoto(tip, photo)}
            accessibilityLabel={`View photo: ${photo.area}`}
            className="aspect-[4/3] w-28 overflow-hidden rounded-[9px] border-2 border-ink shadow-punch"
          >
            <Image
              source={{ uri: absUrl(photo.src) }}
              className="h-full w-full bg-[#e9e9e6]"
              contentFit="cover"
              cachePolicy="disk"
            />
            <View className="absolute bottom-1.5 left-1.5 rounded-[3px] border-[1.5px] border-ink bg-brand px-1.5 py-0.5">
              <Text className="font-body-x text-[8px] uppercase tracking-[.5px] text-ink">{photo.area}</Text>
            </View>
          </Pressable>
        ) : null}
        <View className="min-w-0 flex-1">
          <View className="mb-[5px] flex-row flex-wrap items-center gap-[7px]">
            <TipAvatar author={tip.author} avatar={tip.avatar} verified={tip.verified} size={24} fontSize={9} />
            <Text className="font-body-x text-[12px] uppercase tracking-[.2px] text-ink">{tip.author}</Text>
            {tip.verified ? (
              <View className="h-3.5 w-3.5 items-center justify-center rounded-full bg-ink">
                <Text className="font-body-x text-[9px] text-brand" style={styles.verifiedTick}>
                  ✓
                </Text>
              </View>
            ) : null}
            {pinned ? (
              <View className="rounded-[4px] border border-[#e7dca0] bg-tip px-[5px] py-px">
                <Text className="font-body-x text-[8.5px] uppercase tracking-[.5px] text-gold">Pinned</Text>
              </View>
            ) : (
              <Text className="font-body-semi text-[11px] text-[#a3a091]">{timeAgo(tip.createdAt)}</Text>
            )}
            {tip.mine ? (
              <Pressable onPress={() => onDelete(tip)} hitSlop={8} accessibilityLabel="Delete tip" className="ml-auto">
                <Text className="text-[17px] text-[#bbb]" style={styles.deleteX}>
                  ×
                </Text>
              </Pressable>
            ) : null}
          </View>
          {tip.title ? (
            <Text className="mb-[3px] font-body-x text-[15px] text-ink" style={styles.tipTitle}>
              {tip.title}
            </Text>
          ) : null}
          <Text className="font-body-md text-[14.5px] text-[#2a2a2a]" style={styles.tipBody}>
            {tip.body}
          </Text>
          <VotePill tip={tip} onVote={onVote} />
        </View>
      </View>
    </View>
  );
}

function SectionCard({
  section,
  list,
  syn,
  open,
  more,
  photoOf,
  pinnedIds,
  onToggle,
  onToggleMore,
  onVote,
  onDelete,
  onPhoto,
}: {
  section: Section;
  list: PublicTip[];
  syn: SectionSynopsis | null;
  open: boolean;
  more: boolean;
  photoOf: Record<string, FieldPhoto | null>;
  pinnedIds: Set<string>;
  onToggle: () => void;
  onToggleMore: () => void;
  onVote: (t: PublicTip, dir: 1 | -1) => void;
  onDelete: (t: PublicTip) => void;
  onPhoto: (t: PublicTip, photo: FieldPhoto) => void;
}) {
  const authors = uniqueAuthors(list);
  const shown = more ? list : list.slice(0, 3);
  const rest = list.slice(3);
  const restAuthors = uniqueAuthors(rest);
  return (
    <View className="rounded-2xl border-2 border-ink bg-cream shadow-punch-lg">
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        className={cn('gap-2 px-5 pt-[18px]', open ? 'pb-1' : 'pb-[18px]')}
      >
        <View className="flex-row items-center gap-3.5">
          <View className="flex-1">
            {/* No lineHeight pin — Anton overshoots the em box and iOS clips
                the cap tops when the line box is forced (see RatePanel). */}
            <Display className="text-[28px]">{section.label}</Display>
          </View>
          {/* lucide renders an <Svg>; the chevron flip is a computed rotation. */}
          <ChevronDown size={24} color={colors.ink} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
        </View>
        <View className="flex-row items-center gap-2">
          {authors.length ? (
            <View className="flex-row">
              {authors.slice(0, 5).map((a, i) => (
                <StackAvatar key={(a.verified ? 'v:' : 'u:') + a.author} a={a} size={22} fontSize={8} overlap={i > 0} />
              ))}
            </View>
          ) : null}
          <Text className="font-body-x text-[11px] uppercase tracking-[.6px] text-muted">
            {list.length} {list.length === 1 ? 'tip' : 'tips'} · {authors.length}{' '}
            {authors.length === 1 ? 'fan' : 'fans'}
          </Text>
        </View>
      </Pressable>
      {open ? (
        <Animated.View entering={FadeIn.duration(140)} className="px-5 pt-1.5 pb-6">
          {syn ? <SynopsisBlock s={syn} /> : null}
          {list.length ? (
            <>
              {shown.map((t, i) => (
                <TipRow
                  key={t.id}
                  tip={t}
                  photo={photoOf[t.id] ?? null}
                  pinned={pinnedIds.has(t.id)}
                  first={i === 0}
                  onVote={onVote}
                  onDelete={onDelete}
                  onPhoto={onPhoto}
                />
              ))}
              {rest.length ? (
                <View className="border-t-[1.5px] border-t-ink pt-4">
                  <Pressable
                    onPress={onToggleMore}
                    className="flex-row items-center gap-2 self-start rounded-full border-[1.5px] border-[#e7dca0] bg-tip px-3.5 py-[7px]"
                  >
                    {!more && restAuthors.length ? (
                      <View className="flex-row">
                        {restAuthors.slice(0, 4).map((a, i) => (
                          <StackAvatar
                            key={(a.verified ? 'v:' : 'u:') + a.author}
                            a={a}
                            size={20}
                            fontSize={7}
                            overlap={i > 0}
                            ringPad={1}
                            innerBorder={1.5}
                            innerColor={colors.tip}
                          />
                        ))}
                      </View>
                    ) : null}
                    <Text className="font-body-x text-[12px] uppercase tracking-[.5px] text-ink">
                      {more ? 'Show less ←' : `+${rest.length} more ${rest.length === 1 ? 'tip' : 'tips'} from fans →`}
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </>
          ) : (
            <View>
              <DashedRule color="#ddd" />
              <View className="flex-row items-center gap-2 pt-[11px]">
                <View className="h-[7px] w-[7px] rounded-[4px] bg-brand" />
                <Text className="font-body-bold text-[12.5px] text-[#999]">No tips yet. Be the first.</Text>
              </View>
            </View>
          )}
        </Animated.View>
      ) : null}
    </View>
  );
}

export function WhatToKnow({ scope, targetId }: { scope: 'venue' | 'event'; targetId: string }) {
  const sections = scope === 'venue' ? VENUE_SECTIONS : EVENT_SECTIONS;
  const { signedIn } = useSession();
  const invalidate = useInvalidate();
  const tipsQ = useTips(scope, targetId);
  const synQ = useSectionSynopses(scope, targetId);
  const tips = useMemo(() => tipsQ.data ?? [], [tipsQ.data]);
  const tipsKey = ['tips', scope, targetId];

  // Which section cards are open (the accordion) and which have their "+N
  // more" overflow revealed.
  const [openSecs, setOpenSecs] = useState<Record<string, boolean>>({});
  const openInit = useRef(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  // Open photo viewer for a tapped tip thumbnail (paged across that author's set).
  const [lbx, setLbx] = useState<{ photos: FieldPhoto[]; index: number; credit: string } | null>(null);

  // No reset effect: callers pass a `key` keyed on scope+targetId, so a target
  // change remounts this component and every piece of state resets with it.

  const synMap = useMemo(() => {
    const map: Record<string, SectionSynopsis> = {};
    for (const s of synQ.data ?? []) map[s.section] = s;
    return map;
  }, [synQ.data]);

  // One-shot auto-open once BOTH fetches settle: cards with tips or a synopsis
  // open, empty ones closed. After that the toggles belong to the user — the
  // auth-change refetch must never reshuffle them.
  const synSettled = synQ.isSuccess || synQ.isError;
  useEffect(() => {
    if (openInit.current || !tipsQ.isSuccess || !synSettled) return;
    openInit.current = true;
    const withContent = new Set((tipsQ.data ?? []).map(t => t.section));
    for (const k of Object.keys(synMap)) withContent.add(k);
    const open: Record<string, boolean> = {};
    for (const s of sections) open[s.key] = withContent.has(s.key);
    setOpenSecs(open);
  }, [tipsQ.isSuccess, tipsQ.data, synSettled, synMap, sections]);

  // Tips grouped per section, sorted pinned-first then net score then recency.
  // Alongside, bind a best-effort photo to each tip from the author's
  // field-report set: section-matching categories first, a per-author cursor
  // handing each of an author's tips a distinct frame. Most venues have none →
  // text-only rows. Never fabricated.
  const { bySection, photoOf, pinnedIds } = useMemo(() => {
    const out: Record<string, PublicTip[]> = {};
    for (const t of tips) (out[t.section] ||= []).push(t);
    const photoOf: Record<string, FieldPhoto | null> = {};
    // One pinned tip per section: the top verified/official voice by net votes.
    const pinnedIds = new Set<string>();
    for (const k in out) {
      let lead: PublicTip | null = null;
      for (const t of out[k]) {
        if (!isPinned(t)) continue;
        if (!lead || net(t) > net(lead) || (net(t) === net(lead) && t.createdAt > lead.createdAt)) lead = t;
      }
      if (lead) pinnedIds.add(lead.id);
      out[k].sort(
        (a, b) =>
          (pinnedIds.has(b.id) ? 1 : 0) - (pinnedIds.has(a.id) ? 1 : 0) ||
          net(b) - net(a) ||
          (b.createdAt < a.createdAt ? -1 : 1)
      );
      const want = SECTION_PHOTO_CATEGORY[k];
      const queue: Record<string, FieldPhoto[]> = {};
      for (const t of out[k]) {
        const ps = photosForAuthor(scope, targetId, t.author);
        if (!ps?.length) {
          photoOf[t.id] = null;
          continue;
        }
        const q = (queue[t.author] ||= [
          ...ps.filter(p => p.category === want),
          ...ps.filter(p => p.category !== want),
        ]);
        photoOf[t.id] = q.shift() ?? ps[0];
      }
    }
    return { bySection: out, photoOf, pinnedIds };
  }, [tips, scope, targetId]);

  const applyVote = (list: PublicTip[] | undefined, id: string, up: number, down: number, myVote: number) =>
    (list ?? []).map(x => (x.id === id ? { ...x, up, down, myVote } : x));

  // Optimistic vote, reconciled from the server response (order reshuffles
  // live as arrows are pressed — web parity). Sign-in gated on mobile.
  const onVote = (t: PublicTip, dir: 1 | -1) => {
    if (!signedIn) {
      router.push('/sign-in');
      return;
    }
    Haptics.selectionAsync().catch(() => {});
    const next = t.myVote === dir ? 0 : dir;
    queryClient.setQueryData<PublicTip[]>(tipsKey, prev =>
      applyVote(
        prev,
        t.id,
        t.up + (next === 1 ? 1 : 0) - (t.myVote === 1 ? 1 : 0),
        t.down + (next === -1 ? 1 : 0) - (t.myVote === -1 ? 1 : 0),
        next
      )
    );
    voteTip(t.id, next)
      .then(d => queryClient.setQueryData<PublicTip[]>(tipsKey, prev => applyVote(prev, t.id, d.up, d.down, d.myVote)))
      .catch(() =>
        queryClient.setQueryData<PublicTip[]>(tipsKey, prev => applyVote(prev, t.id, t.up, t.down, t.myVote))
      );
  };

  // An "×" has no hover affordance on touch — confirm before deleting.
  const onDelete = (t: PublicTip) => {
    Alert.alert('Delete this tip?', 'This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          queryClient.setQueryData<PublicTip[]>(tipsKey, prev => (prev ?? []).filter(x => x.id !== t.id));
          deleteTip(t.id, scope, targetId)
            .then(list => queryClient.setQueryData(tipsKey, list))
            .catch(() => invalidate('tips'));
        },
      },
    ]);
  };

  const onPhoto = (t: PublicTip, photo: FieldPhoto) => {
    const ps = photosForAuthor(scope, targetId, t.author);
    const list = ps?.length ? ps : [photo];
    const index = Math.max(
      0,
      list.findIndex(x => x.src === photo.src)
    );
    setLbx({ photos: list, index, credit: t.author });
  };

  const toggle = (key: string) => {
    Haptics.selectionAsync().catch(() => {});
    setOpenSecs(p => ({ ...p, [key]: !p[key] }));
  };

  return (
    <View>
      <AddTipComposer
        scope={scope}
        targetId={targetId}
        onPosted={sectionKey => setOpenSecs(p => ({ ...p, [sectionKey]: true }))}
      />
      <View className="gap-6 px-4 pb-2.5">
        {sections.map(s => (
          <View key={s.key}>
            <SectionCard
              section={s}
              list={bySection[s.key] || []}
              syn={synMap[s.key] ?? null}
              open={!!openSecs[s.key]}
              more={!!expanded[s.key]}
              photoOf={photoOf}
              pinnedIds={pinnedIds}
              onToggle={() => toggle(s.key)}
              onToggleMore={() => setExpanded(p => ({ ...p, [s.key]: !p[s.key] }))}
              onVote={onVote}
              onDelete={onDelete}
              onPhoto={onPhoto}
            />
          </View>
        ))}
      </View>
      {lbx ? (
        <PhotoLightbox photos={lbx.photos} index={lbx.index} credit={lbx.credit} onClose={() => setLbx(null)} />
      ) : null}
    </View>
  );
}
