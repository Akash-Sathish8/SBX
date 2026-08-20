// PWA plumbing: service-worker registration + the Android/Chrome install
// prompt. Called once from __root's mount effect. iOS has no prompt API —
// installability there is Share → Add to Home Screen, which the manifest +
// apple-touch-icon already make correct — so `canInstall()` simply stays
// false and no install UI renders.

// The event Chromium fires as `beforeinstallprompt`. It isn't in lib.dom, so
// addEventListener hands it to us as a plain `Event`; `prompt()` is optional
// because only the browsers implementing the proposal attach it.
interface BeforeInstallPromptEvent extends Event {
  prompt?: () => Promise<void>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());

export function initPwa() {
  if (typeof window === 'undefined') return;
  // Register only in production builds — a dev SW caches Vite's dev assets and
  // turns HMR into a hall of mirrors.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); // no mini-infobar; we surface our own menu item
    deferredPrompt = e;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });
}

// useSyncExternalStore-shaped so SiteNav can subscribe.
export function subscribeInstall(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
export function canInstall(): boolean {
  return deferredPrompt != null;
}

export async function promptInstall() {
  const p = deferredPrompt;
  if (!p) return;
  deferredPrompt = null;
  notify();
  try {
    await p.prompt?.();
  } catch {
    /* user dismissed */
  }
}
