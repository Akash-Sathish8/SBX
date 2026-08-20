import { createFileRoute } from '@tanstack/react-router';
import { env } from 'cloudflare:workers';

// Serves the Protomaps vector basemap (basemap.pmtiles in the TILES R2 bucket)
// to maplibre's pmtiles protocol, which reads the archive with absolute HTTP
// range requests — so this route is a thin R2 range proxy. The archive is
// replaced wholesale (never edited), so responses cache hard; the ETag lets the
// pmtiles client detect a swapped archive.
const KEY = 'basemap.pmtiles';

// The Worker binding THIS route reads. wrangler generates the full Env into
// apps/web/worker-configuration.d.ts, which is gitignored (and only carries what
// wrangler.jsonc declared when it was last generated), so the route declares its
// own narrow view rather than casting `env` to any.
interface TilesEnv {
  TILES: R2Bucket;
}

const baseHeaders = (etag: string) => ({
  'Accept-Ranges': 'bytes',
  'Content-Type': 'application/octet-stream',
  'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800',
  ETag: etag,
  // pmtiles fetches from the page origin; explicit CORS keeps preview URLs working.
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'range,if-match',
  'Access-Control-Expose-Headers': 'etag,content-range,content-length',
});

// "bytes=start-end" (end inclusive, both absolute — the only form pmtiles sends).
function parseRange(h: string): { offset: number; length?: number } | null {
  const m = /^bytes=(\d+)-(\d+)?$/.exec(h.trim());
  if (!m) return null;
  const offset = Number(m[1]);
  const end = m[2] === undefined ? undefined : Number(m[2]);
  if (end !== undefined && end < offset) return null;
  return { offset, length: end === undefined ? undefined : end - offset + 1 };
}

export const Route = createFileRoute('/api/basemap')({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: baseHeaders('"preflight"') }),
      HEAD: async () => {
        const head = await (env as unknown as TilesEnv).TILES.head(KEY);
        if (!head) return new Response('Basemap not uploaded', { status: 404 });
        return new Response(null, {
          status: 200,
          headers: { ...baseHeaders(head.httpEtag), 'Content-Length': String(head.size) },
        });
      },
      GET: async ({ request }) => {
        const tiles = (env as unknown as TilesEnv).TILES;
        const rangeHeader = request.headers.get('range');
        const range = rangeHeader ? parseRange(rangeHeader) : null;
        if (rangeHeader && !range) return new Response('Bad range', { status: 416 });

        const obj = range
          ? await tiles.get(KEY, {
              range: { offset: range.offset, ...(range.length !== undefined ? { length: range.length } : {}) },
            })
          : await tiles.get(KEY);
        if (!obj) return new Response('Basemap not uploaded — see wrangler.jsonc TILES notes', { status: 404 });

        if (range) {
          const end = range.length !== undefined ? range.offset + range.length - 1 : obj.size - 1;
          return new Response(obj.body, {
            status: 206,
            headers: {
              ...baseHeaders(obj.httpEtag),
              'Content-Range': `bytes ${range.offset}-${end}/${obj.size}`,
              'Content-Length': String(end - range.offset + 1),
            },
          });
        }
        return new Response(obj.body, {
          status: 200,
          headers: { ...baseHeaders(obj.httpEtag), 'Content-Length': String(obj.size) },
        });
      },
    },
  },
});
