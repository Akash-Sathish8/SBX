import { useEffect, useMemo, useRef, useState } from 'react';
import { container } from '../lib/ui';
import { createFileRoute, Link, useCanGoBack, useNavigate, useRouter } from '@tanstack/react-router';
import { SiteNav } from '../components/SiteNav';
import { PageCssGuard } from '../components/PageCssGuard';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { warmImage, cachedQuery, freshQuery } from '../lib/dataCache';
import { SPORTS } from '../lib/sports';
import type { Venue, Game } from '../lib/espn';
import { heroPhotoForVenue } from '../lib/fieldPhotos';
import { WhatToKnow, AddTipButton } from '../components/WhatToKnow';
import { VenueMap } from '../components/VenueMap';
import { useLeagueRecords, fmtRecord } from '../components/TeamRecord';
import { LogGameButton, LogAtVenueButton } from '../components/LogGameButton';
import { LeaveTipPrompt } from '../components/LeaveTipPrompt';
import { IntelPrompt } from '../components/IntelPrompt';
import { isIntelPromptSuppressed, suppressIntelPrompt } from '../lib/intelPrompt';
import { isGiveawaySuppressed, suppressGiveaway, enterGiveaway, GIVEAWAY_VENUE_ID } from '../lib/giveaway';
import { ExpertNotes } from '../components/ExpertNotes';
import { Reviews, type VenueRatings } from '../components/Reviews';
import { useAuth } from '../components/auth/AuthProvider';
import { loadMyRankings } from '../lib/myRankings';
import type { Experience } from '../lib/experiences';
import { matchExperienceForVenue } from '../lib/experienceMatch';
import { NearbyVenues } from '../components/NextHops';
import { StadiumAmenities } from '../components/StadiumAmenities';
import { api } from '../lib/trpcClient';

// The fan ranking for this venue: averaged across every signed-in fan who ranked
// a game here (served by /api/venue-stats). `count` is 0 until anyone has.
interface FanStats {
  count: number;
  fans: number;
  food: number;
  unique: number;
  stadium: number;
  score: number;
}

export const Route = createFileRoute('/venue')({
  // Coerce to string: TanStack's default parser turns a numeric ?id=3687 into the
  // number 3687, which a `typeof === 'string'` check would drop (breaks direct
  // loads / shared links to venues whose ESPN id is all digits).
  // `?logged=1` is the post-log handoff from EVERY log entry point: opens the
  // "Leave a tip?" dialog, then gets stripped from the URL on close (replace) so
  // refresh/back can't re-fire it. `?intel=1` scrolls to the "What do I need to
  // know?" section (tips + reviews) AND — first visit per device — opens the
  // contribution prompt (tip / website feedback). `?tip=1` / `?review=1`
  // additionally auto-open a composer (older handoffs, kept working for existing
  // links). `?fb=1` is the intel prompt's sign-in continuation for the feedback
  // path (must be whitelisted here or the OAuth return drops it). Kept optional
  // so every plain `<Link to="/venue" search={{ id }}>` stays valid.
  validateSearch: (s: Record<string, unknown>) => {
    const out: { id: string; review?: 1; tip?: 1; intel?: 1; logged?: 1; fb?: 1; gw?: 1 } = {
      id: s.id != null ? String(s.id) : '',
    };
    if (s.review === '1' || s.review === 1) out.review = 1;
    if (s.tip === '1' || s.tip === 1) out.tip = 1;
    if (s.intel === '1' || s.intel === 1) out.intel = 1;
    if (s.logged === '1' || s.logged === 1) out.logged = 1;
    if (s.fb === '1' || s.fb === 1) out.fb = 1;
    if (s.gw === '1' || s.gw === 1) out.gw = 1; // giveaway campaign marker — rides intel AND the tip/fb continuations
    return out;
  },
  head: () => ({
    links: [],
    meta: [{ title: 'Snapback · Venue' }],
  }),
  component: VenuePage,
});

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function fmt(iso: string) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return `${WD[d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()}`;
}
const kickoff = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};

// Section header trio (legacy .eyebrow / .shead / .ssub, editorial refresh).
const eyebrowCls =
  'mb-[11px] inline-flex items-center gap-[9px] text-[12.5px] font-extrabold tracking-[1.2px] text-black uppercase';
const sheadCls = 'font-display text-[clamp(28px,3.6vw,40px)] leading-none tracking-[.5px] text-ink-soft uppercase';
const ssubCls = 'mb-[26px] text-[14px] font-semibold tracking-[.5px] text-muted uppercase';
const eleadCls = 'mb-[20px] max-w-[74ch] text-[16px] leading-[1.55] text-[#33352f]';
// Hero score cards (legacy .vscore and its .lab/.val/.sub children).
const vscoreCls = 'min-w-[124px] rounded-[13px] bg-white px-[18px] py-[12px]';
const vscoreLabCls = 'flex items-center gap-[6px] font-sans text-[11px] font-extrabold tracking-[.5px] uppercase';
const vscoreValCls = 'mt-[6px] font-display text-[34px] leading-none tracking-[.5px] text-[#16160f]';
const vscoreSubCls = 'mt-[5px] text-[11px] font-semibold tracking-[.2px] text-[#9a9a92]';

function VenuePage() {
  const { id: rawId, review, tip, intel, logged, fb, gw } = Route.useSearch();
  const id = (rawId || '').replace(/[^a-z0-9_-]/gi, '');
  const [venue, setVenue] = useState<Venue | null | undefined>(undefined); // undefined = loading
  const [games, setGames] = useState<Game[] | null>(null);
  // This venue's game HISTORY (desc, all seasons) for the log picker — the
  // unfiltered /api/games call below is a near-term "what's on" window and
  // holds almost no past games.
  const [past, setPast] = useState<Game[] | null>(null);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    // oxlint-disable-next-line react/set-state-in-effect -- resets to the loading state before the async venue fetch below; the effect IS the external-system sync
    setVenue(undefined);
    cachedQuery('venues', () => api().venues.list.query())
      .then(r => {
        const v = r.find(x => x.id === id) ?? null;
        if (alive) {
          setVenue(v);
          if (v) {
            document.title = `Snapback · ${v.name}`;
            const hp = v.image || heroPhotoForVenue(v.id)?.src;
            if (hp) warmImage(hp);
            v.teams.forEach(t => t.logo && warmImage(t.logo));
          }
        }
      })
      .catch(() => {
        if (alive) setVenue(null);
      });
    cachedQuery('games', () => api().games.list.query())
      .then(r => {
        if (alive) setGames(r);
      })
      .catch(() => {
        if (alive) setGames([]);
      });
    // limit 600 > five MLB seasons of home games (~490); most-recent-first, so
    // a cap hit only ever drops the oldest.
    cachedQuery(`games:venue:${id}`, () => api().games.list.query({ venueId: id, limit: 600 }))
      .then(r => {
        if (alive) setPast(r);
      })
      .catch(() => {
        if (alive) setPast([]);
      });
    return () => {
      alive = false;
    };
  }, [id]);

  return (
    <div className="min-h-screen bg-[#f4f4f4] font-sans text-[#33352f]">
      <PageCssGuard id="venue" />
      <SiteNav active="venues" />
      <main id="app">{renderBody()}</main>
      <footer className="bg-black py-[40px] text-[13px] text-[#888]">
        <div className={container}>
          © 2026 Snapback Sports · Venues.{' '}
          <Link className="font-bold text-brand!" to="/venues">
            ← All venues
          </Link>
        </div>
      </footer>
    </div>
  );

  function renderBody() {
    const loadwrap = 'py-[80px] text-center font-bold tracking-[1px] text-muted uppercase';
    const ulink = 'text-ink-soft! underline';
    if (!id)
      return (
        <div className={loadwrap}>
          No venue selected.{' '}
          <Link to="/venues" className={ulink}>
            Back to venues →
          </Link>
        </div>
      );
    if (venue === undefined) return <div className={loadwrap}>Loading venue…</div>;
    if (venue === null)
      return (
        <div className={loadwrap}>
          Couldn't load this venue.{' '}
          <Link to="/venues" className={ulink}>
            Back to venues →
          </Link>
        </div>
      );
    return (
      <VenueContent
        v={venue}
        games={games}
        past={past}
        review={review === 1}
        tip={tip === 1}
        intel={intel === 1}
        logged={logged === 1}
        fb={fb === 1}
        gw={gw === 1}
      />
    );
  }
}

function VenueContent({
  v,
  games,
  past,
  review,
  tip,
  intel,
  logged,
  fb,
  gw,
}: {
  v: Venue;
  games: Game[] | null;
  past: Game[] | null;
  review: boolean;
  tip: boolean;
  intel: boolean;
  logged: boolean;
  fb: boolean;
  gw: boolean;
}) {
  const { user, openAuth } = useAuth();
  const navigate = useNavigate();
  const router = useRouter();
  const canGoBack = useCanGoBack();
  const forumRef = useRef<HTMLElement>(null);
  const [tipOpen, setTipOpen] = useState(false);
  // The fan's own pillar scores for THIS venue (matched by name — a ranked game
  // only stores the venue name), surfaced on the review card while they write.
  const [myRating, setMyRating] = useState<VenueRatings | null>(null);
  useEffect(() => {
    const mine = loadMyRankings().find(m => m.venue === v.name);
    // oxlint-disable-next-line react/set-state-in-effect -- loadMyRankings() reads localStorage; reading it during render would break SSR hydration
    setMyRating(
      mine ? { fans: mine.fans, food: mine.food, unique: mine.unique, stadium: mine.stadium, score: mine.score } : null
    );
  }, [v.name]);

  // Snapback ranking (the expert experience-rankings) + the live fan-average.
  const [exps, setExps] = useState<Experience[] | null>(null);
  const [fan, setFan] = useState<FanStats | null>(null);
  useEffect(() => {
    let alive = true;
    api()
      .experiences.list.query()
      .then(r => {
        if (alive) setExps(r.experiences);
      })
      .catch(() => {
        if (alive) setExps([]);
      });
    // Fan stats are LIVE (they change the moment a fan submits a score), so bypass
    // the session-forever getJSON memo — otherwise the Fan Score shows a stale value
    // after you rank a game until a full reload.
    freshQuery(`venue-stats:${v.id}`, () => api().venues.fanStats.query({ venueId: v.id, venue: v.name }))
      .then(r => {
        if (alive) setFan(r);
      })
      .catch(() => {
        if (alive) setFan(null);
      });
    return () => {
      alive = false;
    };
  }, [v.id, v.name]);

  // Match this venue to an expert experience (shared logic: pinned override
  // first, then team-name auto-match; event experiences stay unmatched — honest gap).
  const snap = useMemo(() => (exps ? matchExperienceForVenue(v, exps) : null), [exps, v]);
  const hasFan = !!fan && fan.count > 0;

  // Post-rank handoff (?intel=1 / ?tip=1 / ?review=1): scroll the "What do I need
  // to know?" forum into view. `?intel=1` stops there (just lands them on the tips
  // + reviews section); `?tip=1` additionally auto-opens the tip composer below.
  useEffect(() => {
    if ((review || tip || intel) && forumRef.current)
      forumRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [review, tip, intel]);
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- latch, not derived state: ?tip=1 survives the OAuth full-page redirect and is not stripped on close, so deriving tipOpen from it would make the composer impossible to close
    if (tip && user) setTipOpen(true);
  }, [tip, user]);

  // `?logged=1` — the post-log handoff (LogGameButton / LogAtVenueButton /
  // rank): open the "Leave a tip?" dialog. An effect on the flag, NOT a
  // consume-once ref: logging from THIS venue's hero only changes the search
  // param (the component stays mounted), and since every close path strips the
  // flag below, the false→true transition re-arms for each new log.
  const [tipPrompt, setTipPrompt] = useState(false);
  const [fromLog, setFromLog] = useState(false); // composer opened via the dialog → its cancel reads "Skip"
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- latch on the ?logged=1 navigation: dismiss sets false then history.back()/strips async, so a derived value would re-open the dialog mid-dismiss
    if (logged) setTipPrompt(true);
  }, [logged]);
  // Strip ?logged from the URL (replace) so refresh/back can't re-fire the
  // dialog. `extra` lets the signed-out accept hand off to the long-lived
  // ?tip=1 link — its existing `tip && user` effect opens the composer the
  // moment sign-in completes.
  const stripLogged = (extra?: { tip: 1 }) =>
    navigate({
      from: '/venue',
      to: '/venue',
      search: s => {
        const { logged: _logged, ...rest } = s;
        return { ...rest, ...extra };
      },
      replace: true,
    });
  // "Maybe later" returns them to the page they logged FROM (game page, /rank,
  // or this venue pre-flag) — the handoff PUSHED onto history, so back is
  // exactly that page. A direct load of a ?logged=1 link has no back entry:
  // strip the flag and stay instead.
  const dismissTipPrompt = () => {
    setTipPrompt(false);
    if (canGoBack) router.history.back();
    else stripLogged();
  };
  const acceptTipPrompt = () => {
    setTipPrompt(false);
    forumRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (user) {
      setFromLog(true);
      setTipOpen(true);
      stripLogged();
    } else {
      stripLogged({ tip: 1 });
      openAuth('signin');
    }
  };

  // `?intel=1` — the shared-link contribution prompt (tip / website feedback).
  // Auto-open only for devices that haven't answered or dismissed before
  // (suppression is the auto-open gate ONLY); `!logged` keeps it from stacking
  // under the post-log LeaveTipPrompt if both flags ever coexist. The existing
  // scroll-to-forum effect above keeps firing untouched, so suppressed devices
  // still land on the intel section like before. `?gw=1` marks the first-pitch
  // GIVEAWAY campaign: its own suppression key (dismissing the plain prompt
  // weeks ago must not hide the giveaway card), the lineup-card skin, and a
  // confetti congrats step once the fan's tip/feedback lands.
  const [intelPrompt, setIntelPrompt] = useState(false);
  const [intelStart, setIntelStart] = useState<'feedback' | 'congrats' | undefined>(undefined);
  const [gwAlready, setGwAlready] = useState(false);
  // The campaign venue itself auto-opens the giveaway card on ANY visit —
  // clicking through to the Rangers' park counts as arriving, no ?gw link
  // needed. `gwActive` (param OR venue) is the single giveaway gate downstream,
  // so the tip/feedback flows behave identically on both entry paths.
  const gwVenue = v.id === GIVEAWAY_VENUE_ID;
  const gwActive = gw || gwVenue;
  // Visit-scoped "already answered" latch. Unlike the `?intel` param, gwVenue
  // never turns off, so every close/accept path strips params and would
  // re-trigger this effect with the gate still true — without the latch the
  // card reopens the instant it closes (or on top of the tip composer). A ref
  // (not localStorage) so the next visit remounts fresh and prompts again: the
  // giveaway key is ENTRY-ONLY now, dismissal doesn't stick across visits.
  // `tip`/`fb` mean a sign-in continuation is mid-flight — the composer /
  // feedback form takes over, don't stack the card on it.
  const intelAnsweredRef = useRef(false);
  useEffect(() => {
    if (intelAnsweredRef.current || tip || fb) return;
    if ((intel || gwVenue) && !logged && !(gwActive ? isGiveawaySuppressed() : isIntelPromptSuppressed()))
      // oxlint-disable-next-line react/set-state-in-effect -- the gate reads localStorage (isGiveawaySuppressed / isIntelPromptSuppressed); reading it during render would break SSR hydration
      setIntelPrompt(true);
  }, [intel, gwVenue, logged, gwActive, tip, fb]);
  // `?fb=1` — the feedback path's sign-in continuation, mirroring `tip && user`
  // above: survives the modal sign-in AND the Google OAuth full-page redirect
  // (the param persists in the URL). Deliberately ignores suppression — the fan
  // explicitly chose feedback; reopen straight on the form.
  useEffect(() => {
    if (fb && user) {
      // oxlint-disable-next-line react/set-state-in-effect -- latch: ?fb=1 is the sign-in continuation that survives the Google OAuth full-page redirect; there is no in-page event to move this to
      setIntelStart('feedback');
      setIntelPrompt(true);
    }
  }, [fb, user]);
  const stripIntel = (extra?: { tip?: 1; fb?: 1; gw?: 1 }) =>
    navigate({
      from: '/venue',
      to: '/venue',
      search: s => {
        const { intel: _intel, fb: _fb, gw: _gw, ...rest } = s;
        return { ...rest, ...extra };
      },
      replace: true,
    });
  // No history.back() here (unlike dismissTipPrompt): the fan arrived VIA the
  // shared link, so every close path keeps them on the venue page. Dismissing
  // sets only the PLAIN key (a declined strong ask still hides the weak one);
  // the giveaway key is ENTRY-ONLY (tipPosted / intelEntered), so the campaign
  // venue re-prompts on every visit until the fan leaves a tip or sends
  // feedback. Within a visit the closed state holds — the open effect only
  // re-runs on remount.
  const closeIntelPrompt = () => {
    intelAnsweredRef.current = true;
    setIntelPrompt(false);
    setIntelStart(undefined);
    suppressIntelPrompt();
    stripIntel();
  };
  // Tip path — same shape as acceptTipPrompt, riding the long-lived ?tip=1
  // continuation for signed-out fans. Suppress immediately: choosing a path is
  // engagement, and the `tip && user` effect above never consults suppression.
  // `gw` stays in the URL through the composer so the entry can record after
  // the post (and survive an OAuth round-trip); the giveaway key is only set
  // once the entry lands.
  const acceptIntelTip = () => {
    intelAnsweredRef.current = true;
    setIntelPrompt(false);
    suppressIntelPrompt();
    forumRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (user) {
      setFromLog(true);
      setTipOpen(true);
      stripIntel(gwActive ? { gw: 1 } : undefined);
    } else {
      stripIntel(gwActive ? { tip: 1, gw: 1 } : { tip: 1 });
      openAuth('signin');
    }
  };
  // Feedback path, signed out: swap ?intel for ?fb=1 BEFORE opening auth (the
  // param is what survives an OAuth redirect). No suppression yet — the
  // continuation completes it.
  const intelFeedbackAuth = () => {
    intelAnsweredRef.current = true;
    setIntelPrompt(false);
    stripIntel(gwActive ? { fb: 1, gw: 1 } : { fb: 1 });
    openAuth('signin');
  };
  // SUCCESS-ONLY tip hook (onComposerClose also fires on cancel — no entry
  // there). Record the entry, make a refresh inert (params stripped + both
  // suppression keys set), then celebrate. Entry-POST failure still
  // celebrates: the fan DID contribute; the runbook query reconciles.
  const tipPosted = async () => {
    if (!gwActive) return;
    const g = await enterGiveaway(v.id, 'tip');
    suppressGiveaway();
    suppressIntelPrompt();
    stripIntel();
    if (g.closed) return;
    setGwAlready(!!g.alreadyEntered);
    setIntelStart('congrats');
    setIntelPrompt(true);
  };
  // Feedback path counterpart: IntelPrompt records the entry itself and calls
  // this the moment it lands, so a mid-congrats refresh can't re-prompt.
  const intelEntered = () => {
    suppressGiveaway();
    suppressIntelPrompt();
    stripIntel();
  };

  const here = useMemo(() => {
    if (!games) return null;
    const tenantAbbrs = new Set(v.teams.map(t => t.abbr));
    return games
      .filter(g => g.venue.name === v.name || tenantAbbrs.has(g.home.abbr))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [games, v.name, v.teams]);

  const accent = v.teams[0]?.color;
  // Hero background: the venue's DB photo → a fan field photo → accent gradient.
  const fanHero = heroPhotoForVenue(v.id);
  const heroSrc = v.image || fanHero?.src || null;
  const isFanPhoto = !v.image && !!fanHero;
  const leanStyle = accent
    ? { background: `radial-gradient(120% 140% at 50% -10%, ${accent}, #0a0a0a 78%)` }
    : undefined;
  // Records for every league hosted here — the team page redirects to this
  // venue, so "Home of <team>" is where a fan reads how the team is doing.
  const leagueRecords = useLeagueRecords(v.teams.map(t => t.league));

  return (
    <>
      <section
        className="relative flex min-h-[420px] items-end overflow-hidden bg-ink-soft text-white max-md:min-h-[340px]"
        style={heroSrc ? undefined : leanStyle}
      >
        {heroSrc ? (
          <div
            className="absolute inset-0 z-0 bg-cover bg-center saturate-[1.15] after:absolute after:inset-0 after:content-[''] after:bg-[linear-gradient(180deg,rgba(20,20,20,.18)_0%,rgba(20,20,20,.55)_55%,rgba(20,20,20,.92)_100%)]"
            style={{ backgroundImage: `url('${heroSrc}')` }}
          />
        ) : null}
        {isFanPhoto ? (
          <span className="absolute right-3 bottom-2.5 z-[3] rounded-[4px] bg-[rgba(0,0,0,.45)] px-2 py-[3px] text-[10px] font-extrabold tracking-[.6px] text-[rgba(255,255,255,.75)] uppercase">
            📷 Fan photo
          </span>
        ) : null}
        <Link
          className="absolute top-0 left-0 z-[5] inline-flex items-center gap-[7px] px-[18px] py-[14px] text-[13px] font-bold tracking-[.6px] text-white uppercase [text-shadow:0_1px_4px_rgba(0,0,0,.7)] hover:text-brand!"
          to="/venues"
        >
          ← All venues
        </Link>
        <div className={cn(container, 'relative z-[2] w-full pt-[34px] pb-[30px]')}>
          <div className="mb-[18px] flex flex-wrap items-center gap-[18px]">
            {v.teams.map(t =>
              t.logo ? (
                <img
                  key={t.id}
                  className="object-contain drop-shadow-[0_3px_10px_rgba(0,0,0,.55)] max-md:h-[48px] max-md:w-[48px]"
                  src={t.logo}
                  alt={t.displayName}
                  width={72}
                  height={72}
                />
              ) : null
            )}
          </div>
          <div className="mb-[14px] inline-flex flex-wrap items-center gap-[10px]">
            <Badge
              variant="ghost"
              className="gap-[7px] rounded-[3px] border-0 bg-[rgba(255,255,255,.12)] px-[11px] py-[5px] text-[12px] font-bold tracking-[.6px] whitespace-normal text-white uppercase"
            >
              {[v.city, v.state].filter(Boolean).join(', ')}
            </Badge>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-[32px]">
            <div className="min-w-0">
              <h1 className="max-w-[16ch] font-display text-[clamp(40px,7vw,86px)] leading-[.95] tracking-[1px] text-white uppercase">
                {v.name}
              </h1>
              {v.teams.length ? (
                <div className="mt-[10px] text-[15px] font-semibold tracking-[.3px] text-[#bdbdbd]">
                  Home of{' '}
                  {v.teams.map((t, i) => {
                    const rec = leagueRecords[t.league]?.records[t.id];
                    return (
                      <span key={`${t.league}:${t.id}`}>
                        {i > 0 ? ' · ' : ''}
                        <b className="text-white">{t.displayName}</b>
                        {rec ? (
                          <b
                            className="ml-[6px] font-display text-[15px] font-normal tracking-[.5px] text-brand"
                            title={`${leagueRecords[t.league]?.season ?? ''} regular season · #${rec.rank} of ${rec.teams} by win %`}
                          >
                            {fmtRecord(rec)}
                          </b>
                        ) : null}
                      </span>
                    );
                  })}
                </div>
              ) : null}
              <div className="mt-[16px] flex flex-wrap gap-[12px] max-md:flex-col max-md:items-stretch">
                <LogAtVenueButton
                  games={past ?? here}
                  venueName={v.name}
                  venueId={v.id}
                  className="shadow-[0_6px_18px_rgba(0,0,0,.1)] transition-[filter,translate] duration-[120ms,80ms] ease-[ease] hover:brightness-[.96] active:translate-y-[1px] max-md:w-full"
                />
                <Button
                  asChild
                  variant="brand"
                  className="h-auto rounded-[8px] px-[20px] py-[12px] font-display text-[15px] font-normal tracking-[.5px] text-[#111]! shadow-[0_6px_18px_rgba(0,0,0,.1)] transition-[filter,translate] duration-[120ms,80ms] ease-[ease] hover:brightness-[.96] active:translate-y-[1px] max-md:w-full"
                >
                  <Link to="/venue-plan" search={{ id: v.id }}>
                    Plan your visit →
                  </Link>
                </Button>
              </div>
            </div>
            {/* Location header (map) stacked above the score cards — Phase 5.
                VenueMap renders null while loading / when a venue has no
                coordinates, so the column collapses to just the cards.
                Phones (mobile decongestion): this whole column reads as its own
                band under the hero copy — divider on top, score cards FIRST as
                a 2-up grid (flex-col-reverse), then the map. Desktop layout is
                untouched. */}
            <div className="flex w-full flex-col gap-[14px] min-[900px]:w-[420px] max-md:flex-col-reverse max-md:border-t-2 max-md:border-white/15 max-md:pt-[18px]">
              <VenueMap venueId={v.id} name={v.name} city={v.city} state={v.state} />
              <div className="flex flex-wrap gap-[12px] max-md:grid max-md:grid-cols-2">
                {snap ? (
                  <div className={cn(vscoreCls, 'border-2 border-brand shadow-[0_8px_22px_rgba(247,223,2,.34)]')}>
                    <div className={cn(vscoreLabCls, 'text-[#16160f]')}>
                      <img
                        className="h-[18px] w-[18px] flex-none rounded-[4px]"
                        src="/img/logo.png"
                        alt=""
                        width={18}
                        height={18}
                      />{' '}
                      Snapback Score
                    </div>
                    <div className={vscoreValCls}>{snap.final.toFixed(1)}</div>
                    <div className={vscoreSubCls}>Expert-rated · #{snap.rank}</div>
                  </div>
                ) : null}
                <div className={cn(vscoreCls, 'border border-[#e6e6e0] shadow-[0_8px_22px_rgba(0,0,0,.32)]')}>
                  <div className={cn(vscoreLabCls, 'text-[#8a8a82]')}>Fan Score</div>
                  <div className={vscoreValCls}>{hasFan ? fan!.score.toFixed(1) : '–'}</div>
                  <div className={vscoreSubCls}>
                    {hasFan
                      ? `${fan!.count} fan ${fan!.count === 1 ? 'rating' : 'ratings'}`
                      : 'Be the first to rank it'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* WHAT DO I NEED TO KNOW — the crowdsourced info-discovery core */}
      <section className="bg-[#f7f6f2] py-[48px]" ref={forumRef}>
        <div className={container}>
          <div className={eyebrowCls}>Snapback · crowdsourced</div>
          <div className="shead-row">
            <h2 className={sheadCls}>What do I need to know?</h2>
            <div className="shead-actions">
              <Link
                to="/venue-plan"
                search={{ id: v.id }}
                className="wtk-addbar guide inline-flex items-center rounded-full bg-brand px-6 py-3 font-sans text-[13px] font-extrabold uppercase tracking-[.5px] whitespace-nowrap text-[#141414]! cursor-pointer hover:brightness-105 [line-height:normal]"
              >
                Build your guide →
              </Link>
              <AddTipButton onOpen={() => setTipOpen(true)} />
            </div>
          </div>
          <div className={ssubCls}>Insider tips &amp; reviews from fans who've actually been to {v.name}</div>
          <ExpertNotes scope="venue" targetId={v.id} />
          <WhatToKnow
            key={`venue:${v.id}`}
            scope="venue"
            targetId={v.id}
            leagues={v.teams.map(t => t.league)}
            composerOpen={tipOpen}
            onComposerClose={() => setTipOpen(false)}
            onTipPosted={tipPosted}
            cancelLabel={tip || fromLog ? 'Skip' : 'Cancel'}
          />
          <div className="mt-8">
            <Reviews
              scope="venue"
              targetId={v.id}
              venueName={v.name}
              venueCity={v.city}
              venueRatings={myRating}
              defaultRating={myRating ? Math.round(myRating.score) : null}
              startOpen={review && !!user}
            />
          </div>
        </div>
      </section>

      {/* IN THE STADIUM — curated amenity intel (self-hides until a venue has
          curated rows, so uncurated venues add zero DOM here). */}
      <StadiumAmenities venueId={v.id} venueName={v.name} leagues={v.teams.map(t => t.league)} />

      <section className="bg-white py-[48px]">
        <div className={container}>
          <div className={eyebrowCls}>On the schedule</div>
          <h2 className={cn(sheadCls, 'mb-[5px]')}>Games here</h2>
          <div className={ssubCls}>Upcoming &amp; recent at {v.name}</div>
          {here === null ? <div className={eleadCls}>Loading games…</div> : null}
          {here && !here.length ? <div className={eleadCls}>No games on the schedule here right now.</div> : null}
          {here && here.length ? (
            <div className="mt-[6px] flex flex-col gap-[10px]">
              {/* Phones: the log button drops UNDER each game row full-width —
                side-by-side left two small targets 10px apart. */}
              {here.slice(0, 20).map(g => (
                <div key={g.id} className="flex items-stretch gap-[10px] max-md:flex-col max-md:gap-[6px]">
                  <Link
                    to="/game"
                    search={{ id: g.id, league: g.league }}
                    className="grid min-w-0 flex-1 grid-cols-[auto_1fr_auto] items-center gap-[14px] rounded-[8px] border-2 border-ink-soft bg-white px-[16px] py-[13px] [transition:translate_.12s,filter_.12s] hover:translate-x-[-2px] hover:translate-y-[-2px] hover:drop-shadow-[7px_7px_0_#222] active:translate-x-[1px] active:translate-y-[1px] max-md:grid-cols-[auto_1fr]"
                  >
                    <Badge
                      variant="ghost"
                      className="rounded-[4px] border-0 bg-ink-soft px-[8px] py-[4px] text-[11px] font-extrabold tracking-[.6px] whitespace-normal text-white"
                    >
                      {SPORTS[g.league].label}
                    </Badge>
                    <span className="text-[16px] font-extrabold text-ink-soft">
                      {g.away.location || g.away.displayName} <span className="font-bold text-muted">@</span>{' '}
                      {g.home.location || g.home.displayName}
                    </span>
                    <span className="text-[12.5px] font-bold tracking-[.4px] whitespace-nowrap text-muted uppercase max-md:col-start-2 max-md:justify-self-start">
                      {g.state === 'post'
                        ? 'Final'
                        : g.state === 'in'
                          ? g.detail || 'Live'
                          : `${fmt(g.date)} · ${kickoff(g.date)}`}
                    </span>
                  </Link>
                  <LogGameButton
                    game={g}
                    venueId={v.id}
                    compact
                    className="flex-none self-center max-md:w-full max-md:self-stretch max-md:py-[10px]"
                  />
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      {/* Next hops — the journey continues from here (venues worth adding to the
          same trip). */}
      <NearbyVenues city={v.city} state={v.state} excludeId={v.id} />

      <LeaveTipPrompt open={tipPrompt} venueName={v.name} onAccept={acceptTipPrompt} onDismiss={dismissTipPrompt} />
      <IntelPrompt
        open={intelPrompt}
        venueName={v.name}
        venueId={v.id}
        startAt={intelStart}
        giveaway={gwActive}
        alreadyEntered={gwAlready}
        signedIn={!!user}
        onLeaveTip={acceptIntelTip}
        onFeedbackAuthNeeded={intelFeedbackAuth}
        onDismiss={closeIntelPrompt}
        onComplete={closeIntelPrompt}
        onEntered={intelEntered}
      />
    </>
  );
}
