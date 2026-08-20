import { createFileRoute } from '@tanstack/react-router';
import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { appRouter, responseMeta } from '@sbx/api';
import { getUserFromRequest, getVoterFromRequest } from '@/lib/auth.functions';
function handler(request: Request) {
  return fetchRequestHandler({
    endpoint: '/api/trpc',
    req: request,
    router: appRouter,
    // Reinstates the per-route Cache-Control the REST handlers used to send.
    responseMeta,
    createContext: async ({ resHeaders }) => {
      const user = await getUserFromRequest(request);
      // Signed-out fans still get one vote per device via the sbx_anon cookie.
      // A procedure returns a value rather than a Response, so the only way to
      // issue that cookie is through resHeaders.
      const { voter, setCookie } = getVoterFromRequest(request, user?.id);
      if (setCookie) resHeaders.append('set-cookie', setCookie);
      return { user, voter, request, resHeaders };
    },
  });
}

export const Route = createFileRoute('/api/trpc/$')({
  server: {
    handlers: {
      GET: ({ request }) => handler(request),
      POST: ({ request }) => handler(request),
    },
  },
});
