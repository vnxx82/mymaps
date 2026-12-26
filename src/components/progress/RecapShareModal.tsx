import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, Copy, Download, Link2, Share2, X } from 'lucide-react';
import type { Checkpoint, WorkoutSession } from '../../types/domain';
import {
  formatDistance,
  formatDuration,
  formatElevation,
  formatPace,
} from '../../lib/geo/distance';
import { downloadTextFile, exportSessionToGpx } from '../../lib/geo/gpx';
import { formatStartTime } from '../../lib/stats';
import { MiniRouteMap } from '../map/MiniRouteMap';
import { RunnerIcon, WalkerIcon } from '../ui/SportIcons';

type ShareTemplateId =
  | 'milestone'
  | 'start-time'
  | 'location-pill'
  | 'ticket'
  | 'route-side'
  | 'route-receipt'
  | 'receipt-only'
  | 'route-stack'
  | 'stack-only'
  | 'sticker-pills'
  | 'km-splits'
  | 'map-full'
  | 'map-poster'
  | 'bottom-strip';

interface RecapShareModalProps {
  session: WorkoutSession | null;
  routeTitle?: string;
  checkpoints?: Checkpoint[];
  onClose: () => void;
}

const TEMPLATES: { id: ShareTemplateId; label: string; opaque?: boolean }[] = [
  { id: 'milestone', label: 'Pencapaian' },
  { id: 'start-time', label: 'Waktu Mulai' },
  { id: 'location-pill', label: 'Lokasi & Rute' },
  { id: 'ticket', label: 'Tiket Tanggal' },
  { id: 'route-side', label: 'Rute + Samping' },
  { id: 'route-receipt', label: 'Rute + Struk' },
  { id: 'receipt-only', label: 'Struk Saja' },
  { id: 'route-stack', label: 'Rute + Statistik' },
  { id: 'stack-only', label: 'Statistik Tengah' },
  { id: 'sticker-pills', label: 'Stiker Pil' },
  { id: 'km-splits', label: 'Pemisahan KM' },
  { id: 'map-full', label: 'Peta Penuh', opaque: true },
  { id: 'map-poster', label: 'Poster Peta', opaque: true },
  { id: 'bottom-strip', label: 'Bar Bawah' },
];

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function RouteOutlineSvg({
  coords,
  className = '',
  stroke = '#0a84ff',
  strokeWidth = 3.2,
}: {
  coords: [number, number][];
  className?: string;
  stroke?: string;
  strokeWidth?: number;
}) {
  if (coords.length < 2) return null;
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lng, lat] of coords) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }
  const w = 120;
  const h = 120;
  const pad = 10;
  const spanLng = Math.max(maxLng - minLng, 0.0005);
  const spanLat = Math.max(maxLat - minLat, 0.0005);
  const scale = Math.min((w - pad * 2) / spanLng, (h - pad * 2) / spanLat);
  const ox = (w - spanLng * scale) / 2;
  const oy = (h - spanLat * scale) / 2;
  const pts = coords
    .map(([lng, lat]) => `${(ox + (lng - minLng) * scale).toFixed(1)},${(h - (oy + (lat - minLat) * scale)).toFixed(1)}`)
    .join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className}>
      <polyline
        points={pts}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const OSM_TILE_SIZE = 256;

function mercatorX(lng: number, zoom: number): number {
  return ((lng + 180) / 360) * OSM_TILE_SIZE * Math.pow(2, zoom);
}

function mercatorY(lat: number, zoom: number): number {
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  const rad = (clamped * Math.PI) / 180;
  return (
    ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) *
    OSM_TILE_SIZE *
    Math.pow(2, zoom)
  );
}

function loadCorsImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'origin';
    const timer = window.setTimeout(() => resolve(null), 4500);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

async function drawOsmMapWithRouteOnCanvas(
  ctx: CanvasRenderingContext2D,
  coords: [number, number][],
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): Promise<boolean> {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.clip();
  ctx.fillStyle = '#182234';
  ctx.fillRect(x, y, w, h);

  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;
  for (const [lng, lat] of coords) {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  const pad = Math.min(w, h) * 0.14;
  let zoom = 14;
  for (let z = 17; z >= 2; z--) {
    const dx = Math.abs(mercatorX(maxLng, z) - mercatorX(minLng, z));
    const dy = Math.abs(mercatorY(minLat, z) - mercatorY(maxLat, z));
    if (dx <= w - pad * 2 && dy <= h - pad * 2) {
      zoom = z;
      break;
    }
  }

  const maxIdx = Math.pow(2, zoom) - 1;
  const cx = (mercatorX(minLng, zoom) + mercatorX(maxLng, zoom)) / 2;
  const cy = (mercatorY(minLat, zoom) + mercatorY(maxLat, zoom)) / 2;
  const originX = cx - w / 2;
  const originY = cy - h / 2;

  const startTX = Math.floor(originX / OSM_TILE_SIZE);
  const endTX = Math.floor((originX + w) / OSM_TILE_SIZE);
  const startTY = Math.floor(originY / OSM_TILE_SIZE);
  const endTY = Math.floor((originY + h) / OSM_TILE_SIZE);

  const jobs: { imgPromise: Promise<HTMLImageElement | null>; dx: number; dy: number }[] = [];
  for (let tx = startTX; tx <= endTX; tx++) {
    for (let ty = startTY; ty <= endTY; ty++) {
      if (ty < 0 || ty > maxIdx) continue;
      const wx = ((tx % (maxIdx + 1)) + (maxIdx + 1)) % (maxIdx + 1);
      jobs.push({
        imgPromise: loadCorsImage(`https://tile.openstreetmap.org/${zoom}/${wx}/${ty}.png`),
        dx: x + tx * OSM_TILE_SIZE - originX,
        dy: y + ty * OSM_TILE_SIZE - originY,
      });
    }
  }

  const loaded = await Promise.all(jobs.map((j) => j.imgPromise));
  let loadedAny = false;
  loaded.forEach((img, idx) => {
    if (img) {
      loadedAny = true;
      ctx.drawImage(img, jobs[idx].dx, jobs[idx].dy, OSM_TILE_SIZE, OSM_TILE_SIZE);
    }
  });

  if (!loadedAny) {
    // Fallback grid halus jika offline
    ctx.strokeStyle = 'rgba(148,163,184,0.16)';
    ctx.lineWidth = 2;
    for (let gx = x; gx < x + w; gx += 48) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx, y + h);
      ctx.stroke();
    }
    for (let gy = y; gy < y + h; gy += 48) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.lineTo(x + w, gy);
      ctx.stroke();
    }
  }

  // Gambar jalur rute di atas tile dengan casing putih agar sangat jelas
  if (coords.length >= 2) {
    const project = (lng: number, lat: number) => ({
      px: x + mercatorX(lng, zoom) - originX,
      py: y + mercatorY(lat, zoom) - originY,
    });
    const pathTrace = () => {
      ctx.beginPath();
      coords.forEach(([lng, lat], i) => {
        const { px, py } = project(lng, lat);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    pathTrace();
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 22;
    ctx.stroke();
    pathTrace();
    ctx.strokeStyle = '#0a84ff';
    ctx.lineWidth = 12;
    ctx.stroke();

    const sPt = project(coords[0][0], coords[0][1]);
    const ePt = project(coords[coords.length - 1][0], coords[coords.length - 1][1]);
    ctx.fillStyle = '#059669';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(sPt.px, sPt.py, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ePt.px, ePt.py, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
  return loadedAny;
}

/**
 * Render template terpilih ke Canvas 1080×1920 untuk benar-benar disimpan sebagai PNG
 * (latar transparan untuk stiker atau peta OpenStreetMap asli untuk poster).
 */
async function renderTemplateToPngBlob(
  templateId: ShareTemplateId,
  session: WorkoutSession,
  routeTitle: string
): Promise<Blob | null> {
  const W = 1080;
  const H = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const isPoster = templateId === 'map-poster' || templateId === 'map-full';
  if (isPoster) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, W, H);
  }

  const dist = formatDistance(session.distanceM);
  const pace = `${formatPace(session.avgPaceSecPerKm)} /km`;
  const dur = formatDuration(session.movingDurationS);
  const elev = formatElevation(session.elevationGainM);
  const startTime = formatStartTime(session.startedAt);
  const dt = new Date(session.startedAt);
  const weekday = dt.toLocaleDateString('id-ID', { weekday: 'long' });
  const dateShort = dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  const coords = session.track.map(([lng, lat]) => [lng, lat] as [number, number]);

  const drawRoute = (x: number, y: number, w: number, h: number, lineW = 14) => {
    if (coords.length < 2) return;
    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    for (const [lng, lat] of coords) {
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
    const spanLng = Math.max(maxLng - minLng, 0.0005);
    const spanLat = Math.max(maxLat - minLat, 0.0005);
    const scale = Math.min(w / spanLng, h / spanLat);
    const drawnW = spanLng * scale;
    const drawnH = spanLat * scale;
    const ox = x + (w - drawnW) / 2;
    const oy = y + (h - drawnH) / 2;
    ctx.beginPath();
    coords.forEach(([lng, lat], i) => {
      const px = ox + (lng - minLng) * scale;
      const py = oy + drawnH - (lat - minLat) * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = '#0a84ff';
    ctx.lineWidth = lineW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  };

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';

  if (templateId === 'km-splits' && session.splits.length > 0) {
    ctx.textAlign = 'left';
    ctx.font = '800 58px Inter, system-ui, sans-serif';
    ctx.fillText('Pemisahan KM', 130, 620);
    const maxP = Math.max(...session.splits.map((s) => s.paceSecPerKm), 1);
    session.splits.slice(0, 10).forEach((sp, idx) => {
      const ry = 710 + idx * 82;
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 40px Inter, system-ui, sans-serif';
      ctx.fillText(String(sp.km), 130, ry + 34);
      const barW = Math.max(120, Math.round((sp.paceSecPerKm / maxP) * 600));
      ctx.fillStyle = '#0a84ff';
      ctx.beginPath();
      ctx.roundRect(210, ry + 4, barW, 38, 19);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'right';
      ctx.fillText(formatPace(sp.paceSecPerKm), 950, ry + 34);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.font = '900 46px Inter, system-ui, sans-serif';
    ctx.fillText('MYMAPS', W / 2, 1620);
  } else if (templateId === 'start-time') {
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 38px Inter, system-ui, sans-serif';
    ctx.fillText('WAKTU MULAI', W / 2, 850);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(240, 890, 600, 160, 80);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'italic 800 104px Inter, system-ui, sans-serif';
    ctx.fillText(startTime, W / 2, 1005);
    ctx.font = '900 44px Inter, system-ui, sans-serif';
    ctx.fillText('MYMAPS', W / 2, 1140);
  } else if (templateId === 'receipt-only' || templateId === 'route-receipt') {
    if (templateId === 'route-receipt') {
      drawRoute(140, 320, 800, 960, 16);
    }
    const rows = [
      ['Jarak', dist],
      ['Pace', pace],
      ['Waktu', dur],
      ['Kenaikan Elev.', elev],
      ['Kalori', `${session.caloriesEst} kkal`],
      ...(session.avgHeartRateBpm ? [['Rata-rata HR', `${session.avgHeartRateBpm} bpm`]] : []),
    ];
    ctx.textAlign = 'left';
    ctx.font = '900 50px Inter, system-ui, sans-serif';
    ctx.fillText('MYMAPS', 100, 1340);
    rows.forEach(([k, v], i) => {
      const y = 1410 + i * 58;
      ctx.font = '500 34px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText(k, 100, y);
      ctx.textAlign = 'right';
      ctx.font = '700 36px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(v, 980, y);
      ctx.textAlign = 'left';
    });
  } else if (templateId === 'location-pill') {
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 72px Inter, system-ui, sans-serif';
    ctx.fillText(routeTitle || session.title, W / 2, 940);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(220, 995);
    ctx.lineTo(860, 995);
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 34px Inter, system-ui, sans-serif';
    ctx.fillText(`MYMAPS  |  ${session.activityType === 'run' ? 'LARI' : 'JALAN KAKI'}`, W / 2, 1055);
  } else if (templateId === 'ticket') {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeRect(270, 680, 540, 560);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 46px Inter, system-ui, sans-serif';
    ctx.fillText('MYMAPS', W / 2, 790);
    ctx.font = '800 66px Inter, system-ui, sans-serif';
    ctx.fillText(weekday, W / 2, 1070);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 42px Inter, system-ui, sans-serif';
    ctx.fillText(dateShort, W / 2, 1135);
  } else if (templateId === 'route-side') {
    ctx.textAlign = 'left';
    ctx.font = '900 48px Inter, system-ui, sans-serif';
    ctx.fillText('MYMAPS', 100, 420);
    if (coords.length >= 2) {
      drawRoute(100, 560, 540, 760, 15);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(680, 620);
    ctx.lineTo(680, 1260);
    ctx.stroke();
    ctx.textAlign = 'right';
    const sideStats = [
      ['Waktu', dur],
      ['Pace', formatPace(session.avgPaceSecPerKm)],
      ['Jarak', dist],
    ];
    sideStats.forEach(([k, v], i) => {
      const sy = 760 + i * 200;
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 34px Inter, system-ui, sans-serif';
      ctx.fillText(k, 980, sy);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 68px Inter, system-ui, sans-serif';
      ctx.fillText(v, 980, sy + 76);
    });
  } else if (templateId === 'sticker-pills') {
    const pills = [
      'MYMAPS',
      dateShort.toUpperCase(),
      `JARAK ${dist.toUpperCase()}`,
      `PACE ${pace.toUpperCase()}`,
      `WAKTU ${dur}`,
      `ELEV ${elev.toUpperCase()}`,
      `${session.caloriesEst} KKAL`,
      ...(session.avgHeartRateBpm ? [`HR ${session.avgHeartRateBpm} BPM`] : []),
    ];
    ctx.font = '700 38px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    let py = 620;
    for (const label of pills) {
      const tw = ctx.measureText(label).width;
      const pw = Math.min(920, tw + 80);
      const px = (W - pw) / 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, 84, 42);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, W / 2, py + 55);
      py += 116;
    }
  } else if (templateId === 'bottom-strip') {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0a84ff';
    ctx.beginPath();
    ctx.arc(124, 1522, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px Inter, system-ui, sans-serif';
    ctx.fillText('MYMAPS', 162, 1536);
    const stripStats = [
      ['Jarak', dist],
      ['Pace', `${formatPace(session.avgPaceSecPerKm)} /km`],
      ['Waktu', dur],
    ];
    stripStats.forEach(([k, v], i) => {
      const sx = 110 + i * 310;
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 32px Inter, system-ui, sans-serif';
      ctx.fillText(k, sx, 1628);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 56px Inter, system-ui, sans-serif';
      ctx.fillText(v, sx, 1696);
    });
  } else if (templateId === 'map-poster' || templateId === 'map-full') {
    if (templateId === 'map-poster') {
      if (coords.length >= 2) {
        await drawOsmMapWithRouteOnCanvas(ctx, coords, 100, 180, 880, 1080, 44);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(100, 180, 880, 1080, 44);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 58px Inter, system-ui, sans-serif';
      ctx.fillText(session.title.slice(0, 26), W / 2, 1410);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 38px Inter, system-ui, sans-serif';
      ctx.fillText(`${dist}  •  ${formatPace(session.avgPaceSecPerKm)} /km  •  ${dur}`, W / 2, 1485);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 30px Inter, system-ui, sans-serif';
      ctx.fillText('Dicatat dengan', W / 2, 1620);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 48px Inter, system-ui, sans-serif';
      ctx.fillText('MYMAPS', W / 2, 1685);
      ctx.fillStyle = '#64748b';
      ctx.font = '500 22px Inter, system-ui, sans-serif';
      ctx.fillText('© OpenStreetMap', W / 2, 1745);
    } else {
      if (coords.length >= 2) {
        await drawOsmMapWithRouteOnCanvas(ctx, coords, 0, 0, W, H, 0);
      }
      const grad = ctx.createLinearGradient(0, 1280, 0, H);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(0.55, 'rgba(0,0,0,0.68)');
      grad.addColorStop(1, 'rgba(0,0,0,0.88)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 1280, W, H - 1280);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 62px Inter, system-ui, sans-serif';
      ctx.fillText(session.title.slice(0, 24), 84, 1520);
      ctx.textAlign = 'right';
      ctx.font = '900 40px Inter, system-ui, sans-serif';
      ctx.fillText('MYMAPS', W - 84, 1520);

      ctx.textAlign = 'left';
      const fStats = [
        ['Jarak', dist],
        ['Pace', `${formatPace(session.avgPaceSecPerKm)} /km`],
        ['Waktu', dur],
      ];
      fStats.forEach(([k, v], i) => {
        const fx = 84 + i * 320;
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.font = '600 32px Inter, system-ui, sans-serif';
        ctx.fillText(k, fx, 1615);
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 60px Inter, system-ui, sans-serif';
        ctx.fillText(v, fx, 1686);
      });
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.font = '500 22px Inter, system-ui, sans-serif';
      ctx.fillText('© OpenStreetMap', 84, 1790);
    }
  } else {
    // milestone / route-stack / stack-only
    if (coords.length >= 2 && templateId !== 'stack-only') {
      drawRoute(190, 260, 700, 620, 15);
    }
    const items = [
      ['Jarak', dist],
      ['Pace', pace],
      ['Waktu', dur],
      ...(templateId === 'route-stack' || templateId === 'stack-only'
        ? [
            ['Elevasi', elev],
            ['Kalori', `${session.caloriesEst} kkal`],
            ...(session.avgHeartRateBpm ? [['HR Rata-rata', `${session.avgHeartRateBpm} bpm`]] : []),
          ]
        : []),
    ];
    let y = templateId === 'stack-only' ? 560 : 1020;
    for (const [k, v] of items) {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 36px Inter, system-ui, sans-serif';
      ctx.fillText(k, W / 2, y);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 84px Inter, system-ui, sans-serif';
      ctx.fillText(v, W / 2, y + 88);
      y += 165;
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 44px Inter, system-ui, sans-serif';
    ctx.fillText('MYMAPS', W / 2, Math.min(1810, y + 50));
  }

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export function RecapShareModal({
  session,
  routeTitle,
  checkpoints = [],
  onClose,
}: RecapShareModalProps) {
  const [selected, setSelected] = useState<ShareTemplateId>('milestone');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const toastTimerRef = useRef<number | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const isOpen = Boolean(session);

  // Aksesibilitas dialog: fokus awal, Esc untuk menutup, focus trap, kunci scroll latar
  useEffect(() => {
    if (!isOpen) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) {
        e.preventDefault();
        dialogRef.current.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    const focusTimer = window.setTimeout(() => closeButtonRef.current?.focus(), 40);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setStatusMsg(null), 2400);
  };

  if (!session) return null;

  const coords: [number, number][] = session.track.map(([lng, lat]) => [lng, lat]);
  const dist = formatDistance(session.distanceM);
  const pace = `${formatPace(session.avgPaceSecPerKm)} /km`;
  const dur = formatDuration(session.movingDurationS);
  const elev = formatElevation(session.elevationGainM);
  const startTime = formatStartTime(session.startedAt);
  const dt = new Date(session.startedAt);
  const weekday = dt.toLocaleDateString('id-ID', { weekday: 'long' });
  const dateShort = dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  const placeName = routeTitle || session.title;

  const handleCopyText = async () => {
    const text = [
      `${session.title} — MyMaps`,
      `Jarak: ${dist}`,
      `Pace: ${pace}`,
      `Waktu: ${dur}`,
      `Elevasi: ${elev}`,
      `Kalori: ${session.caloriesEst} kkal`,
      session.avgHeartRateBpm ? `HR: ${session.avgHeartRateBpm} bpm` : null,
      `Mulai: ${startTime}`,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      flash('Ringkasan disalin ke clipboard');
    } catch {
      flash('Gagal menyalin teks');
    }
  };

  const handleDownloadPng = async () => {
    setSaving(true);
    try {
      const blob = await renderTemplateToPngBlob(selected, session, placeName);
      if (!blob) throw new Error('no blob');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mymaps-${selected}-${session.startedAt.slice(0, 10)}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      flash('Gambar PNG tersimpan!');
    } catch {
      flash('Gagal membuat gambar PNG');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyImage = async () => {
    try {
      const blob = await renderTemplateToPngBlob(selected, session, placeName);
      if (!blob || typeof ClipboardItem === 'undefined') {
        await handleCopyText();
        return;
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      flash('Gambar disalin ke papan klip!');
    } catch {
      await handleCopyText();
    }
  };

  const handleNativeShare = async () => {
    setSaving(true);
    try {
      const blob = await renderTemplateToPngBlob(selected, session, placeName);
      if (!blob) throw new Error('no blob');
      const fileName = `mymaps-${selected}-${session.startedAt.slice(0, 10)}.png`;
      const file = new File([blob], fileName, { type: 'image/png' });
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: `${session.title} — MyMaps`,
          text: `${dist} • ${pace} • ${dur}`,
        });
        flash('Berhasil dibagikan!');
      } else {
        await handleDownloadPng();
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      flash('Gagal membagikan — coba Simpan PNG');
    } finally {
      setSaving(false);
    }
  };

  const handleExportGpx = () => {
    if (coords.length < 2) {
      flash('Sesi manual tanpa jalur GPS');
      return;
    }
    downloadTextFile(
      `${session.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.gpx`,
      exportSessionToGpx(session),
      'application/gpx+xml'
    );
    flash('File GPX diunduh');
  };

  const renderCardContent = (id: ShareTemplateId) => {
    switch (id) {
      case 'milestone':
        return (
          <div className="flex flex-col items-center justify-center text-center gap-1.5 px-3">
            <div className="w-10 h-10 rounded-full border-2 border-slate-400 bg-slate-800/80 flex items-center justify-center text-xs font-extrabold text-white">
              {session.checkpointLogs.length > 0 ? session.checkpointLogs.length : '1'}
            </div>
            <div className="text-[11px] font-bold text-slate-200">
              {session.checkpointLogs.length > 0 ? `${session.checkpointLogs.length} CP` : dist}
            </div>
            <div className="text-lg font-black tabular-nums leading-none">{dur}</div>
            <div className="text-[10px] font-semibold text-slate-300 tabular-nums">{pace}</div>
            <span className="mt-1 text-[10px] font-black tracking-widest uppercase">MyMaps</span>
          </div>
        );

      case 'start-time':
        return (
          <div className="flex flex-col items-center justify-center gap-1.5 px-3">
            <span className="text-[9px] font-bold tracking-widest text-slate-300">WAKTU MULAI</span>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-white/80">
              {session.activityType === 'run' ? (
                <RunnerIcon className="w-3.5 h-3.5 text-[#0a84ff]" />
              ) : (
                <WalkerIcon className="w-3.5 h-3.5 text-[#0a84ff]" />
              )}
              <span className="text-base font-black italic tabular-nums">{startTime}</span>
            </div>
            <span className="text-[9px] font-black tracking-widest uppercase">MyMaps</span>
          </div>
        );

      case 'location-pill':
        return (
          <div className="flex flex-col items-center justify-center px-3 w-full">
            <div className="inline-flex items-center gap-1.5 text-sm font-bold text-white max-w-full">
              {session.activityType === 'run' ? (
                <RunnerIcon className="w-3.5 h-3.5 text-[#0a84ff] shrink-0" />
              ) : (
                <WalkerIcon className="w-3.5 h-3.5 text-[#0a84ff] shrink-0" />
              )}
              <span className="truncate">{placeName}</span>
            </div>
            <div className="w-3/4 h-px bg-white/40 my-1.5" />
            <div className="flex items-center justify-between w-3/4 text-[8px] font-bold tracking-wider uppercase text-slate-200">
              <span>MyMaps</span>
              <span>{session.activityType === 'run' ? 'Lari' : 'Jalan'}</span>
            </div>
          </div>
        );

      case 'ticket':
        return (
          <div className="flex flex-col items-center justify-center px-4">
            <div className="w-24 border border-white/80 px-2 py-4 flex flex-col items-center gap-2 rounded-t-sm">
              <span className="text-[9px] font-black tracking-widest uppercase">MyMaps</span>
              {session.activityType === 'run' ? (
                <RunnerIcon className="w-6 h-6 text-[#0a84ff]" />
              ) : (
                <WalkerIcon className="w-6 h-6 text-[#0a84ff]" />
              )}
              <div className="text-center leading-tight">
                <div className="text-xs font-extrabold">{weekday}</div>
                <div className="text-[9px] text-slate-300">{dateShort}</div>
              </div>
            </div>
          </div>
        );

      case 'route-side':
        return (
          <div className="w-full h-full p-3 flex flex-col justify-between">
            <span className="text-[9px] font-black tracking-widest uppercase">MyMaps</span>
            <div className="flex-1 flex items-center gap-1">
              <RouteOutlineSvg coords={coords} className="flex-1 h-28" strokeWidth={4} />
              <div className="text-[8px] tabular-nums text-right leading-tight space-y-2 border-l border-white/25 pl-1.5">
                <div>
                  <div className="text-slate-400">Waktu</div>
                  <div className="font-bold">{dur}</div>
                </div>
                <div>
                  <div className="text-slate-400">Pace</div>
                  <div className="font-bold">{formatPace(session.avgPaceSecPerKm)}</div>
                </div>
                <div>
                  <div className="text-slate-400">Jarak</div>
                  <div className="font-bold">{dist}</div>
                </div>
              </div>
            </div>
          </div>
        );

      case 'route-receipt':
        return (
          <div className="w-full h-full p-3 flex flex-col justify-between">
            <div className="flex-1 flex items-center justify-center">
              <RouteOutlineSvg coords={coords} className="w-full h-36" strokeWidth={3.8} />
            </div>
            <div className="space-y-0.5 text-[8px] tabular-nums">
              <div className="font-black text-[10px] tracking-wider uppercase mb-1">MyMaps</div>
              <TinyReceipt label="Jarak" value={dist} />
              <TinyReceipt label="Pace" value={pace} />
              <TinyReceipt label="Waktu" value={dur} />
              <TinyReceipt label="Elev." value={elev} />
              <TinyReceipt label="Kalori" value={`${session.caloriesEst} kkal`} />
              {session.avgHeartRateBpm && <TinyReceipt label="HR" value={`${session.avgHeartRateBpm} bpm`} />}
            </div>
          </div>
        );

      case 'receipt-only':
        return (
          <div className="w-full h-full p-3 flex flex-col justify-end">
            <div className="space-y-0.5 text-[8px] tabular-nums">
              <div className="font-black text-[10px] tracking-wider uppercase mb-1">MyMaps</div>
              <TinyReceipt label="Jarak" value={dist} />
              <TinyReceipt label="Pace" value={pace} />
              <TinyReceipt label="Waktu" value={dur} />
              <TinyReceipt label="Elev." value={elev} />
              <TinyReceipt label="Kalori" value={`${session.caloriesEst} kkal`} />
              {session.avgHeartRateBpm && <TinyReceipt label="HR" value={`${session.avgHeartRateBpm} bpm`} />}
            </div>
          </div>
        );

      case 'route-stack':
        return (
          <div className="relative w-full h-full flex flex-col items-center justify-center px-2 text-center">
            <RouteOutlineSvg
              coords={coords}
              className="absolute inset-4 w-[calc(100%-2rem)] h-[calc(100%-2rem)] opacity-90"
              strokeWidth={3.6}
            />
            <div className="relative z-10 space-y-1.5 drop-shadow">
              <span className="text-[9px] font-black tracking-widest uppercase">MyMaps</span>
              <StackStat label="Jarak" value={dist} />
              <StackStat label="Pace" value={pace} />
              <StackStat label="Waktu" value={dur} />
              <StackStat label="Elev." value={elev} />
              <StackStat label="Kalori" value={`${session.caloriesEst} kkal`} />
            </div>
          </div>
        );

      case 'stack-only':
        return (
          <div className="flex flex-col items-center justify-center text-center space-y-1.5 px-2">
            <span className="text-[9px] font-black tracking-widest uppercase">MyMaps</span>
            <StackStat label="Jarak" value={dist} />
            <StackStat label="Pace" value={pace} />
            <StackStat label="Waktu" value={dur} />
            <StackStat label="Elev." value={elev} />
            <StackStat label="Kalori" value={`${session.caloriesEst} kkal`} />
          </div>
        );

      case 'sticker-pills':
        return (
          <div className="flex flex-wrap items-center justify-center gap-1 px-2.5 text-[8px] font-bold uppercase tracking-wide">
            <PillText text="MyMaps" />
            <PillText text={dateShort} />
            <PillText text={`Jarak ${dist}`} />
            <PillText text={`Pace ${pace}`} />
            <PillText text={`Waktu ${dur}`} />
            <PillText text={`Elev ${elev}`} />
            <PillText text={`${session.caloriesEst} kkal`} />
            {session.avgHeartRateBpm && <PillText text={`HR ${session.avgHeartRateBpm} bpm`} />}
          </div>
        );

      case 'km-splits': {
        const splits = session.splits.length > 0
          ? session.splits.slice(0, 6)
          : [{ km: 1, distanceM: session.distanceM, durationS: session.movingDurationS, paceSecPerKm: session.avgPaceSecPerKm || 360 }];
        const maxP = Math.max(...splits.map((s) => s.paceSecPerKm), 1);
        return (
          <div className="w-full px-3 space-y-1.5">
            <div className="text-[11px] font-extrabold text-white">Pemisahan KM</div>
            {splits.map((sp) => (
              <div key={sp.km} className="flex items-center gap-1.5 text-[8px] tabular-nums">
                <span className="w-3 text-slate-300">{sp.km}</span>
                <div className="flex-1 h-2 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#0a84ff]"
                    style={{ width: `${Math.max(20, Math.round((sp.paceSecPerKm / maxP) * 100))}%` }}
                  />
                </div>
                <span className="w-7 text-right font-bold">{formatPace(sp.paceSecPerKm)}</span>
              </div>
            ))}
            <div className="text-center text-[9px] font-black tracking-widest uppercase pt-1">
              MyMaps
            </div>
          </div>
        );
      }

      case 'map-full':
        return (
          <div className="relative w-full h-full">
            <MiniRouteMap
              coordinates={coords}
              checkpoints={checkpoints}
              forceTheme="light"
              showAttribution={false}
              className="w-full h-full"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent p-3 pt-8 text-white space-y-1">
              <div className="flex items-center justify-between text-[10px] font-extrabold">
                <span className="truncate">{session.title}</span>
                <span className="text-[8px] uppercase tracking-wider shrink-0 ml-1">MyMaps</span>
              </div>
              <div className="grid grid-cols-3 gap-1 text-[8px] tabular-nums">
                <div>
                  <div className="text-white/70">Jarak</div>
                  <div className="font-extrabold">{dist}</div>
                </div>
                <div>
                  <div className="text-white/70">Pace</div>
                  <div className="font-extrabold">{formatPace(session.avgPaceSecPerKm)}</div>
                </div>
                <div>
                  <div className="text-white/70">Waktu</div>
                  <div className="font-extrabold">{dur}</div>
                </div>
              </div>
            </div>
          </div>
        );

      case 'map-poster':
        return (
          <div className="w-full h-full bg-[#11151c] p-3 flex flex-col justify-between items-center text-center">
            <div className="w-full h-36 rounded-xl overflow-hidden border border-white/10">
              <MiniRouteMap
                coordinates={coords}
                checkpoints={checkpoints}
                forceTheme="light"
                showAttribution={false}
                className="w-full h-full"
              />
            </div>
            <div className="space-y-1 w-full">
              <div className="text-xs font-extrabold truncate">{session.title}</div>
              <div className="text-[9px] text-slate-300 tabular-nums">
                {dist} • {formatPace(session.avgPaceSecPerKm)} /km • {dur}
              </div>
              <div className="text-[8px] text-slate-400">Dicatat dengan</div>
              <div className="text-[10px] font-black tracking-widest uppercase">MyMaps</div>
            </div>
          </div>
        );

      case 'bottom-strip':
      default:
        return (
          <div className="w-full px-3 space-y-2">
            <div className="flex items-center gap-1 text-[9px] font-black tracking-widest uppercase">
              <span className="w-2 h-2 rounded-full bg-[#0a84ff]" />
              MyMaps
            </div>
            <div className="grid grid-cols-3 gap-1 text-[8px] tabular-nums">
              <div>
                <div className="text-slate-300">Jarak</div>
                <div className="font-extrabold text-[10px]">{dist}</div>
              </div>
              <div>
                <div className="text-slate-300">Pace</div>
                <div className="font-extrabold text-[10px]">{formatPace(session.avgPaceSecPerKm)}</div>
              </div>
              <div>
                <div className="text-slate-300">Waktu</div>
                <div className="font-extrabold text-[10px]">{dur}</div>
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <motion.div
      ref={dialogRef}
      tabIndex={-1}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.18 }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="recap-share-title"
      className="fixed inset-0 z-[60] bg-[#121212] text-white flex flex-col focus:outline-none"
    >
      {/* Header ringkas */}
      <div className="pt-safe px-4 h-14 flex items-center justify-between shrink-0">
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          aria-label="Tutup rekap & bagikan"
          className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center hover:bg-white/10 cursor-pointer"
        >
          <X className="w-6 h-6" aria-hidden="true" />
        </button>
        <h2 id="recap-share-title" className="text-sm font-bold text-slate-100">
          Rekap &amp; Bagikan
        </h2>
        <span className="w-10" aria-hidden="true" />
      </div>

      {/* Toast status */}
      {statusMsg && (
        <div
          role="status"
          aria-live="polite"
          className="absolute top-16 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-full bg-white text-slate-900 text-xs font-bold shadow-lg pointer-events-none"
        >
          {statusMsg}
        </div>
      )}

      {/* Grid 2 kolom gaya rekap 9:15 */}
      <div
        data-lenis-prevent
        className="flex-1 overflow-y-auto px-3 pb-6 overscroll-contain"
      >
        <p className="max-w-lg mx-auto text-center text-[11px] text-slate-400 pb-3">
          Pilih satu gaya, lalu simpan atau bagikan.
        </p>
        <div
          role="group"
          aria-label="Pilih gaya rekap"
          className="max-w-lg mx-auto grid grid-cols-2 gap-3"
        >
          {TEMPLATES.map((tpl) => {
            const active = selected === tpl.id;
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setSelected(tpl.id)}
                aria-pressed={active}
                aria-label={`Gaya ${tpl.label}`}
                className={`relative aspect-[9/15] rounded-2xl overflow-hidden flex items-center justify-center text-white transition cursor-pointer ${
                  tpl.opaque ? 'bg-[#11151c]' : 'bg-[#1a1f29]'
                } ${
                  active ? 'ring-[3px] ring-white' : 'ring-1 ring-white/15 hover:ring-white/40'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2.5 right-2.5 z-10 w-6 h-6 rounded-full bg-white text-slate-900 flex items-center justify-center shadow"
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                )}
                <div
                  aria-hidden="true"
                  className="w-full h-full flex items-center justify-center pointer-events-none"
                >
                  {renderCardContent(tpl.id)}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bar aksi bawah */}
      <div className="pb-safe bg-[#121212]/95 border-t border-white/10 px-4 py-3.5 shrink-0">
        <div
          role="group"
          aria-label="Aksi rekap"
          className="max-w-lg mx-auto grid grid-cols-5 gap-1.5 text-center"
        >
          <CircleAction
            icon={<Link2 className="w-5 h-5" aria-hidden="true" />}
            label="Salin Teks"
            onClick={handleCopyText}
            disabled={saving}
          />
          <CircleAction
            icon={<Download className="w-5 h-5" aria-hidden="true" />}
            label={saving ? 'Menyimpan...' : 'Simpan PNG'}
            onClick={handleDownloadPng}
            busy={saving}
            disabled={saving}
          />
          <CircleAction
            icon={<Share2 className="w-5 h-5" aria-hidden="true" />}
            label="Bagikan"
            onClick={handleNativeShare}
            busy={saving}
            disabled={saving}
            primary
          />
          <CircleAction
            icon={<Copy className="w-5 h-5" aria-hidden="true" />}
            label="Salin Gambar"
            onClick={handleCopyImage}
            disabled={saving}
          />
          <CircleAction
            icon={<Download className="w-5 h-5" aria-hidden="true" />}
            label="Unduh GPX"
            onClick={handleExportGpx}
            disabled={saving}
          />
        </div>
      </div>
    </motion.div>
  );
}

function CircleAction({
  icon,
  label,
  onClick,
  primary = false,
  disabled = false,
  busy = false,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  primary?: boolean;
  disabled?: boolean;
  busy?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={busy || undefined}
      className="flex flex-col items-center gap-1.5 cursor-pointer group disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <span
        className={`w-12 h-12 rounded-full flex items-center justify-center transition group-active:scale-95 motion-reduce:transition-none motion-reduce:group-active:scale-100 ${
          primary
            ? 'bg-[#0a84ff] text-white'
            : 'bg-white/12 text-white group-hover:bg-white/20'
        }`}
      >
        {icon}
      </span>
      <span className="text-[10px] font-medium text-slate-200 leading-tight">{label}</span>
    </button>
  );
}

function TinyReceipt({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-1">
      <span className="text-slate-300 shrink-0">{label}</span>
      <span className="flex-1 border-b border-dotted border-white/40" />
      <span className="font-bold text-white shrink-0">{value}</span>
    </div>
  );
}

function StackStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[8px] text-slate-300 font-semibold">{label}</div>
      <div className="text-sm font-black tabular-nums leading-tight">{value}</div>
    </div>
  );
}

function PillText({ text }: { text: string }) {
  return (
    <span className="px-2 py-0.5 rounded-full border border-white/75 text-white whitespace-nowrap">
      {text}
    </span>
  );
}
