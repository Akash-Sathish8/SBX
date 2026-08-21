import { useEffect } from 'react';
import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router';
import { prewarmShared } from '../lib/dataCache';
import { initPwa } from '../lib/pwa';
import { AuthProvider } from '../components/auth/AuthProvider';
import { AssistantChat } from '../components/AssistantChat';

import appCss from '../styles.css?url';
// Eagerly preload every page's stylesheet at startup so client-side navigation
// applies page CSS from cache near-instantly — mitigates the flash of unstyled
// content (FOUC) from the per-route <link> loading after the HTML paints. Kept as
// preload (not mounted stylesheets) so it never conflicts with the per-route link
// that styles each page on first/SSR paint, incl. CSS shared across routes.
// (entries drop out of this list as each page converts to Tailwind and its
// css file is deleted — games/venues/teams/conferences are already gone)
import agendaCss from '../pages/agenda.css?url';
import shareCss from '../pages/share.css?url';

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      {
        name: 'viewport',
        // Lock zoom on mobile (no pinch / double-tap zoom) per product decision.
        content: 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover',
      },
      // Mobile browser chrome matches the brand black instead of flashing white.
      { name: 'theme-color', content: '#0a0a0a' },
      // Stop iOS Safari from auto-linking kickoff times / scores as phone numbers.
      { name: 'format-detection', content: 'telephone=no' },
      { name: 'mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
      { title: 'Snapback' },
    ],
    links: [
      // Brand fonts: Anton (headers/taglines), Barlow (body) — global, every page needs them.
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Anton&family=Barlow:wght@400;500;600;700;800&display=swap',
      },
      { rel: 'icon', type: 'image/png', href: '/img/logo.png' },
      // 180px opaque (ink-padded) icon — iOS home screens reject transparency.
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
      // Installability: the manifest was generated but never linked before.
      { rel: 'manifest', href: '/manifest.json' },
      // styles.css = the Tailwind entry + global fallbacks. Untagged so
      // PageCssGuard never disables it; legacy per-route CSS still wins ties
      // (it loads after, unlayered) while pages convert.
      { rel: 'stylesheet', href: appCss },
      // preload (not prefetch): iOS Safari ignores rel=prefetch, so the warmup
      // never happened on the platform that needs it most.
      { rel: 'preload', as: 'style', href: agendaCss },
      { rel: 'preload', as: 'style', href: shareCss },
    ],
  }),
  shellComponent: RootDocument,
});

function RootDocument({ children }: { children: React.ReactNode }) {
  // Warm the JSON every interior route shares (games index, fan intel) + the
  // logo right after first paint, so the first navigation already has its data.
  // initPwa: service-worker registration (prod only) + install-prompt capture.
  useEffect(() => {
    prewarmShared();
    initPwa();
  }, []);
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <AuthProvider>
          {children}
          {/* BackBuddy — the Snapback assistant, present on every page (scopes itself by route) */}
          <AssistantChat />
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  );
}
