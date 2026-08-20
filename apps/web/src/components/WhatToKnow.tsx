import { useEffect, useMemo, useRef, useState } from 'react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { SPORTS, type League } from '../lib/sports';
import { photosForAuthor, type FieldPhoto } from '../lib/fieldPhotos';
import { PhotoLightbox } from './PhotoLightbox';
import { useAuth } from './auth/AuthProvider';
import { api } from '../lib/trpcClient';

// Crowdsourced "what do I need to know?" layer — the Letterboxd-for-sports core.
// Real fan tips per section, stored in D1 (/api/tips) and shown to everyone.
// Writing is auth-gated; sections with no tips stay HONESTLY empty — nothing here
// is ever fabricated.

// `hint` seeds the description placeholder; `titlePh` seeds the title one —
// both swap with the section dropdown so neither shows off-topic context.
type Section = { key: string; label: string; hint: string; titlePh: string };

// Card order: the practical categories lead the 2-up grid — Getting There
// first, Insider Tips beside it, then seats/food. Base copy is sport-NEUTRAL —
// the sport-specific flavor lives in the override maps below.
const VENUE_SECTIONS: Section[] = [
  {
    key: 'getting-there',
    label: 'Getting there',
    hint: 'Transit, parking, rideshare. What actually works on gameday.',
    titlePh: 'Title — e.g. "7 train drops you at the gate"',
  },
  {
    key: 'tips',
    label: 'Insider tips',
    hint: 'The stuff only regulars know.',
    titlePh: 'Title — e.g. "Side gate skips the lines"',
  },
  {
    key: 'best-seats',
    label: 'Best seats',
    hint: 'Where the view, the shade, or the atmosphere is best.',
    titlePh: 'Title — e.g. "Section 109 for the best view"',
  },
  {
    key: 'food',
    label: 'Best food',
    hint: 'The must-get item, and exactly where to find it.',
    titlePh: 'Title — e.g. "The $5 dog + beer combo"',
  },
  {
    key: 'before',
    label: 'Before the game',
    hint: 'Bars, tailgates and pregame spots nearby.',
    titlePh: 'Title — e.g. "Pregame pint at the brewery next door"',
  },
  {
    key: 'atmosphere',
    label: 'Atmosphere',
    hint: 'What the crowd and the gameday feel are really like.',
    titlePh: 'Title — e.g. "The 100s get loud late"',
  },
];

const EVENT_SECTIONS: Section[] = [
  {
    key: 'getting-there',
    label: 'Getting there',
    hint: 'How to arrive, and when to show up.',
    titlePh: 'Title — e.g. "Get in 45 min early for warmups"',
  },
  {
    key: 'tips',
    label: 'Insider tips',
    hint: "What you'd tell a friend going to this game.",
    titlePh: 'Title — e.g. "Stay for the postgame show"',
  },
  {
    key: 'best-seats',
    label: 'Best seats for this one',
    hint: 'Sun, shade, sightlines and where the energy is.',
    titlePh: 'Title — e.g. "Shade side for a day game"',
  },
  {
    key: 'before',
    label: 'Before the game',
    hint: 'Where to be beforehand.',
    titlePh: 'Title — e.g. "Tailgate lot opens early"',
  },
];

// ---- sport-aware placeholder copy -------------------------------------------
// "Section 109 for foul balls" is nonsense at a 76ers game. The composer's
// example text follows the venue's sport: callers pass the tenant leagues and
// SPORTS[l].sport collapses them to a family. A building shared by NBA + NHL
// (MSG, Xfinity Mobile Arena) gets 'arena' copy that's true for both; teamless
// event venues (racetracks, golf) and odd mixes stay on the neutral base.
type SportFamily = 'Baseball' | 'Football' | 'Basketball' | 'Hockey' | 'arena' | 'generic';

function sportFamily(leagues?: League[]): SportFamily {
  const sports = new Set((leagues ?? []).map(l => SPORTS[l]?.sport).filter(Boolean));
  if (sports.size === 1) return [...sports][0] as SportFamily;
  if (sports.size === 2 && sports.has('Basketball') && sports.has('Hockey')) return 'arena';
  return 'generic';
}

const INDOOR: SportFamily[] = ['Basketball', 'Hockey', 'arena'];

// Overrides keyed [family][scope:section]; anything absent falls back to the
// section's base copy. Only sport-sensitive strings live here.
const TITLE_PH: Partial<Record<SportFamily, Record<string, string>>> = {
  Baseball: { 'venue:best-seats': 'Title — e.g. "Section 109 for foul balls"' },
  Football: {
    'venue:best-seats': 'Title — e.g. "Lower bowl at the 50"',
    'venue:before': 'Title — e.g. "Tailgate lots open early"',
  },
  Basketball: {
    'venue:best-seats': 'Title — e.g. "Lower bowl behind the bench"',
    'event:best-seats': 'Title — e.g. "Behind the bench for warmups"',
  },
  Hockey: {
    'venue:best-seats': 'Title — e.g. "Behind the glass in the 100s"',
    'event:best-seats': 'Title — e.g. "Behind the glass for warmups"',
  },
  arena: {
    'venue:best-seats': 'Title — e.g. "Lower bowl behind the benches"',
    'event:best-seats': 'Title — e.g. "Lower bowl for warmups"',
  },
};
const HINT_PH: Partial<Record<SportFamily, Record<string, string>>> = {};
for (const fam of INDOOR) {
  HINT_PH[fam] = {
    'venue:best-seats': 'Where the view and the atmosphere are best.', // no "shade" indoors
    'event:best-seats': 'Sightlines and where the energy is.', // no "sun, shade"
    'event:before': 'Where to be beforehand.',
  };
  (TITLE_PH[fam] ||= {})['event:before'] = 'Title — e.g. "Bar across the street pregame"'; // tailgates are an outdoor thing
}

interface Tip {
  id: string;
  section: string;
  title?: string | null; // short headline — null on legacy tips that predate it
  author: string;
  avatar?: string | null;
  body: string;
  createdAt: string;
  up: number;
  down: number;
  myVote: number; // 1 | -1 | 0 — the caller's standing vote (works signed-out)
  mine: boolean;
  official?: boolean;
  verified?: boolean;
}

// Fan-consensus synopsis for a section — derived editorial distilled offline
// from tips + reviews (scripts/build-section-synopses.mjs), one line per
// section, rendered above the tip list. `extra` carries section-specific
// structure: transit legs for getting-there, top food items for food.
interface Synopsis {
  section: string;
  body: string;
  extra: {
    fromCity?: string | null;
    fromAirport?: string | null;
    items?: { item: string; vendor: string | null; sectionNumber: string | null }[];
  } | null;
}

// A distinct contributor, for the header/footer avatar stacks.
interface AuthorChip {
  author: string;
  avatar?: string | null;
  verified: boolean;
}

// "Pinned" has no DB column — a tip from a verified/official voice (Snapback,
// Jack Settleman) is the pinned one: it sorts first and wears the badge.
const isPinned = (t: Tip) => !!(t.verified || t.official);
const net = (t: Tip) => t.up - t.down;

// Distinct contributors in display order, verified voices first (for the
// "N fans" count and the overlapping avatar stacks).
function uniqueAuthors(list: Tip[]): AuthorChip[] {
  const seen = new Map<string, AuthorChip>();
  for (const t of list) {
    const key = (t.verified ? 'v:' : 'u:') + t.author;
    if (!seen.has(key)) seen.set(key, { author: t.author, avatar: t.avatar ?? null, verified: !!t.verified });
  }
  return [...seen.values()].sort((a, b) => (b.verified ? 1 : 0) - (a.verified ? 1 : 0));
}

// When binding a photo to a tip, prefer one whose field-report category fits the
// section (a seats tip shows a seat view, a food tip shows food) before falling back
// to any of that author's photos. Keys are the FieldPhoto.category values.
const SECTION_PHOTO_CATEGORY: Record<string, string> = {
  'best-seats': 'Views',
  food: 'Food',
  'getting-there': 'Stadium',
  before: 'Lounges',
  atmosphere: 'Stadium',
  tips: 'Stadium',
};

// Non-verified fans get a stable initials bubble in one of the mockup's hues
// (production stores no per-author color, so derive one from the name — purely
// decorative and deterministic).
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
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// One avatar for the stacks and tip meta rows. Verified voices show their logo;
// everyone else shows initials on their derived hue. Inline width/height beat the
// unlayered global `img{height:auto}` (see CLAUDE.md) without needing `!`.
function avatarEl(
  idKey: string,
  author: string,
  avatar: string | null | undefined,
  verified: boolean,
  size: number,
  font: number,
  className: string
) {
  const style = { width: size, height: size };
  if (verified) {
    return (
      <img
        key={idKey}
        className={cn('block flex-none rounded-full object-cover', className)}
        style={style}
        src={avatar || '/img/logo.png'}
        alt=""
      />
    );
  }
  return (
    <span
      key={idKey}
      className={cn(
        'inline-flex flex-none items-center justify-center rounded-full font-extrabold text-white',
        className
      )}
      style={{ ...style, background: hashHue(author), fontSize: font }}
    >
      {initials(author)}
    </span>
  );
}

function timeAgo(iso: string): string {
  const t = new Date(iso).getTime();
  if (isNaN(t)) return '';
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo}mo ago`;
  return `${Math.floor(mo / 12)}y ago`;
}

// Compact vote-pill arrow (the legacy .rvw-vote in its .wtkv variant): quiet
// until pressed — yellow up, red-washed down. The `on` state must also pin the
// hover colors so a pressed arrow doesn't flicker.
const voteBtnCls = (on: boolean, dir: 'up' | 'down') =>
  cn(
    'h-auto cursor-pointer rounded-none px-[9px] py-1 font-sans text-[10px] leading-none font-extrabold text-[#9a9a90] transition-[background-color,color] duration-[120ms] hover:bg-[rgba(20,20,20,.06)] hover:text-[#141414]',
    on && dir === 'up' && 'bg-brand text-[#141414] hover:bg-brand hover:text-[#141414]',
    on && dir === 'down' && 'bg-[rgba(226,72,61,.14)] text-danger hover:bg-[rgba(226,72,61,.14)] hover:text-danger'
  );

// The single "+ add a tip" control, rendered ONCE on the section header row
// (right of "What do I need to know?"), not per card. Signed out it opens the
// auth modal; signed in it opens the composer (see WhatToKnow composerOpen).
// The consensus block at the top of a section card — the distilled read before
// the raw tips. Palette echoes the pinned/tip treatment so it reads as "drawn
// from what's below". Section chips tolerate a "Section 141"-style value by
// stripping the prefix.
function SynopsisBlock({ s }: { s: Synopsis }) {
  const legs = [
    { label: 'From the city', text: s.extra?.fromCity },
    { label: 'From the airport', text: s.extra?.fromAirport },
  ].filter(l => l.text);
  return (
    <div className="mb-2 rounded-[10px] border-[1.5px] border-[#e7dca0] bg-tip px-4 py-3">
      <div className="text-[10px] font-extrabold tracking-[.6px] text-gold uppercase">Fan consensus</div>
      <div className="mt-1 text-[14px] leading-[1.45] font-semibold text-ink">{s.body}</div>
      {legs.length ? (
        <div className="mt-2 grid gap-1.5">
          {legs.map(l => (
            <div key={l.label}>
              <span className="text-[10px] font-extrabold tracking-[.5px] text-[#8a8a7a] uppercase">{l.label}</span>
              <div className="text-[13.5px] leading-[1.4] font-medium text-[#2a2a2a]">{l.text}</div>
            </div>
          ))}
        </div>
      ) : null}
      {s.extra?.items?.length ? (
        <ul className="m-0 mt-2 list-none p-0">
          {s.extra.items.map((it, i) => (
            <li
              key={i}
              className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13.5px] leading-[1.4] first:mt-0"
            >
              <span className="font-extrabold text-ink">{it.item}</span>
              {it.vendor && it.vendor.toLowerCase() !== it.item.toLowerCase() ? (
                <span className="font-semibold text-muted">· {it.vendor}</span>
              ) : null}
              {it.sectionNumber ? (
                <span className="rounded-[4px] border-[1.5px] border-ink bg-brand px-1.5 py-px text-[9px] font-extrabold tracking-[.4px] text-ink uppercase">
                  Sec {it.sectionNumber.replace(/^sec(tion)?\.?\s*/i, '')}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

export function AddTipButton({ onOpen }: { onOpen: () => void }) {
  const { user, openAuth } = useAuth();
  return (
    <Button
      variant="ghost"
      className="h-auto cursor-pointer rounded-full bg-[#141414] px-6 py-3 font-sans text-[13px] font-extrabold tracking-[.5px] whitespace-nowrap text-white uppercase [line-height:normal] hover:bg-black hover:text-white"
      onClick={() => (user ? onOpen() : openAuth('signin'))}
    >
      {user ? '+ Add a tip' : '+ Sign in to add a tip'}
    </Button>
  );
}

export function WhatToKnow({
  scope,
  targetId,
  composerOpen = false,
  onComposerClose,
  onTipPosted,
  cancelLabel = 'Cancel',
  leagues,
}: {
  scope: 'venue' | 'event';
  targetId: string;
  composerOpen?: boolean;
  onComposerClose?: () => void;
  onTipPosted?: () => void; // SUCCESS-ONLY (onComposerClose also fires on cancel) — giveaway entry hook
  cancelLabel?: string; // "Skip" on the post-rank handoff
  leagues?: League[]; // tenant leagues (venue) or the game's league (event) — flavors the composer placeholders
}) {
  const { user } = useAuth();
  const sections = scope === 'venue' ? VENUE_SECTIONS : EVENT_SECTIONS;
  const family = sportFamily(leagues);
  // Composer placeholders, sport-flavored: override for this family, else base.
  const titlePhFor = (key: string) =>
    TITLE_PH[family]?.[`${scope}:${key}`] ?? sections.find(s => s.key === key)?.titlePh;
  const hintPhFor = (key: string) => HINT_PH[family]?.[`${scope}:${key}`] ?? sections.find(s => s.key === key)?.hint;
  const [tips, setTips] = useState<Tip[]>([]);
  const [sec, setSec] = useState(sections[0].key); // composer's target section
  const [title, setTitle] = useState(''); // required short headline for new tips
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // Which section cards have their "+N more" overflow revealed (keyed by section).
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  // Open photo viewer for a tapped tip thumbnail (paged across that author's set).
  const [lbx, setLbx] = useState<{ photos: FieldPhoto[]; index: number; credit: string } | null>(null);
  // Which section CARDS are expanded (the accordion). Controlled — tips load
  // async, so defaultValue can't know which sections have content. null = not
  // yet initialized; set ONCE per target when the tips fetch first resolves:
  // cards with tips open, empty ones closed. After that it belongs to the user
  // — the auth-change refetch must never reshuffle their toggles, hence the
  // one-shot ref.
  const [openSecs, setOpenSecs] = useState<string[] | null>(null);
  const openInit = useRef(false);
  // Consensus synopses by section key. null = not loaded yet (the one-shot
  // auto-open below waits for BOTH fetches); {} once resolved, even on error.
  const [synopses, setSynopses] = useState<Record<string, Synopsis> | null>(null);
  const [tipsLoaded, setTipsLoaded] = useState(false);
  // No reset effect: callers pass a `key` keyed on scope+targetId, so a target
  // change remounts this component and every piece of state resets with it.

  // Load tips for this target (client-only; re-runs if the target changes, and
  // on auth change — `mine` and `myVote` depend on who's asking).
  useEffect(() => {
    if (!targetId) return;
    let alive = true;
    api()
      .tips.list.query({ scope, targetId })
      .then(data => {
        if (!alive) return;
        setTips(data);
        setTipsLoaded(true);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [scope, targetId, user?.id]);

  // Load the fan-consensus synopses (derived editorial — no auth dependency).
  // Resolves to {} on any failure so the auto-open below never stalls on it.
  useEffect(() => {
    if (!targetId) return;
    let alive = true;
    api()
      .venues.sectionSynopses.query({ scope, targetId })
      .then(data => {
        if (!alive) return;
        const map: Record<string, Synopsis> = {};
        for (const s of data as Synopsis[]) map[s.section] = s;
        setSynopses(map);
      })
      .catch(() => {
        if (alive) setSynopses({});
      });
    return () => {
      alive = false;
    };
  }, [scope, targetId]);

  // One-shot auto-open once both fetches have resolved: cards with tips OR a
  // synopsis open, empty ones closed. After that the toggles belong to the user
  // (see openSecs above).
  useEffect(() => {
    if (openInit.current || !tipsLoaded || synopses === null) return;
    openInit.current = true;
    const withContent = new Set(tips.map(t => t.section));
    for (const k of Object.keys(synopses)) withContent.add(k);
    setOpenSecs(sections.filter(s => withContent.has(s.key)).map(s => s.key));
  }, [tipsLoaded, synopses, tips, sections]);

  // Tips render individually now, sorted pinned/verified-first, then by net score
  // (ups minus downs), then recency. Votes mutate `tips` optimistically, so the
  // order reshuffles live as arrows are pressed. Alongside, bind a best-effort
  // photo to each tip: the author's field-report photos for this venue (the only
  // photo source we have — no per-tip column), a per-author cursor handing each of
  // an author's tips a distinct frame. Almost every venue/event has none → the tip
  // renders text-only. Never fabricated.
  const { bySection, photoOf, pinnedIds } = useMemo(() => {
    const out: Record<string, Tip[]> = {};
    for (const t of tips) (out[t.section] ||= []).push(t);
    const photoOf: Record<string, FieldPhoto | null> = {};
    // One pinned tip per section: the top verified/official voice (by net votes).
    // Everyone else — including that voice's other tips — sorts by votes.
    const pinnedIds = new Set<string>();
    for (const k in out) {
      let lead: Tip | null = null;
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
      // Per author in this section, a queue of their photos with section-matching
      // categories first; shift one off per tip so each of an author's tips gets a
      // distinct, on-topic frame.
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

  // Fresh composer for its next open. Called from the two paths that close it —
  // cancel and a successful post — which are the only ways `composerOpen` goes
  // false: both parents (venue.tsx, game.tsx) close it solely via onComposerClose.
  const resetComposer = () => {
    setDraft('');
    setTitle('');
    setErr(null);
    setSec(sections[0].key);
  };

  const submit = async () => {
    const text = draft.trim();
    const head = title.trim();
    if (!text || !head || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const data = await api().tips.add.mutate({ scope, targetId, section: sec, title: head, body: text });
      setTips(data);
      resetComposer();
      onComposerClose?.();
      onTipPosted?.();
      // Posting into a collapsed (likely empty) card must not hide the result.
      setOpenSecs(p => {
        const cur = p ?? [];
        return cur.includes(sec) ? cur : [...cur, sec];
      });
    } catch {
      setErr('Network error. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const remove = (t: Tip) => {
    setTips(prev => prev.filter(x => x.id !== t.id)); // optimistic
    api()
      .tips.remove.mutate({ id: t.id, scope, targetId })
      .then(data => setTips(data))
      .catch(() => {});
  };

  // Up/down vote on a tip: same press toggles off, the other flips. Works
  // signed-out (the server keys anonymous votes on a device cookie).
  // Optimistic counts, reconciled from the server response.
  const vote = (t: Tip, dir: 1 | -1) => {
    const next = t.myVote === dir ? 0 : dir;
    const apply = (x: Tip, up: number, down: number, myVote: number) => ({ ...x, up, down, myVote });
    setTips(prev =>
      prev.map(x =>
        x.id !== t.id
          ? x
          : apply(
              x,
              x.up + (next === 1 ? 1 : 0) - (x.myVote === 1 ? 1 : 0),
              x.down + (next === -1 ? 1 : 0) - (x.myVote === -1 ? 1 : 0),
              next
            )
      )
    );
    api()
      .tips.vote.mutate({ tipId: t.id, vote: next })
      .then(d => {
        setTips(prev => prev.map(x => (x.id !== t.id ? x : apply(x, d.up, d.down, d.myVote))));
      })
      .catch(() => {
        setTips(prev => prev.map(x => (x.id !== t.id ? x : apply(x, t.up, t.down, t.myVote))));
      });
  };

  // One tip as a "media object": the author's bound photo (when there is one) on
  // the left, their words + attribution + vote pill on the right. No photo → a
  // clean full-width text row (the mockup's .nophoto state).
  const renderTip = (t: Tip) => {
    const photo = photoOf[t.id];
    const pinned = pinnedIds.has(t.id);
    return (
      <div
        key={t.id}
        className={cn(
          'grid items-start gap-4 border-t border-dashed border-[#e0ddcf] py-4 first:border-t-0',
          photo ? 'grid-cols-[112px_1fr]' : 'grid-cols-[1fr]'
        )}
      >
        {photo ? (
          <button
            type="button"
            className="group relative block aspect-[4/3] cursor-pointer overflow-hidden rounded-[9px] border-2 border-ink p-0 shadow-punch"
            aria-label={`View photo: ${photo.area}`}
            onClick={() => {
              const ps = photosForAuthor(scope, targetId, t.author);
              const i = Math.max(0, ps?.findIndex(x => x.src === photo.src) ?? 0);
              setLbx({ photos: ps?.length ? ps : [photo], index: i, credit: t.author });
            }}
          >
            <img
              className="block h-full! w-full object-cover transition-transform duration-150 group-hover:scale-105"
              src={photo.src}
              alt={photo.area}
              loading="lazy"
              decoding="async"
            />
            <span className="absolute bottom-1.5 left-1.5 rounded-[3px] border-[1.5px] border-ink bg-brand px-1.5 py-[2px] font-sans text-[8px] font-extrabold tracking-[.5px] whitespace-nowrap text-ink uppercase">
              {photo.area}
            </span>
          </button>
        ) : null}
        <div className="min-w-0">
          <div className="mb-[5px] flex flex-wrap items-center gap-[7px]">
            {avatarEl(t.id, t.author, t.avatar, !!t.verified, 24, 9, 'border-[1.5px] border-ink')}
            <span className="text-[12px] font-extrabold tracking-[.2px] text-ink uppercase">{t.author}</span>
            {t.verified ? (
              <span
                className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-ink text-[9px] leading-none font-black text-brand"
                title="Verified"
                aria-label="Verified"
              >
                ✓
              </span>
            ) : null}
            {pinned ? (
              <span className="rounded-[4px] border border-[#e7dca0] bg-tip px-[5px] py-px text-[8.5px] font-extrabold tracking-[.5px] text-gold uppercase">
                Pinned
              </span>
            ) : (
              <span className="text-[11px] font-semibold text-[#a3a091]">{timeAgo(t.createdAt)}</span>
            )}
            {t.mine ? (
              <Button
                variant="ghost"
                className="ml-auto h-auto flex-none cursor-pointer rounded-none px-[2px] py-0 text-[17px] leading-none font-normal text-[#bbb] hover:bg-transparent hover:text-danger"
                aria-label="Delete tip"
                onClick={() => remove(t)}
              >
                ×
              </Button>
            ) : null}
          </div>
          {t.title ? (
            <div className="mb-[3px] text-[15px] leading-[1.3] font-extrabold text-ink [overflow-wrap:anywhere]">
              {t.title}
            </div>
          ) : null}
          <div className="text-[14.5px] leading-[1.48] font-medium whitespace-pre-wrap text-[#2a2a2a] [overflow-wrap:anywhere]">
            {t.body}
          </div>
          <div className="mt-2 flex items-end gap-2.5">
            <span className="inline-flex max-w-max items-center self-start overflow-hidden rounded-full border-[1.5px] border-[rgba(20,20,20,.13)]">
              <Button
                type="button"
                variant="ghost"
                className={voteBtnCls(t.myVote === 1, 'up')}
                aria-label="Upvote tip"
                aria-pressed={t.myVote === 1}
                title="Helpful"
                onClick={() => vote(t, 1)}
              >
                ▲
              </Button>
              <span
                className="min-w-4 px-[2px] text-center text-[11.5px] font-extrabold text-[#3a3a34]"
                title={`${t.up} up · ${t.down} down`}
              >
                {t.up - t.down}
              </span>
              <Button
                type="button"
                variant="ghost"
                className={voteBtnCls(t.myVote === -1, 'down')}
                aria-label="Downvote tip"
                aria-pressed={t.myVote === -1}
                title="Not helpful"
                onClick={() => vote(t, -1)}
              >
                ▼
              </Button>
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="font-sans [line-height:normal]">
      {composerOpen ? (
        <div className="mt-2 mb-3.5 rounded-[10px] border-2 border-[#141414] bg-white px-4 py-3.5">
          <div className="mb-2.5">
            <NativeSelect
              className="h-auto cursor-pointer rounded-[8px] border-2 border-[#141414] bg-white py-2 pr-8 pl-2.5 font-sans text-[13px] font-bold text-[#141414] shadow-none [line-height:normal]"
              value={sec}
              onChange={e => setSec(e.target.value)}
              aria-label="Tip section"
            >
              {sections.map(s => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </NativeSelect>
          </div>
          {/* Required headline: the short label a fan's guide shows instead of the
              full story ("7 train to the stadium"). First field → takes the focus. */}
          <Input
            className="mb-2.5 h-auto rounded-[8px] border-2 border-[#141414] bg-white px-[11px] py-[9px] font-sans text-[13.5px] font-bold text-[#141414] shadow-none [line-height:normal] focus-visible:border-[#caa800] focus-visible:ring-0 md:text-[13.5px]"
            maxLength={60}
            autoFocus
            placeholder={titlePhFor(sec)}
            aria-label="Tip title"
            value={title}
            onChange={e => setTitle(e.target.value)}
          />
          <Textarea
            className="field-sizing-fixed min-h-0 w-full resize-y rounded-[8px] border-2 border-[#141414] bg-white px-[11px] py-[9px] font-sans text-[13.5px] font-medium text-[#141414] shadow-none [line-height:normal] focus-visible:border-[#caa800] focus-visible:ring-0 md:text-[13.5px]"
            rows={3}
            maxLength={500}
            placeholder={hintPhFor(sec)}
            value={draft}
            onChange={e => setDraft(e.target.value)}
          />
          {err ? <div className="mt-1.5 text-[12px] font-bold text-[#c0392b]">{err}</div> : null}
          <div className="mt-2 flex justify-end gap-2">
            <Button
              variant="ghost"
              className="h-auto cursor-pointer px-2.5 py-2 font-sans text-[12.5px] font-bold text-[#888] hover:bg-transparent hover:text-[#141414]"
              onClick={() => {
                resetComposer();
                onComposerClose?.();
              }}
            >
              {cancelLabel}
            </Button>
            <Button
              variant="brand"
              className="h-auto cursor-pointer rounded-[8px] px-4 py-[9px] font-sans text-[12.5px] tracking-[.4px] text-[#111]"
              disabled={busy || !draft.trim() || !title.trim()}
              onClick={submit}
            >
              {busy ? 'Posting…' : 'Post tip'}
            </Button>
          </div>
        </div>
      ) : null}

      {/* Section cards as an accordion in TWO INDEPENDENT columns (masonry-ish):
          collapsing a card lets the cards below it in the same column slide up,
          instead of holding the row height of its open neighbor. Radix passes
          accordion state via context, so items compose fine inside the column
          wrappers. Cards distribute round-robin (evens left, odds right) to
          keep the old row-major reading order; on phones the wrappers become
          display:contents and each card's `order: i` restores the flat
          interleaved order in the single column. Controlled open state — see
          openSecs above. */}
      <Accordion
        type="multiple"
        value={openSecs ?? []}
        onValueChange={setOpenSecs}
        className="mt-2 grid grid-cols-2 items-start gap-[30px] max-[860px]:grid-cols-1 max-[860px]:gap-6"
      >
        {[0, 1].map(col => (
          <div key={col} className="grid content-start gap-[30px] max-[860px]:contents">
            {sections.map((s, i) => {
              if (i % 2 !== col) return null;
              const list = bySection[s.key] || [];
              const syn = synopses?.[s.key] ?? null;
              const authors = uniqueAuthors(list);
              const isExp = !!expanded[s.key];
              const shown = isExp ? list : list.slice(0, 3);
              const rest = list.slice(3);
              const restAuthors = uniqueAuthors(rest);
              return (
                // last:border-b-2 restores the bottom border the base item's
                // last:border-b-0 would strip from each column's final card.
                // `order: i` is inert inside a column (evens/odds already ascend) but
                // restores the flat interleave when the wrappers go display:contents.
                <AccordionItem
                  key={s.key}
                  value={s.key}
                  style={{ order: i }}
                  className="overflow-hidden rounded-[16px] border-2 border-ink bg-cream shadow-punch-lg last:border-b-2"
                >
                  {/* Radix's AccordionHeader renders the h3, so the title is a span.
                [&>svg]: variants restyle the baked-in chevron (size-4 muted). */}
                  <AccordionTrigger className="cursor-pointer items-center gap-[14px] rounded-none px-[26px] py-[18px] hover:no-underline data-[state=open]:pb-1 max-[860px]:px-5 [&>svg]:size-6 [&>svg]:flex-none [&>svg]:translate-y-0 [&>svg]:text-ink">
                    <span className="m-0 font-display text-[clamp(28px,3.2vw,38px)] leading-[.92] tracking-[.5px] text-ink uppercase">
                      {s.label}
                    </span>
                    <span className="ml-auto flex flex-col items-end gap-1.5">
                      <span className="text-[11px] font-extrabold tracking-[.6px] text-muted uppercase">
                        {list.length} {list.length === 1 ? 'tip' : 'tips'} · {authors.length}{' '}
                        {authors.length === 1 ? 'fan' : 'fans'}
                      </span>
                      {authors.length ? (
                        <span className="flex pl-2">
                          {authors
                            .slice(0, 5)
                            .map(a =>
                              avatarEl(
                                (a.verified ? 'v:' : 'u:') + a.author,
                                a.author,
                                a.avatar,
                                a.verified,
                                26,
                                9,
                                '-ml-2 border-2 border-cream shadow-[0_0_0_1.5px_var(--color-ink)]'
                              )
                            )}
                        </span>
                      ) : null}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent className="px-[26px] pt-1.5 pb-[24px] max-[860px]:px-5">
                    {syn ? <SynopsisBlock s={syn} /> : null}
                    {list.length ? (
                      <>
                        {shown.map(renderTip)}
                        {rest.length ? (
                          <div className="border-t-[1.5px] border-ink pt-4">
                            <button
                              type="button"
                              onClick={() => setExpanded(p => ({ ...p, [s.key]: !isExp }))}
                              className="inline-flex cursor-pointer items-center gap-2 rounded-full border-[1.5px] border-[#e7dca0] bg-tip px-3.5 py-[7px] font-sans text-[12px] font-extrabold tracking-[.5px] text-ink uppercase"
                            >
                              {isExp ? (
                                'Show less ←'
                              ) : (
                                <>
                                  <span className="mr-0.5 inline-flex pl-1.5">
                                    {restAuthors
                                      .slice(0, 4)
                                      .map(a =>
                                        avatarEl(
                                          (a.verified ? 'v:' : 'u:') + a.author,
                                          a.author,
                                          a.avatar,
                                          a.verified,
                                          20,
                                          7,
                                          '-ml-1.5 border-[1.5px] border-tip shadow-[0_0_0_1px_var(--color-ink)]'
                                        )
                                      )}
                                  </span>
                                  +{rest.length} more {rest.length === 1 ? 'tip' : 'tips'} from fans →
                                </>
                              )}
                            </button>
                          </div>
                        ) : null}
                      </>
                    ) : (
                      <div className="flex items-center gap-2 border-t border-dashed border-[#ddd] pt-[11px] text-[12.5px] font-bold text-[#999]">
                        <span className="h-[7px] w-[7px] flex-none rounded-full bg-brand" /> No tips yet. Be the first.
                      </div>
                    )}
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </div>
        ))}
      </Accordion>

      {lbx ? (
        <PhotoLightbox
          photos={lbx.photos}
          index={lbx.index}
          credit={lbx.credit}
          onIndex={index => setLbx({ ...lbx, index })}
          onClose={() => setLbx(null)}
        />
      ) : null}
    </div>
  );
}
