// Device-level suppression for the ?intel=1 contribution prompt: once a fan
// has answered (tip/feedback submitted) or dismissed it, intel links on this
// device fall back to the plain scroll-to-forum behavior. Gates ONLY the
// auto-open — the ?tip=1 / ?fb=1 sign-in continuations never consult it.

const KEY = 'sbx:intel-prompt-done:v1';

export function isIntelPromptSuppressed(): boolean {
  if (typeof window === 'undefined') return true; // never auto-open during SSR
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function suppressIntelPrompt(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KEY, '1');
  } catch {
    /* private mode */
  }
}
