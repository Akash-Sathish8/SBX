import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { api } from '../../lib/trpcClient';
import { VENUE_SECTION_KEYS, VenueFilter, errBanner, sectionLabel } from './shared';
import type { AdminTipRow } from './AdminTipsTab';

const flabel = 'text-[12px] font-extrabold uppercase tracking-[.5px] text-[#111]';
const fieldInput =
  'h-auto w-full rounded-[7px] border-2 border-[#111] bg-white px-[12px] py-[9px] font-sans text-[14px] shadow-none focus-visible:ring-0 md:text-[14px]';

/** Post an editorial tip AS the official Snapback account — no seed script. */
export function NewTipDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (t: AdminTipRow) => void }) {
  const [venueId, setVenueId] = useState<string | null>(null);
  const [section, setSection] = useState('tips');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const save = async () => {
    if (busy) return;
    if (!venueId) {
      setErr('Pick a venue.');
      return;
    }
    if (!body.trim()) {
      setErr('The tip needs a body.');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const created = await api().admin.tips.create.mutate({
        venueId,
        section: section as (typeof VENUE_SECTION_KEYS)[number],
        title: title.trim() ? title.trim() : null,
        body: body.trim(),
      });
      onCreated(created);
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not post the tip.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open
      onOpenChange={o => {
        if (!o) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        overlayClassName="z-[50] bg-black/55"
        className="z-[50] flex max-h-[calc(100dvh-68px)] w-[calc(100%-32px)] max-w-[520px] flex-col gap-0 overflow-hidden rounded-[10px] border-[3px] border-[#111] bg-white p-0 shadow-[8px_8px_0_#000]"
      >
        <div className="flex shrink-0 items-center justify-between border-b-[3px] border-[#111] px-[20px] py-[14px]">
          <DialogTitle className="font-display text-[20px] tracking-[1px] text-[#222] uppercase">
            New Snapback tip
          </DialogTitle>
          <DialogClose asChild>
            <button className="cursor-pointer border-0 bg-none text-[26px] leading-none text-[#111]" aria-label="Close">
              ×
            </button>
          </DialogClose>
        </div>

        <div className="flex flex-1 flex-col gap-[16px] overflow-y-auto px-[20px] py-[18px]">
          <div className="text-[12px] font-bold text-[#6b6b6b] uppercase">
            Posts as the official Snapback account (verified voice, pinned lead)
          </div>

          <div className="flex flex-col gap-[8px]">
            <Label className={flabel}>Venue</Label>
            <VenueFilter venueId={venueId} onChange={v => setVenueId(v?.id ?? null)} />
          </div>

          <div className="flex flex-col gap-[8px]">
            <Label className={flabel}>Section</Label>
            <NativeSelect
              value={section}
              onChange={e => setSection(e.target.value)}
              className="w-full rounded-[7px] border-2 border-[#111] bg-white text-[14px] font-semibold"
            >
              {VENUE_SECTION_KEYS.map(key => (
                <NativeSelectOption key={key} value={key}>
                  {sectionLabel(key)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>

          <div className="flex flex-col gap-[8px]">
            <Label className={flabel}>Title</Label>
            <Input
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder="Optional headline"
              className={fieldInput}
            />
          </div>

          <div className="flex flex-col gap-[8px]">
            <Label className={flabel}>Body</Label>
            <Textarea value={body} onChange={e => setBody(e.target.value)} rows={5} className={fieldInput} />
          </div>

          {err && <div className={errBanner}>{err}</div>}
        </div>

        <div className="flex shrink-0 justify-end gap-[10px] border-t-[3px] border-[#111] px-[20px] py-[14px]">
          <Button variant="outline" className="border-2 border-[#111] font-extrabold uppercase" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="brand" className="font-extrabold uppercase" disabled={busy} onClick={save}>
            {busy ? 'Posting…' : 'Post tip'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
