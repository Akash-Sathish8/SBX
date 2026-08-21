import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ResponsiveDialog, ResponsiveDialogContent, ResponsiveDialogTitle } from '@/components/ui/responsive-dialog';
import { cn } from '@/lib/utils';
import type { Game } from '../lib/espn';
import { SPORTS } from '../lib/sports';
import { avgPillars, type PillarKey } from '../lib/pillars';
import { loadMyRankings, saveMyRanking, type MyRank } from '../lib/myRankings';
import { resolveVenueByName } from '../lib/venueResolve';
import { GameSearchBar, filterGames } from './GameSearchBar';
import { RatePanel } from './RatePanel';
import { useAuth } from './auth/AuthProvider';

// Build a MyRank from a game + pillar scores (shared by both buttons below).
function rankFromGame(game: Game, scores: Record<PillarKey, number>): MyRank {
  return {
    gameId: game.id,
    league: game.league,
    away: game.away.location || game.away.displayName,
    home: game.home.location || game.home.displayName,
    awayLogo: game.away.logo,
    homeLogo: game.home.logo,
    date: game.date,
    venue: game.venue.name || '',
    venueId: game.venue.id,
    city: game.venue.city,
    fans: scores.fans,
    food: scores.food,
    unique: scores.unique,
    stadium: scores.stadium,
    score: avgPillars(scores),
    ts: Date.now(),
  };
}

// Rate a specific game right where you are — a button that opens the RatePanel in a
// dialog and saves the ranking (localStorage + D1 sync), no trip to /rank. Used on
// the game and venue pages. `venueId` is the page-resolved venue fallback for
// games whose row carries no venue id (game.tsx resolves by name/tenant).
export function LogGameButton({
  game,
  venueId,
  className,
  compact = false,
}: {
  game: Game;
  venueId?: string;
  className?: string;
  compact?: boolean;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  // The user's existing rating for this game (if any) — prefills the panel and
  // flips the button to "edit". Re-read after each save and on auth change.
  const [mine, setMine] = useState<MyRank | null>(null);
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- loadMyRankings() reads localStorage; must stay out of render for SSR/hydration
    setMine(loadMyRankings().find(r => r.gameId === game.id) ?? null);
  }, [game.id, user?.id, open]);

  const save = (scores: Record<PillarKey, number>) => {
    const rank = rankFromGame(game, scores);
    saveMyRanking(rank, { sync: !!user });
    setMine(rank);
    setOpen(false);
    // Post-log handoff: land on that venue's page with the "Leave a tip?"
    // dialog. Real venue id first, then the page-resolved fallback, then a
    // name match; a truly unresolvable venue just stays put (rare).
    const vid = game.venue.id || venueId;
    if (vid) navigate({ to: '/venue', search: { id: vid, logged: 1 } });
    else
      resolveVenueByName(game.venue.name).then(v => {
        if (v) navigate({ to: '/venue', search: { id: v.id, logged: 1 } });
      });
  };

  return (
    <>
      <Button
        variant="brand"
        className={cn(
          'h-auto cursor-pointer rounded-full font-sans font-extrabold tracking-[.5px] whitespace-nowrap text-[#111]! uppercase [line-height:normal]',
          compact ? 'px-4 py-2 text-[12px]' : 'px-5 py-3 text-[13px]',
          className
        )}
        onClick={() => setOpen(true)}
      >
        {compact
          ? mine
            ? `✓ ${mine.score.toFixed(1)}`
            : '+ Log'
          : mine
            ? `✓ Logged · ${mine.score.toFixed(1)} — edit`
            : '+ Log this game'}
      </Button>

      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent
          showCloseButton={false}
          className="max-h-[92vh] w-[min(560px,94vw)] max-w-none overflow-y-auto rounded-[12px] border-[3px] border-ink-soft bg-white p-6 font-sans shadow-[10px_10px_0_0_#222222] [line-height:normal]"
          drawerClassName="font-sans [line-height:normal]"
          aria-describedby={undefined}
        >
          <ResponsiveDialogTitle className="mb-4 font-display text-[24px] uppercase leading-none tracking-[1px] text-ink-soft">
            {mine ? 'Update your rating' : 'Log this game'}
          </ResponsiveDialogTitle>
          <RatePanel
            game={game}
            initial={
              mine ? { fans: mine.fans, food: mine.food, unique: mine.unique, stadium: mine.stadium } : undefined
            }
            backLabel="← Cancel"
            saveLabel={mine ? 'Save rating' : 'Log this game'}
            onBack={() => setOpen(false)}
            onSave={save}
          />
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}

// Venue-level entry point: "+ Log a game" that opens a picker of this venue's games
// (rate one inline, no navigation). Falls back to /rank when the venue has no games
// on the schedule to rate. Prominent on the venue hero so logging is discoverable.
export function LogAtVenueButton({
  games,
  venueName,
  venueId,
  className,
}: {
  games: Game[] | null;
  venueName?: string;
  venueId?: string;
  className?: string;
}) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Game | null>(null);
  const [ranked, setRanked] = useState<Record<string, number>>({});
  const [q, setQ] = useState('');
  const [day, setDay] = useState<string | null>(null);
  useEffect(() => {
    const m: Record<string, number> = {};
    for (const r of loadMyRankings()) m[r.gameId] = r.score;
    // oxlint-disable-next-line react/set-state-in-effect -- loadMyRankings() reads localStorage; must stay out of render for SSR/hydration
    setRanked(m);
  }, [open, user?.id]);
  // You can only have attended a game that was PLAYED: completed games only,
  // most recent first (the venue page hands us its full multi-season history).
  const played = useMemo(
    () => (games ?? []).filter(g => g.state === 'post').sort((a, b) => b.date.localeCompare(a.date)),
    [games]
  );
  // Search/calendar reach the FULL history; the render cap only bounds the
  // unfiltered view (a filtered set is already small).
  const filtered = useMemo(() => filterGames(played, q, day), [played, q, day]);
  const list = useMemo(() => filtered.slice(0, q || day ? 200 : 40), [filtered, q, day]);
  const pickedRank = picked ? loadMyRankings().find(r => r.gameId === picked.id) : undefined;

  const save = (scores: Record<PillarKey, number>) => {
    if (!picked) return;
    saveMyRanking(rankFromGame(picked, scores), { sync: !!user });
    setPicked(null);
    setOpen(false);
    // Same post-log handoff as LogGameButton. The venue page passes its own id,
    // so this is a search-param-only navigation — the "Leave a tip?" dialog
    // opens in place, no remount.
    const vid = picked.venue.id || venueId;
    if (vid) navigate({ to: '/venue', search: { id: vid, logged: 1 } });
  };

  const fmt = (iso: string) => {
    const d = new Date(iso);
    return isNaN(d.getTime())
      ? ''
      : d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  };
  // Team mark, inline-sized to beat the unlayered global img{height:auto}.
  const logo = (src?: string) =>
    src ? (
      <img
        className="h-[24px]! w-[24px] flex-none object-contain"
        src={src}
        alt=""
        width={24}
        height={24}
        loading="lazy"
      />
    ) : (
      <span className="h-[24px] w-[24px] flex-none rounded-full bg-[#eee]" aria-hidden="true" />
    );
  const short = (g: Game, side: 'home' | 'away') => g[side].location || g[side].displayName;

  return (
    <>
      <Button
        variant="brand"
        className={cn(
          'h-auto cursor-pointer rounded-[8px] px-[20px] py-[12px] font-display text-[15px] font-normal tracking-[.5px] whitespace-nowrap text-[#111]! [line-height:normal]',
          className
        )}
        onClick={() => {
          setPicked(null);
          // Fresh filter each time the dialog opens.
          setQ('');
          setDay(null);
          setOpen(true);
        }}
      >
        + Log a game
      </Button>

      <ResponsiveDialog open={open} onOpenChange={setOpen}>
        <ResponsiveDialogContent
          showCloseButton={false}
          className="max-h-[92vh] w-[min(560px,94vw)] max-w-none overflow-y-auto rounded-[12px] border-[3px] border-ink-soft bg-white p-6 font-sans shadow-[10px_10px_0_0_#222222] [line-height:normal]"
          drawerClassName="font-sans [line-height:normal]"
          aria-describedby={undefined}
        >
          <ResponsiveDialogTitle className="mb-4 font-display text-[24px] uppercase leading-none tracking-[1px] text-ink-soft">
            {picked ? 'Rate this game' : `Log a game at ${venueName || 'this venue'}`}
          </ResponsiveDialogTitle>
          {picked ? (
            <RatePanel
              game={picked}
              initial={
                pickedRank
                  ? {
                      fans: pickedRank.fans,
                      food: pickedRank.food,
                      unique: pickedRank.unique,
                      stadium: pickedRank.stadium,
                    }
                  : undefined
              }
              backLabel="← Back to games"
              saveLabel={pickedRank ? 'Save rating' : 'Log this game'}
              onBack={() => setPicked(null)}
              onSave={save}
            />
          ) : played.length ? (
            <>
              <div className="mb-3 text-[13px] font-semibold text-muted">Pick the game you went to:</div>
              <GameSearchBar
                games={played}
                q={q}
                day={day}
                onQ={setQ}
                onDay={setDay}
                placeholder="Search opponent or date…"
              />
              {list.length ? (
                <div className="flex flex-col gap-2">
                  {list.map(g => {
                    const done = ranked[g.id] != null;
                    // Hide the 0–0 of a completed game whose score never ingested.
                    const hasScore = (g.away.score ?? 0) + (g.home.score ?? 0) > 0;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setPicked(g)}
                        className={cn(
                          "grid cursor-pointer grid-cols-[1fr_auto] [grid-template-areas:'date_go'_'teams_go'_'meta_go'] gap-x-[14px] gap-y-[2px] rounded-[8px] border-[2.5px] bg-white px-[14px] py-[11px] max-md:py-[13px] text-left [transition:box-shadow_.12s,translate_.12s,background-color_.12s] hover:-translate-x-px hover:-translate-y-px hover:shadow-[5px_5px_0_0_#222] active:translate-x-[1px] active:translate-y-[1px] active:bg-[#fffbe6]",
                          done ? 'border-[#1f9d4d]' : 'border-ink-soft'
                        )}
                      >
                        <span className="[grid-area:date] text-[11px] font-extrabold uppercase tracking-[.5px] text-[#9a7e00]">
                          {fmt(g.date)}
                        </span>
                        <span className="[grid-area:teams] mt-[2px] flex flex-wrap items-center gap-[7px] text-[16px] font-extrabold text-ink-soft">
                          {logo(g.away.logo)}
                          <span className="font-extrabold">{short(g, 'away')}</span>
                          <span className="text-[13px] font-bold text-muted">@</span>
                          {logo(g.home.logo)}
                          <span className="font-extrabold">{short(g, 'home')}</span>
                          {hasScore ? (
                            <Badge
                              variant="outline"
                              className="ml-1 rounded-[5px] border-[1.5px] border-[#ddd] bg-[#f4f4f4] px-[7px] py-px text-[14px] font-extrabold text-ink-soft"
                            >
                              {g.away.score}–{g.home.score}
                            </Badge>
                          ) : null}
                        </span>
                        <span className="[grid-area:meta] mt-[3px] text-[12px] font-semibold uppercase tracking-[.3px] text-muted">
                          {SPORTS[g.league].label}
                          {g.venue.city ? ` · ${g.venue.city}` : ''}
                        </span>
                        <span
                          className={cn(
                            '[grid-area:go] self-center whitespace-nowrap text-[12px] font-extrabold uppercase tracking-[.5px]',
                            done ? 'text-[#1f9d4d]' : 'text-[#111]'
                          )}
                        >
                          {done ? `✓ ${ranked[g.id].toFixed(1)} · Re-rate →` : 'Rate →'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="text-[13px] font-semibold text-muted">
                  No games match.{' '}
                  <button
                    type="button"
                    className="cursor-pointer font-extrabold text-[#b58900]! underline"
                    onClick={() => {
                      setQ('');
                      setDay(null);
                    }}
                  >
                    Clear the filters
                  </button>
                </div>
              )}
              <div className="mt-4 border-t-2 border-dashed border-[#ddd] pt-3 text-[13px] font-semibold text-muted">
                Don't see your game?{' '}
                <Link to="/rank" className="font-extrabold text-[#b58900]! underline" onClick={() => setOpen(false)}>
                  Log any game →
                </Link>
              </div>
            </>
          ) : (
            <div className="text-[14px] font-semibold text-muted">
              No {venueName || 'venue'} games are on the schedule to rate yet.{' '}
              <Link to="/rank" className="font-extrabold text-[#b58900]! underline" onClick={() => setOpen(false)}>
                Log any game →
              </Link>
            </div>
          )}
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}
