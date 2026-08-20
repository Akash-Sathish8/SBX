import { useEffect, useMemo, useState } from 'react';
import { containerWide as container } from '../lib/ui';
import { createFileRoute, Link } from '@tanstack/react-router';
import { SearchIcon } from 'lucide-react';
import { SiteNav } from '../components/SiteNav';
import { PageCssGuard } from '../components/PageCssGuard';
import { GameRow, matchText } from '../components/GameRow';
import { cachedQuery } from '../lib/dataCache';
import { SPORTS, RANKABLE_LEAGUES, type League } from '../lib/sports';
import type { Game } from '../lib/espn';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { api } from '../lib/trpcClient';

export const Route = createFileRoute('/games')({
  head: () => ({
    links: [],
    meta: [{ title: 'Snapback · Games' }],
  }),
  component: Games,
});

// Legacy .chip — square league filter pill; brand-yellow when active. On phones
// (≤640px) the filters row is a swipeable rail, so chips snap and never shrink.
const chipCls = (on: boolean) =>
  cn(
    'h-auto cursor-pointer rounded-none border-2 border-[#111] px-3.5 py-2 text-[13px] font-bold uppercase tracking-[0.4px] text-[#111] shadow-none hover:text-[#111] max-[640px]:snap-start',
    on ? 'bg-brand hover:bg-brand' : 'bg-white hover:bg-white'
  );
const emptyCls = 'px-0.5 py-3 text-[15px] text-muted';

function Games() {
  const [all, setAll] = useState<Game[] | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | League>('all');
  const [query, setQuery] = useState('');
  // Explore-first: the full schedule renders only after a league/search choice
  // or an explicit reveal; the default view is Today + This Weekend entries.
  const [reveal, setReveal] = useState(false);
  // Progressive reveal — up to 200 rows (28k+ px) is a long, heavy scroll on mobile.
  const PAGE = 40;
  const [shown, setShown] = useState(PAGE);

  // Picking a league clears the current slate here, in the handler that caused
  // it, so the new filter and the emptied list land in the same render (no frame
  // of the old league's games under the new chip). Re-clicking the active chip
  // is a no-op, as before — the fetch effect below wouldn't re-run for it.
  const pickLeague = (l: 'all' | League) => {
    if (l === filter) return;
    setFilter(l);
    setAll(null);
    setErrMsg(null);
    setShown(PAGE);
  };

  // Refetch per league: 'all' returns a near-term cross-league window ("what's
  // on"); a specific league returns a timeline window — the last ~45 days of
  // results through the published schedule (asc reads recent → today →
  // upcoming). Without the window the API's desc default would lead a
  // schedule-only league (CFB in July) with its FARTHEST-future game.
  useEffect(() => {
    let alive = true;
    const from = new Date(Date.now() - 45 * 86400_000).toISOString().slice(0, 10);
    cachedQuery(`games:${filter}`, () =>
      api().games.list.query(filter === 'all' ? {} : { league: filter, from, limit: 1500 })
    )
      .then(r => {
        if (alive) setAll(r);
      })
      .catch(() => {
        if (alive) setErrMsg("Couldn't load the schedule.");
      });
    return () => {
      alive = false;
    };
  }, [filter]);

  const q = query.trim().toLowerCase();
  // One stable past/upcoming boundary for the session. Reading the clock during
  // render is impure (and the split only ever needed a single snapshot).
  const [now] = useState(() => Date.now());

  // Searching = hunting for a SPECIFIC game: most recent result first, then
  // upcoming soonest-first. Browsing keeps the timeline order.
  const list = useMemo(() => {
    if (!all) return [];
    const matches = all.filter(g => !q || matchText(g).indexOf(q) > -1);
    if (!q) return matches;
    const ts = (g: Game) => new Date(g.date).getTime();
    const past = matches.filter(g => ts(g) <= now).sort((a, b) => b.date.localeCompare(a.date));
    const upcoming = matches.filter(g => ts(g) > now).sort((a, b) => a.date.localeCompare(b.date));
    return [...past, ...upcoming];
  }, [all, q, now]);
  const showList = filter !== 'all' || !!q || reveal;
  // Today's slate (local calendar day) — the honest default view.
  const today = useMemo(() => {
    if (!all) return null;
    const now = new Date();
    return all.filter(g => {
      const d = new Date(g.date);
      return !isNaN(d.getTime()) && d.toDateString() === now.toDateString();
    });
  }, [all]);

  return (
    <div className="min-h-screen bg-[#f4f4f4] font-sans text-[#33352f]">
      <PageCssGuard id="games" />
      <SiteNav active="games" />
      <section className="relative overflow-hidden bg-ink-soft pt-11 pb-[38px] text-white">
        {/* the faint grid the dark headers carry */}
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:32px_32px]" />
        <div className={`${container} relative z-[1]`}>
          <Link
            to="/"
            className="mb-3.5 inline-flex items-center gap-1.5 text-[13px] font-bold uppercase tracking-[0.5px] text-[#cfcfcf]! hover:text-brand!"
          >
            ← Back
          </Link>
          <h1 className="font-display text-[clamp(30px,6.4vw,84px)] uppercase leading-none tracking-[1px] whitespace-nowrap text-white max-[600px]:whitespace-normal max-[600px]:text-[clamp(28px,9vw,40px)] max-[600px]:leading-[1.04]">
            Every <span className="inline-block bg-brand px-2.5 text-[#111] shadow-[5px_5px_0_#000]">game</span>, every
            league
          </h1>
        </div>
      </section>

      <section className="py-[46px]">
        <div className={container}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-[30px] uppercase leading-none tracking-[1px] text-ink-soft">
              On the schedule
            </h2>
            <div className="flex min-w-[300px] items-center gap-[9px] rounded-md border-[3px] border-ink-soft bg-white px-3.5 py-[9px] shadow-[4px_4px_0_0_#222] max-[600px]:w-full max-[600px]:min-w-0">
              <SearchIcon className="size-4 flex-none text-ink-soft opacity-70" />
              <Input
                id="search"
                type="search"
                placeholder="Search team, venue or city…"
                aria-label="Search team, venue or city"
                autoComplete="off"
                value={query}
                onChange={e => {
                  setQuery(e.target.value);
                  setShown(PAGE);
                }}
                className="h-auto rounded-none border-0 p-0 font-sans text-base font-semibold text-ink-soft shadow-none focus-visible:ring-0 md:text-base placeholder:font-medium placeholder:text-[#9a9a9a] [&::-webkit-search-cancel-button]:cursor-pointer"
              />
            </div>
          </div>
          <div className="mt-4 mb-[22px] text-sm text-muted">
            Filter by league or search · tap a game for its full guide.
          </div>
          <div
            className="mb-[18px] flex flex-wrap gap-2.5 max-[640px]:-mx-7 max-[640px]:flex-nowrap max-[640px]:gap-2 max-[640px]:overflow-x-auto max-[640px]:px-7 max-[640px]:pt-1 max-[640px]:pb-3 max-[640px]:[-webkit-overflow-scrolling:touch] max-[640px]:[scroll-snap-type:x_proximity] max-[640px]:[scrollbar-width:none] max-[640px]:[&::-webkit-scrollbar]:hidden"
            id="filters"
          >
            <Button variant="outline" className={chipCls(filter === 'all')} onClick={() => pickLeague('all')}>
              All sports
            </Button>
            {RANKABLE_LEAGUES.map(l => (
              <Button key={l} variant="outline" className={chipCls(l === filter)} onClick={() => pickLeague(l)}>
                {SPORTS[l].label}
              </Button>
            ))}
          </div>
          <div id="matches">
            {all === null && !errMsg ? <div className="py-10 font-semibold text-muted">Loading games…</div> : null}
            {errMsg ? <div className={emptyCls}>{errMsg}</div> : null}
            {all !== null && !errMsg && !showList ? (
              <>
                <Link
                  to="/weekend"
                  className="mb-[22px] flex cursor-pointer flex-col gap-[5px] rounded-lg border-[3px] border-ink-soft bg-ink-soft px-5 py-[18px] text-white! shadow-[6px_6px_0_0_#f7df02] [transition:box-shadow_.15s,translate_.12s] hover:-translate-x-px hover:-translate-y-px hover:shadow-[9px_9px_0_0_#f7df02]"
                >
                  <span className="font-display text-[22px] uppercase tracking-[0.6px] text-brand">This weekend →</span>
                  <span className="text-[13px] font-semibold text-[#d6d6d6]">
                    The full Fri–Sun slate, every league, grouped by day
                  </span>
                </Link>
                <div className="mt-1.5 mb-3.5 flex items-baseline gap-3 border-b-[3px] border-[#141414] pb-2">
                  <h3 className="font-display text-[22px] uppercase leading-none tracking-[1px] text-ink-soft">
                    Today
                  </h3>
                  {today ? (
                    <span className="text-[13px] font-bold text-muted">
                      {today.length} {today.length === 1 ? 'game' : 'games'}
                    </span>
                  ) : null}
                </div>
                {today && today.length ? today.slice(0, 12).map(g => <GameRow key={g.id} g={g} />) : null}
                {today && !today.length ? (
                  <div className={emptyCls}>No games today. Pick a league above or browse the weekend.</div>
                ) : null}
                <div className="flex justify-center pt-[22px] pb-1.5">
                  <Button
                    variant="outline"
                    className={cn(chipCls(false), 'px-[22px] py-3 text-[14px]')}
                    onClick={() => setReveal(true)}
                  >
                    Full schedule →
                  </Button>
                </div>
              </>
            ) : null}
            {all !== null && !errMsg && showList ? (
              list.length ? (
                list.slice(0, shown).map(g => <GameRow key={g.id} g={g} />)
              ) : (
                <div className={emptyCls}>
                  No games
                  {q
                    ? ` for “${query.trim()}”`
                    : filter !== 'all'
                      ? ` on the ${SPORTS[filter].label} schedule right now`
                      : ' on the schedule right now'}
                  .
                </div>
              )
            ) : null}
          </div>
          {all !== null && !errMsg && showList && list.length > shown ? (
            <div className="flex justify-center pt-[22px] pb-1.5">
              <Button
                variant="outline"
                className={cn(chipCls(false), 'px-[22px] py-3 text-[14px]')}
                onClick={() => setShown(n => n + PAGE * 2)}
              >
                Show more · {list.length - shown} left
              </Button>
            </div>
          ) : null}
        </div>
      </section>

      <footer className="bg-black py-10 text-[13px] text-[#888]">
        <div className={container}>
          © 2026 Snapback Sports · Games.{' '}
          <Link to="/" className="font-bold text-brand!">
            ← Experiences
          </Link>
        </div>
      </footer>
    </div>
  );
}
