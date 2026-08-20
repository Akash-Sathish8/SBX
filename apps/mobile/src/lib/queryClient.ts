import { QueryClient } from '@tanstack/react-query';

// Module-level singleton so non-hook code (myRankings/myVisits sync) can
// invalidate queries. _layout.tsx provides this same instance to the tree.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      staleTime: 30_000,
      refetchOnReconnect: true,
    },
  },
});
