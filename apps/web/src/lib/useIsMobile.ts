import { useSyncExternalStore } from 'react';

// The JS-side phone switch, matching the CSS `max-md:` breakpoint (≤767px).
// CSS-first rule: anything visual uses Tailwind variants; this hook exists ONLY
// where component STRUCTURE differs on phones (Dialog vs bottom Drawer, popover
// vs inline calendar). The server snapshot is `false` (desktop): every consumer
// branches on it for interaction-mounted UI, so the post-hydration flip on
// phones can never paint a mismatch.
const QUERY = '(max-width: 767px)';

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

export function useIsMobile(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false
  );
}
