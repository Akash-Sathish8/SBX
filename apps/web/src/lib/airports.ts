import { haversineMiles, type LatLng } from './geo';

// Curated major North-American airports — the ✈️ landmark on venue maps.
// Static on purpose: the set of airports that matter to gameday travel is
// small and stable; coordinates are public fixed facts (3 decimals ≈ 100 m).
// Every pro market + the event-venue cities (Daytona, Augusta, Omaha, …) is
// covered; venues with no major airport within range simply show no ✈️ chip.
export interface Airport extends LatLng {
  code: string; // IATA
  name: string;
}

export const AIRPORTS: Airport[] = [
  { code: 'ATL', name: 'Hartsfield–Jackson Atlanta', lat: 33.64, lng: -84.427 },
  { code: 'LAX', name: 'Los Angeles Intl', lat: 33.941, lng: -118.408 },
  { code: 'ORD', name: "Chicago O'Hare", lat: 41.978, lng: -87.904 },
  { code: 'MDW', name: 'Chicago Midway', lat: 41.786, lng: -87.752 },
  { code: 'DFW', name: 'Dallas–Fort Worth', lat: 32.897, lng: -97.038 },
  { code: 'DAL', name: 'Dallas Love Field', lat: 32.847, lng: -96.852 },
  { code: 'DEN', name: 'Denver Intl', lat: 39.856, lng: -104.673 },
  { code: 'JFK', name: 'New York JFK', lat: 40.641, lng: -73.778 },
  { code: 'LGA', name: 'New York LaGuardia', lat: 40.777, lng: -73.874 },
  { code: 'EWR', name: 'Newark Liberty', lat: 40.689, lng: -74.174 },
  { code: 'SFO', name: 'San Francisco Intl', lat: 37.621, lng: -122.379 },
  { code: 'OAK', name: 'Oakland Intl', lat: 37.712, lng: -122.213 },
  { code: 'SJC', name: 'San José Mineta', lat: 37.363, lng: -121.929 },
  { code: 'SEA', name: 'Seattle–Tacoma', lat: 47.45, lng: -122.309 },
  { code: 'LAS', name: 'Las Vegas Harry Reid', lat: 36.086, lng: -115.154 },
  { code: 'PHX', name: 'Phoenix Sky Harbor', lat: 33.437, lng: -112.008 },
  { code: 'IAH', name: 'Houston Bush', lat: 29.984, lng: -95.341 },
  { code: 'HOU', name: 'Houston Hobby', lat: 29.645, lng: -95.279 },
  { code: 'BOS', name: 'Boston Logan', lat: 42.366, lng: -71.01 },
  { code: 'MSP', name: 'Minneapolis–St. Paul', lat: 44.882, lng: -93.222 },
  { code: 'DTW', name: 'Detroit Metro', lat: 42.213, lng: -83.353 },
  { code: 'MIA', name: 'Miami Intl', lat: 25.796, lng: -80.287 },
  { code: 'FLL', name: 'Fort Lauderdale', lat: 26.072, lng: -80.153 },
  { code: 'TPA', name: 'Tampa Intl', lat: 27.976, lng: -82.533 },
  { code: 'MCO', name: 'Orlando Intl', lat: 28.431, lng: -81.308 },
  { code: 'PHL', name: 'Philadelphia Intl', lat: 39.872, lng: -75.241 },
  { code: 'BWI', name: 'Baltimore–Washington', lat: 39.177, lng: -76.668 },
  { code: 'DCA', name: 'Washington Reagan', lat: 38.852, lng: -77.038 },
  { code: 'IAD', name: 'Washington Dulles', lat: 38.947, lng: -77.46 },
  { code: 'SAN', name: 'San Diego Intl', lat: 32.734, lng: -117.19 },
  { code: 'SNA', name: 'John Wayne Orange County', lat: 33.676, lng: -117.868 },
  { code: 'ONT', name: 'Ontario Intl', lat: 34.056, lng: -117.601 },
  { code: 'SLC', name: 'Salt Lake City Intl', lat: 40.789, lng: -111.979 },
  { code: 'AUS', name: 'Austin–Bergstrom', lat: 30.197, lng: -97.666 },
  { code: 'SAT', name: 'San Antonio Intl', lat: 29.534, lng: -98.47 },
  { code: 'BNA', name: 'Nashville Intl', lat: 36.126, lng: -86.677 },
  { code: 'STL', name: 'St. Louis Lambert', lat: 38.749, lng: -90.37 },
  { code: 'MCI', name: 'Kansas City Intl', lat: 39.297, lng: -94.714 },
  { code: 'MKE', name: 'Milwaukee Mitchell', lat: 42.947, lng: -87.897 },
  { code: 'CLE', name: 'Cleveland Hopkins', lat: 41.412, lng: -81.85 },
  { code: 'PIT', name: 'Pittsburgh Intl', lat: 40.492, lng: -80.233 },
  { code: 'CVG', name: 'Cincinnati/N. Kentucky', lat: 39.049, lng: -84.667 },
  { code: 'CMH', name: 'Columbus Glenn', lat: 39.998, lng: -82.892 },
  { code: 'IND', name: 'Indianapolis Intl', lat: 39.717, lng: -86.294 },
  { code: 'CLT', name: 'Charlotte Douglas', lat: 35.214, lng: -80.943 },
  { code: 'RDU', name: 'Raleigh–Durham', lat: 35.878, lng: -78.788 },
  { code: 'JAX', name: 'Jacksonville Intl', lat: 30.494, lng: -81.688 },
  { code: 'MSY', name: 'New Orleans Armstrong', lat: 29.993, lng: -90.258 },
  { code: 'MEM', name: 'Memphis Intl', lat: 35.042, lng: -89.977 },
  { code: 'OKC', name: 'Oklahoma City Will Rogers', lat: 35.393, lng: -97.601 },
  { code: 'PDX', name: 'Portland Intl', lat: 45.589, lng: -122.595 },
  { code: 'SMF', name: 'Sacramento Intl', lat: 38.695, lng: -121.591 },
  { code: 'BUF', name: 'Buffalo Niagara', lat: 42.94, lng: -78.732 },
  { code: 'GRB', name: 'Green Bay Austin Straubel', lat: 44.485, lng: -88.13 },
  { code: 'SDF', name: 'Louisville Muhammad Ali', lat: 38.174, lng: -85.736 },
  { code: 'BHM', name: 'Birmingham–Shuttlesworth', lat: 33.563, lng: -86.754 },
  { code: 'AGS', name: 'Augusta Regional', lat: 33.37, lng: -81.965 },
  { code: 'OMA', name: 'Omaha Eppley', lat: 41.303, lng: -95.894 },
  { code: 'GSO', name: 'Greensboro Piedmont Triad', lat: 36.098, lng: -79.937 },
  { code: 'DAB', name: 'Daytona Beach Intl', lat: 29.18, lng: -81.058 },
  { code: 'HNL', name: 'Honolulu Inouye', lat: 21.318, lng: -157.922 },
  { code: 'YYZ', name: 'Toronto Pearson', lat: 43.677, lng: -79.625 },
  { code: 'YVR', name: 'Vancouver Intl', lat: 49.194, lng: -123.184 },
  { code: 'YUL', name: 'Montréal Trudeau', lat: 45.47, lng: -73.741 },
  { code: 'YYC', name: 'Calgary Intl', lat: 51.114, lng: -114.02 },
  { code: 'YEG', name: 'Edmonton Intl', lat: 53.31, lng: -113.58 },
  { code: 'YWG', name: 'Winnipeg Richardson', lat: 49.91, lng: -97.24 },
  { code: 'YOW', name: 'Ottawa Macdonald–Cartier', lat: 45.323, lng: -75.669 },
  { code: 'MEX', name: 'Mexico City Juárez', lat: 19.436, lng: -99.072 },
];

// The ✈️ chip: closest listed airport, only when it's genuinely "the airport
// you'd fly into" (≤ maxMiles). Returns null for remote venues.
export function nearestAirport(p: LatLng, maxMiles = 35): (Airport & { miles: number }) | null {
  let best: (Airport & { miles: number }) | null = null;
  for (const a of AIRPORTS) {
    const d = haversineMiles(p, a);
    if (d <= maxMiles && (!best || d < best.miles)) best = { ...a, miles: d };
  }
  return best;
}
