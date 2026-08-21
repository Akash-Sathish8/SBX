import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { createLocalStore } from './localStore';
import { putRankings } from '@/api/queries';
import type { UserRanking } from '@/api/types';

// AsyncStorage port of the web's src/lib/myRankings.ts — same storage key
// semantics and MyRank shape, so a fan's local ballot means the same thing on
// both clients. Signed-in writes mirror to D1 via PUT /api/rankings (the
// server re-verifies the composite score).
const RANKINGS_KEY = 'sbx:my-rankings:v1';
const QK = ['my-rankings'] as const;

const isRanking = (e: unknown): e is UserRanking =>
  Boolean(e) && typeof (e as UserRanking).gameId === 'string' && typeof (e as UserRanking).score === 'number';

// Best-first, the order every screen renders.
const byScore = (list: UserRanking[]) => [...list].sort((a, b) => b.score - a.score);

const store = createLocalStore<UserRanking>({
  key: RANKINGS_KEY,
  queryKey: QK,
  validate: isRanking,
  storage: AsyncStorage,
});

export const loadMyRankings = store.load;

export async function saveMyRanking(rank: UserRanking, opts?: { sync?: boolean }): Promise<void> {
  await store.update(current => byScore([...current.filter(r => r.gameId !== rank.gameId), rank]));
  // Pushed regardless of the local write: a signed-in ballot shouldn't be lost
  // to a full disk, and the server is the durable copy.
  if (opts?.sync) putRankings([rank]).catch(() => {});
}

export async function removeMyRanking(gameId: string): Promise<void> {
  await store.update(current => current.filter(r => r.gameId !== gameId));
}

// On sign-in: push the local ballot up (server upserts + recomputes scores),
// then adopt the server's merged list as local truth — the same "save your
// rankings" model the web runs after auth.
export async function syncMyRankingsAfterSignIn(fetchServer: () => Promise<UserRanking[]>): Promise<void> {
  try {
    const local = await loadMyRankings();
    if (local.length) await putRankings(local);
    const merged = await fetchServer();
    await store.update(() => byScore(merged));
  } catch {
    // offline or auth hiccup — local ballot stays, next sync catches up
  }
}

export function useMyRankings() {
  return useQuery({ queryKey: QK, queryFn: store.load, staleTime: Infinity });
}
