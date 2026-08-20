import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { cn } from '@/lib/utils';
import { container } from '../../lib/ui';
import { cachedQuery } from '../../lib/dataCache';
import { useAuth } from '../auth/AuthProvider';
import { SPORTS, LEAGUES } from '../../lib/sports';
import type { Venue } from '../../lib/espn';
import { useVisits } from './useVisits';
import { LEAGUE_NOUN, visitedInLeague } from './StadiumChecklist';
import { api } from '../../lib/trpcClient';

const bandCta =
  'h-auto cursor-pointer rounded-[6px] border-[3px] border-black bg-brand px-[22px] py-[12px] text-[14px] font-extrabold tracking-[.5px] text-[#111] uppercase shadow-[4px_4px_0_#000] duration-100 hover:-translate-x-px hover:-translate-y-px hover:bg-brand hover:text-[#111] hover:shadow-[5px_5px_0_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_#000]';

// How long each league lingers before the band advances.
const ROTATE_MS = 3800;

// The home page's checklist door. A single progress band that ROTATES through
// the four pro leagues (MLB · NFL · NBA · NHL), showing visited/total for each.
// Works signed-out too — visits come from useVisits (localStorage), so a fresh
// visitor sees 0/total and someone with local marks sees their real progress.
// The CTA funnels everyone to /stadiums (which carries the anon sign-up wizard).
export function ChecklistBand() {
  const { user, loading } = useAuth();
  const visits = useVisits();
  const [byLeague, setByLeague] = useState<Record<string, Venue[]> | null>(null);
  const [idx, setIdx] = useState(0);

  // Per-league venue lists (totals + the id sets we intersect visits against).
  // Fetched for everyone now — signed-out needs the totals. getJSON is
  // session-memoized and shared with /stadiums, so these are ~free.
  useEffect(() => {
    let alive = true;
    Promise.all(
      LEAGUES.map(l =>
        cachedQuery('venues:' + l, () => api().venues.list.query({ league: l })).then(r => [l, r] as const)
      )
    )
      .then(pairs => {
        if (alive) setByLeague(Object.fromEntries(pairs));
      })
      .catch(() => {
        if (alive) setByLeague({});
      });
    return () => {
      alive = false;
    };
  }, []);

  // Rotate leagues (pause while the tab is hidden — mirrors the home hero).
  useEffect(() => {
    const iv = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      setIdx(i => (i + 1) % LEAGUES.length);
    }, ROTATE_MS);
    return () => clearInterval(iv);
  }, []);

  if (loading) return null;

  const league = LEAGUES[idx];
  const lgVenues = byLeague?.[league];
  const total = lgVenues?.length ?? 0;
  const done = lgVenues ? visitedInLeague(lgVenues, visits.visited) : 0;
  const ready = !!byLeague && visits.hydrated;

  return (
    <section className="relative overflow-hidden border-y-[3px] border-ink bg-[#191919] text-white after:pointer-events-none after:absolute after:inset-0 after:content-[''] after:bg-[image:linear-gradient(rgba(255,255,255,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.05)_1px,transparent_1px)] after:bg-[size:32px_32px]">
      <div className={cn(container, 'relative z-[1] py-[clamp(28px,4.5vw,46px)]')}>
        <div className="flex flex-wrap items-center gap-x-[26px] gap-y-[14px]">
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold tracking-[2px] text-[#9a9a92] uppercase">
              {user ? 'Your' : 'The'} stadium checklist
            </div>
            {/* keyed on league so each rotation fades in; the bar (below) slides */}
            <div
              key={league}
              className="mt-[4px] font-display text-[clamp(26px,3.4vw,40px)] leading-none tracking-[.8px] text-white uppercase animate-in fade-in-0 duration-500"
            >
              {SPORTS[league].label} {LEAGUE_NOUN[league]}: <span className="text-brand">{ready ? done : '–'}</span>
              <span className="text-[#5a5a52]">/{total || '–'}</span>
            </div>
          </div>
          <Progress
            value={ready && total ? (done / total) * 100 : 0}
            className="h-[14px] min-w-[180px] flex-1 rounded-[4px] border-[3px] border-black bg-white/10 shadow-[3px_3px_0_#000]"
          />
          <Button asChild variant="outline" className={bandCta}>
            <Link to="/stadiums" search={{ league }}>
              {user ? 'Continue →' : 'Start your checklist →'}
            </Link>
          </Button>
        </div>
        {!user ? (
          <div className="mt-[12px] text-[13px] font-semibold text-[#bdbdb5]">
            Tap through in 30 seconds. Save it with a free account.
          </div>
        ) : null}
      </div>
    </section>
  );
}
