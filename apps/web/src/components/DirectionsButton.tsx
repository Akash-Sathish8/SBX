import { useEffect, useState } from 'react';
import { NavigationIcon } from 'lucide-react';
import { googleDirections, appleDirections, isIosDevice } from '../lib/maps';

// One-tap "Get directions" to a venue. Opens Apple Maps on iOS/iPadOS and
// Google Maps everywhere else (including Mac browsers); the maps app routes
// from the user's current location, so no geolocation permission is requested.
//
// SSR and the first client render both use the Google URL so the markup is
// deterministic; after mount we upgrade to Apple Maps on iOS devices, which
// avoids a React hydration mismatch.
export function DirectionsButton({ lat, lng, label }: { lat: number; lng: number; label?: string }) {
  const [href, setHref] = useState(() => googleDirections(lat, lng));
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- reads navigator (isIosDevice); must run post-mount so SSR/first client render match
    if (isIosDevice()) setHref(appleDirections(lat, lng, label));
  }, [lat, lng, label]);
  return (
    <a
      className="dir-btn"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Get directions to the stadium"
    >
      <NavigationIcon size={16} aria-hidden /> Get directions
    </a>
  );
}
