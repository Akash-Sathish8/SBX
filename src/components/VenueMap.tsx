import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { getJSON } from '../lib/dataCache'
import { cityKey, fmtMiles, haversineMiles, loadCityCoords, type LatLng } from '../lib/geo'
import { nearestAirport, type Airport } from '../lib/airports'
import { googleDirections, appleDirections, isAppleDevice } from '../lib/maps'
import 'maplibre-gl/dist/maplibre-gl.css'

// The venue-page location header (Phase 5): an interactive-but-calm MapLibre
// map of the stadium with landmark chips (✈️ nearest airport, 🏙 downtown), a
// distance caption, and a directions deep-link. Tiles are a Protomaps vector
// basemap served from R2 via /api/basemap (see wrangler.jsonc).
//
// Resilience rules, learned the hard way in the Casey-tracker era:
// - maplibre + pmtiles are DYNAMICALLY imported so ~250KB never touches the
//   route chunk, and `new Map()` is try/caught — WebGL is unavailable on iOS
//   Low Power Mode / some webviews and the constructor THROWS there.
// - Any failure (no WebGL, basemap missing, style timeout) degrades to the
//   caption row — distances stay useful without a canvas.
// - Only venues in venue-coords.json get the map box (pro + event venues,
//   scripts/build-venue-coords.mjs); college pages get the caption line from
//   their city centroid until they're geocoded.
interface VenueCoord extends LatLng { precise?: boolean }

const chipBase = 'font-sans whitespace-nowrap rounded-[5px] border-2 px-[8px] py-[3px] text-[11px] font-extrabold uppercase tracking-[.3px]'
const stadiumChipCls = `${chipBase} border-black bg-brand text-[#111] shadow-[3px_3px_0_#000]`
const landmarkChipCls = `${chipBase} border-black/70 bg-[#1d1d1d]/95 text-white shadow-[2px_2px_0_rgba(0,0,0,.55)]`

export function VenueMap({ venueId, name, city, state, className }: {
  venueId: string
  name: string
  city?: string
  state?: string
  className?: string
}) {
  const boxRef = useRef<HTMLDivElement | null>(null)
  // undefined = still loading data; null = nothing to show at all
  const [anchor, setAnchor] = useState<VenueCoord | null | undefined>(undefined)
  const [mapEligible, setMapEligible] = useState(false)
  const [airport, setAirport] = useState<(Airport & { miles: number }) | null>(null)
  const [downtown, setDowntown] = useState<(LatLng & { miles: number }) | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    Promise.all([
      getJSON<Record<string, VenueCoord>>('/data/venue-coords.json').catch(() => ({} as Record<string, VenueCoord>)),
      loadCityCoords().catch(() => ({} as Record<string, LatLng>)),
    ]).then(([vc, cc]) => {
      if (!alive) return
      const precise = vc[venueId] ?? null
      const centroid = cc[cityKey(city, state)] ?? null
      const a = precise ?? (centroid ? { ...centroid, precise: false } : null)
      setAnchor(a)
      setMapEligible(!!precise)
      if (a) {
        setAirport(nearestAirport(a))
        if (centroid && precise?.precise) {
          const mi = haversineMiles(a, centroid)
          setDowntown(mi >= 0.8 ? { ...centroid, miles: mi } : null)
        }
      }
    })
    return () => { alive = false }
  }, [venueId, city, state])

  useEffect(() => {
    if (!anchor || !mapEligible || failed || !boxRef.current) return
    let alive = true
    let map: any
    let watchdog: ReturnType<typeof setTimeout> | undefined
    ;(async () => {
      try {
        const [ml, pm, themes] = await Promise.all([
          import('maplibre-gl'),
          import('pmtiles'),
          import('protomaps-themes-base'),
        ])
        if (!alive || !boxRef.current) return
        const maplibregl = ml.default
        const g = globalThis as any
        if (!g.__sbxPmtilesProtocol) {
          maplibregl.addProtocol('pmtiles', new pm.Protocol().tile)
          g.__sbxPmtilesProtocol = true
        }
        map = new maplibregl.Map({
          container: boxRef.current,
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
            layers: themes.default('protomaps', 'grayscale', 'en'),
          },
          center: [anchor.lng, anchor.lat],
          zoom: 10.6,
          minZoom: 7,
          maxZoom: 12, // the extract stops at z12 — matching keeps overzoom blur away
          cooperativeGestures: true, // page scrolls past the map without hijack
          dragRotate: false,
          pitchWithRotate: false,
          attributionControl: { compact: true },
        })

        const chip = (cls: string, text: string) => {
          const el = document.createElement('div')
          el.className = cls
          el.textContent = text
          return el
        }
        new maplibregl.Marker({ element: chip(stadiumChipCls, `🏟 ${anchor.precise ? name : `${city ?? name} area`}`), anchor: 'bottom', offset: [0, -3] })
          .setLngLat([anchor.lng, anchor.lat])
          .addTo(map)
        const bounds = new maplibregl.LngLatBounds([anchor.lng, anchor.lat], [anchor.lng, anchor.lat])
        if (airport) {
          new maplibregl.Marker({ element: chip(landmarkChipCls, `✈️ ${airport.code}`), anchor: 'bottom', offset: [0, -2] })
            .setLngLat([airport.lng, airport.lat])
            .addTo(map)
          bounds.extend([airport.lng, airport.lat])
        }
        if (downtown) {
          new maplibregl.Marker({ element: chip(landmarkChipCls, '🏙 Downtown'), anchor: 'bottom', offset: [0, -2] })
            .setLngLat([downtown.lng, downtown.lat])
            .addTo(map)
          bounds.extend([downtown.lng, downtown.lat])
        }
        if (airport || downtown) {
          map.fitBounds(bounds, { padding: { top: 48, bottom: 28, left: 60, right: 60 }, maxZoom: 11, duration: 0 })
        }
        if (!alive) { try { map.remove() } catch { /* mid-teardown */ } return } // strict-mode double-mount race
        // Style/tiles that never arrive (basemap not uploaded, blocked CDN)
        // should degrade, not spin forever. Generous window: software WebGL
        // (headless, weak GPUs) legitimately takes several seconds.
        watchdog = setTimeout(() => { if (alive && !map?.isStyleLoaded()) setFailed(true) }, 15000)
        map.on('load', () => { if (watchdog) clearTimeout(watchdog) })
      } catch {
        // No WebGL (iOS Low Power Mode, headless, some webviews): the
        // constructor throws AFTER appending its canvas — scrub the litter
        // (an orphan .maplibregl-interactive canvas silently eats pointer
        // events) and let the caption row carry the info.
        try { boxRef.current?.replaceChildren() } catch { /* detached */ }
        if (alive) setFailed(true)
      }
    })()
    return () => {
      alive = false
      if (watchdog) clearTimeout(watchdog)
      try { map?.remove() } catch { /* already gone */ }
      map = undefined
    }
  }, [anchor, mapEligible, airport, downtown, failed, name, city])

  if (!anchor) return null // loading (brief) or genuinely nothing to anchor to

  const dirUrl = isAppleDevice() ? appleDirections(anchor.lat, anchor.lng, name) : googleDirections(anchor.lat, anchor.lng)
  const caption = (
    <div className="flex flex-wrap items-center gap-x-[14px] gap-y-[4px] text-[12px] font-bold tracking-[.3px] text-[#cfcfc6]">
      {airport ? <span title={airport.name}>✈️ {airport.code} · {fmtMiles(airport.miles)}</span> : null}
      {downtown ? <span>🏙 Downtown · {fmtMiles(downtown.miles)}</span> : null}
      {!anchor.precise ? <span className="text-[#9a9a92]">📍 {city ? `${city} area` : 'Approximate'}</span> : null}
      <a href={dirUrl} target="_blank" rel="noreferrer" className="text-white underline decoration-brand decoration-2 underline-offset-[3px] hover:text-brand">
        Directions →
      </a>
    </div>
  )

  // ONE tree for both states, with the map box as a keyed conditional child.
  // Two separate return branches let React REUSE the box div as the caption
  // wrapper when `failed` flips — carrying maplibre's foreign canvas along as
  // an invisible pointer-eating orphan. A keyed child gets removed outright.
  const showBox = mapEligible && !failed
  return (
    <div className={cn('w-full', className)}>
      {showBox ? (
        <div
          key="map-box"
          ref={boxRef}
          aria-label={`Map showing ${name}`}
          className="h-[230px] w-full overflow-hidden rounded-[8px] border-2 border-white/20 bg-[#e8e6df] shadow-[0_10px_26px_rgba(0,0,0,.4)] max-[600px]:h-[200px]"
        />
      ) : null}
      <div className={showBox ? 'mt-[8px]' : undefined}>{caption}</div>
    </div>
  )
}
