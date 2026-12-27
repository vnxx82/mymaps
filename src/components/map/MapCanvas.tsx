import { useEffect, useRef } from 'react';
import maplibregl, { type Map as MapLibreMap, type Marker } from 'maplibre-gl';
import type { Checkpoint, RouteWaypoint } from '../../types/domain';

export type MapStyleKey = 'liberty' | 'bright' | 'dark';

const STYLE_URLS: Record<MapStyleKey, string> = {
  liberty: 'https://tiles.openfreemap.org/styles/liberty',
  bright: 'https://tiles.openfreemap.org/styles/bright',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};

interface MapCanvasProps {
  center?: [number, number]; // [lng, lat]
  zoom?: number;
  styleKey?: MapStyleKey;
  routeCoordinates?: [number, number][];
  trackCoordinates?: [number, number][];
  /** Koordinat tambahan untuk fitBounds (mis. seluruh track saat replay baru menampilkan sebagian). */
  fitCoordinates?: [number, number][];
  waypoints?: RouteWaypoint[];
  checkpoints?: Checkpoint[];
  passedCheckpointIds?: string[];
  currentPosition?: { lat: number; lng: number } | null;
  headingDeg?: number | null;
  followUser?: boolean;
  headingUp?: boolean;
  onMapClick?: (lat: number, lng: number) => void;
  onCheckpointClick?: (cp: Checkpoint) => void;
  onCheckpointDragEnd?: (checkpointId: string, lat: number, lng: number) => void;
  onViewCenterChange?: (lng: number, lat: number) => void;
  /** Dipanggil saat pengguna menggeser peta secara manual (mis. untuk mematikan mode ikuti lokasi). */
  onUserInteract?: () => void;
  fitBoundsTrigger?: number;
  flyToTarget?: { lat: number; lng: number; zoom?: number; seq: number } | null;
  className?: string;
  mapStyleKey?: MapStyleKey;
}

function makeCheckpointColor(category: Checkpoint['category'], passed: boolean): string {
  if (passed) return '#059669';
  switch (category) {
    case 'start':
      return '#059669';
    case 'finish':
      return '#0F172A';
    case 'water':
      return '#0284C7';
    case 'interval':
      return '#334155';
    default:
      return '#0a84ff';
  }
}

export function MapCanvas({
  center = [106.8295, -6.1975],
  zoom = 16,
  styleKey = 'liberty',
  routeCoordinates = [],
  trackCoordinates = [],
  fitCoordinates,
  waypoints = [],
  checkpoints = [],
  passedCheckpointIds = [],
  currentPosition = null,
  headingDeg = null,
  followUser = false,
  headingUp = false,
  onMapClick,
  onCheckpointClick,
  onCheckpointDragEnd,
  onViewCenterChange,
  onUserInteract,
  fitBoundsTrigger = 0,
  flyToTarget = null,
  className = 'w-full h-full',
  mapStyleKey,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const userMarkerRef = useRef<Marker | null>(null);
  const onClickRef = useRef(onMapClick);
  const onCpClickRef = useRef(onCheckpointClick);
  const onCpDragEndRef = useRef(onCheckpointDragEnd);
  const onViewCenterRef = useRef(onViewCenterChange);
  const onUserInteractRef = useRef(onUserInteract);
  const readyRef = useRef(false);

  onClickRef.current = onMapClick;
  onCpClickRef.current = onCheckpointClick;
  onCpDragEndRef.current = onCheckpointDragEnd;
  onViewCenterRef.current = onViewCenterChange;
  onUserInteractRef.current = onUserInteract;

  const ensureLayers = (map: MapLibreMap) => {
    if (!map.getSource('route-source')) {
      map.addSource('route-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'route-casing',
        type: 'line',
        source: 'route-source',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#FFFFFF', 'line-width': 8, 'line-opacity': 0.9 },
      });
      map.addLayer({
        id: 'route-line',
        type: 'line',
        source: 'route-source',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#0a84ff', 'line-width': 4.8, 'line-opacity': 0.95 },
      });
    }

    if (!map.getSource('track-source')) {
      map.addSource('track-source', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'track-line',
        type: 'line',
        source: 'track-source',
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': '#ffd166', 'line-width': 5.5, 'line-opacity': 0.95 },
      });
    }
  };

  const syncLineSources = (
    map: MapLibreMap,
    routeCoords: [number, number][],
    trackCoords: [number, number][]
  ) => {
    const rSrc = map.getSource('route-source') as maplibregl.GeoJSONSource | undefined;
    if (rSrc) {
      rSrc.setData({
        type: 'FeatureCollection',
        features:
          routeCoords.length >= 2
            ? [
                {
                  type: 'Feature',
                  properties: {},
                  geometry: { type: 'LineString', coordinates: routeCoords },
                },
              ]
            : [],
      });
    }
    const tSrc = map.getSource('track-source') as maplibregl.GeoJSONSource | undefined;
    if (tSrc) {
      tSrc.setData({
        type: 'FeatureCollection',
        features:
          trackCoords.length >= 2
            ? [
                {
                  type: 'Feature',
                  properties: {},
                  geometry: { type: 'LineString', coordinates: trackCoords },
                },
              ]
            : [],
      });
    }
  };

  // Init MapLibre instance
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: STYLE_URLS[styleKey],
      center,
      zoom,
      maxZoom: 20,
      attributionControl: { compact: true },
    });

    map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');

    map.on('load', () => {
      readyRef.current = true;
      ensureLayers(map);
      syncLineSources(map, routeCoordinates, trackCoordinates);
    });

    map.on('style.load', () => {
      readyRef.current = true;
      ensureLayers(map);
      syncLineSources(map, routeCoordinates, trackCoordinates);
    });

    map.on('click', (e) => {
      if (onClickRef.current) {
        onClickRef.current(e.lngLat.lat, e.lngLat.lng);
      }
    });

    map.on('dragstart', () => {
      onUserInteractRef.current?.();
    });

    map.on('moveend', () => {
      const c = map.getCenter();
      onViewCenterRef.current?.(c.lng, c.lat);
    });

    mapRef.current = map;
    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
      readyRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update style
  const prevStyleRef = useRef(styleKey);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevStyleRef.current === styleKey) return;
    prevStyleRef.current = styleKey;
    readyRef.current = false;
    map.setStyle(STYLE_URLS[styleKey]);
  }, [styleKey]);

  // Update line coordinates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !readyRef.current) return;
    ensureLayers(map);
    syncLineSources(map, routeCoordinates, trackCoordinates);
  }, [routeCoordinates, trackCoordinates]);

  // Update waypoint & checkpoint markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    // Waypoints kecil
    waypoints.forEach((wp, idx) => {
      const el = document.createElement('div');
      el.className = 'flex items-center justify-center rounded-full border-2 border-white shadow';
      el.style.width = '14px';
      el.style.height = '14px';
      el.style.backgroundColor = wp.segmentMode === 'manual' ? '#334155' : '#0a84ff';
      el.title = `Titik ${idx + 1} (${wp.segmentMode === 'manual' ? 'Manual' : 'Otomatis'})`;
      const marker = new maplibregl.Marker({ element: el }).setLngLat([wp.lng, wp.lat]).addTo(map);
      markersRef.current.push(marker);
    });

    // Checkpoint markers
    checkpoints.forEach((cp, idx) => {
      const passed = passedCheckpointIds.includes(cp.id);
      const color = makeCheckpointColor(cp.category, passed);
      const el = document.createElement('button');
      el.type = 'button';
      el.className =
        'flex items-center justify-center rounded-full text-white font-bold text-[11px] border-2 border-white shadow-md cursor-pointer transition-transform hover:scale-110';
      el.style.width = '26px';
      el.style.height = '26px';
      el.style.backgroundColor = color;
      el.textContent = passed ? '✓' : cp.category === 'start' ? 'S' : cp.category === 'finish' ? 'F' : String(idx + 1);
      el.title = cp.label + (onCpDragEndRef.current ? ' (geser untuk pindah)' : '');
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        onCpClickRef.current?.(cp);
      });
      const draggable = Boolean(onCpDragEndRef.current);
      const marker = new maplibregl.Marker({ element: el, draggable }).setLngLat([cp.lng, cp.lat]).addTo(map);
      if (draggable) {
        marker.on('dragend', () => {
          const ll = marker.getLngLat();
          onCpDragEndRef.current?.(cp.id, ll.lat, ll.lng);
        });
      }
      if (mapStyleKey === 'dark') {
        el.style.boxShadow = '0 0 0 2px rgba(255,255,255,0.92), 0 2px 8px rgba(0,0,0,0.75)';
        el.style.borderRadius = '50%';
      }
      markersRef.current.push(marker);
    });
  }, [waypoints, checkpoints, passedCheckpointIds]);

  // Update current live GPS marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!currentPosition) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      return;
    }

    if (!userMarkerRef.current) {
      const wrapper = document.createElement('div');
      wrapper.className = 'relative flex items-center justify-center w-12 h-12';
      // Halo biru lembut ala indikator lokasi Strava (1002589157)
      const halo = document.createElement('div');
      halo.className = 'absolute w-11 h-11 rounded-full gps-pulse-ring';
      halo.style.backgroundColor = 'rgba(10, 132, 255, 0.28)';
      const ring = document.createElement('div');
      ring.className = 'absolute w-7 h-7 rounded-full';
      ring.style.backgroundColor = 'rgba(10, 132, 255, 0.2)';
      const dot = document.createElement('div');
      dot.className = 'relative w-4 h-4 rounded-full bg-accent border-[3px] border-white shadow-lg';
      wrapper.appendChild(halo);
      wrapper.appendChild(ring);
      wrapper.appendChild(dot);
      userMarkerRef.current = new maplibregl.Marker({ element: wrapper })
        .setLngLat([currentPosition.lng, currentPosition.lat])
        .addTo(map);
    } else {
      userMarkerRef.current.setLngLat([currentPosition.lng, currentPosition.lat]);
    }

    if (followUser) {
      map.easeTo({
        center: [currentPosition.lng, currentPosition.lat],
        bearing: headingUp && typeof headingDeg === 'number' && !Number.isNaN(headingDeg) ? headingDeg : map.getBearing(),
        duration: 450,
      });
    }
  }, [currentPosition, followUser, headingUp, headingDeg]);

  // Fit bounds when requested
  useEffect(() => {
    const map = mapRef.current;
    if (!map || fitBoundsTrigger === 0) return;
    const all: [number, number][] = [
      ...routeCoordinates,
      ...trackCoordinates,
      ...(fitCoordinates ?? []),
    ];
    if (all.length === 0) return;
    if (all.length === 1) {
      map.flyTo({ center: all[0], zoom: 17 });
      return;
    }
    const bounds = new maplibregl.LngLatBounds(all[0], all[0]);
    for (const c of all) bounds.extend(c);
    map.fitBounds(bounds, { padding: 48, maxZoom: 18, duration: 500 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitBoundsTrigger]);

  // Fly to searched address / location
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToTarget) return;
    map.flyTo({
      center: [flyToTarget.lng, flyToTarget.lat],
      zoom: flyToTarget.zoom ?? 17,
      duration: 700,
    });
  }, [flyToTarget]);

  return <div ref={containerRef} className={className} />;
}
