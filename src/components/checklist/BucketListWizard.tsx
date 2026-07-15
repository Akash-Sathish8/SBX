import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'
import { container } from '../../lib/ui'
import { useAuth } from '../auth/AuthProvider'
import { SPORTS, LEAGUES, type League } from '../../lib/sports'
import type { Venue } from '../../lib/espn'
import type { VisitsState } from './useVisits'
import { LEAGUE_NOUN, visitedInLeague } from './StadiumChecklist'

// Editorial tier lines for the count reveal. Deliberately no percentile claims —
// we have no cross-fan data to back one (house rule: never fabricate stats).
function tierCopy(n: number, total: number, noun: string): string {
  if (n <= 0) return 'Everyone starts at zero. Time to punch your first ticket.'
  if (n >= total) return `The full set. Every single ${noun.replace(/s$/, '')} — legend status.`
  if (n >= 20) return "Elite territory. You're closing in on the full set."
  if (n >= 10) return 'Serious traveler — double digits deep.'
  if (n >= 5) return 'A real streak going. The map is filling in.'
  return "You're on the board. The road trip starts now."
}

const tileCls = (on: boolean) => cn(
  'flex cursor-pointer items-center gap-[10px] rounded-[6px] border-[3px] px-[10px] py-[8px] text-left transition-[background-color,border-color,translate] duration-100',
  on
    ? 'border-black bg-brand shadow-[4px_4px_0_#000]'
    : 'border-[#3a3a3a] bg-[#242424] hover:-translate-y-px hover:border-[#6a6a62]',
)

// The anonymous funnel: tap what you've been to → count reveal → create a free
// account to save it. Marks write through the same localStorage store the
// checklist uses, so nothing is lost whether they sign up, skip, or bail.
export function BucketListWizard({ league, onLeague, byLeague, visits, onDone }: {
  league: League
  onLeague: (l: League) => void
  byLeague: Record<string, Venue[]> | null
  visits: VisitsState
  onDone: () => void // mark the wizard finished (signup, skip, or browse)
}) {
  const { user, openAuth } = useAuth()
  const [step, setStep] = useState<'tap' | 'reveal'>('tap')
  const venues = byLeague?.[league] ?? []
  const sorted = useMemo(
    () => [...venues].sort((a, b) => (a.city || '').localeCompare(b.city || '') || a.name.localeCompare(b.name)),
    [venues],
  )
  const done = visitedInLeague(venues, visits.visited)
  const total = venues.length
  const noun = LEAGUE_NOUN[league] ?? 'stadiums'

  // Signup succeeded mid-wizard → the checklist takes over (useVisits merges
  // the taps into the new account in the background).
  useEffect(() => { if (user) onDone() }, [user, onDone])

  return (
    <section className="relative min-h-[calc(100vh-68px)] bg-ink-soft pb-[110px] text-white after:pointer-events-none after:absolute after:inset-0 after:content-[''] after:bg-[image:linear-gradient(rgba(255,255,255,.05)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.05)_1px,transparent_1px)] after:bg-[size:32px_32px]">
      <div className={cn(container, 'relative z-[1] pt-[40px]')}>
        {step === 'tap' ? (
          <>
            <div className="mb-[14px] inline-flex items-center gap-[9px] rounded-[3px] bg-brand px-[13px] py-[6px] text-[13px] font-bold tracking-[1.4px] text-[#111] uppercase shadow-[4px_4px_0_#000]">The {SPORTS[league].label} bucket list</div>
            <h1 className="max-w-[16ch] font-display text-[clamp(38px,5.6vw,68px)] leading-[1.02] tracking-[1px] text-white uppercase">
              How many {SPORTS[league].label} <span className="inline-block bg-brand px-[10px] text-[#111] shadow-[5px_5px_0_#000]">{noun}</span> have you been to?
            </h1>
            <p className="mt-[10px] mb-[4px] text-[15px] font-semibold text-[#d9d9d2]">Tap every one you've set foot in.</p>
            <div className="mt-[14px] mb-[22px] flex flex-wrap gap-[8px]">
              {LEAGUES.map((l) => (
                <Button
                  key={l}
                  variant="outline"
                  className={cn(
                    'h-auto cursor-pointer rounded-[6px] border-2 px-[12px] py-[6px] text-[12px] font-bold tracking-[.4px] uppercase shadow-none',
                    league === l ? 'border-ink-soft bg-brand text-[#111] hover:bg-brand hover:text-[#111]' : 'border-[#4a4a4a] bg-transparent text-[#d9d9d2] hover:bg-[#2e2e2e] hover:text-white',
                  )}
                  aria-pressed={league === l}
                  onClick={() => onLeague(l)}
                >
                  {SPORTS[l].label}
                </Button>
              ))}
            </div>
            {byLeague === null ? (
              <div className="py-[40px] text-[16px] font-semibold text-[#bdbdb5]">Loading {noun}…</div>
            ) : (
              <div className="grid grid-cols-2 gap-[10px] min-[640px]:grid-cols-3 min-[1000px]:grid-cols-4 min-[1280px]:grid-cols-5">
                {sorted.map((v) => {
                  const on = visits.visited.has(v.id)
                  const locked = visits.diary.has(v.id)
                  const logo = v.teams.find((t) => t.logo)?.logo
                  return (
                    <button key={v.id} type="button" className={tileCls(on)} aria-pressed={on} disabled={locked} onClick={() => visits.toggle(v.id)}>
                      {logo ? <img className="h-[34px] w-[34px] flex-none object-contain" src={logo} alt="" loading="lazy" decoding="async" /> : null}
                      <span className="min-w-0">
                        <span className={cn('block truncate text-[12.5px] leading-[1.15] font-extrabold tracking-[.2px]', on ? 'text-[#111]' : 'text-white')}>{v.name}</span>
                        <span className={cn('block truncate text-[10.5px] font-bold tracking-[.3px] uppercase', on ? 'text-[#4c4a38]' : 'text-[#9a9a92]')}>{v.city}</span>
                      </span>
                      <span className={cn('ml-auto font-display text-[16px]', on ? 'text-[#111]' : 'text-transparent')}>✓</span>
                    </button>
                  )
                })}
              </div>
            )}
          </>
        ) : (
          <div className="flex min-h-[60vh] flex-col items-start justify-center py-[30px]">
            <div className="mb-[16px] inline-flex items-center gap-[9px] rounded-[3px] bg-brand px-[13px] py-[6px] text-[13px] font-bold tracking-[1.4px] text-[#111] uppercase shadow-[4px_4px_0_#000]">Your {SPORTS[league].label} count</div>
            <div className="font-display text-[clamp(88px,16vw,190px)] leading-none tracking-[2px] text-brand duration-300 animate-in zoom-in-75" aria-live="polite">
              {done}<span className="text-[#5a5a52]">/{total}</span>
            </div>
            <p className="mt-[6px] max-w-[34ch] font-display text-[clamp(22px,3vw,34px)] leading-[1.15] tracking-[.5px] text-white uppercase">{tierCopy(done, total, noun)}</p>
            {done < total ? <p className="mt-[10px] text-[15px] font-semibold text-[#bdbdb5]">{total - done} {noun} to go.</p> : null}
            <Progress value={total ? (done / total) * 100 : 0} className="mt-[18px] h-[16px] w-full max-w-[520px] rounded-[4px] border-[3px] border-black bg-white/10 shadow-[4px_4px_0_#000]" />
            <div className="mt-[28px] flex flex-wrap items-center gap-[14px]">
              <Button
                className="h-auto cursor-pointer rounded-[6px] border-[3px] border-black bg-brand px-[24px] py-[13px] text-[15px] font-extrabold tracking-[.6px] text-[#111] uppercase shadow-[5px_5px_0_#000] duration-100 hover:-translate-x-px hover:-translate-y-px hover:bg-brand hover:shadow-[6px_6px_0_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_#000]"
                onClick={() => openAuth('register')}
              >
                Save my list — free account
              </Button>
              <Button
                variant="outline"
                className="h-auto cursor-pointer rounded-[6px] border-2 border-[#4a4a4a] bg-transparent px-[18px] py-[12px] text-[13px] font-bold tracking-[.4px] text-[#d9d9d2] uppercase shadow-none hover:bg-[#2e2e2e] hover:text-white"
                onClick={() => setStep('tap')}
              >
                ← Keep tapping
              </Button>
            </div>
            <p className="mt-[16px] text-[13px] font-semibold text-[#9a9a92]">
              Your taps stay on this device either way —{' '}
              <button type="button" className="cursor-pointer border-0 bg-transparent p-0 font-bold text-[#d9d9d2] underline decoration-brand decoration-2 underline-offset-[3px] hover:text-white" onClick={onDone}>
                just browse the checklist →
              </button>
            </p>
          </div>
        )}
      </div>

      {step === 'tap' ? (
        <div className="fixed inset-x-0 bottom-0 z-[150] border-t-[4px] border-brand bg-[#161616]/95 backdrop-blur-[4px]">
          <div className={cn(container, 'flex items-center justify-between gap-[14px] py-[12px]')}>
            <div className="flex items-baseline gap-[10px]">
              <span className="font-display text-[34px] leading-none tracking-[1px] text-brand" aria-live="polite">{visits.hydrated ? done : '–'}</span>
              <span className="text-[12px] font-bold tracking-[.5px] text-[#bdbdb5] uppercase">tapped</span>
            </div>
            <div className="flex items-center gap-[16px]">
              <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-bold tracking-[.4px] text-[#9a9a92] uppercase underline-offset-[3px] hover:text-white hover:underline" onClick={onDone}>
                Skip
              </button>
              <Button
                className="h-auto cursor-pointer rounded-[6px] border-[3px] border-black bg-brand px-[20px] py-[11px] text-[14px] font-extrabold tracking-[.5px] text-[#111] uppercase shadow-[4px_4px_0_#000] duration-100 hover:-translate-x-px hover:-translate-y-px hover:bg-brand hover:shadow-[5px_5px_0_#000] active:translate-x-[2px] active:translate-y-[2px] active:shadow-[2px_2px_0_#000]"
                onClick={() => setStep('reveal')}
              >
                Reveal my count →
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
}
