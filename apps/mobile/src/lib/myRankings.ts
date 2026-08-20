import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { queryClient } from './queryClient';
import { putRankings } from '@/api/queries';
import type { UserRanking } from '@/api/types';

// AsyncStorage port of the web's src/lib/myRankings.ts — same storage key
// semantics and MyRank shape, so a fan's local ballot means the same thing on
// both clients. Signed-in writes mirror to D1 via PUT /api/rankings (the
// server re-verifies the composite score).
const RANKINGS_KEY = 'sbx:my-rankings:v1';
const QK = ['my-rankings'] as const;

export async function loadMyRankings(): Promise<UserRanking[]> {
  try {
    const raw = await AsyncStorage.getItem(RANKINGS_KEY);
    const arr = JSON.parse(raw || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

async function persist(list: UserRanking[]): Promise<void> {
  list.sort((a, b) => b.score - a.score);
  try {
    await AsyncStorage.setItem(RANKINGS_KEY, JSON.stringify(list));
  } catch {
    // storage full — keep going, server copy (if signed in) still lands
  }
  queryClient.setQueryData(QK, [...list]);
}

export async function saveMyRanking(rank: UserRanking, opts?: { sync?: boolean }): Promise<void> {
  const list = (await loadMyRankings()).filter(r => r.gameId !== rank.gameId);
  list.push(rank);
  await persist(list);
  if (opts?.sync) putRankings([rank]).catch(() => {});
}

export async function removeMyRanking(gameId: string): Promise<void> {
  const list = (await loadMyRankings()).filter(r => r.gameId !== gameId);
  await persist(list);
}

// On sign-in: push the local ballot up (server upserts + recomputes scores),
// then adopt the server's merged list as local truth — the same "save your
// rankings" model the web runs after auth.
export async function syncMyRankingsAfterSignIn(fetchServer: () => Promise<UserRanking[]>): Promise<void> {
  try {
    const local = await loadMyRankings();
    if (local.length) await putRankings(local);
    const merged = await fetchServer();
    await persist(merged);
  } catch {
    // offline or auth hiccup — local ballot stays, next sync catches up
  }
}

export function useMyRankings() {
  return useQuery({ queryKey: QK, queryFn: loadMyRankings, staleTime: Infinity });
}
