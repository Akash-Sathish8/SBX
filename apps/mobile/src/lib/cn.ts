import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

// The web app's class combiner (apps/web src/lib/utils.ts), used here for the
// same reason: NativeWind resolves conflicting utilities by CSS source order,
// NOT by the order they appear in the className string, so a caller's
// `text-[20px]` will not reliably beat a component's default `text-[22px]`.
// twMerge drops the loser before the string ever reaches NativeWind.
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
