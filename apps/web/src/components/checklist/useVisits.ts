import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { loadMyVisits, saveMyVisits, mergeVisits } from '../../lib/myVisits';
import { loadMyRankings } from '../../lib/myRankings';
import { api } from '../../lib/trpcClient';

// All checklist state in one hook: manual marks (toggleable) + diary-derived
// checks (locked — they come from logged games). Anonymous users work entirely
// from localStorage; on sign-in the local list merges with the account's
// (newest ts wins) and the server settles to match — same flow rank.tsx uses.
export interface VisitsState {
  hydrated: boolean;
  manual: Set<string>; // manually checked venue ids
  diary: Set<string>; // venue ids from logged games (locked checks)
  visited: Set<string>; // manual ∪ diary
  toggle: (venueId: string) => void;
}

const union = (a: Set<string>, b: Set<string>) => new Set([...a, ...b]);

export function useVisits(): VisitsState {
  const { user } = useAuth();
  const [hydrated, setHydrated] = useState(false);
  const [manual, setManual] = useState<Set<string>>(() => new Set());
  const [diary, setDiary] = useState<Set<string>>(() => new Set());

  // Load once on the client (localStorage is unavailable during SSR). Anonymous
  // diary = venue ids on this device's local rankings; signed-in diary is
  // replaced by the server's (which also resolves legacy name-only rows).
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- seeds from localStorage, which is unavailable during SSR; reading it in render would break hydration
    setManual(new Set(loadMyVisits().map(v => v.venueId)));
    setDiary(new Set(loadMyRankings().flatMap(r => (r.venueId ? [r.venueId] : []))));
    setHydrated(true);
  }, []);

  // Signed in: merge this device's marks with the account's, adopt the result,
  // and settle the server to match — makes the checklist saved + cross-device.
  useEffect(() => {
    if (!hydrated || !user) return;
    let alive = true;
    (async () => {
      try {
        const data = await api().visits.list.query();
        if (!alive) return;
        const merged = mergeVisits(loadMyVisits(), data.manual);
        setManual(new Set(merged.map(v => v.venueId)));
        setDiary(new Set(data.diary.map(String)));
        saveMyVisits(merged);
        api()
          .visits.save.mutate({ visits: merged })
          .catch(() => {});
      } catch {
        /* offline — keep the local list */
      }
    })();
    return () => {
      alive = false;
    };
  }, [hydrated, user]);

  const toggle = useCallback(
    (venueId: string) => {
      if (diary.has(venueId)) return; // locked: remove the game log to un-check
      const on = !manual.has(venueId);
      const next = on
        ? [...loadMyVisits().filter(v => v.venueId !== venueId), { venueId, ts: Date.now() }]
        : loadMyVisits().filter(v => v.venueId !== venueId);
      saveMyVisits(next);
      setManual(new Set(next.map(v => v.venueId)));
      if (user) {
        const req = on
          ? api().visits.save.mutate({ visits: [{ venueId, ts: Date.now() }] })
          : api().visits.remove.mutate({ venueId });
        req.catch(() => {});
      }
    },
    [diary, manual, user]
  );

  return { hydrated, manual, diary, visited: union(manual, diary), toggle };
}
