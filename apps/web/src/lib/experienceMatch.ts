// Venue <-> expert-experience lookups.
//
// These used to be name-matching heuristics backed by two hand-maintained
// dictionaries (EXP_OVERRIDE, 89 entries; EXP_VENUE_PIN, 41) duplicated in web
// and mobile — 260 rows of foreign key kept in sync by hand. The experiences
// table in D1 now carries venue_id, so the lookups are joins and the
// dictionaries are gone. Their curation survives as the seed input at
// packages/db/data/experience-venues.json.
import type { Venue } from './espn';
import type { Experience } from './experiences';

/** The experience Snapback rated at this venue, if any. */
export function matchExperienceForVenue(v: Venue, exps: Experience[]): Experience | null {
  return exps.find(e => e.venueId === v.id) ?? null;
}

/** The venue an experience happened at. Null when Snapback doesn't track it. */
export function venueForExperience(e: { venueId?: string | null }, venues: Venue[]): Venue | null {
  return (e.venueId ? venues.find(v => v.id === e.venueId) : null) ?? null;
}

// Deep-linked games can arrive with no venue row at all; fall back to matching
// the home team's name. Never used a dictionary, so it stays as-is.
export function matchExperienceForTeam(displayName: string, exps: Experience[]): Experience | null {
  const dn = (displayName || '').toLowerCase();
  if (dn.length <= 5) return null;
  return exps.find(e => e.name.toLowerCase().includes(dn)) ?? null;
}
