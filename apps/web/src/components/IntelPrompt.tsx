import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogTitle,
} from '@/components/ui/responsive-dialog';
import { GIVEAWAY, enterGiveaway } from '@/lib/giveaway';
import { api } from '../lib/trpcClient';

type Step = 'choose' | 'feedback' | 'thanks' | 'congrats';

// Shared button classes (LeaveTipPrompt idiom).
const brandBtnCls =
  'h-auto cursor-pointer rounded-[8px] px-[18px] py-[13px] font-sans text-[13px] font-extrabold uppercase tracking-[.5px] text-[#111]';
const outlineBtnCls =
  'h-auto cursor-pointer rounded-[8px] border-2 border-ink-soft bg-white px-[18px] py-[12px] font-sans text-[13px] font-extrabold uppercase tracking-[.5px] text-[#141414] hover:bg-[#f6f4ea]';
const ghostBtnCls =
  'h-auto cursor-pointer p-2 py-[11px] text-[13px] font-bold text-[#888] hover:bg-transparent hover:text-[#141414]';
const titleCls = 'mb-1 font-display text-[24px] uppercase leading-none tracking-[1px] text-ink-soft';
const descCls = 'mb-4 text-[14.5px] leading-[1.5] font-semibold text-[#33352f]';

// One-shot CSS confetti for the congrats step (brand palette). Pieces animate
// via .gw-confetti/@keyframes gw-fall in styles.css and end faded-out
// (forwards) — no loop, no cleanup. Wrapper hides under reduced motion.
function Confetti() {
  const pieces = useMemo(() => {
    const colors = ['#f7df02', '#222222', '#ffffff'];
    return Array.from({ length: 24 }, (_, i) => ({
      left: `${((i * 41) % 97) + 2}%`,
      background: colors[i % 3],
      delay: `${((i * 7) % 12) / 10}s`,
      duration: `${2.2 + ((i * 13) % 12) / 10}s`,
      rot: `${360 + ((i * 67) % 540)}deg`,
      w: 6 + (i % 3) * 2,
      h: 8 + ((i + 1) % 3) * 2,
      inset: i % 3 === 2, // white pieces need an ink edge on the white dialog
    }));
  }, []);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-10 overflow-hidden motion-reduce:hidden">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="gw-confetti"
          style={
            {
              left: p.left,
              background: p.background,
              width: p.w,
              height: p.h,
              animationDelay: p.delay,
              animationDuration: p.duration,
              boxShadow: p.inset ? 'inset 0 0 0 1px #222' : undefined,
              '--gw-rot': p.rot,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

// Pure-CSS baseball diamond crest for the giveaway card: rotated brand square,
// ink corner squares as bases, center square as the mound. The rotation only
// changes the PAINTED extent (46px box → ~81px diagonal incl. bases), not the
// layout box, so an outer box sized to the visual extent keeps the crest from
// bleeding into its siblings — the mobile drawer packs them at raw margins.
function DiamondCrest() {
  const base = 'absolute h-[8px] w-[8px] bg-ink-soft';
  return (
    <div aria-hidden className="mx-auto my-1 grid h-[82px] w-[82px] place-items-center">
      <div className="relative h-[46px] w-[46px] rotate-45 border-[3px] border-ink-soft bg-brand">
        <span className={`${base} -top-[5.5px] -left-[5.5px]`} />
        <span className={`${base} -top-[5.5px] -right-[5.5px]`} />
        <span className={`${base} -bottom-[5.5px] -left-[5.5px]`} />
        <span className={`${base} -bottom-[5.5px] -right-[5.5px]`} />
        <span className="absolute top-1/2 left-1/2 h-[8px] w-[8px] -translate-x-1/2 -translate-y-1/2 bg-ink-soft" />
      </div>
    </div>
  );
}

// The ?intel=1 shared-link ask: fans arriving via a link the team posted get
// one dialog asking them to contribute — a venue tip (hands off to the forum
// composer via the callbacks; auth continuation is venue.tsx's job) or private
// website feedback (POSTed from here to /api/feedback, never shown publicly).
// `giveaway` (the ?gw=1 links) swaps the choose step for the first-pitch
// lineup card and lands entrants on a confetti congrats step; the entry POST
// for the feedback path happens HERE (tip-path entries are venue.tsx's job via
// onTipPosted). `startAt` covers the two reopen-mid-flow cases: 'feedback' for
// the ?fb=1 sign-in continuation, 'congrats' for the tip path's post-post
// celebration.
export function IntelPrompt({
  open,
  venueName,
  venueId,
  startAt,
  giveaway = false,
  alreadyEntered = false,
  signedIn,
  onLeaveTip,
  onFeedbackAuthNeeded,
  onDismiss,
  onComplete,
  onEntered,
}: {
  open: boolean;
  venueName: string;
  venueId: string;
  startAt?: 'feedback' | 'congrats';
  giveaway?: boolean;
  alreadyEntered?: boolean; // tip-path reopen: venue.tsx already knows the POST result
  signedIn: boolean;
  onLeaveTip: () => void;
  onFeedbackAuthNeeded: () => void;
  onDismiss: () => void;
  onComplete: () => void;
  onEntered?: () => void; // feedback path: entry recorded — venue.tsx strips params/suppresses
}) {
  const [step, setStep] = useState<Step>('choose');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [already, setAlready] = useState(false); // feedback-path duplicate; merged with the prop

  useEffect(() => {
    if (open) {
      // oxlint-disable-next-line react/set-state-in-effect -- restarts the flow each time venue.tsx reopens this always-mounted dialog; `step`/`text`/`already` are then driven by the buttons below (not derivable), and the open event lives in the parent
      setStep(startAt ?? 'choose');
      setText('');
      setErr(null);
      setAlready(false);
    }
  }, [open, startAt]);

  const submit = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const ok = await api()
        .misc.feedback.mutate({
          body,
          venueId: venueId ?? null,
          path: window.location.pathname + window.location.search,
        })
        .then(() => true)
        .catch(() => false);
      if (ok) {
        if (!giveaway) {
          setStep('thanks');
          return;
        }
        // Giveaway: record the entry, then celebrate. A failed POST after the
        // retry still celebrates — the fan DID contribute (reconciliation
        // query covers the rare missing row); `closed` falls back to thanks.
        const g = await enterGiveaway(venueId, 'feedback');
        if (g.closed) {
          setStep('thanks');
          return;
        }
        setAlready(!!g.alreadyEntered);
        onEntered?.();
        setStep('congrats');
      } else setErr('Could not send your feedback.');
    } catch {
      setErr('Network error. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const isAlready = already || alreadyEntered;

  return (
    // Closing from a terminal step counts as completion; every other close
    // path (Maybe later, backdrop, drawer drag-down) is a dismissal.
    <ResponsiveDialog
      open={open}
      repositionInputs={false}
      onOpenChange={o => {
        if (!o) {
          if (step === 'thanks' || step === 'congrats') onComplete();
          else onDismiss();
        }
      }}
    >
      <ResponsiveDialogContent
        showCloseButton={false}
        className="w-[min(440px,94vw)] max-w-none rounded-[12px] border-[3px] border-ink-soft bg-white p-6 font-sans shadow-[10px_10px_0_0_#222222] [line-height:normal]"
        drawerClassName="font-sans [line-height:normal]"
      >
        {step === 'choose' && !giveaway && (
          <>
            <ResponsiveDialogTitle className={titleCls}>Been to {venueName}?</ResponsiveDialogTitle>
            <ResponsiveDialogDescription className={descCls}>
              Snapback runs on fan intel — help the next fan out, or tell us how to make the site better.
            </ResponsiveDialogDescription>
            <div className="flex flex-col gap-[10px]">
              <Button variant="brand" className={brandBtnCls} onClick={onLeaveTip}>
                Leave a tip →
              </Button>
              <Button
                variant="outline"
                className={outlineBtnCls}
                onClick={() => {
                  if (signedIn) setStep('feedback');
                  else onFeedbackAuthNeeded();
                }}
              >
                Website feedback
              </Button>
              <Button variant="ghost" className={ghostBtnCls} onClick={onDismiss}>
                Maybe later
              </Button>
            </div>
          </>
        )}
        {step === 'choose' && giveaway && (
          <>
            <div className="mb-2 flex items-center justify-between border-b-2 border-ink-soft pb-2 text-[11px] font-extrabold uppercase tracking-[1.2px] text-[#9a9a92]">
              <span>{GIVEAWAY.series}</span>
              <span>{GIVEAWAY.serial}</span>
            </div>
            <DiamondCrest />
            <div className="mb-1 text-center text-[12px] font-extrabold uppercase tracking-[2px] text-[#9a9a92]">
              {GIVEAWAY.overline}
            </div>
            {/* min() keeps the headline one line down to ~300px viewports;
                leading must clear the highlight box (the box paints the full
                glyph em-box, taller than a 1.05 line), or a wrapped MOUND
                box covers the JACK TAKES line above it. */}
            <ResponsiveDialogTitle className="mb-2 text-center font-display text-[min(28px,7.2vw)] uppercase leading-[1.3] tracking-[1px] text-ink-soft">
              {GIVEAWAY.headlinePre}{' '}
              <span className="bg-brand px-1.5 [box-decoration-break:clone]">{GIVEAWAY.headlineHi}</span>
            </ResponsiveDialogTitle>
            <div className="mb-3 border-y-2 border-ink-soft py-[6px] text-center text-[12.5px] font-extrabold uppercase tracking-[2px] text-ink-soft">
              {GIVEAWAY.dateLine}
            </div>
            <ResponsiveDialogDescription className="mb-4 text-center text-[14px] leading-[1.5] font-semibold text-[#33352f]">
              You're in the right spot. Leave a tip about {venueName} or send us quick feedback on the site and you're
              entered in the ticket giveaway.{' '}
              <span className="font-extrabold text-[#141410]">We're picking {GIVEAWAY.winners} winners.</span>
            </ResponsiveDialogDescription>
            <div className="flex flex-col gap-[10px]">
              <Button variant="brand" className={brandBtnCls} onClick={onLeaveTip}>
                Leave a tip · enter free →
              </Button>
              <Button
                variant="outline"
                className={outlineBtnCls}
                onClick={() => {
                  if (signedIn) setStep('feedback');
                  else onFeedbackAuthNeeded();
                }}
              >
                Website feedback
              </Button>
              <Button variant="ghost" className={ghostBtnCls} onClick={onDismiss}>
                Maybe later
              </Button>
            </div>
            <div className="mt-3 text-center text-[11px] font-semibold text-[#9a9a92]">{GIVEAWAY.finePrint}</div>
          </>
        )}
        {step === 'feedback' && (
          <>
            <ResponsiveDialogTitle className={titleCls}>Website feedback</ResponsiveDialogTitle>
            <ResponsiveDialogDescription className="mb-3 text-[14.5px] leading-[1.5] font-semibold text-[#33352f]">
              {giveaway
                ? 'Goes straight to the team, and counts as your giveaway entry.'
                : 'Goes straight to the team — never posted publicly.'}
            </ResponsiveDialogDescription>
            <Textarea
              className="field-sizing-fixed min-h-0 w-full resize-y rounded-[8px] border-2 border-[#141414] bg-white px-[11px] py-[9px] font-sans text-[13.5px] font-medium text-[#141414] shadow-none [line-height:normal] focus-visible:border-[#caa800] focus-visible:ring-0 md:text-[13.5px]"
              rows={4}
              maxLength={1000}
              placeholder="What's confusing, broken, or missing?"
              aria-label="Website feedback"
              value={text}
              onChange={e => setText(e.target.value)}
            />
            {err ? <div className="mt-1.5 text-[12px] font-bold text-[#c0392b]">{err}</div> : null}
            <div className="mt-3 flex items-center justify-end gap-2">
              <Button variant="ghost" className={ghostBtnCls} onClick={() => setStep('choose')}>
                Back
              </Button>
              <Button variant="brand" className={brandBtnCls} disabled={busy || !text.trim()} onClick={submit}>
                {busy ? 'Sending…' : 'Send'}
              </Button>
            </div>
          </>
        )}
        {step === 'thanks' && (
          <>
            <ResponsiveDialogTitle className={titleCls}>Thank you!</ResponsiveDialogTitle>
            <ResponsiveDialogDescription className={descCls}>Sent to the Snapback team.</ResponsiveDialogDescription>
            <div className="flex justify-end">
              <Button variant="brand" className={brandBtnCls} onClick={onComplete}>
                Done
              </Button>
            </div>
          </>
        )}
        {step === 'congrats' && (
          <div className="relative overflow-hidden">
            <Confetti />
            <ResponsiveDialogTitle className="mb-2 pt-2 text-center font-display text-[30px] uppercase leading-none tracking-[1px] text-ink-soft">
              Congratulations!
            </ResponsiveDialogTitle>
            <ResponsiveDialogDescription className="mb-2 text-center text-[14.5px] leading-[1.5] font-semibold text-[#33352f]">
              You've been entered in the giveaway. We're picking{' '}
              <span className="font-extrabold text-[#141410]">{GIVEAWAY.winners} winners</span> — good luck.
            </ResponsiveDialogDescription>
            {isAlready ? (
              <div className="mb-2 text-center text-[12.5px] font-semibold text-[#9a9a92]">
                Looks like you were already in — one entry per fan, but the extra intel helps.
              </div>
            ) : null}
            <div className="mt-4 flex justify-center">
              <Button variant="brand" className={brandBtnCls} onClick={onComplete}>
                Done
              </Button>
            </div>
            <div className="mt-3 text-center text-[11px] font-semibold text-[#9a9a92]">{GIVEAWAY.finePrint}</div>
          </div>
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
