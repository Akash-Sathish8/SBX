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
import { EditTipDialog } from './EditTipDialog';
import { NewTipDialog } from './NewTipDialog';
import {
  Pager,
  VenueFilter,
  VisibilityBadge,
  adminCard,
  errBanner,
  fmtDate,
  sectionLabel,
  useDebounced,
  VENUE_SECTION_KEYS,
} from './shared';

export interface AdminTipRow {
  id: string;
  scope: string;
  targetId: string;
  venueName: string | null;
  section: string;
  title: string | null;
  body: string;
  author: string;
  userId: string;
  visibility: string;
  createdAt: string;
  updatedAt: string | null;
  up: number;
  down: number;
}

const LIMIT = 50;

export function AdminTipsTab() {
  const [rows, setRows] = useState<AdminTipRow[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const [venueId, setVenueId] = useState<string | null>(null);
  const [section, setSection] = useState(''); // '' = all
  const [visibility, setVisibility] = useState(''); // '' = all
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminTipRow | null>(null);
  const [deleting, setDeleting] = useState<AdminTipRow | null>(null);
  const [composing, setComposing] = useState(false);

  useEffect(() => {
    let alive = true;
    // oxlint-disable-next-line react/set-state-in-effect -- request lifecycle for the admin fetch: marks the list in-flight when a filter changes, which is not derivable during render
    setLoading(true);
    api()
      .admin.tips.list.query({
        limit: LIMIT,
        offset,
        q: q || undefined,
        venueId: venueId ?? undefined,
        section: section || undefined,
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
        if (alive) setErr(e instanceof Error ? e.message : 'Could not load tips.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [q, venueId, section, visibility, offset]);

  const adopt = (t: AdminTipRow) => setRows(cur => cur.map(r => (r.id === t.id ? t : r)));

  const toggleVisibility = async (t: AdminTipRow) => {
    setErr(null);
    try {
      adopt(
        await api().admin.tips.setVisibility.mutate({
          id: t.id,
          visibility: t.visibility === 'hidden' ? 'public' : 'hidden',
        })
      );
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not update the tip.');
    }
  };

  const remove = async (t: AdminTipRow) => {
    setErr(null);
    try {
      await api().admin.tips.delete.mutate({ id: t.id });
      setRows(cur => cur.filter(r => r.id !== t.id));
      setTotal(n => Math.max(0, n - 1));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not delete the tip.');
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
          placeholder="Search title, body, author…"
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
          value={section}
          onChange={e => {
            setSection(e.target.value);
            if (offset !== 0) setOffset(0);
          }}
          className="h-9 w-auto rounded-[7px] border-2 border-[#111] bg-white text-[13px] font-semibold"
        >
          <NativeSelectOption value="">All sections</NativeSelectOption>
          {VENUE_SECTION_KEYS.map(key => (
            <NativeSelectOption key={key} value={key}>
              {sectionLabel(key)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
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
        <Button
          variant="brand"
          size="sm"
          className="ml-auto font-extrabold uppercase"
          onClick={() => setComposing(true)}
        >
          + New tip
        </Button>
      </div>

      {err && <div className={errBanner}>{err}</div>}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Venue</TableHead>
            <TableHead>Section</TableHead>
            <TableHead>Tip</TableHead>
            <TableHead>Author</TableHead>
            <TableHead className="text-right">▲ / ▼</TableHead>
            <TableHead>Visibility</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(t => (
            <TableRow key={t.id} className={t.visibility === 'hidden' ? 'opacity-60' : undefined}>
              <TableCell className="whitespace-nowrap">{fmtDate(t.createdAt)}</TableCell>
              <TableCell className="max-w-[160px] truncate font-semibold">{t.venueName ?? t.targetId}</TableCell>
              <TableCell className="whitespace-nowrap">{sectionLabel(t.section)}</TableCell>
              <TableCell className="max-w-[320px]">
                {t.title && <div className="truncate font-extrabold">{t.title}</div>}
                <div className="truncate text-[#6b6b6b]">{t.body}</div>
              </TableCell>
              <TableCell className="whitespace-nowrap">{t.author}</TableCell>
              <TableCell className="text-right whitespace-nowrap">
                {t.up} / {t.down}
              </TableCell>
              <TableCell>
                <VisibilityBadge visibility={t.visibility} />
              </TableCell>
              <TableCell className="text-right">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="border-2 border-[#111] font-extrabold"
                      aria-label={`Actions for tip by ${t.author}`}
                    >
                      ⋯
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setEditing(t)}>Edit</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => toggleVisibility(t)}>
                      {t.visibility === 'hidden' ? 'Unhide' : 'Hide'}
                    </DropdownMenuItem>
                    <DropdownMenuItem variant="destructive" onClick={() => setDeleting(t)}>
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
        <div className="py-8 text-center text-[13px] font-bold text-[#6b6b6b] uppercase">No tips match.</div>
      )}

      <Pager offset={offset} limit={LIMIT} total={total} onOffset={setOffset} />

      {editing && <EditTipDialog tip={editing} onClose={() => setEditing(null)} onSaved={adopt} />}
      {composing && (
        <NewTipDialog
          onClose={() => setComposing(false)}
          onCreated={t => {
            setRows(cur => [t, ...cur]);
            setTotal(n => n + 1);
          }}
        />
      )}

      <AlertDialog open={!!deleting} onOpenChange={o => !o && setDeleting(null)}>
        <AlertDialogContent className="border-[3px] border-[#111] shadow-[8px_8px_0_#000]">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this tip?</AlertDialogTitle>
            <AlertDialogDescription>
              “{deleting?.title ?? deleting?.body.slice(0, 80)}” by {deleting?.author} is removed permanently, votes and
              all. Hiding it is reversible — deleting is not.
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
