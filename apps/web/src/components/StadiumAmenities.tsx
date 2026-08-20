import { useEffect, useMemo, useState } from 'react';
import { container } from '../lib/ui';
import { cn } from '@/lib/utils';
import { cachedQuery } from '../lib/dataCache';
import { SPORTS } from '../lib/sports';
import type { League } from '../lib/sports';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { api } from '../lib/trpcClient';

// In-stadium amenity intel (restrooms, food, charging, gates by concourse +
// nearest section) — curated editorial from official venue guides, seeded by
// scripts/build-venue-amenities.mjs. Honest like ExpertNotes: the whole band
// renders nothing until a venue has curated rows. Venues with enough placed
// data additionally get the schematic concourse diagram; everything always
// renders in the flat list (the degrade path for prose-only A-Z guides).
interface Amenity {
  id: string;
  type: string;
  name: string | null;
  level: string | null;
  levelRank: number | null;
  section: string | null;
  note: string | null;
  sourceUrl: string | null;
}

const TYPE_META: Record<string, { label: string; glyph: string }> = {
  restroom: { label: 'Restrooms', glyph: '🚻' },
  food: { label: 'Food', glyph: '🍔' },
  drink: { label: 'Drinks', glyph: '🥤' },
  charging: { label: 'Charging', glyph: '🔌' },
  gate: { label: 'Gates', glyph: '🚪' },
  'guest-services': { label: 'Guest services', glyph: 'ℹ️' },
  'first-aid': { label: 'First aid', glyph: '⛑️' },
  atm: { label: 'ATM / cash', glyph: '💳' },
  water: { label: 'Water', glyph: '💧' },
  merch: { label: 'Merch', glyph: '🧢' },
  other: { label: 'More', glyph: '📍' },
};
const TYPE_ORDER = Object.keys(TYPE_META);
const meta = (t: string) => TYPE_META[t] ?? TYPE_META.other;
const NO_AMENITIES: Amenity[] = [];

// Diagram gate — mirrored in scripts/build-venue-amenities.mjs (review JSON
// `diagram` flag): schematic only when it won't look embarrassingly empty.
const MIN_LEVELS = 2;
const MIN_PLACED = 5;
const MAX_RINGS = 4;

// Replicates WhatToKnow's local sportFamily(): collapse tenant leagues to the
// sport that decides the center-glyph of the schematic.
function centerGlyph(leagues?: League[]): { glyph: string; fill: string } {
  const sports = new Set((leagues ?? []).map(l => SPORTS[l]?.sport).filter(Boolean));
  const one =
    sports.size === 1
      ? [...sports][0]
      : sports.size === 2 && sports.has('Basketball') && sports.has('Hockey')
        ? 'arena'
        : 'generic';
  switch (one) {
    case 'Baseball':
      return { glyph: '⚾', fill: '#e3eeda' };
    case 'Football':
      return { glyph: '🏈', fill: '#e3eeda' };
    case 'Basketball':
      return { glyph: '🏀', fill: '#f3e9dc' };
    case 'Hockey':
      return { glyph: '🏒', fill: '#e4edf4' };
    case 'arena':
      return { glyph: '🏟', fill: '#ececec' };
    default:
      return { glyph: '🏟', fill: '#ececec' };
  }
}

// Sections number sequentially around the bowl, so sorting by leading integer
// preserves real-world adjacency; non-numeric ("Suite A") sort after, A-Z.
function secNum(s: string): number {
  const n = parseInt(s.replace(/^\D*/, ''), 10);
  return Number.isFinite(n) ? n : Number.MAX_SAFE_INTEGER;
}
const bySection = (a: string, b: string) => secNum(a) - secNum(b) || a.localeCompare(b);

// Section header trio — mirrors the local consts in routes/venue.tsx.
const eyebrowCls =
  'mb-[11px] inline-flex items-center gap-[9px] text-[12.5px] font-extrabold tracking-[1.2px] text-black uppercase';
const sheadCls = 'font-display text-[clamp(28px,3.6vw,40px)] leading-none tracking-[.5px] text-ink-soft uppercase';
const ssubCls = 'mb-[26px] text-[14px] font-semibold tracking-[.5px] text-muted uppercase';

export function StadiumAmenities({
  venueId,
  venueName,
  leagues,
}: {
  venueId: string;
  venueName: string;
  leagues: League[];
}) {
  // Both the payload and the chip selection are stored under the venue they
  // belong to, so a venue change empties them during render rather than through
  // a reset effect (which would first paint the previous venue's rows).
  const [fetched, setFetched] = useState<{
    venueId: string;
    officialMapUrl: string | null;
    amenities: Amenity[];
  } | null>(null);
  const [filterState, setFilterState] = useState<{ venueId: string; value: string } | null>(null);

  const data = fetched?.venueId === venueId ? fetched : null;
  // Adjust-during-render: drop the previous venue's chip selection outright so it
  // cannot resurface when the fan navigates back to that venue.
  if (filterState && filterState.venueId !== venueId) setFilterState(null);
  const filter = filterState?.value ?? 'all';
  const setFilter = (value: string) => setFilterState({ venueId, value });

  useEffect(() => {
    if (!venueId) return;
    let alive = true;
    cachedQuery(`amenities:${venueId}`, () => api().venues.amenities.query({ venueId }))
      .then(r => {
        if (alive) setFetched({ venueId, ...r });
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [venueId]);

  const rows = useMemo(() => data?.amenities ?? NO_AMENITIES, [data]);
  const typesPresent = useMemo(() => TYPE_ORDER.filter(t => rows.some(r => r.type === t)), [rows]);
  const shown = filter === 'all' ? rows : rows.filter(r => r.type === filter);

  // Rings come from ALL rows (stable while filtering); markers from `shown`.
  const levels = useMemo(() => {
    const seen = new Map<number, string>();
    for (const r of rows) if (r.levelRank != null && r.level && !seen.has(r.levelRank)) seen.set(r.levelRank, r.level);
    return [...seen.entries()].sort((a, b) => a[0] - b[0]).map(([rank, label]) => ({ rank, label }));
  }, [rows]);
  const placed = rows.filter(r => r.levelRank != null && r.section);
  const hasDiagram = levels.length >= MIN_LEVELS && placed.length >= MIN_PLACED;

  if (!rows.length) return null;

  return (
    <section className="bg-white py-[48px]">
      <div className={container}>
        <div className={eyebrowCls}>In the stadium</div>
        <div className="flex flex-wrap items-end justify-between gap-x-[24px] gap-y-[8px]">
          <h2 className={sheadCls}>Find your way around</h2>
          {data?.officialMapUrl ? (
            /* `!` — the unlayered global `a { color: inherit }` beats layered color utilities */
            <a
              className="text-[13px] font-extrabold tracking-[.5px] text-ink-soft! uppercase underline hover:text-brand!"
              href={data.officialMapUrl}
              target="_blank"
              rel="noreferrer"
            >
              Official venue map ↗
            </a>
          ) : null}
        </div>
        <div className={ssubCls}>Restrooms, food, charging &amp; gates at {venueName}</div>

        <div className="mb-[22px] flex flex-wrap gap-[8px]">
          {['all', ...typesPresent].map(t => (
            <button
              key={t}
              type="button"
              onClick={() => setFilter(t)}
              className={cn(
                'cursor-pointer rounded-full border-2 border-ink-soft px-[13px] py-[5px] text-[12px] font-extrabold tracking-[.4px] uppercase transition-colors',
                filter === t ? 'bg-ink-soft text-white' : 'bg-white text-ink-soft hover:bg-brand'
              )}
            >
              {t === 'all' ? 'All' : `${meta(t).glyph} ${meta(t).label}`}
            </button>
          ))}
        </div>

        <div className={cn('grid gap-[36px]', hasDiagram && 'min-[900px]:grid-cols-[440px_1fr]')}>
          {hasDiagram ? <ConcourseDiagram levels={levels} amenities={shown} leagues={leagues} /> : null}
          <AmenityList levels={levels} amenities={shown} filterLabel={filter === 'all' ? null : meta(filter).label} />
        </div>
      </div>
    </section>
  );
}

// Schematic bowl: one decorative SVG ring per concourse level (innermost =
// level_rank 1), markers plotted per (level, section) as HTML buttons over the
// SVG — collision-free by construction since co-located amenities share one
// marker. Angles preserve section adjacency order, not real-world orientation.
function ConcourseDiagram({
  levels,
  amenities,
  leagues,
}: {
  levels: { rank: number; label: string }[];
  amenities: Amenity[];
  leagues: League[];
}) {
  const nRings = Math.min(levels.length, MAX_RINGS);
  const ringOf = (rank: number) => Math.min(rank, MAX_RINGS); // 5th+ level merges into the outermost ring
  const T = (185 - 80) / nRings; // ring thickness in a 400-unit viewBox

  const markers = useMemo(() => {
    // Group placed amenities by (ring, section) — one marker per spot.
    const groups = new Map<string, { ring: number; section: string; items: Amenity[] }>();
    for (const a of amenities) {
      if (a.levelRank == null || !a.section) continue;
      const ring = ringOf(a.levelRank);
      const key = `${ring}|${a.section}`;
      if (!groups.has(key)) groups.set(key, { ring, section: a.section, items: [] });
      groups.get(key)!.items.push(a);
    }
    // Per ring: distinct sections spread evenly around the circle, starting at
    // 12 o'clock, in section-number order.
    const byRing = new Map<number, { ring: number; section: string; items: Amenity[] }[]>();
    for (const g of groups.values()) {
      if (!byRing.has(g.ring)) byRing.set(g.ring, []);
      byRing.get(g.ring)!.push(g);
    }
    const out: { key: string; x: number; y: number; section: string; items: Amenity[] }[] = [];
    for (const [ring, gs] of byRing) {
      gs.sort((a, b) => bySection(a.section, b.section));
      const rMid = 80 + (ring - 0.5) * T;
      gs.forEach((g, i) => {
        const a = ((-90 + (i * 360) / gs.length) * Math.PI) / 180;
        out.push({
          key: `${ring}|${g.section}`,
          x: ((200 + rMid * Math.cos(a)) / 400) * 100,
          y: ((200 + rMid * Math.sin(a)) / 400) * 100,
          section: g.section,
          items: g.items,
        });
      });
    }
    return out;
  }, [amenities, T]); // `T` is derived from `nRings`, so it stands in for it

  const center = centerGlyph(leagues);
  const legend = levels
    .map((l, i) => (i >= MAX_RINGS ? null : l.label))
    .filter(Boolean)
    .join(' · ');
  const merged = levels.length > MAX_RINGS;

  return (
    <div>
      <div className="relative mx-auto aspect-square w-full max-w-[440px]">
        <svg viewBox="0 0 400 400" className="h-full w-full" aria-hidden="true">
          {Array.from({ length: nRings }, (_, i) => nRings - i).map(ring => (
            <circle
              key={ring}
              cx="200"
              cy="200"
              r={80 + ring * T}
              fill={ring % 2 ? '#f7f6f2' : '#ffffff'}
              stroke="#222"
              strokeWidth="2"
            />
          ))}
          <circle cx="200" cy="200" r="80" fill="#ffffff" stroke="#222" strokeWidth="2" />
          <circle cx="200" cy="200" r="70" fill={center.fill} stroke="#222" strokeWidth="2" />
          <text x="200" y="200" textAnchor="middle" dominantBaseline="central" fontSize="30">
            {center.glyph}
          </text>
        </svg>
        {markers.map(m => (
          <Popover key={m.key}>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={`Section ${m.section}`}
                className="absolute grid h-[30px] w-[30px] -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full border-2 border-ink-soft bg-white text-[13px] shadow-[2px_2px_0_#222] transition-colors hover:bg-brand"
                style={{ left: `${m.x}%`, top: `${m.y}%` }}
              >
                {meta(m.items[0].type).glyph}
                {m.items.length > 1 ? (
                  <span className="absolute -top-[5px] -right-[5px] grid h-[15px] w-[15px] place-items-center rounded-full bg-ink-soft text-[9px] font-extrabold text-white">
                    {m.items.length}
                  </span>
                ) : null}
              </button>
            </PopoverTrigger>
            <PopoverContent className="w-[260px] rounded-[8px] border-2 border-ink-soft p-3">
              <div className="mb-2 text-[12px] font-extrabold tracking-[.4px] text-muted uppercase">
                Sec {m.section} · {m.items[0].level}
              </div>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {m.items.map(a => (
                  <li key={a.id} className="text-[13.5px] leading-[1.4] text-[#2c2c2c]">
                    <span className="mr-1">{meta(a.type).glyph}</span>
                    <b>{a.name || meta(a.type).label}</b>
                    {a.note ? <span className="text-muted"> — {a.note}</span> : null}
                    {a.sourceUrl ? (
                      <a
                        className="ml-1.5 text-[12px] text-[#888]! hover:text-[#222]!"
                        href={a.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="source"
                      >
                        ↗
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            </PopoverContent>
          </Popover>
        ))}
      </div>
      <div className="mx-auto mt-[10px] max-w-[440px] text-center text-[12px] font-semibold text-muted">
        Rings, inner → outer: {legend}
        {merged ? ' (+ upper levels)' : ''}
        <br />
        Schematic — section positions are approximate. Check the official map for exact locations.
      </div>
    </div>
  );
}

// The flat list — always rendered; the only surface for rows without a
// level+section placement (gates, "throughout the stadium" facts).
function AmenityList({
  levels,
  amenities,
  filterLabel,
}: {
  levels: { rank: number; label: string }[];
  amenities: Amenity[];
  filterLabel: string | null;
}) {
  const groups = useMemo(() => {
    const byLevel = new Map<number | null, Amenity[]>();
    for (const a of amenities) {
      const k = a.levelRank ?? null;
      if (!byLevel.has(k)) byLevel.set(k, []);
      byLevel.get(k)!.push(a);
    }
    const label = (rank: number | null) =>
      rank == null ? 'Around the stadium' : levels.find(l => l.rank === rank)?.label || `Level ${rank}`;
    return [...byLevel.entries()]
      .sort((a, b) => (a[0] ?? Infinity) - (b[0] ?? Infinity))
      .map(([rank, items]) => ({
        key: String(rank),
        label: label(rank),
        items: items.sort((a, b) => bySection(a.section ?? '', b.section ?? '') || a.type.localeCompare(b.type)),
      }));
  }, [amenities, levels]);

  if (!amenities.length)
    return (
      <div className="text-[14px] font-semibold text-muted">
        No {filterLabel?.toLowerCase() ?? 'amenities'} listed here yet.
      </div>
    );

  return (
    <div className="flex flex-col gap-[18px]">
      {groups.map(g => (
        <div key={g.key}>
          <div className="mb-[8px] border-b-2 border-ink-soft pb-[5px] text-[12.5px] font-extrabold tracking-[.6px] text-ink-soft uppercase">
            {g.label}
          </div>
          <ul className="m-0 grid list-none grid-cols-1 gap-x-[24px] gap-y-[7px] p-0 min-[620px]:grid-cols-2">
            {g.items.map(a => (
              <li key={a.id} className="text-[14px] leading-[1.5] text-[#2c2c2c]">
                <span className="mr-1.5">{meta(a.type).glyph}</span>
                <b>{a.name || meta(a.type).label}</b>
                {a.section ? (
                  <span className="ml-1.5 text-[12.5px] font-bold tracking-[.3px] text-muted uppercase">
                    near Sec {a.section}
                  </span>
                ) : null}
                {a.note ? <span className="text-muted"> — {a.note}</span> : null}
                {a.sourceUrl ? (
                  <a
                    className="ml-1.5 text-[12px] text-[#888]! hover:text-[#222]!"
                    href={a.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label="source"
                  >
                    ↗
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
