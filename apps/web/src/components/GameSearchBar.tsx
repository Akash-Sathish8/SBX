import { useMemo, useState } from 'react';
import { CalendarIcon, SearchIcon, XIcon } from 'lucide-react';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/lib/useIsMobile';
import { matchText } from './GameRow';
import type { Game } from '../lib/espn';

// Shared game-finder for the log pickers (/rank Step 2 + the venue "+ Log a
// game" dialog). Both a 5-year played-game list, so a fan needs to FIND the one
// game they attended — by typing (opponent, venue, city, or a date word) or by
// picking a day from a calendar that only lights up days with games. The filter
// itself is a pure export the pickers call; this component is just the input +
// calendar UI that drives it.

const MON_SHORT = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MON_LONG = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const WD_LONG = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

// A game's LOCAL calendar day (YYYY-MM-DD). The row date chips already render
// from local Date parts, so keying the calendar + day-filter the same way keeps
// them in agreement — and a game near midnight UTC, or the second half of an MLB
// doubleheader, buckets under the day a fan would say they went.
function dateKey(d: Date): string {
  return isNaN(d.getTime())
    ? ''
    : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function gameDayKey(iso: string): string {
  return dateKey(new Date(iso));
}
function keyToDate(key: string | null): Date | undefined {
  if (!key) return undefined;
  const [y, m, d] = key.split('-').map(Number);
  return y ? new Date(y, m - 1, d) : undefined;
}
const fmtChip = (key: string) => {
  const d = keyToDate(key);
  return d
    ? `${MON_SHORT[d.getMonth()][0].toUpperCase()}${MON_SHORT[d.getMonth()].slice(1)} ${d.getDate()}, ${d.getFullYear()}`
    : '';
};

// The searchable text for a game: its teams/venue/city/league (matchText) plus
// date words, so "jul 12", "july", "2026", or "saturday" all hit.
function haystack(g: Game): string {
  const d = new Date(g.date);
  const words: string[] = [];
  if (!isNaN(d.getTime())) {
    const mo = MON_SHORT[d.getMonth()],
      moL = MON_LONG[d.getMonth()],
      day = d.getDate();
    words.push(WD_LONG[d.getDay()], mo, moL, String(day), String(d.getFullYear()), `${mo} ${day}`, `${moL} ${day}`);
  }
  return `${matchText(g)} ${words.join(' ')}`;
}

// PURE: narrow a pre-sorted game list by a text query AND/OR a picked day. Both
// compose; input order is preserved (callers pass desc).
export function filterGames(games: Game[], q: string, day: string | null): Game[] {
  let out = games;
  if (day) out = out.filter(g => gameDayKey(g.date) === day);
  const needle = q.trim().toLowerCase();
  if (needle) out = out.filter(g => haystack(g).includes(needle));
  return out;
}

export function GameSearchBar({
  games,
  q,
  day,
  onQ,
  onDay,
  placeholder = 'Search opponent, venue, or city…',
}: {
  games: Game[];
  q: string;
  day: string | null;
  onQ: (q: string) => void;
  onDay: (day: string | null) => void;
  placeholder?: string;
}) {
  const [calOpen, setCalOpen] = useState(false);

  // Days that have a game — the only selectable calendar days (cheap Set lookup
  // in the disabled matcher). Plus the date span for the month/year dropdowns.
  const { gameDays, min, max, newest } = useMemo(() => {
    const set = new Set<string>();
    let lo = Infinity,
      hi = -Infinity;
    for (const g of games) {
      const k = gameDayKey(g.date);
      if (k) set.add(k);
      const t = new Date(g.date).getTime();
      if (!isNaN(t)) {
        if (t < lo) lo = t;
        if (t > hi) hi = t;
      }
    }
    return {
      gameDays: set,
      min: isFinite(lo) ? new Date(lo) : undefined,
      max: isFinite(hi) ? new Date(hi) : undefined,
      newest: isFinite(hi) ? new Date(hi) : undefined,
    };
  }, [games]);

  const selected = keyToDate(day);
  const isMobile = useIsMobile();

  const dateBtnCls = cn(
    'h-auto flex-none cursor-pointer gap-[8px] rounded-md border-[3px] border-ink-soft bg-white px-[14px] py-[9px] text-[14px] font-extrabold uppercase tracking-[.4px] text-ink-soft shadow-[4px_4px_0_0_#222222] hover:bg-white hover:text-ink-soft',
    day && 'bg-brand hover:bg-brand'
  );
  const clearX = day ? (
    <span
      role="button"
      tabIndex={0}
      aria-label="Clear date"
      className="ml-[2px] inline-flex cursor-pointer p-[4px] -m-[4px] text-ink-soft hover:text-danger"
      onClick={e => {
        e.stopPropagation();
        onDay(null);
      }}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.stopPropagation();
          onDay(null);
        }
      }}
    >
      <XIcon className="h-[15px] w-[15px]" />
    </span>
  ) : null;
  const calendar = (
    <Calendar
      mode="single"
      captionLayout="dropdown"
      startMonth={min}
      endMonth={max}
      defaultMonth={selected ?? newest}
      selected={selected}
      onSelect={d => {
        onDay(d ? dateKey(d) : null);
        setCalOpen(false);
      }}
      disabled={d => !gameDays.has(dateKey(d))}
      modifiers={{ hasGame: d => gameDays.has(dateKey(d)) }}
      modifiersClassNames={{ hasGame: 'font-extrabold text-ink-soft' }}
      // finger-sized day cells when the calendar is inline on a phone
      className={isMobile ? 'mx-auto bg-transparent [--cell-size:2.6rem]' : undefined}
    />
  );

  return (
    <div className="mb-[16px]">
      <div className="flex items-stretch gap-[10px] max-md:flex-col">
        <Label className="flex min-w-0 flex-1 items-center gap-[9px] rounded-md border-[3px] border-ink-soft bg-white px-[14px] py-[9px] font-normal leading-normal shadow-[4px_4px_0_0_#222222]">
          <SearchIcon className="h-4 w-4 flex-none text-ink-soft opacity-70" />
          <Input
            value={q}
            onChange={e => onQ(e.target.value)}
            placeholder={placeholder}
            aria-label="Search games"
            className="h-auto w-full rounded-none border-0 bg-transparent p-0 text-[16px] font-semibold text-ink-soft shadow-none placeholder:font-medium placeholder:text-[#9a9a9a] focus-visible:ring-0 md:text-[16px]"
          />
          {q ? (
            <Button
              variant="ghost"
              className="h-auto flex-none cursor-pointer rounded-none p-0 text-[#bbb] hover:bg-transparent hover:text-danger"
              aria-label="Clear search"
              onClick={() => onQ('')}
            >
              <XIcon className="h-4 w-4" />
            </Button>
          ) : null}
        </Label>

        {isMobile ? (
          // Phones: the Date button expands the calendar inline below the bar —
          // no popover to clip against a small viewport, no portal-in-drawer.
          <Button
            variant="outline"
            aria-label="Pick a date"
            aria-expanded={calOpen}
            className={dateBtnCls}
            onClick={() => setCalOpen(o => !o)}
          >
            <CalendarIcon className="h-4 w-4 flex-none" />
            {day ? fmtChip(day) : 'Date'}
            {clearX}
          </Button>
        ) : (
          <Popover open={calOpen} onOpenChange={setCalOpen}>
            <PopoverTrigger asChild>
              <Button variant="outline" aria-label="Pick a date" className={dateBtnCls}>
                <CalendarIcon className="h-4 w-4 flex-none" />
                {day ? fmtChip(day) : 'Date'}
                {clearX}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              align="end"
              className="z-[60] w-auto rounded-[10px] border-[3px] border-ink-soft bg-white p-3 shadow-[6px_6px_0_0_#222222] [&_[data-selected-single=true]]:!bg-brand [&_[data-selected-single=true]]:!text-[#111]"
            >
              {calendar}
            </PopoverContent>
          </Popover>
        )}
      </div>

      {isMobile && calOpen ? (
        <div className="mt-[10px] rounded-[10px] border-[3px] border-ink-soft bg-white p-2 shadow-[4px_4px_0_0_#222222] [&_[data-selected-single=true]]:!bg-brand [&_[data-selected-single=true]]:!text-[#111]">
          {calendar}
        </div>
      ) : null}
    </div>
  );
}
