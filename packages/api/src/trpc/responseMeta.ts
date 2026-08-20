import type { AnyRouter } from '@trpc/server';

/**
 * Reinstates the Cache-Control headers the REST routes used to send.
 *
 * Each procedure declares its policy via .meta({ cache }). Batching is the trap:
 * httpBatchLink merges several procedures into ONE response that can carry only
 * one Cache-Control, so a batch is cacheable only if EVERY path in it is, and
 * then only at the tightest s-maxage in the batch. Anything else — a mutation, an
 * error, one uncacheable path — falls back to no-store. That default is why a
 * procedure that forgets .meta() leaks nothing.
 */
export function createResponseMeta(appRouter: AnyRouter) {
  const policies = new Map<string, string>();
  for (const [path, proc] of Object.entries(appRouter._def.procedures as Record<string, unknown>)) {
    const cache = (proc as { _def?: { meta?: { cache?: unknown } } })._def?.meta?.cache;
    if (typeof cache === 'string') policies.set(path, cache);
  }

  const sMaxAge = (v: string): number => {
    const m = /s-maxage=(\d+)/.exec(v);
    return m ? Number(m[1]) : Number.POSITIVE_INFINITY;
  };

  return ({ paths, type, errors }: { paths?: readonly string[]; type: string; errors: readonly unknown[] }) => {
    const noStore = { headers: { 'cache-control': 'no-store' } };
    if (type !== 'query' || errors.length || !paths?.length) return noStore;

    const found = paths.map(p => policies.get(p));
    if (found.some(v => v === undefined)) return noStore;

    const tightest = (found as string[]).reduce((a, b) => (sMaxAge(a) <= sMaxAge(b) ? a : b));
    return { headers: { 'cache-control': tightest } };
  };
}
