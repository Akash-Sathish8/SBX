import { createTRPCContext } from '@trpc/tanstack-react-query';
import { createTRPCClient, httpBatchLink } from '@trpc/client';
import type { AppRouter } from '@sbx/api';
import { authClient } from '@/auth/authClient';
import { absUrl } from './config';

/**
 * `AppRouter` is a TYPE-ONLY import and @sbx/api is a devDependency, so none of
 * the server (Drizzle, cloudflare:workers, the Anthropic SDK) can reach a phone.
 * Dropping the `type` keyword here would pull all of it into the Metro bundle.
 */
export const { TRPCProvider, useTRPC, useTRPCClient } = createTRPCContext<AppRouter>();

export const trpcClient = createTRPCClient<AppRouter>({
  links: [
    httpBatchLink({
      url: absUrl('/api/trpc'),
      // Same deterministic auth path apiFetch used: the Better Auth expo client
      // keeps the session cookie in SecureStore and we attach it explicitly,
      // rather than trusting iOS's implicit cookie jar.
      headers() {
        const cookie = authClient.getCookie();
        return cookie ? { cookie } : {};
      },
    }),
  ],
});

import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';

/** Every response shape, inferred from the server. Nothing here is hand-written. */
export type RouterOutputs = inferRouterOutputs<AppRouter>;
export type RouterInputs = inferRouterInputs<AppRouter>;
