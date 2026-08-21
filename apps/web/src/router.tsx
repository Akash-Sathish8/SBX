import { createRouter as createTanStackRouter, Link } from '@tanstack/react-router';
import { QueryClient } from '@tanstack/react-query';
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query';
import { routeTree } from './routeTree.gen';
import { createClient } from './lib/trpcClient';
import { TRPCProvider } from './lib/trpc';

// Inline-styled so it renders correctly with no per-route stylesheet mounted
// (this component can appear on any unknown URL).
function NotFound() {
  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        background: '#0a0a0a',
        color: '#fff',
        fontFamily: "'Barlow', sans-serif",
        textAlign: 'center',
        padding: 24,
      }}
    >
      <img src="/img/logo.png" alt="Snapback" style={{ width: 64, height: 64 }} />
      <h1 style={{ fontFamily: "'Anton', sans-serif", fontSize: 48, margin: 0, letterSpacing: 1 }}>OFFSIDE</h1>
      <p style={{ margin: 0, opacity: 0.8 }}>This page doesn't exist. The play continues back home.</p>
      <Link
        to="/"
        style={{
          background: '#FFD400',
          color: '#0a0a0a',
          padding: '12px 28px',
          fontWeight: 700,
          textDecoration: 'none',
          textTransform: 'uppercase',
        }}
      >
        Back to Snapback →
      </Link>
    </div>
  );
}

export function getRouter() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // SSR-rendered data is already fresh on first paint; without this the
        // client immediately refetches everything it was just handed.
        staleTime: 60_000,
        retry: 1,
      },
    },
  });

  // On the server the fetch needs an absolute origin; in the browser a relative
  // path is correct and keeps the session cookie same-origin.
  const trpcClient = createClient(
    typeof window === 'undefined' ? (process.env.SBX_ORIGIN ?? 'http://localhost:3000') : ''
  );

  const router = createTanStackRouter({
    routeTree,
    context: { queryClient, trpc: trpcClient },
    Wrap: ({ children }) => (
      <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
        {children}
      </TRPCProvider>
    ),
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    defaultNotFoundComponent: NotFound,
    // App-like cross-page fade on navigations (View Transitions API).
    // Progressive enhancement: browsers without support just don't animate.
    defaultViewTransition: true,
  });

  // Dehydrates query results rendered during SSR and rehydrates them into the
  // client cache — this is what @tanstack/react-router-ssr-query was installed for.
  setupRouterSsrQueryIntegration({ router, queryClient });

  return router;
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
