import type { Checkpoint, SavedRoute, WorkoutSession } from '../../types/domain';
import { calculateCoordinatesDistanceM } from './distance';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function exportRouteToGpx(route: SavedRoute): string {
  const waypoints = route.checkpoints
    .map(
      (cp) =>
        `  <wpt lat="${cp.lat.toFixed(6)}" lon="${cp.lng.toFixed(6)}">\n` +
        `    <name>${escapeXml(cp.label)}</name>\n` +
        `    <type>${escapeXml(cp.category)}</type>\n` +
        (cp.notes ? `    <desc>${escapeXml(cp.notes)}</desc>\n` : '') +
        `  </wpt>`
    )
    .join('\n');

  const trkpts = route.coordinates
    .map(([lng, lat]) => `      <trkpt lat="${lat.toFixed(6)}" lon="${lng.toFixed(6)}"></trkpt>`)
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="MyMaps" xmlns="http://www.topografix.com/GPX/1/1">',
    '  <metadata>',
    `    <name>${escapeXml(route.title)}</name>`,
    `    <desc>${escapeXml(route.description || 'Rute diukur dengan MyMaps')}</desc>`,
    `    <time>${route.createdAt}</time>`,
    '  </metadata>',
    waypoints,
    '  <trk>',
    `    <name>${escapeXml(route.title)}</name>`,
    `    <type>${escapeXml(route.activityType)}</type>`,
    '    <trkseg>',
    trkpts,
    '    </trkseg>',
    '  </trk>',
    '</gpx>',
  ]
    .filter(Boolean)
    .join('\n');
}

export function exportSessionToGpx(session: WorkoutSession): string {
  const trkpts = session.track
    .map(([lng, lat, ts, , altitudeM, heartRateBpm]) => {
      const lines = [
        `      <trkpt lat="${lat.toFixed(6)}" lon="${lng.toFixed(6)}">`,
        `        <time>${new Date(ts).toISOString()}</time>`,
      ];
      if (altitudeM != null && Number.isFinite(altitudeM)) {
        lines.push(`        <ele>${altitudeM.toFixed(1)}</ele>`);
      }
      if (heartRateBpm != null && Number.isFinite(heartRateBpm) && heartRateBpm > 0) {
        lines.push(
          '        <extensions>',
          '          <gpxtpx:TrackPointExtension>',
          `            <gpxtpx:hr>${Math.round(heartRateBpm)}</gpxtpx:hr>`,
          '          </gpxtpx:TrackPointExtension>',
          '        </extensions>'
        );
      }
      lines.push('      </trkpt>');
      return lines.join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="MyMaps" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">',
    '  <metadata>',
    `    <name>${escapeXml(session.title)}</name>`,
    `    <time>${session.startedAt}</time>`,
    '  </metadata>',
    '  <trk>',
    `    <name>${escapeXml(session.title)}</name>`,
    `    <type>${escapeXml(session.activityType)}</type>`,
    '    <trkseg>',
    trkpts,
    '    </trkseg>',
    '  </trk>',
    '</gpx>',
  ].join('\n');
}

export interface ParsedGpxResult {
  title: string;
  coordinates: [number, number][];
  checkpoints: Checkpoint[];
  totalDistanceM: number;
}

export function parseGpx(gpxText: string): ParsedGpxResult {
  const parser = new DOMParser();
  const doc = parser.parseFromString(gpxText, 'application/xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error('Format file GPX tidak valid.');
  }

  const title =
    doc.querySelector('metadata > name')?.textContent?.trim() ||
    doc.querySelector('trk > name')?.textContent?.trim() ||
    'Rute Impor GPX';

  const coordinates: [number, number][] = [];
  doc.querySelectorAll('trkpt, rtept').forEach((node) => {
    const lat = Number(node.getAttribute('lat'));
    const lon = Number(node.getAttribute('lon'));
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      coordinates.push([lon, lat]);
    }
  });

  const checkpoints: Checkpoint[] = [];
  const validCategories = ['start', 'checkpoint', 'water', 'interval', 'finish'] as const;
  doc.querySelectorAll('wpt').forEach((node, idx) => {
    const lat = Number(node.getAttribute('lat'));
    const lon = Number(node.getAttribute('lon'));
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    const rawCat = node.querySelector('type')?.textContent?.trim() || 'checkpoint';
    const category = (validCategories as readonly string[]).includes(rawCat)
      ? (rawCat as Checkpoint['category'])
      : 'checkpoint';
    checkpoints.push({
      id: `cp-import-${idx + 1}-${Date.now()}`,
      seqOrder: idx + 1,
      label: node.querySelector('name')?.textContent?.trim() || `CP ${idx + 1}`,
      category,
      lat,
      lng: lon,
      radiusM: 20,
      notes: node.querySelector('desc')?.textContent?.trim() || '',
    });
  });

  return {
    title,
    coordinates,
    checkpoints,
    totalDistanceM: calculateCoordinatesDistanceM(coordinates),
  };
}

export function exportSessionsToCsv(sessions: WorkoutSession[]): string {
  const header = [
    'Tanggal',
    'Waktu Mulai',
    'Judul',
    'Aktivitas',
    'Jarak (km)',
    'Durasi (dtk)',
    'Pace (dtk/km)',
    'Elevasi (m)',
    'Kalori',
    'HR Rata-rata (bpm)',
    'HR Maks (bpm)',
    'RPE',
    'Catatan',
  ];
  const rows = sessions.map((s) => [
    s.startedAt,
    s.startedAt,
    `"${s.title.replace(/"/g, '""')}"`,
    s.activityType,
    (s.distanceM / 1000).toFixed(2),
    String(Math.round(s.movingDurationS)),
    s.avgPaceSecPerKm ? String(Math.round(s.avgPaceSecPerKm)) : '',
    s.elevationGainM != null ? String(Math.round(s.elevationGainM)) : '',
    String(s.caloriesEst),
    s.avgHeartRateBpm != null ? String(Math.round(s.avgHeartRateBpm)) : '',
    s.maxHeartRateBpm != null ? String(Math.round(s.maxHeartRateBpm)) : '',
    s.rpeRating ? String(s.rpeRating) : '',
    `"${(s.notes || '').replace(/"/g, '""')}"`,
  ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain') {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
