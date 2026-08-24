import { useEffect, useState } from 'react';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { api } from '../../lib/trpcClient';
import { adminCard, errBanner } from './shared';

// Both lists already carry a visibility column server-side; this tab is just
// the flip switch. Public reads are cached at the edge (s-maxage=300), so a
// flip can lag on prod for up to 5 minutes — that's expected, not a bug.
interface ExperienceRow {
  id: string;
  rank: number;
  name: string;
  location: string;
  sport: string;
  visibility: string;
}

interface BucketRow {
  id: string;
  label: string;
  sport: string | null;
  visibility: string;
}

export function AdminCuratedTab() {
  const [experiences, setExperiences] = useState<ExperienceRow[]>([]);
  const [bucket, setBucket] = useState<BucketRow[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([api().admin.experiences.list.query(), api().admin.bucketList.list.query()])
      .then(([ex, bl]) => {
        if (!alive) return;
        setExperiences(ex);
        setBucket(bl);
      })
      .catch(e => {
        if (alive) setErr(e instanceof Error ? e.message : 'Could not load curated content.');
      });
    return () => {
      alive = false;
    };
  }, []);

  const flipExperience = async (row: ExperienceRow, visible: boolean) => {
    setErr(null);
    const visibility = visible ? 'public' : 'hidden';
    setExperiences(cur => cur.map(x => (x.id === row.id ? { ...x, visibility } : x)));
    try {
      const updated = await api().admin.experiences.setVisibility.mutate({ id: row.id, visibility });
      setExperiences(cur => cur.map(x => (x.id === row.id ? { ...x, visibility: updated.visibility } : x)));
    } catch (e) {
      setExperiences(cur => cur.map(x => (x.id === row.id ? row : x)));
      setErr(e instanceof Error ? e.message : 'Could not update the experience.');
    }
  };

  const flipBucket = async (row: BucketRow, visible: boolean) => {
    setErr(null);
    const visibility = visible ? 'public' : 'hidden';
    setBucket(cur => cur.map(x => (x.id === row.id ? { ...x, visibility } : x)));
    try {
      const updated = await api().admin.bucketList.setVisibility.mutate({ id: row.id, visibility });
      setBucket(cur => cur.map(x => (x.id === row.id ? { ...x, visibility: updated.visibility } : x)));
    } catch (e) {
      setBucket(cur => cur.map(x => (x.id === row.id ? row : x)));
      setErr(e instanceof Error ? e.message : 'Could not update the event.');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      {err && <div className={errBanner}>{err}</div>}

      <div className={adminCard}>
        <h2 className="font-display pb-2 text-[18px] uppercase tracking-[.5px]">Experience rankings</h2>
        <p className="pb-3 text-[12px] font-bold text-[#6b6b6b] uppercase">
          Hidden rows drop off /rankings (edge cache lags up to 5 min on prod).
        </p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Rank</TableHead>
              <TableHead>Experience</TableHead>
              <TableHead>Sport</TableHead>
              <TableHead>Visible</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {experiences.map(x => (
              <TableRow key={x.id} className={x.visibility === 'hidden' ? 'opacity-60' : undefined}>
                <TableCell className="font-extrabold">#{x.rank}</TableCell>
                <TableCell>
                  <span className="font-semibold">{x.name}</span>
                  <span className="text-[#6b6b6b]"> · {x.location}</span>
                </TableCell>
                <TableCell>{x.sport}</TableCell>
                <TableCell>
                  <Switch
                    checked={x.visibility === 'public'}
                    onCheckedChange={v => flipExperience(x, v)}
                    aria-label={`${x.name} visible`}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className={adminCard}>
        <h2 className="font-display pb-2 text-[18px] uppercase tracking-[.5px]">Bucket list</h2>
        <p className="pb-3 text-[12px] font-bold text-[#6b6b6b] uppercase">
          Hidden events leave the catalog; fans' existing ticks are kept.
        </p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Event</TableHead>
              <TableHead>Sport</TableHead>
              <TableHead>Visible</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {bucket.map(x => (
              <TableRow key={x.id} className={x.visibility === 'hidden' ? 'opacity-60' : undefined}>
                <TableCell className="font-semibold">{x.label}</TableCell>
                <TableCell>{x.sport ?? '—'}</TableCell>
                <TableCell>
                  <Switch
                    checked={x.visibility === 'public'}
                    onCheckedChange={v => flipBucket(x, v)}
                    aria-label={`${x.label} visible`}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
