import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { cachedQuery } from '../lib/dataCache';
import type { League } from '../lib/sports';
import { api } from '../lib/trpcClient';

// Team W-L(-T) records + league rank, from /api/team-records (computed off
// completed regular-season games — no external standings feed). Answers Jack's
// "are these two good teams right now?" on game and team pages. `null` until
// loaded; leagues with no completed games (e.g. college today) stay empty and
// callers render nothing — never a fabricated record.

export interface TeamRecord {
  w: number;
  l: number;
  t: number;
  rank: number;
  teams: number;
}
export interface TeamRecordsPayload {
  season: number | null;
  records: Record<string, TeamRecord>;
}

export function useTeamRecords(league: League | undefined): TeamRecordsPayload | null {
  const [data, setData] = useState<TeamRecordsPayload | null>(null);
  useEffect(() => {
    if (!league) return;
    let alive = true;
    cachedQuery('team-records:' + league, () => api().teams.records.query({ league }))
      .then((r: any) => {
        if (alive) setData(r?.ok && r.data ? r.data : { season: null, records: {} });
      })
      .catch(() => {
        if (alive) setData({ season: null, records: {} });
      });
    return () => {
      alive = false;
    };
  }, [league]);
  return data;
}

// Multi-league variant for venues: MSG hosts the Knicks (NBA) and Rangers
// (NHL), so the "Home of" line needs records from two leagues at once.
export function useLeagueRecords(leagues: League[]): Record<string, TeamRecordsPayload> {
  const [map, setMap] = useState<Record<string, TeamRecordsPayload>>({});
  const key = [...new Set(leagues)].sort().join(',');
  useEffect(() => {
    if (!key) return;
    let alive = true;
    Promise.all(
      key.split(',').map(l =>
        cachedQuery('team-records:' + l, () => api().teams.records.query({ league: l }))
          .then((r: any) => [l, r?.ok && r.data ? r.data : { season: null, records: {} }] as const)
          .catch(() => [l, { season: null, records: {} }] as const)
      )
    ).then(pairs => {
      if (alive) setMap(Object.fromEntries(pairs));
    });
    return () => {
      alive = false;
    };
  }, [key]);
  return map;
}

export const fmtRecord = (r: TeamRecord) => `${r.w}-${r.l}${r.t ? `-${r.t}` : ''}`;
const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? 'th');
};

// Compact record line: "54-42 · 4th of 30". `tone` matches the dark heroes it
// sits in; the tooltip carries the season + method so the number stays honest.
export function TeamRecordLine({
  rec,
  season,
  className,
  tone = 'dark',
}: {
  rec?: TeamRecord | null;
  season?: number | null;
  className?: string;
  tone?: 'dark' | 'light';
}) {
  if (!rec) return null;
  return (
    <span
      className={cn(
        'inline-flex items-baseline gap-[7px] font-sans text-[13px] font-bold tracking-[.4px] uppercase',
        tone === 'dark' ? 'text-[rgba(255,255,255,.8)]' : 'text-muted',
        className
      )}
      title={`${season ?? ''} regular season · ${ordinal(rec.rank)} of ${rec.teams} by win %`}
    >
      <b
        className={cn(
          'font-display text-[15px] font-normal tracking-[.5px]',
          tone === 'dark' ? 'text-brand' : 'text-ink-soft'
        )}
      >
        {fmtRecord(rec)}
      </b>
      <span>
        {ordinal(rec.rank)} of {rec.teams}
      </span>
    </span>
  );
}
