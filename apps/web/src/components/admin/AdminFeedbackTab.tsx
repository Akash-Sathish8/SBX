import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '../../lib/trpcClient';
import { Pager, adminCard, errBanner, fmtDate } from './shared';

interface FeedbackRow {
  id: string;
  userId: string;
  username: string | null;
  email: string | null;
  venueId: string | null;
  venueName: string | null;
  path: string | null;
  body: string;
  createdAt: string;
  resolvedAt: string | null;
}

const LIMIT = 50;

/** Reader for fan-submitted site feedback — it lands in D1 with no other surface. */
export function AdminFeedbackTab() {
  const [rows, setRows] = useState<FeedbackRow[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [openOnly, setOpenOnly] = useState(true);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    // oxlint-disable-next-line react/set-state-in-effect -- request lifecycle for the admin fetch: marks the list in-flight when the filter changes, which is not derivable during render
    setLoading(true);
    api()
      .admin.feedback.list.query({ limit: LIMIT, offset, openOnly })
      .then(r => {
        if (!alive) return;
        setRows(r.items);
        setTotal(r.total);
        setErr(null);
        if (r.total <= offset && offset > 0) setOffset(0);
      })
      .catch(e => {
        if (alive) setErr(e instanceof Error ? e.message : 'Could not load feedback.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [offset, openOnly]);

  const resolve = async (row: FeedbackRow, resolved: boolean) => {
    setErr(null);
    try {
      const updated = await api().admin.feedback.resolve.mutate({ id: row.id, resolved });
      if (openOnly && resolved) {
        setRows(cur => cur.filter(x => x.id !== row.id));
        setTotal(n => Math.max(0, n - 1));
      } else {
        setRows(cur => cur.map(x => (x.id === row.id ? updated : x)));
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not update the feedback.');
    }
  };

  return (
    <div className={adminCard}>
      <div className="flex flex-wrap items-center gap-2 pb-3">
        <NativeSelect
          value={openOnly ? 'open' : 'all'}
          onChange={e => {
            setOpenOnly(e.target.value === 'open');
            if (offset !== 0) setOffset(0);
          }}
          className="h-9 w-auto rounded-[7px] border-2 border-[#111] bg-white text-[13px] font-semibold"
        >
          <NativeSelectOption value="open">Open only</NativeSelectOption>
          <NativeSelectOption value="all">All feedback</NativeSelectOption>
        </NativeSelect>
      </div>

      {err && <div className={errBanner}>{err}</div>}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>From</TableHead>
            <TableHead>Where</TableHead>
            <TableHead>Feedback</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(f => (
            <TableRow key={f.id} className={f.resolvedAt ? 'opacity-60' : undefined}>
              <TableCell className="whitespace-nowrap">{fmtDate(f.createdAt)}</TableCell>
              <TableCell className="whitespace-nowrap">
                <div className="font-extrabold">{f.username ?? '—'}</div>
                <div className="text-[12px] text-[#6b6b6b]">{f.email}</div>
              </TableCell>
              <TableCell className="max-w-[180px] truncate font-semibold">{f.venueName ?? f.path ?? '—'}</TableCell>
              <TableCell className="max-w-[420px] whitespace-normal">{f.body}</TableCell>
              <TableCell className="text-right">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-2 border-[#111] text-[12px] font-extrabold uppercase"
                  onClick={() => resolve(f, !f.resolvedAt)}
                >
                  {f.resolvedAt ? 'Reopen' : 'Resolve'}
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {loading && rows.length === 0 && (
        <div className="py-8 text-center text-[13px] font-bold text-[#6b6b6b] uppercase">Loading…</div>
      )}
      {!loading && rows.length === 0 && (
        <div className="py-8 text-center text-[13px] font-bold text-[#6b6b6b] uppercase">
          {openOnly ? 'No open feedback — inbox zero.' : 'No feedback yet.'}
        </div>
      )}

      <Pager offset={offset} limit={LIMIT} total={total} onOffset={setOffset} />
    </div>
  );
}
