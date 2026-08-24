import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '../../lib/trpcClient';
import { Pager, adminCard, errBanner } from './shared';

interface ActionRow {
  id: string;
  adminId: string;
  adminName: string | null;
  action: string;
  targetKind: string | null;
  targetId: string | null;
  detail: string | null;
  createdAt: string;
}

const LIMIT = 50;

const fmtWhen = (iso: string) => {
  const d = new Date(iso);
  return isNaN(d.getTime())
    ? ''
    : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

// Destructive actions get the red badge; everything else stays neutral.
const isDestructive = (action: string) =>
  action.endsWith('.delete') || action.endsWith('.hide') || action.endsWith('.ban');

/** The append-only audit trail — every admin mutation lands here. */
export function AdminActivityTab() {
  const [rows, setRows] = useState<ActionRow[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    // oxlint-disable-next-line react/set-state-in-effect -- request lifecycle for the admin fetch: marks the list in-flight when paging, which is not derivable during render
    setLoading(true);
    api()
      .admin.activity.list.query({ limit: LIMIT, offset })
      .then(r => {
        if (!alive) return;
        setRows(r.items);
        setTotal(r.total);
        setErr(null);
      })
      .catch(e => {
        if (alive) setErr(e instanceof Error ? e.message : 'Could not load activity.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [offset]);

  return (
    <div className={adminCard}>
      {err && <div className={errBanner}>{err}</div>}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>When</TableHead>
            <TableHead>Admin</TableHead>
            <TableHead>Action</TableHead>
            <TableHead>Detail</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(a => (
            <TableRow key={a.id}>
              <TableCell className="whitespace-nowrap">{fmtWhen(a.createdAt)}</TableCell>
              <TableCell className="font-extrabold whitespace-nowrap">{a.adminName ?? a.adminId}</TableCell>
              <TableCell>
                <Badge
                  className={
                    isDestructive(a.action)
                      ? 'border-2 border-[#111] bg-[#e2483d] font-extrabold text-white uppercase'
                      : 'border-2 border-[#111] bg-white font-extrabold text-[#111] uppercase'
                  }
                >
                  {a.action}
                </Badge>
              </TableCell>
              <TableCell className="max-w-[420px] truncate text-[#6b6b6b]">{a.detail ?? '—'}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {loading && rows.length === 0 && (
        <div className="py-8 text-center text-[13px] font-bold text-[#6b6b6b] uppercase">Loading…</div>
      )}
      {!loading && rows.length === 0 && (
        <div className="py-8 text-center text-[13px] font-bold text-[#6b6b6b] uppercase">No admin activity yet.</div>
      )}

      <Pager offset={offset} limit={LIMIT} total={total} onOffset={setOffset} />
    </div>
  );
}
