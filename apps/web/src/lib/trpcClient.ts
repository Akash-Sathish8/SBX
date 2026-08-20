import { createTRPCClient, httpBatchLink, httpLink, splitLink } from '@trpc/client';
import type { AppRouter } from '@sbx/api';

/**
 * Cacheable public queries go over a NON-batching link.
 *
 * httpBatchLink merges procedures into one response that can carry only one
 * Cache-Control, so batching a public query with a private one collapses the
 * whole batch to no-store and we lose the edge cache in front of D1. Splitting
 * on the `cacheable` context flag keeps those requests individually cacheable;
 * everything else still batches.
 */
const url = '/api/trpc';

export function createClient(baseUrl = '') {
  return createTRPCClient<AppRouter>({
    links: [
      splitLink({
        condition: op => op.context.cacheable === true,
        true: httpLink({ url: baseUrl + url }),
        false: httpBatchLink({ url: baseUrl + url }),
      }),
    ],
  });
}

/**
 * Shared client for imperative call sites (effects, event handlers, lib modules)
 * that aren't inside a React component and so can't use useTRPCClient().
 * Lazy so the SSR origin is resolved at first call, not at module load.
 */
let _api: ReturnType<typeof createClient> | null = null;
export function api() {
  if (!_api) {
    _api = createClient(typeof window === 'undefined' ? (process.env.SBX_ORIGIN ?? 'http://localhost:3000') : '');
  }
  return _api;
}
