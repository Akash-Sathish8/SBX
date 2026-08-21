import { createTRPCContext } from '@trpc/tanstack-react-query';
import type { AppRouter } from '@sbx/api';

/**
 * Typed hooks for the whole API. `AppRouter` is a TYPE import from @sbx/api —
 * no server code crosses into the client bundle.
 */
export const { TRPCProvider, useTRPC, useTRPCClient } = createTRPCContext<AppRouter>();
