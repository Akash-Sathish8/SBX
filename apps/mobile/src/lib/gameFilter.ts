// The log flow's game finder, ported from the web's GameSearchBar.tsx
// (filterGames/haystack) + GameRow.tsx (matchText), minus the calendar day
// filter — on mobile the text search carries the whole job, so date words
// ("jul 12", "july", "2026", "saturday") still hit.
import { LEAGUE_LABEL, type Game } from '@/api/types';

const MON_SHORT = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MON_LONG = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const WD_LONG = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

// The searchable text for a game: its teams/venue/city/league…
const matchText = (g: Game) =>
  [
    g.home.displayName,
    g.away.displayName,
    g.home.location,
    g.away.location,
    g.venue.name,
    g.venue.city,
    LEAGUE_LABEL[g.league],
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

// …plus date words, so "jul 12", "july", "2026", or "saturday" all hit.
function haystack(g: Game): string {
  const d = new Date(g.date);
  const words: string[] = [];
  if (!isNaN(d.getTime())) {
    const mo = MON_SHORT[d.getMonth()],
      moL = MON_LONG[d.getMonth()],
      day = d.getDate();
    words.push(WD_LONG[d.getDay()], mo, moL, String(day), String(d.getFullYear()), `${mo} ${day}`, `${moL} ${day}`);
  }
  return matchText(g) + ' ' + words.join(' ');
}

// PURE: narrow a pre-sorted game list by a text query; input order is
// preserved (callers pass desc).
export function filterGames(games: Game[], q: string): Game[] {
  const needle = q.trim().toLowerCase();
  return needle ? games.filter(g => haystack(g).includes(needle)) : games;
}
