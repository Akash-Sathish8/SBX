import { useEffect, useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { container } from '../lib/ui';
import { SiteNav } from '../components/SiteNav';
import { PageCssGuard } from '../components/PageCssGuard';
import { useAuth } from '../components/auth/AuthProvider';
import { cachedQuery } from '../lib/dataCache';
import { LEAGUES, isLeague, type League } from '../lib/sports';
import type { Venue } from '../lib/espn';
import { useVisits } from '../components/checklist/useVisits';
import { StadiumChecklist, LEAGUE_NOUN, visitedInLeague } from '../components/checklist/StadiumChecklist';
import { ChecklistShareCard } from '../components/checklist/ChecklistShareCard';
import { ShareCardModal } from '../components/ShareCardModal';
import { Button } from '@/components/ui/button';
import { SPORTS } from '../lib/sports';
import type { NextGame } from '../components/checklist/StadiumCard';
import { api } from '../lib/trpcClient';

// The stadium checklist — Phase 4's gamification centerpiece. Works signed out
// (marks live in localStorage and merge into the account on signup — that's the
// account-creation funnel) and signed in (saved + cross-device via /api/visits).
// Everyone lands on the card checklist directly — the old first-visit
// BucketListWizard funnel was cut (2026-07-21).
export const Route = createFileRoute('/stadiums')({
  // `?league=mlb` deep-links a tab (home band, profile chips, shared URLs).
  validateSearch: (s: Record<string, unknown>) => {
    const out: { league?: League } = {};
    const l = typeof s.league === 'string' ? s.league : undefined;
    if (l && isLeague(l) && LEAGUES.includes(l)) out.league = l;
    return out;
  },
  head: () => ({ meta: [{ title: 'Snapback · Stadium checklist' }] }),
  component: StadiumsPage,
});

function StadiumsPage() {
  const { user } = useAuth();
  const navigate = Route.useNavigate();
  const { league = 'nfl' } = Route.useSearch();
  const visits = useVisits();
  const [byLeague, setByLeague] = useState<Record<string, Venue[]> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // Next games arrive per league as tabs are visited; keyed so switching tabs
  // never shows another league's dates.
  const [nextByLeague, setNextByLeague] = useState<Record<string, Record<string, NextGame>>>({});
  const [alertsOn, setAlertsOn] = useState(false);
  const [sharing, setSharing] = useState(false);

  // All four pro leagues up front — the tabs show live "n/total" counts.
  useEffect(() => {
    let alive = true;
    Promise.all(
      LEAGUES.map(l =>
        cachedQuery(`venues:${l}`, () => api().venues.list.query({ league: l })).then(r => [l, r] as const)
      )
    )
      .then(pairs => {
        if (alive) setByLeague(Object.fromEntries(pairs));
      })
      .catch(() => {
        if (alive) setErr("Couldn't load venues.");
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    cachedQuery(`next-games:${league}`, () => api().games.nextHome.query({ league }))
      .then((r: any) => {
        if (alive) setNextByLeague(p => ({ ...p, [league]: r?.ok && r.data ? r.data : {} }));
      })
      .catch(() => {
        if (alive) setNextByLeague(p => ({ ...p, [league]: {} }));
      });
    return () => {
      alive = false;
    };
  }, [league]);

  // Alert opt-in mirrors the users row (owner-only /api/profile, so raw fetch —
  // getJSON's session memo would leak state across sign-out).
  useEffect(() => {
    if (!user) return;
    let alive = true;
    api()
      .profile.me.query()
      .then(p => {
        if (alive) setAlertsOn(!!p.alertsOptIn);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [user]);
  const setAlerts = (v: boolean) => {
    setAlertsOn(v); // optimistic
    api()
      .profile.update.mutate({ alertsOptIn: v })
      .catch(() => {});
  };

  return (
    <div className="min-h-screen bg-[#f4f4f4] font-sans text-[#33352f]">
      <PageCssGuard id="stadiums" />
      <SiteNav active="stadiums" />
      {err ? (
        <div className={container}>
          <div className="px-[4px] py-[46px] text-[17px] font-semibold text-muted">{err}</div>
        </div>
      ) : (
        <StadiumChecklist
          league={league}
          onLeague={l => navigate({ search: s => ({ ...s, league: l }), replace: true })}
          byLeague={byLeague}
          nextGames={nextByLeague[league] ?? {}}
          visits={visits}
          alerts={user ? { value: alertsOn, onChange: setAlerts } : undefined}
          headerExtra={
            visitedInLeague(byLeague?.[league] ?? [], visits.visited) > 0 ? (
              <Button
                variant="outline"
                className="h-auto cursor-pointer gap-[6px] rounded-[6px] border-[3px] border-black bg-brand px-[14px] py-[8px] text-[13px] font-bold tracking-[.4px] text-[#111] uppercase shadow-[4px_4px_0_#000] duration-100 hover:-translate-x-px hover:-translate-y-px hover:bg-brand hover:text-[#111] hover:shadow-[5px_5px_0_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_#000]"
                onClick={() => setSharing(true)}
              >
                Share my card →
              </Button>
            ) : null
          }
        />
      )}
      {sharing ? (
        <ShareCardModal
          filename={`snapback-${league}-checklist.png`}
          title="My stadium checklist"
          text={`${visitedInLeague(byLeague?.[league] ?? [], visits.visited)}/${(byLeague?.[league] ?? []).length} ${SPORTS[league].label} ${LEAGUE_NOUN[league]} — track yours at sbx.snapbacksports.com`}
          onClose={() => setSharing(false)}
        >
          <ChecklistShareCard
            leagueLabel={SPORTS[league].label}
            noun={LEAGUE_NOUN[league] ?? 'stadiums'}
            done={visitedInLeague(byLeague?.[league] ?? [], visits.visited)}
            total={(byLeague?.[league] ?? []).length}
            visitedNames={(byLeague?.[league] ?? [])
              .filter(v => visits.visited.has(v.id))
              .map(v => v.name)
              .sort()}
            handle={user?.username ?? null}
          />
        </ShareCardModal>
      ) : null}
      <footer className="bg-black py-[40px] text-[13px] text-[#888]">
        <div className={container}>
          © 2026 Snapback Sports · Stadium checklist.{' '}
          <Link className="font-bold text-brand!" to="/">
            ← Experiences
          </Link>
        </div>
      </footer>
    </div>
  );
}
