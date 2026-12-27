import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Checkpoint } from '../../types/domain';
import { useAuthStore } from '../../store/useAuthStore';

interface MiniRouteMapProps {
  coordinates: [number, number][];
  checkpoints?: Checkpoint[];
  /** Badge kecil melayang di pojok kiri atas peta (ala Strava feed card) */
  badgeText?: string;
  /** Paksa tema peta tertentu ('light' | 'dark'), default mengikuti tema aplikasi */
  forceTheme?: 'light' | 'dark';
  showAttribution?: boolean;
  className?: string;
}

const TILE_SIZE = 256;

function lngToWorldX(lng: number, zoom: number): number {
  return ((lng + 180) / 360) * TILE_SIZE * Math.pow(2, zoom);
}

function latToWorldY(lat: number, zoom: number): number {
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  const rad = (clamped * Math.PI) / 180;
  return (
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) *
    TILE_SIZE *
    Math.pow(2, zoom)
  );
}

function chooseZoom(
  minLng: number,
  maxLng: number,
  minLat: number,
  maxLat: number,
  width: number,
  height: number,
  paddingPx: number
): number {
  const availW = Math.max(60, width - paddingPx * 2);
  const availH = Math.max(60, height - paddingPx * 2);
  for (let z = 18; z >= 2; z--) {
    const dx = Math.abs(lngToWorldX(maxLng, z) - lngToWorldX(minLng, z));
    const dy = Math.abs(latToWorldY(minLat, z) - latToWorldY(maxLat, z));
    if (dx <= availW && dy <= availH) return z;
  }
  return 12;
}

/**
 * Pratinjau peta asli berbasis tile raster OpenStreetMap (gratis, tanpa API key)
 * dengan overlay polyline SVG presisi (#0a84ff) ala kartu feed Strava.
 * Ringan untuk list/feed tanpa membuat banyak instance WebGL MapLibre.
 */
export function MiniRouteMap({
  coordinates,
  checkpoints = [],
  badgeText,
  forceTheme,
  showAttribution = true,
  className = '',
}: MiniRouteMapProps) {
  const appTheme = useAuthStore((s) => s.user?.theme || 'light');
  const mapTheme = forceTheme ?? appTheme;
  const gridPatternId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 380, height: 180 });
  const [tileErrors, setTileErrors] = useState(0);

  useEffect(() => {
    setTileErrors(0);
  }, [mapTheme, coordinates]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 20 && rect.height > 20) {
        setSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(() => {
    if (!coordinates || coordinates.length < 2) return null;

    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;

    for (const [lng, lat] of coordinates) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }

    const pad = Math.min(size.width, size.height) * 0.16;
    const zoom = chooseZoom(minLng, maxLng, minLat, maxLat, size.width, size.height, pad);
    const maxTileIdx = Math.pow(2, zoom) - 1;

    const centerWorldX = (lngToWorldX(minLng, zoom) + lngToWorldX(maxLng, zoom)) / 2;
    const centerWorldY = (latToWorldY(minLat, zoom) + latToWorldY(maxLat, zoom)) / 2;

    const originX = centerWorldX - size.width / 2;
    const originY = centerWorldY - size.height / 2;

    const startTileX = Math.floor(originX / TILE_SIZE);
    const endTileX = Math.floor((originX + size.width) / TILE_SIZE);
    const startTileY = Math.floor(originY / TILE_SIZE);
    const endTileY = Math.floor((originY + size.height) / TILE_SIZE);

    const tiles: { key: string; url: string; left: number; top: number }[] = [];

    for (let tx = startTileX; tx <= endTileX; tx++) {
      for (let ty = startTileY; ty <= endTileY; ty++) {
        if (ty < 0 || ty > maxTileIdx) continue;
        const wrappedX = ((tx % (maxTileIdx + 1)) + (maxTileIdx + 1)) % (maxTileIdx + 1);
        tiles.push({
          key: `${zoom}-${tx}-${ty}`,
          url: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${ty}.png`,
          left: tx * TILE_SIZE - originX,
          top: ty * TILE_SIZE - originY,
        });
      }
    }

    const project = (lng: number, lat: number) => ({
      x: lngToWorldX(lng, zoom) - originX,
      y: latToWorldY(lat, zoom) - originY,
    });

    const points = coordinates
      .map(([lng, lat]) => {
        const p = project(lng, lat);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ');

    const start = project(coordinates[0][0], coordinates[0][1]);
    const end = project(
      coordinates[coordinates.length - 1][0],
      coordinates[coordinates.length - 1][1]
    );
    const cpPoints = checkpoints.map((cp) => ({
      id: cp.id,
      category: cp.category,
      ...project(cp.lng, cp.lat),
    }));

    return { tiles, points, start, end, cpPoints };
  }, [coordinates, checkpoints, size.width, size.height, mapTheme]);

  if (!coordinates || coordinates.length < 2 || !layout) {
    return (
      <div
        className={`rounded-xl bg-subtle border border-hairline flex items-center justify-center text-xs text-muted ${className}`}
      >
        Tanpa rekaman jalur GPS
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative overflow-hidden select-none ${
        mapTheme === 'dark' ? 'bg-[#1f2937]' : 'bg-[#e9edf2]'
      } ${className}`}
    >
      {/* Layer 1: Real OpenStreetMap tiles (dark mode pakai filter CSS tanpa API key) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={
          mapTheme === 'dark'
            ? { filter: 'invert(0.94) hue-rotate(180deg) brightness(0.96) contrast(1.05) saturate(0.65)' }
            : undefined
        }
      >
        {layout.tiles.map((t) => (
          <img
            key={t.key}
            src={t.url}
            alt=""
            width={TILE_SIZE}
            height={TILE_SIZE}
            loading="lazy"
            decoding="async"
            referrerPolicy="origin"
            onError={() => setTileErrors((n) => n + 1)}
            style={{
              position: 'absolute',
              left: `${t.left}px`,
              top: `${t.top}px`,
              width: `${TILE_SIZE}px`,
              height: `${TILE_SIZE}px`,
              maxWidth: 'none',
            }}
            className="opacity-100"
          />
        ))}
      </div>

      {/* Subtle grid fallback jika offline & tile gagal dimuat */}
      {tileErrors >= layout.tiles.length && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none">
          <defs>
            <pattern id={gridPatternId} width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="var(--grid-line)" strokeWidth="0.8" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${gridPatternId})`} />
        </svg>
      )}

      {/* Layer 2: Crisp GPS polyline overlay */}
      <svg
        viewBox={`0 0 ${size.width} ${size.height}`}
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        {/* Soft halo / casing agar garis kontras di jalan mana pun */}
        <polyline
          points={layout.points}
          fill="none"
          stroke={mapTheme === 'dark' ? '#f1f5f9' : '#ffffff'}
          strokeOpacity="0.92"
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polyline
          points={layout.points}
          fill="none"
          stroke="#0a84ff"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Checkpoint pins */}
        {layout.cpPoints.map((cp) => (
          <circle
            key={cp.id}
            cx={cp.x}
            cy={cp.y}
            r="3.8"
            fill={cp.category === 'water' ? '#0284c7' : '#ffffff'}
            stroke="#0a84ff"
            strokeWidth="2"
          />
        ))}

        {/* Start & Finish dots */}
        <circle
          cx={layout.start.x}
          cy={layout.start.y}
          r="5"
          fill="#059669"
          stroke="#ffffff"
          strokeWidth="2"
        />
        <circle
          cx={layout.end.x}
          cy={layout.end.y}
          r="5"
          fill={mapTheme === 'dark' ? '#f8fafc' : '#0f172a'}
          stroke="#ffffff"
          strokeWidth="2"
        />
      </svg>

      {/* Badge melayang pojok kiri atas ala Strava */}
      {badgeText && (
        <div className="pointer-events-none absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-white/92 text-slate-900 text-[11px] font-bold shadow-sm">
          {badgeText}
        </div>
      )}

      {/* Attribution ringkas */}
      {showAttribution && (
        <div
          className={`pointer-events-none absolute bottom-1 left-2 text-[9px] font-medium ${
            mapTheme === 'dark' ? 'text-slate-300/75' : 'text-slate-600/80'
          }`}
        >
          © OpenStreetMap
        </div>
      )}
    </div>
  );
}
