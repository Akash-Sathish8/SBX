import { Link } from '@tanstack/react-router';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { cardImg } from '../../lib/img';
import type { Venue } from '../../lib/espn';

// A venue's next scheduled game — mirrors /api/next-games rows (kept as a UI
// type so client components never import the server query layer).
export interface NextGame {
  date: string;
  shortName: string;
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const fmtShort = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' : `${WD[d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()}`;
};

const uniqTeams = (v: Venue) => [...new Map(v.teams.map(t => [t.id, t])).values()];

// One stadium on the checklist. The whole card is the toggle (a stretched
// button under the content); the inner "Plan this trip" / "Rate it" links sit
// above it on z-2 so they navigate instead of toggling.
export function StadiumCard({
  v,
  visited,
  locked,
  rated,
  nextGame,
  cross = [],
  onToggle,
}: {
  v: Venue;
  visited: boolean;
  locked: boolean; // diary-derived — un-check by editing the game log, not here
  rated: boolean; // has a logged game here (diary) — hides the Rate-it nudge
  nextGame?: NextGame;
  // League labels this building hosts (2+ = one visit counts on both lists —
  // 11 NBA/NHL arenas share a venue id: MSG, United Center, crypto.com, …).
  // Computed by the caller from all league lists; a single-league venue fetch
  // only carries that league's teams, so the card can't derive this itself.
  cross?: string[];
  onToggle: () => void;
}) {
  const teams = uniqTeams(v);
  const img = cardImg(v.image);
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-[8px] border-4 bg-white [content-visibility:auto] [contain-intrinsic-size:auto_240px] [transition:translate_.12s_ease-out,filter_.15s,border-color_.3s]',
        visited ? 'border-ink-soft drop-shadow-[8px_8px_0_#222]' : 'border-[#c9c9c1] drop-shadow-[6px_6px_0_#d4d4cc]',
        !locked && 'hover:-translate-x-[2px] hover:-translate-y-[2px]',
        !locked && (visited ? 'hover:drop-shadow-[11px_11px_0_#222]' : 'hover:drop-shadow-[9px_9px_0_#d4d4cc]')
      )}
    >
      <button
        type="button"
        className={cn('absolute inset-0 z-[1] cursor-pointer border-0 bg-transparent p-0', locked && 'cursor-default')}
        aria-pressed={visited}
        disabled={locked}
        onClick={onToggle}
        title={
          locked
            ? 'From your game diary — edit your log to change it'
            : visited
              ? `Un-check ${v.name}`
              : `Mark ${v.name} visited`
        }
      >
        <span className="sr-only">{visited ? `Un-check ${v.name}` : `Mark ${v.name} visited`}</span>
      </button>

      <div
        className={cn(
          'relative h-[136px] transition-[filter,opacity] duration-300',
          !visited && 'opacity-75 grayscale',
          img
            ? "bg-[#0d0d0d] bg-cover bg-center after:pointer-events-none after:absolute after:inset-0 after:content-[''] after:bg-[linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.35))]"
            : 'flex items-center justify-center bg-[radial-gradient(120%_120%_at_50%_0%,#1c1c1c,#0a0a0a)]'
        )}
        style={img ? { backgroundImage: `url('${img}')` } : undefined}
      >
        {!img ? (
          <div className="flex flex-wrap items-center justify-center gap-[10px] px-[14px]">
            {teams
              .slice(0, 3)
              .map(t =>
                t.logo ? (
                  <img
                    key={t.id}
                    className="h-[52px] w-[52px] object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,.5)]"
                    src={t.logo}
                    alt={t.displayName}
                    loading="lazy"
                    decoding="async"
                  />
                ) : null
              )}
          </div>
        ) : (
          <span className="absolute right-[10px] bottom-[10px] z-[2] flex items-center gap-[5px]">
            {teams
              .slice(0, 3)
              .map(t =>
                t.logo ? (
                  <img
                    key={t.id}
                    className="h-[34px] w-[34px] object-contain drop-shadow-[0_2px_5px_rgba(0,0,0,.65)]"
                    src={t.logo}
                    alt={t.displayName}
                    loading="lazy"
                  />
                ) : null
              )}
          </span>
        )}
        {visited ? (
          <Badge className="absolute top-[10px] left-[10px] z-[2] gap-[5px] rounded-[3px] border-2 border-ink-soft bg-brand px-[8px] py-[4px] text-[10.5px] font-extrabold tracking-[.6px] text-[#111] uppercase shadow-[3px_3px_0_#000] duration-200 animate-in zoom-in-75">
            ✓ {locked ? 'Logged' : 'Visited'}
          </Badge>
        ) : null}
        {cross.length > 1 ? (
          <Badge
            variant="ghost"
            className="absolute bottom-[10px] left-[10px] z-[2] rounded-[3px] border-0 bg-ink-soft/90 px-[7px] py-[3px] text-[9.5px] font-bold tracking-[.5px] text-white uppercase"
            title="One building — a visit counts on both lists"
          >
            {cross.join(' + ')}
          </Badge>
        ) : null}
      </div>

      <div className="px-[14px] pt-[11px] pb-[13px]">
        <div
          className={cn(
            'font-display text-[19px] leading-[1.05] tracking-[.5px]',
            visited ? 'text-ink-soft' : 'text-[#6f6f68]'
          )}
        >
          {v.name}
        </div>
        <div className="mt-[3px] truncate text-[11.5px] font-semibold tracking-[.3px] text-muted uppercase">
          {v.city ? `${v.city} · ` : ''}
          {teams.map(t => t.displayName).join(' · ')}
        </div>
        {!visited ? (
          <div className="mt-[8px] flex flex-wrap items-center justify-between gap-x-[10px] gap-y-[4px]">
            <Link
              to="/venue"
              search={{ id: v.id }}
              className="relative z-[2] text-[12px] font-extrabold tracking-[.5px] text-ink-soft uppercase underline decoration-brand decoration-[3px] underline-offset-[3px] hover:decoration-ink-soft"
            >
              Plan this trip →
            </Link>
            {nextGame ? (
              <span className="text-[11px] font-semibold text-muted">
                Next: {nextGame.shortName} · {fmtShort(nextGame.date)}
              </span>
            ) : null}
          </div>
        ) : !rated ? (
          <div className="mt-[8px]">
            <Link
              to="/venue"
              search={{ id: v.id }}
              className="relative z-[2] text-[12px] font-extrabold tracking-[.5px] text-ink-soft uppercase underline decoration-brand decoration-[3px] underline-offset-[3px] hover:decoration-ink-soft"
            >
              Been here — rate it →
            </Link>
          </div>
        ) : null}
      </div>
    </div>
  );
}
