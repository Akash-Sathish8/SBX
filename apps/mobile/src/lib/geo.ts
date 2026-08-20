import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/api/client';

// ↔ web src/lib/geo.ts — city-centroid geo for "Near you" sorting. Coordinates
// come from the deployed /data/city-coords.json (built per distinct venue
// city, keyed by cityKey); the anchor is the user's chosen location, persisted
// under the web's storage-key semantics. Device fixes come from expo-location
// instead of navigator.geolocation.

export interface LatLng {
  lat: number;
  lng: number;
}

// MUST match the builder's keying (scripts/build-city-coords.mjs).
export const cityKey = (city?: string, state?: string) =>
  `${(city || '').trim().toLowerCase()}|${(state || '').trim().toLowerCase()}`;

export function useCityCoords() {
  return useQuery({
    queryKey: ['city-coords'],
    queryFn: () => apiFetch<Record<string, LatLng>>('/data/city-coords.json'),
    staleTime: Infinity,
  });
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

// The user's "near me" anchor, persisted like the web's (localStorage there,
// AsyncStorage here — same key name).
export interface Anchor extends LatLng {
  label: string;
}
const ANCHOR_KEY = 'sbx:near-loc:v1';

export async function loadAnchor(): Promise<Anchor | null> {
  try {
    const a = JSON.parse((await AsyncStorage.getItem(ANCHOR_KEY)) || 'null');
    return a && typeof a.lat === 'number' && typeof a.lng === 'number' ? a : null;
  } catch {
    return null;
  }
}

export async function saveAnchor(a: Anchor): Promise<void> {
  try {
    await AsyncStorage.setItem(ANCHOR_KEY, JSON.stringify(a));
  } catch {
    /* ignore */
  }
}

/** One-shot device fix → persisted anchor. Throws on permission denial. */
export async function acquireAnchor(): Promise<Anchor> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') throw new Error('denied');
  // Last-known is instant when available; fall back to a fresh balanced fix.
  const pos =
    (await Location.getLastKnownPositionAsync()) ??
    (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  const a: Anchor = { lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'your location' };
  await saveAnchor(a);
  return a;
}
