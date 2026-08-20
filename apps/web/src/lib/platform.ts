// Where is the app running? Plain web, an installed PWA, or (later) the
// Capacitor native shell. The native shell wraps the deployed site in a
// WebView, so runtime detection — not build flags — is how the web code adapts
// (hide "Install app", route sharing through the native bridge, etc.).

export function isNativeApp(): boolean {
  // The Capacitor shell injects this global; nothing types it in a web build.
  return typeof window !== 'undefined' && !!(window as Window & { Capacitor?: unknown }).Capacitor;
}

export function isStandalonePWA(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches === true;
}
