import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { cityKey, downtownFor, fmtMiles, haversineMiles, loadCityCoords, type LatLng } from '../lib/geo';
import { nearestAirport, type Airport } from '../lib/airports';
import { probeBasemap } from '../lib/basemap';
import { googleDirections, appleDirections, isIosDevice } from '../lib/maps';
import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { getJSON } from '../lib/dataCache';

// The venue-page location header (Phase 5): an interactive-but-calm MapLibre
// map of the stadium with landmark chips (✈️ nearest airport, 🏙 downtown), a
// distance caption, and a directions deep-link. Clicking the map (or the ⤢
// chip) opens an enlarged modal map. Tiles are a Protomaps vector basemap
// served from R2 via /api/basemap (see wrangler.jsonc).
//
// Resilience rules, learned the hard way in the Casey-tracker era:
// - maplibre + pmtiles are DYNAMICALLY imported so ~250KB never touches the
//   route chunk, and `new Map()` is try/caught — WebGL is unavailable on iOS
//   Low Power Mode / some webviews and the constructor THROWS there, AFTER
//   appending its canvas (which then eats pointer events) — so the catch
//   scrubs the container.
// - Any failure (no WebGL, basemap missing, style timeout) degrades to the
//   caption row — distances stay useful without a canvas.
// - Only venues in venue-coords.json get the map box — which is now EVERY
//   venue in D1 (pro + college + event; scripts/build-venue-coords.mjs geocodes
//   all of them, city-centroid `precise:false` as the worst case). The caption
//   row remains the degradation path for runtime failures only.
// `campus` is a college venue's campus centroid (🎓 marker). null/absent = none
// (arena is on campus, or the geocoder couldn't place it — see build-venue-coords.mjs).
interface VenueCoord extends LatLng {
  precise?: boolean;
  campus?: LatLng | null;
}

const chipBase =
  'font-sans whitespace-nowrap rounded-[5px] border-2 px-[8px] py-[3px] text-[11px] font-extrabold uppercase tracking-[.3px]';
const stadiumChipCls = `${chipBase} border-black bg-brand text-[#111] shadow-[3px_3px_0_#000]`;
const landmarkChipCls = `${chipBase} border-black/70 bg-[#1d1d1d]/95 text-white shadow-[2px_2px_0_rgba(0,0,0,.55)]`;

interface Spots {
  anchor: VenueCoord;
  airport: (Airport & { miles: number }) | null;
  downtown: (LatLng & { miles: number }) | null;
  campus: (LatLng & { miles: number }) | null;
}

// One MapLibre instance. Used twice — the inline hero box and the enlarged
// modal — so all boot/teardown/collision logic lives here. `container` is
// ref-as-state, NOT useRef: inside the Radix Dialog portal a plain ref is
// still null when the first effect runs (the ShareCardModal lesson).
function MapCanvas({
  spots,
  name,
  city,
  maxZoom,
  onPick,
  onFail,
  className,
  title,
}: {
  spots: Spots;
  name: string;
  city?: string;
  maxZoom: number;
  onPick?: () => void; // click/tap on the map (maplibre suppresses drag-clicks)
  onFail: () => void;
  className?: string;
  title?: string;
}) {
  const [container, setContainer] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!container) return;
    const { anchor, airport, downtown, campus } = spots;
    let alive = true;
    let map: MapLibreMap | undefined;
    let watchdog: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      try {
        const [ml, pm, themes] = await Promise.all([
          import('maplibre-gl'),
          import('pmtiles'),
          import('protomaps-themes-base'),
        ]);
        if (!alive) return;
        const maplibregl = ml.default;
        const g = globalThis as typeof globalThis & { __sbxPmtilesProtocol?: boolean };
        if (!g.__sbxPmtilesProtocol) {
          maplibregl.addProtocol('pmtiles', new pm.Protocol().tile);
          g.__sbxPmtilesProtocol = true;
        }
        map = new maplibregl.Map({
          container,
          style: {
            version: 8,
            glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
            sprite: 'https://protomaps.github.io/basemaps-assets/sprites/v4/light',
            sources: {
              protomaps: {
                type: 'vector',
                url: `pmtiles://${window.location.origin}/api/basemap`,
                attribution: '© OpenStreetMap contributors © Protomaps',
              },
            },
            layers: themes.default('protomaps', 'light', 'en'),
          },
          center: [anchor.lng, anchor.lat],
          zoom: 10.6,
          minZoom: 7,
          maxZoom, // tiles stop at z12; the modal overzooms a little further
          cooperativeGestures: true, // page scrolls past the map without hijack
          dragRotate: false,
          pitchWithRotate: false,
          attributionControl: { compact: true },
        });
        if (!alive) {
          try {
            map.remove();
          } catch {
            /* mid-teardown */
          }
          return;
        } // strict-mode double-mount race
        // `map` is a reassignable `let` (teardown nulls it), so TS widens it back
        // to `| undefined` inside nested closures — alias it once, post-construction.
        const m = map;

        const chip = (cls: string, text: string) => {
          const el = document.createElement('div');
          el.className = cls;
          el.textContent = text;
          return el;
        };
        // Stadium chip sits ABOVE its point (anchor bottom) and never moves;
        // landmark chips hang BELOW theirs (anchor top) — disjoint vertical
        // bands, so equal-latitude neighbors (IMS vs downtown Indy) can't
        // collide by construction…
        const stadiumEl = chip(stadiumChipCls, `🏟 ${anchor.precise ? name : `${city ?? name} area`}`);
        new maplibregl.Marker({ element: stadiumEl, anchor: 'bottom', offset: [0, -3] })
          .setLngLat([anchor.lng, anchor.lat])
          .addTo(map);
        const bounds = new maplibregl.LngLatBounds([anchor.lng, anchor.lat], [anchor.lng, anchor.lat]);
        const landmarks: { marker: Marker; el: HTMLElement; base: [number, number] }[] = [];
        const addLandmark = (text: string, at: LatLng) => {
          const el = chip(landmarkChipCls, text);
          const base: [number, number] = [0, 4];
          const marker = new maplibregl.Marker({ element: el, anchor: 'top', offset: base })
            .setLngLat([at.lng, at.lat])
            .addTo(m);
          landmarks.push({ marker, el, base });
          bounds.extend([at.lng, at.lat]);
        };
        if (campus) addLandmark('🎓 Campus', campus);
        if (downtown) addLandmark('🏙 Downtown', downtown);
        if (airport) addLandmark(`✈️ ${airport.code}`, airport);
        if (landmarks.length) {
          map.fitBounds(bounds, { padding: { top: 52, bottom: 32, left: 64, right: 64 }, maxZoom: 11, duration: 0 });
        }

        // …and for every remaining case (near-equal points, tight zooms) the
        // chips measure their real rects and nudge DOWN until clear — the
        // stadium chip has right-of-way. Re-run per moveend: projections shift.
        const pad = 6;
        const resolveCollisions = () => {
          if (!alive) return;
          const blockers: DOMRect[] = [stadiumEl.getBoundingClientRect()];
          for (const l of landmarks) {
            l.marker.setOffset(l.base);
            let dy = 0;
            for (const b of blockers) {
              const r = l.el.getBoundingClientRect();
              const cur = { left: r.left, right: r.right, top: r.top + dy, bottom: r.bottom + dy };
              const overlaps =
                cur.left < b.right + pad &&
                cur.right > b.left - pad &&
                cur.top < b.bottom + pad &&
                cur.bottom > b.top - pad;
              if (overlaps) dy += b.bottom + pad - cur.top;
            }
            if (dy) l.marker.setOffset([l.base[0], l.base[1] + dy]);
            blockers.push(l.el.getBoundingClientRect());
          }
        };
        map.on('load', resolveCollisions);
        map.on('moveend', resolveCollisions);
        if (onPick) map.on('click', onPick); // maplibre only fires click on non-drag

        // Style/tiles that never arrive (basemap not uploaded, blocked CDN)
        // should degrade, not spin forever. Generous window: software WebGL
        // (weak GPUs) legitimately takes several seconds.
        watchdog = setTimeout(() => {
          if (alive && !map?.isStyleLoaded()) onFail();
        }, 15000);
        map.on('load', () => {
          if (watchdog) clearTimeout(watchdog);
        });
      } catch {
        try {
          container.replaceChildren();
        } catch {
          /* detached */
        }
        if (alive) onFail();
      }
    })();
    return () => {
      alive = false;
      if (watchdog) clearTimeout(watchdog);
      try {
        map?.remove();
      } catch {
        /* already gone */
      }
      map = undefined;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [container, spots, maxZoom]);

  return <div ref={setContainer} aria-label={`Map showing ${name}`} title={title} className={className} />;
}

export function VenueMap({
  venueId,
  name,
  city,
  state,
  className,
}: {
  venueId: string;
  name: string;
  city?: string;
  state?: string;
  className?: string;
}) {
  // undefined = still loading data; null = nothing to show at all
  const [spots, setSpots] = useState<Spots | null | undefined>(undefined);
  const [mapEligible, setMapEligible] = useState(false);
  const [failed, setFailed] = useState(false);
  const [enlarged, setEnlarged] = useState(false);
  // Street address (build-venue-addresses.mjs artifact) — null/missing entry
  // degrades to the caption exactly as before the address line existed.
  const [address, setAddress] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  // null = probe in flight; the caption renders immediately regardless (the box
  // only mounts once this resolves true), so captions never wait on the probe.
  const [basemapOk, setBasemapOk] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([
      getJSON<Record<string, VenueCoord>>('/data/venue-coords.json').catch(() => ({}) as Record<string, VenueCoord>),
      loadCityCoords().catch(() => ({}) as Record<string, LatLng>),
      getJSON<Record<string, { address?: string }>>('/data/venue-addresses.json').catch(
        () => ({}) as Record<string, { address?: string }>
      ),
    ]).then(([vc, cc, va]) => {
      if (!alive) return;
      setAddress(va[venueId]?.address ?? null);
      const precise = vc[venueId] ?? null;
      const centroid = cc[cityKey(city, state)] ?? null;
      const anchor = precise ?? (centroid ? { ...centroid, precise: false } : null);
      if (!anchor) {
        setSpots(null);
        return;
      }
      // Curated metro-downtown point beats the raw city centroid (boroughs and
      // suburb-named venues would otherwise mark their own centroid "Downtown").
      let downtown: Spots['downtown'] = null;
      const dtPoint = downtownFor(city, state) ?? centroid;
      if (dtPoint && precise?.precise) {
        const mi = haversineMiles(anchor, dtPoint);
        downtown = mi >= 0.8 ? { ...dtPoint, miles: mi } : null;
      }
      // Campus point (college venues only) — the build script already applied
      // the ≥0.8mi redundancy gate, so anything stored is worth showing.
      const campus = precise?.campus ? { ...precise.campus, miles: haversineMiles(anchor, precise.campus) } : null;
      setSpots({ anchor, airport: nearestAirport(anchor), downtown, campus });
      setMapEligible(!!precise);
    });
    // Alongside — NOT inside — the data load: a missing basemap (no local upload,
    // or R2 disabled in prod) must skip the map box instead of painting gray.
    probeBasemap().then(ok => {
      if (alive) setBasemapOk(ok);
    });
    return () => {
      alive = false;
    };
  }, [venueId, city, state]);

  if (!spots) return null; // loading (brief) or genuinely nothing to anchor to
  const { anchor, airport, downtown, campus } = spots;

  const dirUrl = isIosDevice()
    ? appleDirections(anchor.lat, anchor.lng, name)
    : googleDirections(anchor.lat, anchor.lng);
  const copyAddress = () => {
    if (!address) return;
    navigator.clipboard
      ?.writeText(address)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  };
  const caption = (
    <div className="flex flex-wrap items-center gap-x-[14px] gap-y-[4px] text-[12px] font-bold tracking-[.3px] text-[#cfcfc6]">
      {address ? (
        <span className="inline-flex items-center gap-[6px] text-white">
          📍 {address}
          <button
            type="button"
            onClick={copyAddress}
            aria-label="Copy address"
            className="cursor-pointer rounded-[4px] border border-white/30 px-[5px] py-[1px] text-[10px] font-extrabold tracking-[.4px] text-[#cfcfc6] uppercase hover:border-brand hover:text-brand"
          >
            {copied ? 'Copied ✓' : 'Copy'}
          </button>
        </span>
      ) : null}
      {airport ? (
        <span title={airport.name}>
          ✈️ {airport.code} · {fmtMiles(airport.miles)}
        </span>
      ) : null}
      {campus ? <span>🎓 Campus · {fmtMiles(campus.miles)}</span> : null}
      {downtown ? <span>🏙 Downtown · {fmtMiles(downtown.miles)}</span> : null}
      {!anchor.precise ? <span className="text-[#9a9a92]">📍 {city ? `${city} area` : 'Approximate'}</span> : null}
      <a
        href={dirUrl}
        target="_blank"
        rel="noreferrer"
        className="text-white underline decoration-brand decoration-2 underline-offset-[3px] hover:text-brand"
      >
        Directions →
      </a>
    </div>
  );

  // ONE tree for both states, with the map box as a keyed conditional child.
  // Two separate return branches let React REUSE the box div as the caption
  // wrapper when `failed` flips — carrying maplibre's foreign canvas along as
  // an invisible pointer-eating orphan. A keyed child gets removed outright.
  const showBox = mapEligible && !failed && basemapOk === true;
  return (
    <div className={cn('w-full', className)}>
      {showBox ? (
        <div key="map-box" className="group relative">
          <MapCanvas
            spots={spots}
            name={name}
            city={city}
            maxZoom={12}
            onPick={() => setEnlarged(true)}
            onFail={() => setFailed(true)}
            title="Click to enlarge"
            className="h-[230px] w-full overflow-hidden rounded-[8px] border-2 border-white/20 bg-[#e8e6df] shadow-[0_10px_26px_rgba(0,0,0,.4)] max-[600px]:h-[200px]"
          />
          <button
            type="button"
            aria-label="Enlarge map"
            onClick={() => setEnlarged(true)}
            className="absolute top-[8px] right-[8px] z-[2] cursor-pointer rounded-[5px] border-2 border-black/70 bg-[#1d1d1d]/95 px-[7px] py-[3px] font-sans text-[12px] font-extrabold text-white shadow-[2px_2px_0_rgba(0,0,0,.55)] transition-[background-color] hover:bg-brand hover:text-[#111]"
          >
            ⤢
          </button>
        </div>
      ) : null}
      <div className={showBox ? 'mt-[8px]' : undefined}>{caption}</div>

      {enlarged && showBox ? (
        <Dialog
          open
          onOpenChange={o => {
            if (!o) setEnlarged(false);
          }}
        >
          <DialogContent
            showCloseButton={false}
            overlayClassName="z-[220] bg-[rgba(12,12,9,0.9)]"
            className="z-[220] block w-[min(94vw,1100px)] max-w-none rounded-[14px] border-[3px] border-ink bg-[#161616] p-3 shadow-[8px_8px_0_rgba(0,0,0,0.5)] sm:max-w-none max-md:w-[calc(100vw-16px)] max-md:p-2"
          >
            <DialogTitle className="sr-only">Map of {name}</DialogTitle>
            <DialogClose asChild>
              <button
                className="absolute -top-3.5 -right-3.5 z-[2] h-8 w-8 cursor-pointer rounded-full border-2 border-ink bg-brand text-sm font-extrabold text-ink shadow-[2px_2px_0_#141410]"
                aria-label="Close"
              >
                ✕
              </button>
            </DialogClose>
            <MapCanvas
              spots={spots}
              name={name}
              city={city}
              maxZoom={13.5}
              onFail={() => {
                setFailed(true);
                setEnlarged(false);
              }}
              className="h-[min(72vh,760px)] max-md:h-[min(78dvh,640px)] w-full overflow-hidden rounded-[10px] border-2 border-black/60 bg-[#e8e6df]"
            />
            <div className="mt-[10px] px-[2px]">{caption}</div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
