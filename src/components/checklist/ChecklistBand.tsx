import { useEffect, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { container } from '../../lib/ui'
import { getJSON } from '../../lib/dataCache'
import { useAuth } from '../auth/AuthProvider'
import { SPORTS, LEAGUES, teamLogo, type League } from '../../lib/sports'
import type { Venue } from '../../lib/espn'
import { useVisits } from './useVisits'
import { LEAGUE_NOUN, visitedInLeague } from './StadiumChecklist'

// Static logo strip for the anonymous pitch — no fetch needed (ESPN CDN by
// abbreviation). A spread of iconic franchises, not a ranking.
const PITCH_ABBRS = ['GB', 'KC', 'DAL', 'MIN', 'CHI', 'SF', 'PHI', 'BUF', 'MIA', 'DET']

const bandCta =
  'h-auto cursor-pointer rounded-[6px] border-[3px] border-black bg-brand px-[22px] py-[12px] text-[14px] font-extrabold tracking-[.5px] text-[#111] uppercase shadow-[4px_4px_0_#000] duration-100 hover:-translate-x-px hover:-translate-y-px hover:bg-brand hover:text-[#111] hover:shadow-[5px_5px_0_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_#000]'

// The home page's checklist door, auth-adaptive: a loud bucket-list pitch for
// signed-out visitors (this IS the account-creation funnel), a compact
// progress strip for members (the retention hook).
export function ChecklistBand() {
  const { user, loading } = useAuth()
  const visits = useVisits()
  const [byLeague, setByLeague] = useState<Record<string, Venue[]> | null>(null)

  // Members need per-league counts; anonymous visitors get a zero-fetch pitch.
  useEffect(() => {
    if (!user) return
    let alive = true
    Promise.all(
      LEAGUES.map((l) => getJSON(`/api/venues?league=${l}`).then((r: any) => [l, Array.isArray(r?.data) ? r.data : []] as const)),
    )
      .then((pairs) => { if (alive) setByLeague(Object.fromEntries(pairs)) })
      .catch(() => { if (alive) setByLeague({}) })
    return () => { alive = false }
  }, [user])

  if (loading) return null

  // Most-progressed league leads the strip (ties keep LEAGUES order; nobody
  // at zero everywhere gets the NFL default).
  let member: { league: League; done: number; total: number } | null = null
  if (user && byLeague) {
    const counts = LEAGUES.map((l) => ({ l, n: visitedInLeague(byLeague[l] ?? [], visits.visited) }))
    const top = counts.reduce((a, b) => (b.n > a.n ? b : a))
    const league = top.n > 0 ? top.l : 'nfl'
    member = { league, done: visitedInLeague(byLeague[league] ?? [], visits.visited), total: (byLeague[league] ?? []).length }
  }

  return (
    <section className="relative overflow-hidden border-y-[3px] border-ink bg-[#191919] text-white after:pointer-events-none after:absolute after:inset-0 after:content-[''] after:bg-[image:linear-gradient(rgba(255,255,255,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.05)_1px,transparent_1px)] after:bg-[size:32px_32px]">
      <div className={cn(container, 'relative z-[1] py-[clamp(28px,4.5vw,46px)]')}>
        {!user ? (
          <>
            <div className="mb-[12px] inline-flex items-center gap-[9px] rounded-[3px] bg-brand px-[12px] py-[5px] text-[12px] font-bold tracking-[1.4px] text-[#111] uppercase shadow-[3px_3px_0_#000]">The stadium checklist</div>
            <h2 className="max-w-[24ch] font-display text-[clamp(30px,4.6vw,52px)] leading-[1.02] tracking-[.8px] text-white uppercase">
              How many NFL <span className="inline-block bg-brand px-[8px] text-[#111] shadow-[4px_4px_0_#000]">stadiums</span> have you been to?
            </h2>
            <div className="mt-[16px] flex flex-wrap items-center gap-[6px]">
              {PITCH_ABBRS.map((a) => (
                <img key={a} className="h-[34px] w-[34px] object-contain opacity-90 drop-shadow-[0_2px_4px_rgba(0,0,0,.5)]" src={teamLogo('nfl', a)} alt="" loading="lazy" decoding="async" />
              ))}
              <span className="ml-[6px] text-[13px] font-bold tracking-[.4px] text-[#9a9a92] uppercase">…all 30, plus MLB · NBA · NHL</span>
            </div>
            <div className="mt-[20px] flex flex-wrap items-center gap-[14px]">
              <Button asChild variant="outline" className={bandCta}>
                <Link to="/stadiums">Start your checklist →</Link>
              </Button>
              <span className="text-[13px] font-semibold text-[#bdbdb5]">Tap through in 30 seconds. Save it with a free account.</span>
            </div>
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-x-[26px] gap-y-[14px]">
            <div className="min-w-0">
              <div className="text-[11px] font-extrabold tracking-[2px] text-[#9a9a92] uppercase">Your stadium checklist</div>
              <div className="mt-[4px] font-display text-[clamp(26px,3.4vw,40px)] leading-none tracking-[.8px] text-white uppercase">
                {SPORTS[member?.league ?? 'nfl'].label} {LEAGUE_NOUN[member?.league ?? 'nfl']}:{' '}
                <span className="text-brand">{visits.hydrated && member ? member.done : '–'}</span>
                <span className="text-[#5a5a52]">/{member?.total || '–'}</span>
              </div>
            </div>
            <Progress
              value={member && member.total ? (member.done / member.total) * 100 : 0}
              className="h-[14px] min-w-[180px] flex-1 rounded-[4px] border-[3px] border-black bg-white/10 shadow-[3px_3px_0_#000]"
            />
            <Button asChild variant="outline" className={bandCta}>
              <Link to="/stadiums" search={{ league: member?.league }}>Continue →</Link>
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}
