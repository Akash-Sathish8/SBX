import { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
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
import { colors, font } from '@/theme/tokens';
import { punch, punchLg } from '@/theme/shadows';
import type { PublicTip, SectionSynopsis } from '@/api/types';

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
      <Image
        source={{ uri: absUrl(avatar || '/img/logo.png') }}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth,
          borderColor,
          backgroundColor: colors.cream,
        }}
        contentFit="cover"
        cachePolicy="disk"
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth,
        borderColor,
        backgroundColor: hashHue(author),
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text style={{ fontFamily: font.sansX, fontSize, color: '#fff' }}>{initials2(author)}</Text>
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
      style={{
        marginLeft: overlap ? -Math.round(size * 0.3) : 0,
        backgroundColor: colors.ink,
        borderRadius: 999,
        padding: ringPad,
      }}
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
    <View style={{ height: 1, overflow: 'hidden' }}>
      <View style={{ height: 2, borderWidth: 1, borderColor: color, borderStyle: 'dashed' }} />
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
    <View
      style={{
        marginBottom: 8,
        borderRadius: 10,
        borderWidth: 1.5,
        borderColor: '#e7dca0',
        backgroundColor: colors.tip,
        paddingHorizontal: 16,
        paddingVertical: 12,
      }}
    >
      <Text
        style={{
          fontFamily: font.sansX,
          fontSize: 10,
          letterSpacing: 0.6,
          textTransform: 'uppercase',
          color: colors.gold,
        }}
      >
        Fan consensus
      </Text>
      <Text style={{ marginTop: 4, fontFamily: font.sansSemi, fontSize: 14, lineHeight: 20, color: colors.ink }}>
        {s.body}
      </Text>
      {legs.length ? (
        <View style={{ marginTop: 8, gap: 6 }}>
          {legs.map(l => (
            <View key={l.label}>
              <Text
                style={{
                  fontFamily: font.sansX,
                  fontSize: 10,
                  letterSpacing: 0.5,
                  textTransform: 'uppercase',
                  color: '#8a8a7a',
                }}
              >
                {l.label}
              </Text>
              <Text style={{ fontFamily: font.sansMedium, fontSize: 13.5, lineHeight: 19, color: '#2a2a2a' }}>
                {l.text}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {s.extra?.items?.length ? (
        <View style={{ marginTop: 8, gap: 6 }}>
          {s.extra.items.map((it, i) => (
            <View
              key={i}
              style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4 }}
            >
              <Text style={{ fontFamily: font.sansX, fontSize: 13.5, color: colors.ink }}>{it.item}</Text>
              {it.vendor && it.vendor.toLowerCase() !== it.item.toLowerCase() ? (
                <Text style={{ fontFamily: font.sansSemi, fontSize: 13.5, color: colors.muted }}>· {it.vendor}</Text>
              ) : null}
              {it.sectionNumber ? (
                <View
                  style={{
                    borderRadius: 4,
                    borderWidth: 1.5,
                    borderColor: colors.ink,
                    backgroundColor: colors.brand,
                    paddingHorizontal: 6,
                    paddingVertical: 1,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: font.sansX,
                      fontSize: 9,
                      letterSpacing: 0.4,
                      textTransform: 'uppercase',
                      color: colors.ink,
                    }}
                  >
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
    <View
      style={{
        marginTop: 8,
        alignSelf: 'flex-start',
        flexDirection: 'row',
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: 'rgba(20,20,20,0.13)',
        overflow: 'hidden',
      }}
    >
      <Pressable
        onPress={() => onVote(tip, 1)}
        hitSlop={6}
        accessibilityLabel="Upvote tip"
        style={{
          paddingHorizontal: 9,
          paddingVertical: 5,
          backgroundColor: tip.myVote === 1 ? colors.brand : 'transparent',
        }}
      >
        <Text style={{ fontFamily: font.sansX, fontSize: 10, color: tip.myVote === 1 ? '#141414' : '#9a9a90' }}>▲</Text>
      </Pressable>
      <Text
        style={{
          minWidth: 16,
          textAlign: 'center',
          alignSelf: 'center',
          fontFamily: font.sansX,
          fontSize: 11.5,
          color: '#3a3a34',
        }}
      >
        {tip.up - tip.down}
      </Text>
      <Pressable
        onPress={() => onVote(tip, -1)}
        hitSlop={6}
        accessibilityLabel="Downvote tip"
        style={{
          paddingHorizontal: 9,
          paddingVertical: 5,
          backgroundColor: tip.myVote === -1 ? 'rgba(226,72,61,0.14)' : 'transparent',
        }}
      >
        <Text style={{ fontFamily: font.sansX, fontSize: 10, color: tip.myVote === -1 ? colors.danger : '#9a9a90' }}>
          ▼
        </Text>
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
      <View style={{ flexDirection: 'row', gap: 16, paddingVertical: 16 }}>
        {photo ? (
          <Pressable
            onPress={() => onPhoto(tip, photo)}
            accessibilityLabel={`View photo: ${photo.area}`}
            style={{
              width: 112,
              aspectRatio: 4 / 3,
              borderRadius: 9,
              borderWidth: 2,
              borderColor: colors.ink,
              overflow: 'hidden',
              ...punch,
            }}
          >
            <Image
              source={{ uri: absUrl(photo.src) }}
              style={{ width: '100%', height: '100%', backgroundColor: '#e9e9e6' }}
              contentFit="cover"
              cachePolicy="disk"
            />
            <View
              style={{
                position: 'absolute',
                left: 6,
                bottom: 6,
                borderRadius: 3,
                borderWidth: 1.5,
                borderColor: colors.ink,
                backgroundColor: colors.brand,
                paddingHorizontal: 6,
                paddingVertical: 2,
              }}
            >
              <Text
                style={{
                  fontFamily: font.sansX,
                  fontSize: 8,
                  letterSpacing: 0.5,
                  textTransform: 'uppercase',
                  color: colors.ink,
                }}
              >
                {photo.area}
              </Text>
            </View>
          </Pressable>
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7, marginBottom: 5 }}>
            <TipAvatar author={tip.author} avatar={tip.avatar} verified={tip.verified} size={24} fontSize={9} />
            <Text
              style={{
                fontFamily: font.sansX,
                fontSize: 12,
                letterSpacing: 0.2,
                textTransform: 'uppercase',
                color: colors.ink,
              }}
            >
              {tip.author}
            </Text>
            {tip.verified ? (
              <View
                style={{
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  backgroundColor: colors.ink,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontFamily: font.sansX, fontSize: 9, lineHeight: 11, color: colors.brand }}>✓</Text>
              </View>
            ) : null}
            {pinned ? (
              <View
                style={{
                  borderRadius: 4,
                  borderWidth: 1,
                  borderColor: '#e7dca0',
                  backgroundColor: colors.tip,
                  paddingHorizontal: 5,
                  paddingVertical: 1,
                }}
              >
                <Text
                  style={{
                    fontFamily: font.sansX,
                    fontSize: 8.5,
                    letterSpacing: 0.5,
                    textTransform: 'uppercase',
                    color: colors.gold,
                  }}
                >
                  Pinned
                </Text>
              </View>
            ) : (
              <Text style={{ fontFamily: font.sansSemi, fontSize: 11, color: '#a3a091' }}>
                {timeAgo(tip.createdAt)}
              </Text>
            )}
            {tip.mine ? (
              <Pressable
                onPress={() => onDelete(tip)}
                hitSlop={8}
                accessibilityLabel="Delete tip"
                style={{ marginLeft: 'auto' }}
              >
                <Text style={{ fontSize: 17, lineHeight: 20, color: '#bbb' }}>×</Text>
              </Pressable>
            ) : null}
          </View>
          {tip.title ? (
            <Text
              style={{ marginBottom: 3, fontFamily: font.sansX, fontSize: 15, lineHeight: 19.5, color: colors.ink }}
            >
              {tip.title}
            </Text>
          ) : null}
          <Text style={{ fontFamily: font.sansMedium, fontSize: 14.5, lineHeight: 21.5, color: '#2a2a2a' }}>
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
    <View
      style={{ borderRadius: 16, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.cream, ...punchLg }}
    >
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        style={{
          gap: 8,
          paddingHorizontal: 20,
          paddingTop: 18,
          paddingBottom: open ? 4 : 18,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ flex: 1 }}>
            {/* No lineHeight pin — Anton overshoots the em box and iOS clips
                the cap tops when the line box is forced (see RatePanel). */}
            <Display size={28}>{section.label}</Display>
          </View>
          <ChevronDown size={24} color={colors.ink} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {authors.length ? (
            <View style={{ flexDirection: 'row' }}>
              {authors.slice(0, 5).map((a, i) => (
                <StackAvatar key={(a.verified ? 'v:' : 'u:') + a.author} a={a} size={22} fontSize={8} overlap={i > 0} />
              ))}
            </View>
          ) : null}
          <Text
            style={{
              fontFamily: font.sansX,
              fontSize: 11,
              letterSpacing: 0.6,
              textTransform: 'uppercase',
              color: colors.muted,
            }}
          >
            {list.length} {list.length === 1 ? 'tip' : 'tips'} · {authors.length}{' '}
            {authors.length === 1 ? 'fan' : 'fans'}
          </Text>
        </View>
      </Pressable>
      {open ? (
        <Animated.View
          entering={FadeIn.duration(140)}
          style={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 24 }}
        >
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
                <View style={{ borderTopWidth: 1.5, borderTopColor: colors.ink, paddingTop: 16 }}>
                  <Pressable
                    onPress={onToggleMore}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                      alignSelf: 'flex-start',
                      borderRadius: 999,
                      borderWidth: 1.5,
                      borderColor: '#e7dca0',
                      backgroundColor: colors.tip,
                      paddingHorizontal: 14,
                      paddingVertical: 7,
                    }}
                  >
                    {!more && restAuthors.length ? (
                      <View style={{ flexDirection: 'row' }}>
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
                    <Text
                      style={{
                        fontFamily: font.sansX,
                        fontSize: 12,
                        letterSpacing: 0.5,
                        textTransform: 'uppercase',
                        color: colors.ink,
                      }}
                    >
                      {more ? 'Show less ←' : `+${rest.length} more ${rest.length === 1 ? 'tip' : 'tips'} from fans →`}
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </>
          ) : (
            <View>
              <DashedRule color="#ddd" />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 11 }}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.brand }} />
                <Text style={{ fontFamily: font.sansBold, fontSize: 12.5, color: '#999' }}>
                  No tips yet. Be the first.
                </Text>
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
      <View style={{ paddingHorizontal: 16, paddingBottom: 10, gap: 24 }}>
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
