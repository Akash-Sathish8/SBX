// Push .cache/na.pmtiles to the production R2 bucket (sbx-tiles) as
// basemap.pmtiles, via the pmtiles CLI's S3 multipart upload — wrangler's
// `r2 object put` caps out at 300 MiB and the NA extract is ~2.4 GiB.
// Credentials are an R2 API token (dashboard: R2 → Manage API Tokens →
// Object Read & Write on sbx-tiles) read from .env.local (gitignored) or the
// environment as AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY.
//   npm run maps:upload:remote
import { existsSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
// Scripts live at <repo>/scripts but still read this app's data/, public/,
// .wrangler/ and .cache/ — ROOT stays pointed at apps/web on purpose.
const ROOT = path.join(REPO, 'apps', 'web')
const PMTILES = path.join(ROOT, '.cache', 'pmtiles')
const ARCHIVE = path.join(ROOT, '.cache', 'na.pmtiles')
const ACCOUNT_ID = 'a386c378bec007dbda61de5b7a793948'
const BUCKET = `s3://sbx-tiles?region=auto&endpoint=https://${ACCOUNT_ID}.r2.cloudflarestorage.com&use_path_style=true`

// Load .env.local (KEY=value lines); real environment wins on conflict.
const envFile = path.join(ROOT, '.env.local')
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (m && !(m[1] in process.env)) {
      process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
    }
  }
}

for (const [file, hint] of [
  [PMTILES, 'download the pmtiles CLI — see GETTING_STARTED.md §4'],
  [ARCHIVE, 'run `npm run maps:extract` first'],
]) {
  if (!existsSync(file)) {
    console.error(`Missing ${path.relative(ROOT, file)}: ${hint}`)
    process.exit(1)
  }
}

if (!process.env.AWS_ACCESS_KEY_ID || !process.env.AWS_SECRET_ACCESS_KEY) {
  console.error('Missing AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY.')
  console.error('Create an R2 API token (Object Read & Write on sbx-tiles) and')
  console.error('put both keys in .env.local — see GETTING_STARTED.md §4.')
  process.exit(1)
}

const { status } = spawnSync(
  PMTILES,
  ['upload', ARCHIVE, 'basemap.pmtiles', `--bucket=${BUCKET}`],
  { stdio: 'inherit' },
)
process.exit(status ?? 1)
