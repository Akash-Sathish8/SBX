// City-level geo helpers for the /near page. Coordinates come from the
// generated public/data/city-coords.json (scripts/build-city-coords.mjs) —
// centroids per distinct venue city, keyed by cityKey(). Games in a city the
// builder couldn't resolve simply carry no distance (honest gap).
import { getJSON } from './dataCache';

export interface LatLng {
  lat: number;
  lng: number;
}

// MUST match the builder's keying (scripts/build-city-coords.mjs).
export const cityKey = (city?: string, state?: string) =>
  `${(city || '').trim().toLowerCase()}|${(state || '').trim().toLowerCase()}`;

export function loadCityCoords(): Promise<Record<string, LatLng>> {
  return getJSON('/data/city-coords.json');
}

// Metro-downtown overrides for the venue page's 🏙 Downtown marker. The city
// centroid is an honest "downtown" for single-city metros, but boroughs and
// suburb-named pro venues need the real metro core: Yankee Stadium's city is
// "Bronx" and MetLife's is "East Rutherford", yet fans mean Manhattan.
// Keys are cityKey() with the state as its 2-letter code; downtownFor()
// normalizes full state names (the DB stores both spellings).
const MANHATTAN: LatLng = { lat: 40.7128, lng: -74.006 };
const DOWNTOWN_OVERRIDES: Record<string, LatLng> = {
  'bronx|ny': MANHATTAN,
  'queens|ny': MANHATTAN,
  'brooklyn|ny': MANHATTAN,
  'staten island|ny': MANHATTAN,
  'flushing|ny': MANHATTAN,
  'elmont|ny': MANHATTAN,
  'east rutherford|nj': MANHATTAN, // MetLife
  'foxborough|ma': { lat: 42.3555, lng: -71.0605 }, // → Boston
  'landover|md': { lat: 38.8951, lng: -77.0364 }, // → Washington DC
  'miami gardens|fl': { lat: 25.7743, lng: -80.1937 }, // → Miami
  'inglewood|ca': { lat: 34.0407, lng: -118.2468 }, // → Los Angeles
  'arlington|tx': { lat: 32.7767, lng: -96.797 }, // → Dallas
  'glendale|az': { lat: 33.4484, lng: -112.074 }, // → Phoenix
  'avondale|az': { lat: 33.4484, lng: -112.074 }, // → Phoenix
  'orchard park|ny': { lat: 42.8864, lng: -78.8784 }, // → Buffalo
  'speedway|in': { lat: 39.7684, lng: -86.1581 }, // → Indianapolis
  'ashwaubenon|wi': { lat: 44.5133, lng: -88.0133 }, // → Green Bay
  'santa clara|ca': { lat: 37.3382, lng: -121.8863 }, // → San Jose
  'east hartford|ct': { lat: 41.7658, lng: -72.6734 }, // → Hartford
  'sunrise|fl': { lat: 26.1224, lng: -80.1373 }, // → Fort Lauderdale
};
// Full-name → code for just the states that appear in the override table.
const STATE_CODES: Record<string, string> = {
  'new york': 'ny',
  'new jersey': 'nj',
  massachusetts: 'ma',
  maryland: 'md',
  florida: 'fl',
  california: 'ca',
  texas: 'tx',
  arizona: 'az',
  indiana: 'in',
  wisconsin: 'wi',
  connecticut: 'ct',
};

/** Curated metro-downtown point for a venue's city, or null to use the centroid. */
export function downtownFor(city?: string, state?: string): LatLng | null {
  const s = (state || '').trim().toLowerCase();
  return DOWNTOWN_OVERRIDES[cityKey(city, STATE_CODES[s] ?? s)] ?? null;
}

// Great-circle distance in miles (haversine; Earth radius 3958.8 mi).
export function haversineMiles(a: LatLng, b: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 3958.8 * Math.asin(Math.sqrt(s));
}

export const fmtMiles = (n: number) => `${Math.round(n).toLocaleString()} mi`;

// The user's chosen "near me" location (from geolocation or a picked city),
// persisted so /near and /venues "Near you" share the same anchor.
export interface Anchor extends LatLng {
  label: string;
}
const ANCHOR_KEY = 'sbx:near-loc:v1';

export function loadAnchor(): Anchor | null {
  if (typeof window === 'undefined') return null;
  try {
    const a = JSON.parse(window.localStorage.getItem(ANCHOR_KEY) || 'null');
    return a && typeof a.lat === 'number' && typeof a.lng === 'number' ? a : null;
  } catch {
    return null;
  }
}
export function saveAnchor(a: Anchor) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ANCHOR_KEY, JSON.stringify(a));
  } catch {
    /* ignore */
  }
}
