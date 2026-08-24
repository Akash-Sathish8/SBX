import { useEffect, useState } from 'react';
import { api } from '../../lib/trpcClient';
import { adminCard, errBanner } from './shared';

interface Overview {
  tips: { total: number; hidden: number; recent: number };
  reviews: { total: number; hidden: number; recent: number };
  users: { total: number; recent: number; banned: number };
  feedbackOpen: number;
  topVenues: Array<{ venueId: string; venueName: string | null; tipCount: number }>;
}

function Stat({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className={adminCard}>
      <div className="text-[12px] font-extrabold tracking-[.5px] text-[#6b6b6b] uppercase">{label}</div>
      <div className="font-display text-[34px] leading-tight">{value}</div>
      {sub && <div className="text-[12px] font-bold text-[#6b6b6b] uppercase">{sub}</div>}
    </div>
  );
}

/** The landing tab: content/user counts (7-day recency) + busiest venues. */
export function AdminOverviewTab() {
  const [data, setData] = useState<Overview | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api()
      .admin.overview.query()
      .then(d => {
        if (alive) setData(d);
      })
      .catch(e => {
        if (alive) setErr(e instanceof Error ? e.message : 'Could not load the overview.');
      });
    return () => {
      alive = false;
    };
  }, []);

  if (err) return <div className={errBanner}>{err}</div>;
  if (!data) return <div className="py-8 text-center text-[13px] font-bold text-[#6b6b6b] uppercase">Loading…</div>;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <Stat
          label="Tips"
          value={data.tips.total}
          sub={`+${data.tips.recent} this week · ${data.tips.hidden} hidden`}
        />
        <Stat
          label="Reviews"
          value={data.reviews.total}
          sub={`+${data.reviews.recent} this week · ${data.reviews.hidden} hidden`}
        />
        <Stat
          label="Fans"
          value={data.users.total}
          sub={`+${data.users.recent} this week${data.users.banned ? ` · ${data.users.banned} banned` : ''}`}
        />
        <Stat label="Open feedback" value={data.feedbackOpen} sub="in the Feedback tab" />
      </div>

      <div className={adminCard}>
        <h2 className="font-display pb-3 text-[18px] tracking-[.5px] uppercase">Most-tipped venues</h2>
        <div className="flex flex-col gap-2">
          {data.topVenues.map((v, i) => (
            <div
              key={v.venueId}
              className="flex items-center justify-between border-b border-[#eee] pb-2 last:border-0"
            >
              <span className="font-semibold">
                <span className="text-[#6b6b6b]">#{i + 1}</span> {v.venueName ?? v.venueId}
              </span>
              <span className="text-[13px] font-extrabold uppercase">{v.tipCount} tips</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
