import { useEffect, useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { container } from '../lib/ui'
import { SiteNav } from '../components/SiteNav'
import { PageCssGuard } from '../components/PageCssGuard'
import { useAuth } from '../components/auth/AuthProvider'
import { getJSON } from '../lib/dataCache'
import { LEAGUES, isLeague, type League } from '../lib/sports'
import type { Venue } from '../lib/espn'
import { useVisits } from '../components/checklist/useVisits'
import { StadiumChecklist } from '../components/checklist/StadiumChecklist'
import { BucketListWizard } from '../components/checklist/BucketListWizard'
import type { NextGame } from '../components/checklist/StadiumCard'

// First-visit funnel flag: once the wizard is finished (signup, skip, or
// browse), signed-out visitors land straight on the checklist afterwards.
const WIZARD_KEY = 'sbx:stadium-wizard-done'

// The stadium checklist — Phase 4's gamification centerpiece. Works signed out
// (marks live in localStorage and merge into the account on signup — that's the
// account-creation funnel) and signed in (saved + cross-device via /api/visits).
export const Route = createFileRoute('/stadiums')({
  // `?league=mlb` deep-links a tab (home band, profile chips, shared URLs).
  validateSearch: (s: Record<string, unknown>) => {
    const out: { league?: League } = {}
    const l = typeof s.league === 'string' ? s.league : undefined
    if (l && isLeague(l) && LEAGUES.includes(l)) out.league = l
    return out
  },
  head: () => ({ meta: [{ title: 'Snapback · Stadium checklist' }] }),
  component: StadiumsPage,
})

function StadiumsPage() {
  const { user, loading } = useAuth()
  const navigate = Route.useNavigate()
  const { league = 'nfl' } = Route.useSearch()
  const visits = useVisits()
  // null = not read yet (SSR-safe) — keeps the wizard/checklist choice stable.
  const [wizardDone, setWizardDone] = useState<boolean | null>(null)
  useEffect(() => {
    try { setWizardDone(window.localStorage.getItem(WIZARD_KEY) === '1') } catch { setWizardDone(true) }
  }, [])
  const finishWizard = () => {
    try { window.localStorage.setItem(WIZARD_KEY, '1') } catch { /* private mode */ }
    setWizardDone(true)
  }
  const [byLeague, setByLeague] = useState<Record<string, Venue[]> | null>(null)
  const [err, setErr] = useState<string | null>(null)
  // Next games arrive per league as tabs are visited; keyed so switching tabs
  // never shows another league's dates.
  const [nextByLeague, setNextByLeague] = useState<Record<string, Record<string, NextGame>>>({})
  const [alertsOn, setAlertsOn] = useState(false)

  // All four pro leagues up front — the tabs show live "n/total" counts.
  useEffect(() => {
    let alive = true
    Promise.all(
      LEAGUES.map((l) =>
        getJSON(`/api/venues?league=${l}`).then((r: any) => [l, Array.isArray(r?.data) ? r.data : []] as const),
      ),
    )
      .then((pairs) => { if (alive) setByLeague(Object.fromEntries(pairs)) })
      .catch(() => { if (alive) setErr("Couldn't load venues.") })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    let alive = true
    getJSON(`/api/next-games?league=${league}`)
      .then((r: any) => { if (alive) setNextByLeague((p) => ({ ...p, [league]: r?.ok && r.data ? r.data : {} })) })
      .catch(() => { if (alive) setNextByLeague((p) => ({ ...p, [league]: {} })) })
    return () => { alive = false }
  }, [league])

  // Alert opt-in mirrors the users row (owner-only /api/profile, so raw fetch —
  // getJSON's session memo would leak state across sign-out).
  useEffect(() => {
    if (!user) return
    let alive = true
    fetch('/api/profile')
      .then((r) => r.json())
      .then((j) => { if (alive && j?.ok) setAlertsOn(!!j.profile?.alertsOptIn) })
      .catch(() => {})
    return () => { alive = false }
  }, [user])
  const setAlerts = (v: boolean) => {
    setAlertsOn(v) // optimistic
    fetch('/api/profile', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ alertsOptIn: v }),
    }).catch(() => {})
  }

  return (
    <div className="min-h-screen bg-[#f4f4f4] font-sans text-[#33352f]">
      <PageCssGuard id="stadiums" />
      <SiteNav active="stadiums" />
      {err ? (
        <div className={container}><div className="px-[4px] py-[46px] text-[17px] font-semibold text-muted">{err}</div></div>
      ) : loading || (!user && wizardDone === null) ? (
        // Session/flag still resolving — hold a neutral dark shell so neither
        // the wizard nor the checklist flashes at the wrong audience.
        <section className="min-h-[50vh] bg-ink-soft" aria-busy="true" />
      ) : !user && !wizardDone ? (
        <BucketListWizard
          league={league}
          onLeague={(l) => navigate({ search: (s) => ({ ...s, league: l }), replace: true })}
          byLeague={byLeague}
          visits={visits}
          onDone={finishWizard}
        />
      ) : (
        <StadiumChecklist
          league={league}
          onLeague={(l) => navigate({ search: (s) => ({ ...s, league: l }), replace: true })}
          byLeague={byLeague}
          nextGames={nextByLeague[league] ?? {}}
          visits={visits}
          alerts={user ? { value: alertsOn, onChange: setAlerts } : undefined}
        />
      )}
      <footer className="bg-black py-[40px] text-[13px] text-[#888]">
        <div className={container}>© 2026 Snapback Sports · Stadium checklist. <Link className="font-bold text-brand!" to="/">← Experiences</Link></div>
      </footer>
    </div>
  )
}
