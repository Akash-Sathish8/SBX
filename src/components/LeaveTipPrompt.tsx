import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

// The post-log handoff dialog: every log save lands the fan on the venue page
// with ?logged=1, and this asks the one follow-up that grows the crowdsourced
// layer — "Leave a tip?". Accept/dismiss behavior lives with the venue page
// (it owns the composer, the forum scroll and the URL flag); this is just the
// controlled dialog shell in the LogGameButton chrome.
export function LeaveTipPrompt({ open, venueName, onAccept, onDismiss }: {
  open: boolean
  venueName: string
  onAccept: () => void
  onDismiss: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onDismiss() }}>
      <DialogContent
        showCloseButton={false}
        className="w-[min(440px,94vw)] max-w-none rounded-[12px] border-[3px] border-ink-soft bg-white p-6 font-sans shadow-[10px_10px_0_0_#222222] [line-height:normal]"
      >
        <DialogTitle className="mb-1 font-display text-[24px] uppercase leading-none tracking-[1px] text-ink-soft">
          Leave a tip?
        </DialogTitle>
        <DialogDescription className="mb-4 text-[14.5px] leading-[1.5] font-semibold text-[#33352f]">
          Game logged! Help the next fan going to {venueName}.
        </DialogDescription>
        <div className="flex items-center gap-[10px]">
          <Button
            variant="brand"
            className="h-auto cursor-pointer rounded-[8px] px-[18px] py-[11px] font-sans text-[13px] font-extrabold uppercase tracking-[.5px] text-[#111]"
            onClick={onAccept}
          >Leave a tip →</Button>
          <Button
            variant="ghost"
            className="h-auto cursor-pointer p-2 text-[13px] font-bold text-[#888] hover:bg-transparent hover:text-[#141414]"
            onClick={onDismiss}
          >Maybe later</Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
