import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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
import { useAuth } from '../auth/AuthProvider';
import { Avatar } from '../profile/Avatar';
import { api } from '../../lib/trpcClient';
import { Pager, adminCard, errBanner, fmtDate, useDebounced } from './shared';

interface AdminUserRow {
  id: string;
  email: string;
  username: string | null;
  displayName: string | null;
  avatar: string | null;
  role: string;
  verified: boolean;
  banned: boolean;
  createdAt: string | null;
}

const LIMIT = 25;

export function AdminUsersTab() {
  const { user: me } = useAuth();
  const [rows, setRows] = useState<AdminUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim());
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  // Role changes are the one user action gated behind a confirm.
  const [roleChange, setRoleChange] = useState<AdminUserRow | null>(null);

  useEffect(() => {
    let alive = true;
    // oxlint-disable-next-line react/set-state-in-effect -- request lifecycle for the admin fetch: marks the list in-flight when the search changes, which is not derivable during render
    setLoading(true);
    api()
      .admin.users.search.query({ q, limit: LIMIT, offset })
      .then(r => {
        if (!alive) return;
        setRows(r.items);
        setTotal(r.total);
        setErr(null);
        // Concurrent changes can shrink the total under the current page.
        if (r.total <= offset && offset > 0) setOffset(0);
      })
      .catch(e => {
        if (alive) setErr(e instanceof Error ? e.message : 'Could not load users.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [q, offset]);

  const adopt = (u: AdminUserRow) => setRows(cur => cur.map(x => (x.id === u.id ? u : x)));

  const setVerified = async (u: AdminUserRow, verified: boolean) => {
    setErr(null);
    // Optimistic flip so the Switch doesn't lag; the returned row settles it.
    adopt({ ...u, verified });
    try {
      adopt(await api().admin.users.setVerified.mutate({ id: u.id, verified }));
    } catch (e) {
      adopt(u);
      setErr(e instanceof Error ? e.message : 'Could not update the user.');
    }
  };

  const setBanned = async (u: AdminUserRow, banned: boolean) => {
    setErr(null);
    // Optimistic flip so the Switch doesn't lag; the returned row settles it.
    adopt({ ...u, banned });
    try {
      adopt(await api().admin.users.setBanned.mutate({ id: u.id, banned }));
    } catch (e) {
      adopt(u);
      setErr(e instanceof Error ? e.message : 'Could not update the user.');
    }
  };

  const applyRoleChange = async (u: AdminUserRow) => {
    setErr(null);
    try {
      adopt(await api().admin.users.setRole.mutate({ id: u.id, role: u.role === 'admin' ? 'user' : 'admin' }));
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not change the role.');
    }
  };

  return (
    <div className={adminCard}>
      <div className="flex flex-wrap items-center gap-2 pb-3">
        <Input
          value={search}
          onChange={e => {
            setSearch(e.target.value);
            if (offset !== 0) setOffset(0); // a new search restarts paging from the top
          }}
          placeholder="Search username or email…"
          className="h-9 w-[280px] rounded-[7px] border-2 border-[#111] bg-white shadow-none focus-visible:ring-0"
        />
      </div>

      {err && <div className={errBanner}>{err}</div>}

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>User</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Joined</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Verified</TableHead>
            <TableHead>Banned</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(u => (
            <TableRow key={u.id} className={u.banned ? 'opacity-60' : undefined}>
              <TableCell>
                <div className="flex items-center gap-2">
                  <Avatar avatar={u.avatar} name={u.username ?? u.email} size={28} />
                  <div>
                    <div className="font-extrabold">{u.username ?? '—'}</div>
                    {u.displayName && <div className="text-[12px] text-[#6b6b6b]">{u.displayName}</div>}
                  </div>
                </div>
              </TableCell>
              <TableCell className="max-w-[220px] truncate">{u.email}</TableCell>
              <TableCell className="whitespace-nowrap">{u.createdAt ? fmtDate(u.createdAt) : '—'}</TableCell>
              <TableCell>
                {u.role === 'admin' ? (
                  <Badge className="border-2 border-[#111] bg-[#111] font-extrabold text-brand uppercase">Admin</Badge>
                ) : (
                  <span className="text-[13px] text-[#6b6b6b]">User</span>
                )}
              </TableCell>
              <TableCell>
                <Switch
                  checked={u.verified}
                  onCheckedChange={v => setVerified(u, v)}
                  aria-label={`Toggle verified for ${u.username ?? u.email}`}
                />
              </TableCell>
              <TableCell>
                <Switch
                  checked={u.banned}
                  disabled={u.id === me?.id}
                  onCheckedChange={v => setBanned(u, v)}
                  aria-label={`Toggle banned for ${u.username ?? u.email}`}
                />
              </TableCell>
              <TableCell className="text-right">
                <Button
                  variant="outline"
                  size="sm"
                  className="border-2 border-[#111] text-[12px] font-extrabold uppercase"
                  disabled={u.id === me?.id}
                  title={u.id === me?.id ? 'You cannot change your own role' : undefined}
                  onClick={() => setRoleChange(u)}
                >
                  {u.role === 'admin' ? 'Remove admin' : 'Make admin'}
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
        <div className="py-8 text-center text-[13px] font-bold text-[#6b6b6b] uppercase">No users match.</div>
      )}

      <Pager offset={offset} limit={LIMIT} total={total} onOffset={setOffset} />

      <AlertDialog open={!!roleChange} onOpenChange={o => !o && setRoleChange(null)}>
        <AlertDialogContent className="border-[3px] border-[#111] shadow-[8px_8px_0_#000]">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {roleChange?.role === 'admin' ? 'Remove admin access?' : 'Grant admin access?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {roleChange?.role === 'admin'
                ? `${roleChange?.username ?? roleChange?.email} loses the /admin data manager immediately.`
                : `${roleChange?.username ?? roleChange?.email} gets full access to the /admin data manager — tips, reviews, users, curated content.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-brand font-extrabold text-[#111] uppercase hover:brightness-105"
              onClick={() => {
                if (roleChange) applyRoleChange(roleChange);
                setRoleChange(null);
              }}
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
