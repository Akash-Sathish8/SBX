import { useMemo } from 'react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { container } from '../../lib/ui';
import { SPORTS, LEAGUES, type League } from '../../lib/sports';
import type { Venue } from '../../lib/espn';
import { StadiumCard, type NextGame } from './StadiumCard';
import type { VisitsState } from './useVisits';

// League-aware noun — "30 ballparks" is the bucket list for MLB fans.
export const LEAGUE_NOUN: Record<string, string> = { nfl: 'stadiums', mlb: 'ballparks', nba: 'arenas', nhl: 'arenas' };

// League tab (same brutalist pill as the venues page filter).
const pillCls = (on: boolean) =>
  cn(
    'h-auto cursor-pointer gap-[6px] rounded-[6px] border-[3px] border-ink-soft bg-white px-[14px] py-[8px] text-[13px] font-bold tracking-[.4px] text-ink-soft uppercase shadow-[4px_4px_0_#222] duration-100',
    'hover:-translate-x-px hover:-translate-y-px hover:bg-white hover:text-ink-soft hover:shadow-[5px_5px_0_#222]',
    'active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_#222]',
    on && 'bg-brand hover:bg-brand'
  );

// Shared empty list: `?? []` inline would hand the memo below a new array
// identity on every render while a league's venues are still loading.
const NO_VENUES: Venue[] = [];

export const visitedInLeague = (venues: Venue[], visited: Set<string>) =>
  venues.reduce((n, v) => n + (visited.has(v.id) ? 1 : 0), 0);

// The checklist proper: progress header + league tabs + tappable stadium grid.
// Anonymous and signed-in users share this — `visits` abstracts the difference.
export function StadiumChecklist({
  league,
  onLeague,
  byLeague,
  nextGames,
  visits,
  alerts,
  headerExtra,
}: {
  league: League;
  onLeague: (l: League) => void;
  byLeague: Record<string, Venue[]> | null; // keyed by pro league; null = loading
  nextGames: Record<string, NextGame>;
  visits: VisitsState;
  alerts?: { value: boolean; onChange: (v: boolean) => void }; // signed-in only
  headerExtra?: ReactNode; // e.g. the share button
}) {
  const venues = byLeague?.[league] ?? NO_VENUES;
  // Stable city A–Z — the visual state (color vs gray) carries "visited", so
  // cards never reshuffle under a tap.
  const sorted = useMemo(
    () => [...venues].sort((a, b) => (a.city || '').localeCompare(b.city || '') || a.name.localeCompare(b.name)),
    [venues]
  );
  // Buildings appearing on 2+ league lists (MSG hosts the Knicks AND Rangers)
  // get a "counts for both" badge. Per-league venue rows only carry that
  // league's teams, so this is derived from all four lists together.
  const crossLabels = useMemo(() => {
    const m = new Map<string, string[]>();
    if (byLeague) {
      for (const l of LEAGUES) {
        for (const v of byLeague[l] ?? []) m.set(v.id, [...(m.get(v.id) ?? []), SPORTS[l].label]);
      }
    }
    return m;
  }, [byLeague]);
  const done = visitedInLeague(venues, visits.visited);
  const total = venues.length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const noun = LEAGUE_NOUN[league] ?? 'stadiums';

  return (
    <>
      <section className="relative z-[5] bg-ink-soft pt-[40px] pb-[34px] text-white after:pointer-events-none after:absolute after:inset-0 after:content-[''] after:bg-[image:linear-gradient(rgba(255,255,255,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.05)_1px,transparent_1px)] after:bg-[size:32px_32px]">
        <div className={cn(container, 'relative z-[1]')}>
          <div className="mb-[14px] inline-flex items-center gap-[9px] rounded-[3px] bg-brand px-[13px] py-[6px] text-[13px] font-bold tracking-[1.4px] text-[#111] uppercase shadow-[4px_4px_0_#000]">
            The checklist · every {SPORTS[league].label} home ground
          </div>
          <div className="flex flex-wrap items-end justify-between gap-x-[26px] gap-y-[10px]">
            <h1 className="font-display text-[clamp(40px,6vw,72px)] leading-none tracking-[1px] text-white uppercase">
              My <span className="inline-block bg-brand px-[10px] text-[#111] shadow-[5px_5px_0_#000]">{noun}</span>
            </h1>
            <div
              className="font-display text-[clamp(34px,4.6vw,56px)] leading-none tracking-[1px] text-white"
              aria-label={`${done} of ${total} visited`}
            >
              {visits.hydrated && byLeague ? done : '–'}
              <span className="text-[#8a8a82]">/{total || '–'}</span>
            </div>
          </div>
          <div className="mt-[16px] flex items-center gap-[14px]">
            <Progress
              value={pct}
              className="h-[16px] flex-1 rounded-[4px] border-[3px] border-black bg-white/10 shadow-[4px_4px_0_#000]"
            />
            <span className="font-display text-[20px] tracking-[.5px] text-brand">{pct}%</span>
          </div>
          <div className="mt-[20px] flex flex-wrap items-center gap-[12px]">
            {LEAGUES.map(l => {
              const lv = byLeague?.[l] ?? [];
              const n = visitedInLeague(lv, visits.visited);
              return (
                <Button
                  key={l}
                  variant="outline"
                  className={pillCls(league === l)}
                  aria-pressed={league === l}
                  onClick={() => onLeague(l)}
                >
                  {SPORTS[l].label}
                  <b className="ml-[5px] font-display text-[16px] font-normal">
                    {byLeague && visits.hydrated ? `${n}/${lv.length}` : '–'}
                  </b>
                </Button>
              );
            })}
            {headerExtra}
          </div>
          {alerts ? (
            <label className="mt-[18px] flex w-fit cursor-pointer items-center gap-[10px] text-[13px] font-bold tracking-[.4px] text-[#d9d9d2] uppercase">
              <Switch checked={alerts.value} onCheckedChange={alerts.onChange} />
              Email me when there's a game at a {noun.replace(/s$/, '')} I'm missing
            </label>
          ) : null}
        </div>
      </section>

      <section className="py-[38px]">
        <div className={container}>
          {byLeague === null ? (
            <div className="px-[4px] py-[46px] text-[17px] font-semibold text-muted">Loading {noun}…</div>
          ) : (
            <div className="grid grid-cols-3 gap-[22px] max-[900px]:grid-cols-2 max-[600px]:gap-[14px]">
              {sorted.map(v => (
                <StadiumCard
                  key={v.id}
                  v={v}
                  visited={visits.visited.has(v.id)}
                  locked={visits.diary.has(v.id)}
                  rated={visits.diary.has(v.id)}
                  nextGame={nextGames[v.id]}
                  cross={crossLabels.get(v.id) ?? []}
                  onToggle={() => visits.toggle(v.id)}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
