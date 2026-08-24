import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { api } from '../../lib/trpcClient';
import { Pager, VenueFilter, VisibilityBadge, adminCard, errBanner, fmtDate, useDebounced } from './shared';

interface AdminReviewRow {
  id: string;
  scope: string;
  targetId: string;
  venueName: string | null;
  gameId: string | null;
  rating: number | null;
  body: string;
  author: string;
  userId: string;
  visibility: string;
  createdAt: string;
  up: number;
  down: number;
}

const LIMIT = 50;

export function AdminReviewsTab() {
  const [rows, setRows] = useState<AdminReviewRow[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const [venueId, setVenueId] = useState<string | null>(null);
  const [visibility, setVisibility] = useState('');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<AdminReviewRow | null>(null);

  useEffect(() => {
    let alive = true;
    // oxlint-disable-next-line react/set-state-in-effect -- request lifecycle for the admin fetch: marks the list in-flight when a filter changes, which is not derivable during render
    setLoading(true);
    api()
      .admin.reviews.list.query({
        limit: LIMIT,
        offset,
        q: q || undefined,
        venueId: venueId ?? undefined,
        visibility: (visibility || undefined) as 'public' | 'hidden' | undefined,
      })
      .then(r => {
        if (!alive) return;
        setRows(r.items);
        setTotal(r.total);
        setErr(null);
        // Concurrent deletes can shrink the total under the current page.
        if (r.total <= offset && offset > 0) setOffset(0);
      })
      .catch(e => {
        if (alive) setErr(e instanceof Error ? e.message : 'Could not load reviews.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [q, venueId, visibility, offset]);

  const adopt = (r: AdminReviewRow) => setRows(cur => cur.map(x => (x.id === r.id ? r : x)));

  const toggleVisibility = async (r: AdminReviewRow) => {
    setErr(null);
    try {
      adopt(
        await api().admin.reviews.setVisibility.mutate({
          id: r.id,
          visibility: r.visibility === 'hidden' ? 'public' : 'hidden',
        })
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not update the review.');
    }
  };

  const remove = async (r: AdminReviewRow) => {
    setErr(null);
    try {
      await api().admin.reviews.delete.mutate({ id: r.id });
      setRows(cur => cur.filter(x => x.id !== r.id));
      setTotal(n => Math.max(0, n - 1));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not delete the review.');
    }
  };

  return (
    <div className={adminCard}>
      <div className="flex flex-wrap items-center gap-2 pb-3">
        <Input
          value={search}
          onChange={e => {
            setSearch(e.target.value);
            if (offset !== 0) setOffset(0); // filter changes restart paging from the top
          }}
          placeholder="Search body, author…"
          className="h-9 w-[240px] rounded-[7px] border-2 border-[#111] bg-white shadow-none focus-visible:ring-0"
        />
        <VenueFilter
          venueId={venueId}
          onChange={v => {
            setVenueId(v?.id ?? null);
            if (offset !== 0) setOffset(0);
          }}
        />
        <NativeSelect
          value={visibility}
          onChange={e => {
            setVisibility(e.target.value);
            if (offset !== 0) setOffset(0);
          }}
          className="h-9 w-auto rounded-[7px] border-2 border-[#111] bg-white text-[13px] font-semibold"
        >
          <NativeSelectOption value="">All visibility</NativeSelectOption>
          <NativeSelectOption value="public">Public</NativeSelectOption>
          <NativeSelectOption value="hidden">Hidden</NativeSelectOption>
        </NativeSelect>
      </div>

      {err && <div className={errBanner}>{err}</div>}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Venue</TableHead>
            <TableHead>Rating</TableHead>
            <TableHead>Review</TableHead>
            <TableHead>Author</TableHead>
            <TableHead className="text-right">▲ / ▼</TableHead>
            <TableHead>Visibility</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(r => (
            <TableRow key={r.id} className={r.visibility === 'hidden' ? 'opacity-60' : undefined}>
              <TableCell className="whitespace-nowrap">{fmtDate(r.createdAt)}</TableCell>
              <TableCell className="max-w-[160px] truncate font-semibold">{r.venueName ?? r.targetId}</TableCell>
              <TableCell className="whitespace-nowrap">{r.rating != null ? `${r.rating}/10` : '—'}</TableCell>
              <TableCell className="max-w-[360px]">
                <div className="truncate text-[#6b6b6b]">{r.body}</div>
              </TableCell>
              <TableCell className="whitespace-nowrap">{r.author}</TableCell>
              <TableCell className="text-right whitespace-nowrap">
                {r.up} / {r.down}
              </TableCell>
              <TableCell>
                <VisibilityBadge visibility={r.visibility} />
              </TableCell>
              <TableCell className="text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-2 border-[#111] font-extrabold"
                      aria-label={`Actions for review by ${r.author}`}
                    >
                      ⋯
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => toggleVisibility(r)}>
                      {r.visibility === 'hidden' ? 'Unhide' : 'Hide'}
                    </DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onClick={() => setDeleting(r)}>
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {loading && rows.length === 0 && (
        <div className="py-8 text-center text-[13px] font-bold text-[#6b6b6b] uppercase">Loading…</div>
      )}
      {!loading && rows.length === 0 && (
        <div className="py-8 text-center text-[13px] font-bold text-[#6b6b6b] uppercase">No reviews match.</div>
      )}

      <Pager offset={offset} limit={LIMIT} total={total} onOffset={setOffset} />

      <AlertDialog open={!!deleting} onOpenChange={o => !o && setDeleting(null)}>
        <AlertDialogContent className="border-[3px] border-[#111] shadow-[8px_8px_0_#000]">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this review?</AlertDialogTitle>
            <AlertDialogDescription>
              The review by {deleting?.author} is removed permanently, votes and all. Hiding it is reversible — deleting
              is not.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-[#e2483d] font-extrabold text-white uppercase hover:bg-[#c23a30]"
              onClick={() => {
                if (deleting) remove(deleting);
                setDeleting(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
