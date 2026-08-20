// The single share choke point. Web today = navigator.share (native sheet:
// AirDrop, Instagram, Snapchat, Save Image…). When the Capacitor shell ships,
// this is the ONE place that branches to the native Share plugin
// (navigator.share is unreliable inside WKWebView) — callers never change.
//
// Callers must invoke these inside a fresh user gesture: Safari's transient
// activation rule silently degrades share() called from timers/async chains.

export function canShareFiles(files: File[]): boolean {
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
  return !!(nav?.canShare && nav.canShare({ files }));
}

export async function shareImageFile(file: File, title: string, text?: string): Promise<void> {
  // Future: if (isNativeApp()) → Capacitor Share.share() with a written temp file.
  try {
    await (navigator as any).share({ files: [file], title, text });
  } catch {
    /* sheet dismissed by the user — not an error */
  }
}
