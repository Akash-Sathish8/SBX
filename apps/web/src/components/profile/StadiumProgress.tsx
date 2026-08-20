import { Link } from '@tanstack/react-router';
import { SPORTS, LEAGUES } from '../../lib/sports';
import type { ProfileData } from './types';
import { card, count, editMini } from './ui';

// The profile's slice of the stadium checklist, rendered as a card inside the
// Stats section: one progress row per pro league, linking into /stadiums on
// that league's tab. With zero visits the OWNER still sees the all-zero rows
// (an inviting checklist); public profiles hide the card instead (same rule
// FavoritesRow uses). Discovery for brand-new users lives in the header's
// "Start your stadium checklist" chiplet, not here.
export function StadiumProgress({ stadiums, mine }: { stadiums: ProfileData['stadiums']; mine: boolean }) {
  if (!stadiums) return null;
  const rows = LEAGUES.map(l => ({ l, ...(stadiums[l] ?? { visited: 0, total: 0 }) })).filter(r => r.total > 0);
  const done = rows.reduce((s, r) => s + r.visited, 0);
  const total = rows.reduce((s, r) => s + r.total, 0);
  if (!rows.length || (!done && !mine)) return null;

  return (
    <div className={`${card} px-[18px] py-[16px]`}>
      <div className="mb-[12px] flex items-center justify-between gap-[10px]">
        <span className="inline-flex items-center gap-[8px] text-[12px] font-extrabold uppercase tracking-[.6px] text-[#111]">
          Stadiums{' '}
          <span className={count}>
            {done}/{total}
          </span>
        </span>
        {/* owner only — /stadiums shows the VIEWER's checklist, not this profile's */}
        {mine ? (
          <Link to="/stadiums" className={editMini}>
            View checklist →
          </Link>
        ) : null}
      </div>
      <div className="flex flex-col gap-[9px]">
        {rows.map(({ l, visited, total: t }) => (
          <Link
            key={l}
            to="/stadiums"
            search={{ league: l }}
            title={`${visited} of ${t} ${SPORTS[l].label} venues visited`}
            className="group grid grid-cols-[64px_1fr_auto] items-center gap-[10px] no-underline active:translate-x-[1px] active:translate-y-[1px]"
          >
            <span className="text-[12px] font-extrabold uppercase tracking-[.4px] text-[#444] group-hover:text-[#111]">
              {SPORTS[l].label}
            </span>
            <span className="h-[12px] overflow-hidden rounded-[6px] border border-[#222] bg-[#efefef]">
              <span
                className="block h-full bg-brand"
                style={{ width: `${t ? Math.round((visited / t) * 100) : 0}%` }}
              />
            </span>
            <span className="min-w-[52px] text-right text-[13px] font-extrabold text-[#111]">
              {visited}
              <span className="text-[#9a9a9a]">/{t}</span>
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
