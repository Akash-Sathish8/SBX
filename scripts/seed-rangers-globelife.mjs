// Seed the official Texas Rangers verified account + their first-party Globe
// Life Field guide (provided directly by the Rangers organization). Attributed
// to their own account (id 'texas-rangers', display "Texas Rangers"), NOT the
// official Snapback account and NOT faked as a fan. Content is sourced from the
// club's own stadium guide, split into the WhatToKnow sections, plus one
// official overview review. No em dashes, no invented ratings.
//
// The verified badge comes from VERIFIED_USER_IDS in src/server/queries.ts
// ('texas-rangers' must be in that set — a code change, so REMOTE needs a
// deploy for the badge/logo to render; the data itself is deploy-free).
//
//   npm run db:seed:rangers        # (re)generate the SQL
//   npm run db:seed:rangers:local  # apply to local D1
//   npx wrangler d1 execute sbx-db --remote --file db/seed.rangers-globelife.generated.sql
//
// Author-only account (never signs in) — mint a credential later with the
// seed-jack-credential.mjs pattern if the Rangers ever need to log in.
//
// Verbiage rules from the club: always "Globe Life Field" (never Globe Life /
// Globe Life Park / Globe Life Stadium; "Home of the Texas Rangers" is OK),
// nothing negative about the team or players. Internal restrictions from the
// guide are deliberately NOT seeded as public content.
//
// Avatar source: data/rangers-avatar.png (128px team logo), embedded as a data: URL.

import { writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// Scripts live at <repo>/scripts but still read this app's data/, public/,
// .wrangler/ and .cache/ — ROOT stays pointed at apps/web on purpose.
const ROOT = path.join(REPO, 'apps', 'web')
const OUT = path.join(ROOT, '..', '..', 'packages', 'db', 'seeds', 'seed.rangers-globelife.generated.sql')

const RANGERS = {
  id: 'texas-rangers',
  email: 'rangers@snapbacksports.com', // internal placeholder — author-only account
  username: 'TexasRangers',
  displayName: 'Texas Rangers',
  author: 'Texas Rangers',
  bio: 'The official account of the Texas Rangers. Globe Life Field is the Home of the Texas Rangers.',
}
const SCOPE = 'venue'
const VENUE_ID = '231' // Globe Life Field (Arlington, TX)

// [section, title, body] — sections match WhatToKnow VENUE_SECTIONS. Everything
// below is from the club's own guide; source typos (Adrien/Rodriquez, "19,000
// thousand tons") are corrected, nothing else is added.
const TIPS = [
  ['best-seats', '120+ suites for groups of 10 to 300',
    "Globe Life Field has more than 120 luxury suite options. Field Suites sit directly behind home plate at field level with the closest seats in baseball and Lexus Club access. Founders Suites are on the Lower Concourse behind home plate, Legacy Suites run along the first and third baselines, and Classic Suites stretch foul pole to foul pole on the Upper Suite Level. For bigger groups there are Party Suites, the open-air Texas Terrace above the Rangers dugout, the western-themed Cowhide Party Suites, and the Hall of Fame Suites in the Right Field Power Alley."],
  ['best-seats', 'Some sections come with club access',
    "The all-inclusive Lexus Club behind home plate is open to Field Suite guests and Lexus Club ticket holders in Rows 1 to 8 of Sections 8 to 19. The Shift4 Club on the first base side, with an upscale buffet, full-service bar, and in-seat service, is included for Sections 15 to 19 (Rows 9 to 16) and Section 20. The Balcones Speakeasy, an intimate lounge behind home plate with handcrafted cocktails and buffet-style dining, comes with Sections 13 and 14, Rows 9 to 16."],
  ['best-seats', 'Dugout Lounges put you feet from the field',
    "The American Airlines and Third Base Dugout Lounges sit at field level alongside the Rangers and visiting dugouts, with premium lounge seating, full-service bars, and unmatched views. There are separately ticketed tables, but fans seated in Sections 21 to 26 and 1 to 4 have access to the general lounge."],
  ['best-seats', 'Budweiser Sky Porch for a social watch',
    "The Budweiser Sky Porch in Left Field on the Upper Concourse is a lively open-air space with drink rail seating, social gathering areas, and panoramic views of Globe Life Field, with easy access to concessions and the Sky Porch Bar. Great for groups and casual entertaining."],

  ['food', 'The Boomstick lives at Section 132',
    "A massive 24-inch, 3-pound hot dog loaded with chili, nacho cheese, jalapenos, and caramelized onions. The same stand serves the Boomstick Triple Play (an 8-inch double patty burger, a foot-long chili cheese dog, and loaded Tostitos nachos) and the Boomstick Burrito, a 26-inch flour tortilla packed with cilantro rice, black beans, 12 oz of ground beef, queso, pico de gallo, lettuce, and sour cream."],
  ['food', 'The 9th Inning Rally Sombrero',
    "A shareable nacho platter served in a giant wearable 26-inch fried tortilla shell, loaded with a nine-layer dip of beans, cheddar cheese, sour cream, guacamole, pico de gallo, black olives, jalapenos, and shredded lettuce. Find it at Section 132."],
  ['food', 'Hurtado Barbeque at Sections 141 and 200',
    "A local Arlington favorite serving Texas barbeque staples including brisket, ribs, and sausage, plus spiced-up sides like hatch chile mac n cheese, tater tot casserole, and Mexican street corn."],
  ['food', 'Arlington Eats rotates local restaurants',
    "The Arlington Eats stand at Section 142 features a rotation of local Arlington restaurants, including Prince Lebanese and Sugar Bees."],

  ['before', 'Grand Slam Team Store in Centerfield',
    "The largest selection of Texas Rangers merchandise is at the Grand Slam Team Store near Section 134. Game day hours are 10 a.m. until 30 minutes after the game ends. It is also open on non-game days from 10 a.m. to 6 p.m., with an entrance just off the North Plaza near Texas Live!"],
  ['before', 'Customize a jersey on-site',
    "Globe Life Field customizes jerseys on-site at the jersey coaster by Section 141."],
  ['before', 'Upgrade game day with a Pregame Tour',
    "Pregame Tours let you enter the ballpark before gates open, explore the behind-the-scenes game day magic, view premium spaces, and finish by watching batting practice from behind the home dugout."],
  ['before', 'Home Run Dugout on the Upper Deck',
    "An interactive virtual batting experience combining immersive baseball technology with premium food and beverage. Designed for guests of all ages, and available for birthday parties, corporate events, team outings, and private gatherings."],

  ['atmosphere', 'A cool 72 degrees year-round',
    "With the roof closed, the air conditioning keeps Globe Life Field at an average 72 degrees. Along with the climate-controlled environment, the ballpark is fully turfed, allowing it to host games and events 365 days a year."],
  ['atmosphere', 'The Dot Race is a two-decade tradition',
    "Debuting at the Ballpark in Arlington in 2002, the Dot Race runs at every Rangers home game: colorful dots sprint across the video board while fans passionately cheer on their favorite color. One of the club's most iconic and enduring in-game traditions."],
  ['atmosphere', 'Rangers Captain and the Six Shooters',
    "Every Texas Rangers game is brought to life by the Rangers Captain and the Six Shooters, the club's official entertainment team. From crowd interactions and in-game promotions to fan contests and high-energy performances, they keep fans of all ages entertained from first pitch to the final out."],

  ['tips', 'The outfield dimensions tell Rangers history',
    "Left Field measures 329 feet for #29 Adrian Beltre and carries a 334 marker for #34 Nolan Ryan. The Left Field Power Alley is 372 feet for the team's arrival in Arlington in 1972, Center Field is 407 for #7 Ivan 'Pudge' Rodriguez, the deepest point is 410 for #10 Michael Young, the Right Field Power Alley is 374 for the 1974 'Turnaround Gang' that jumped from 57 to 84 wins, and Right Field is 326 for #26 Johnny Oates. The backstop sits 42 feet from home plate in homage to Jackie Robinson."],
  ['tips', 'The largest single-panel operable roof in the world',
    "The 240,000 square foot roof weighs 19,000 tons, rides on 120 wheels on a track that carries it back over Lot A, and takes only 12 to 14 minutes to fully open or close. In 2026 the building went from a Rangers homestand to a sold-out concert to a professional rodeo and back to a homestand, all within a two-week span."],
  ['tips', 'Take a tour and hold the history',
    "Year-round public and private tours go behind the scenes at premium spaces, dugouts, and clubs. Premium Tours include access to play on the field, and Artifact Tours are hands-on history where you get the white glove experience holding key artifacts like Nolan Ryan's 6th no-hitter ball and Pudge Rodriguez's 1999 American League MVP Award. Groups of up to 8 can also book hour-long public batting practice sessions at the plate."],
  ['tips', 'Find the Concert Wall in the Umpire Tunnel',
    "Every concert hosted at Globe Life Field is commemorated on the Concert Wall in the Umpire Tunnel, featuring autographed home plates and photos from each artist's tour stop, including Morgan Wallen, Eagles, P!NK, Bruno Mars, and Sir Elton John."],
]

// Official overview review — venue-scoped so the Reviews card on the venue page
// renders it publicly. No numeric rating: the club gave none, so we invent none.
const REVIEW = {
  rating: null,
  body: [
    "Welcome to Globe Life Field, the Home of the Texas Rangers. With the roof closed the ballpark stays a cool 72 degrees year-round, and the building itself tells our story: the backstop sits 42 feet from home plate in homage to Jackie Robinson, and the outfield dimensions honor Rangers legends like Nolan Ryan, Pudge Rodriguez, Adrian Beltre, Michael Young, and Johnny Oates.",
    "",
    "Come hungry. The famous 24-inch Boomstick and the 9th Inning Rally Sombrero live at Section 132, Hurtado Barbeque brings Arlington's own Texas barbeque to Sections 141 and 200, and Arlington Eats at Section 142 rotates local restaurants. The Grand Slam Team Store near Section 134 carries the largest selection of Rangers merchandise, and you can customize a jersey on-site by Section 141.",
    "",
    "Every home game features the Rangers Captain and the Six Shooters plus the fan-favorite Dot Race, a tradition since 2002. And with the largest single-panel operable roof in the world and a fully turfed field, Globe Life Field hosts concerts, college baseball, rodeo, and more 365 days a year. See you at the ballpark.",
  ].join('\n'),
}

const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`)
const tipId = (section, body) => createHash('sha256').update(`rangers|tip|${VENUE_ID}|${section}|${body}`).digest('hex').slice(0, 24)
const reviewId = (body) => createHash('sha256').update(`rangers|review|${VENUE_ID}|${body}`).digest('hex').slice(0, 24)
const ts = new Date().toISOString()

// Avatar -> data URL.
const b64 = readFileSync(path.join(REPO, 'packages', 'db', 'data', 'rangers-avatar.png')).toString('base64')
const avatar = 'data:image/png;base64,' + b64

const lines = ['PRAGMA defer_foreign_keys = true;']

// Re-runnable: clear this seed's prior rows (ids are content-hashed, so edits
// would otherwise strand stale rows). Scoped to this user + venue only.
lines.push(`DELETE FROM tips WHERE user_id = ${q(RANGERS.id)} AND target_id = ${q(VENUE_ID)};`)
lines.push(`DELETE FROM reviews WHERE user_id = ${q(RANGERS.id)} AND target_id = ${q(VENUE_ID)};`)

lines.push(
  'INSERT OR REPLACE INTO users (id,email,username,display_username,display_name,email_verified,created_at,updated_at,bio,avatar,favorites) VALUES (' +
    `${q(RANGERS.id)},${q(RANGERS.email)},${q(RANGERS.username.toLowerCase())},${q(RANGERS.username)},${q(RANGERS.displayName)},1,${q(ts)},${q(ts)},${q(RANGERS.bio)},${q(avatar)},NULL);`,
)

for (const [section, title, body] of TIPS) {
  lines.push(
    'INSERT OR REPLACE INTO tips (id,scope,target_id,section,title,user_id,author,body,created_at) VALUES (' +
      `${q(tipId(section, body))},${q(SCOPE)},${q(VENUE_ID)},${q(section)},${q(title)},${q(RANGERS.id)},${q(RANGERS.author)},${q(body)},${q(ts)});`,
  )
}

lines.push(
  'INSERT OR REPLACE INTO reviews (id,scope,target_id,game_id,user_id,author,rating,body,created_at) VALUES (' +
    `${q(reviewId(REVIEW.body))},${q(SCOPE)},${q(VENUE_ID)},NULL,${q(RANGERS.id)},${q(RANGERS.author)},${REVIEW.rating === null ? 'NULL' : REVIEW.rating},${q(REVIEW.body)},${q(ts)});`,
)

lines.push('')
writeFileSync(OUT, lines.join('\n'))
console.log(`Wrote ${path.relative(ROOT, OUT)} — ${TIPS.length} tips + 1 review for venue ${VENUE_ID} (Globe Life Field), avatar ${(avatar.length / 1024).toFixed(1)}KB.`)
