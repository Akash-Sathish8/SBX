import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { api } from '../../lib/trpcClient';
import { EVENT_SECTION_KEYS, VENUE_SECTION_KEYS, errBanner, sectionLabel } from './shared';
import type { AdminTipRow } from './AdminTipsTab';

const flabel = 'text-[12px] font-extrabold uppercase tracking-[.5px] text-[#111]';
const fieldInput =
  'h-auto w-full rounded-[7px] border-2 border-[#111] bg-white px-[12px] py-[9px] font-sans text-[14px] shadow-none focus-visible:ring-0 md:text-[14px]';

/** Admin edit: recategorize a tip and/or fix its title & body. */
export function EditTipDialog({
  tip,
  onClose,
  onSaved,
}: {
  tip: AdminTipRow;
  onClose: () => void;
  onSaved: (t: AdminTipRow) => void;
}) {
  const [section, setSection] = useState(tip.section);
  const [title, setTitle] = useState(tip.title ?? '');
  const [body, setBody] = useState(tip.body);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const sections = tip.scope === 'event' ? EVENT_SECTION_KEYS : VENUE_SECTION_KEYS;

  const save = async () => {
    if (busy) return;
    if (!body.trim()) {
      setErr('The tip needs a body.');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      const updated = await api().admin.tips.update.mutate({
        id: tip.id,
        section,
        title: title.trim() ? title.trim() : null,
        body: body.trim(),
      });
      onSaved(updated);
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save the tip.');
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
          <DialogTitle className="font-display text-[20px] uppercase tracking-[1px] text-[#222]">Edit tip</DialogTitle>
          <DialogClose asChild>
            <button className="cursor-pointer border-0 bg-none text-[26px] leading-none text-[#111]" aria-label="Close">
              ×
            </button>
          </DialogClose>
        </div>

        <div className="flex flex-1 flex-col gap-[16px] overflow-y-auto px-[20px] py-[18px]">
          <div className="text-[12px] font-bold text-[#6b6b6b] uppercase">
            {tip.venueName ?? tip.targetId} · by {tip.author}
          </div>

          <div className="flex flex-col gap-[8px]">
            <Label className={flabel}>Section</Label>
            <NativeSelect
              value={section}
              onChange={e => setSection(e.target.value)}
              className="w-full rounded-[7px] border-2 border-[#111] bg-white text-[14px] font-semibold"
            >
              {sections.map(key => (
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
            {busy ? 'Saving…' : 'Save'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
