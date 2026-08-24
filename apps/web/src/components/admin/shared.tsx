import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useVenues } from '../profile/useVenues';

// Mirror of the section catalogs in ../WhatToKnow.tsx (VENUE_SECTIONS /
// EVENT_SECTIONS) and packages/api/src/routers/admin.ts — keep all three lists
// in sync or recategorized tips vanish from the venue page.
export const SECTION_LABELS: Record<string, string> = {
  'getting-there': 'Getting there',
  tips: 'Insider tips',
  'best-seats': 'Best seats',
  food: 'Best food',
  before: 'Before the game',
  atmosphere: 'Atmosphere',
};
export const VENUE_SECTION_KEYS = ['getting-there', 'tips', 'best-seats', 'food', 'before', 'atmosphere'] as const;
export const EVENT_SECTION_KEYS = ['getting-there', 'tips', 'best-seats', 'before'] as const;

export const sectionLabel = (key: string) => SECTION_LABELS[key] ?? key;

export const fmtDate = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

export function VisibilityBadge({ visibility }: { visibility: string }) {
  return visibility === 'hidden' ? (
    <Badge className="border-2 border-[#111] bg-[#e2483d] font-extrabold text-white uppercase">Hidden</Badge>
  ) : (
    <Badge className="border-2 border-[#111] bg-white font-extrabold text-[#111] uppercase">Public</Badge>
  );
}

/** Debounce a fast-changing value (the admin search boxes). */
export function useDebounced<T>(value: T, ms = 300): T {
  const [out, setOut] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setOut(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return out;
}

/**
 * Venue typeahead for the content filters — the EditProfileModal favorites
 * pattern (Input + filtered picks), not the base-ui Combobox, which has no
 * in-repo precedent yet.
 */
export function VenueFilter({
  venueId,
  onChange,
}: {
  venueId: string | null;
  onChange: (venue: { id: string; name: string } | null) => void;
}) {
  const venues = useVenues();
  const [search, setSearch] = useState('');
  const selected = venueId ? venues.byId.get(venueId) : null;

  const matches = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return [...venues.byId.values()]
      .filter(v => v.name?.toLowerCase().includes(q))
      .sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''))
      .slice(0, 8);
  }, [search, venues]);

  if (selected) {
    return (
      <button
        className="flex h-9 cursor-pointer items-center gap-2 rounded-[7px] border-2 border-[#111] bg-brand px-3 text-[13px] font-extrabold"
        onClick={() => onChange(null)}
        title="Clear venue filter"
      >
        {selected.name} <span aria-hidden>×</span>
      </button>
    );
  }
  return (
    <div className="relative">
      <Input
        value={search}
        onChange={e => setSearch(e.target.value)}
        // Closing == clearing: the match list only renders while search is
        // non-empty, and typed text has no meaning except to pick a venue.
        onBlur={() => setSearch('')}
        onKeyDown={e => {
          if (e.key === 'Escape') setSearch('');
        }}
        placeholder="Filter by venue…"
        className="h-9 w-[220px] rounded-[7px] border-2 border-[#111] bg-white shadow-none focus-visible:ring-0"
      />
      {matches.length > 0 && (
        <div className="absolute top-[40px] left-0 z-40 w-[280px] overflow-hidden rounded-[7px] border-2 border-[#111] bg-white shadow-[5px_5px_0_#222]">
          {matches.map(v => (
            <button
              key={v.id}
              className={cn(
                'block w-full cursor-pointer px-3 py-2 text-left text-[13px] font-semibold',
                'hover:bg-brand'
              )}
              // mousedown, not click: it fires before the Input's blur clears
              // the list, so the pick isn't swallowed.
              onMouseDown={e => {
                e.preventDefault();
                setSearch('');
                onChange({ id: String(v.id), name: v.name ?? String(v.id) });
              }}
            >
              {v.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Prev/next pager under each admin table. */
export function Pager({
  offset,
  limit,
  total,
  onOffset,
}: {
  offset: number;
  limit: number;
  total: number;
  onOffset: (next: number) => void;
}) {
  if (total <= limit) return null;
  const from = offset + 1;
  const to = Math.min(offset + limit, total);
  return (
    <div className="flex items-center justify-between pt-3">
      <span className="text-[12px] font-bold text-[#6b6b6b] uppercase">
        {from}–{to} of {total}
      </span>
      <div className="flex gap-2">
        <PagerButton disabled={offset === 0} onClick={() => onOffset(Math.max(0, offset - limit))}>
          ← Prev
        </PagerButton>
        <PagerButton disabled={to >= total} onClick={() => onOffset(offset + limit)}>
          Next →
        </PagerButton>
      </div>
    </div>
  );
}

function PagerButton({
  disabled,
  onClick,
  children,
}: {
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'cursor-pointer rounded-[7px] border-2 border-[#111] bg-white px-3 py-1 text-[12px] font-extrabold uppercase',
        disabled ? 'cursor-default opacity-40' : 'hover:bg-brand'
      )}
    >
      {children}
    </button>
  );
}

export const adminCard = 'rounded-[10px] border-[3px] border-[#111] bg-white p-4 shadow-[6px_6px_0_#222]';
export const errBanner =
  'rounded-[7px] border-2 border-[#e2483d] bg-[#fdeceb] px-3 py-2 text-[13px] font-bold text-[#a3271e]';
