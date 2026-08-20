import { Link } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import type { ProfilePlan } from './types';
import type { VenueIndex } from './useVenues';
import { block, blockHead, blockH2, count, empty, card, editMini } from './ui';

function timeAgo(iso: string): string {
  const t = new Date(iso).getTime();
  if (isNaN(t)) return '';
  const s = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60);
  if (m < 60) return m + 'm ago';
  const h = Math.floor(m / 60);
  if (h < 24) return h + 'h ago';
  const d = Math.floor(h / 24);
  if (d < 30) return d + 'd ago';
  const mo = Math.floor(d / 30);
  if (mo < 12) return mo + 'mo ago';
  return Math.floor(mo / 12) + 'y ago';
}

// Saved venue guides — PRIVATE section, rendered only on the signed-in user's
// own profile (ProfileView gates on `mine` + these props being present; the
// public profile never receives them). Open drops back into the builder with
// the guide hydrated; Delete confirms first — a guide can't be re-created
// from thin air.
export function MyGuides({
  plans,
  venues,
  onDelete,
}: {
  plans: ProfilePlan[];
  venues: VenueIndex;
  onDelete: (id: string) => void;
}) {
  return (
    <section className={block}>
      <div className={blockHead}>
        <h2 className={blockH2}>
          Guides <span className={count}>{plans.length}</span>
        </h2>
      </div>
      {plans.length === 0 ? (
        <div className={empty}>You haven't saved any guides yet. Build one from any venue page.</div>
      ) : (
        <div className="flex flex-col gap-[11px]">
          {plans.map(p => {
            const v = venues.byId.get(p.venueId);
            return (
              <div key={p.id} className={card + ' px-[16px] py-[13px]'}>
                <div className="flex flex-wrap items-center gap-[10px]">
                  <span className="font-extrabold text-[#222]">{p.name}</span>
                  {v ? (
                    <Link to="/venue" search={{ id: v.id }} className="font-bold !text-[#b58900] hover:!text-[#111]">
                      {v.name}
                    </Link>
                  ) : (
                    <span className="font-bold text-[#888]">Venue</span>
                  )}
                  <span className="text-[11px] font-bold uppercase tracking-[.3px] text-[#6b6b6b]">
                    {p.items.length} {p.items.length === 1 ? 'item' : 'items'} · Updated {timeAgo(p.updatedAt)}
                  </span>
                  <span className="ml-auto flex items-center gap-[14px]">
                    <Button asChild variant="link" className={editMini}>
                      <Link to="/venue-plan" search={{ id: p.venueId, plan: p.id }}>
                        Open
                      </Link>
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="link" className={editMini + ' !text-[#c0392b] hover:!text-[#111]'}>
                          Delete
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent className="border-2 border-ink bg-white font-sans">
                        <AlertDialogHeader>
                          <AlertDialogTitle className="font-display text-[20px] tracking-[.5px] uppercase text-ink">
                            Delete "{p.name}"?
                          </AlertDialogTitle>
                          <AlertDialogDescription className="text-[13.5px] font-semibold text-[#666]">
                            This removes the guide from your profile for good. Your local draft on the venue page isn't
                            affected.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel className="h-auto cursor-pointer rounded-[8px] border-2 border-[#ddd] px-4 py-[9px] font-sans text-[12.5px] font-bold">
                            Cancel
                          </AlertDialogCancel>
                          <AlertDialogAction
                            className="h-auto cursor-pointer rounded-[8px] bg-[#c0392b] px-4 py-[9px] font-sans text-[12.5px] font-bold tracking-[.4px] text-white hover:bg-[#a93226]"
                            onClick={() => onDelete(p.id)}
                          >
                            Delete guide
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
