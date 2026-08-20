// Ported verbatim from the old /api/search handler — the ranking and boost
// weights ARE the product behaviour, so they move rather than get rewritten.
import { tokenize, scoreMatch, gameBoost } from '../lib/searchScore';
import { searchTeams, searchVenues, searchGames, listExperiences, type Experience } from '@sbx/db';
import { LEAGUES, COLLEGE_LEAGUES } from '../lib/sports';

export const SEARCH_TYPES = ['teams', 'venues', 'games', 'experiences'] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

// Pro leagues in display order first, college after — mirrors the app's rails.
const LEAGUE_ORDER: string[] = [...LEAGUES, ...COLLEGE_LEAGUES];
const leagueRank = (l: string) => {
  const i = LEAGUE_ORDER.indexOf(l);
  return i === -1 ? LEAGUE_ORDER.length : i;
};

export async function searchAll(opts: { q: string; limit: number; types: Set<SearchType> }) {
  const { q, limit, types } = opts;
  const tokens = tokenize(q);
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const nowIso = now.toISOString();

  const [teamRows, venueRows, gameRows, experiences] = await Promise.all([
    types.has('teams') ? searchTeams(tokens) : Promise.resolve([]),
    types.has('venues') ? searchVenues(tokens) : Promise.resolve([]),
    types.has('games') ? searchGames(tokens, todayIso) : Promise.resolve([]),
    // listExperiences filters visibility, so a hidden row can never surface here.
    types.has('experiences') ? listExperiences() : Promise.resolve([] as Experience[]),
  ]);

  const teams = teamRows
    .map(t => ({ t, s: scoreMatch(`${t.displayName} ${t.location}`, tokens, { abbr: t.abbr }) }))
    .filter(x => x.s > 0)
    .sort(
      (a, b) =>
        b.s - a.s || leagueRank(a.t.league) - leagueRank(b.t.league) || a.t.displayName.localeCompare(b.t.displayName)
    )
    .slice(0, limit)
    .map(x => x.t);

  const venues = venueRows
    .map(v => {
      const hay = `${v.name} ${v.city ?? ''} ${v.state ?? ''} ${v.teams.map(t => t.displayName).join(' ')}`;
      return { v, s: scoreMatch(hay, tokens) + (v.image ? 5 : 0) };
    })
    .filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s || a.v.name.localeCompare(b.v.name))
    .slice(0, limit)
    .map(x => x.v);

  const games = gameRows
    .map(g => {
      const hay = `${g.name} ${g.shortName} ${g.venueName ?? ''} ${g.venueCity ?? ''}`;
      return { g, s: scoreMatch(hay, tokens) + gameBoost(g.state, g.date, nowIso) };
    })
    .filter(x => x.s > 0)
    .sort((a, b) => b.s - a.s || (a.g.date < b.g.date ? -1 : 1))
    .slice(0, limit)
    .map(x => x.g);

  const exps = !types.has('experiences')
    ? []
    : experiences
        .map(e => ({ e, s: scoreMatch(`${e.name} ${e.location} ${e.sport}`, tokens) }))
        .filter(x => x.s > 0)
        .sort((a, b) => b.s - a.s || a.e.rank - b.e.rank)
        .slice(0, limit)
        .map(({ e }) => ({
          rank: e.rank,
          name: e.name,
          location: e.location,
          sport: e.sport,
          final: e.final,
          image: e.image ?? undefined,
          // The whole point of the move: clients no longer re-derive this from
          // a name-matching dictionary.
          venueId: e.venueId ?? undefined,
        }));

  return { q, teams, venues, games, experiences: exps };
}
