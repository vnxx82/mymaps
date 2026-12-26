import type { AlleyMode, CheckpointCategory, RoutingMode, WorkoutType } from '../types/domain';

export const ROUTING_MODE_LABELS: Record<RoutingMode, string> = {
  valhalla: 'Otomatis (Gang)',
  osrm: 'Rute Cadangan',
  manual: 'Garis Manual',
  hybrid: 'Campuran Otomatis + Manual',
};

export const ALLEY_MODE_INFO: Record<AlleyMode, { label: string; help: string }> = {
  prefer_alleys: {
    label: 'Gang & Setapak',
    help: 'Mengarahkan rute lewat gang kecil, trotoar, dan jalan lingkungan.',
  },
  balanced: {
    label: 'Seimbang',
    help: 'Mengambil jalur terpendek antara jalan utama dan gang yang layak.',
  },
  avoid_alleys: {
    label: 'Jalan Utama',
    help: 'Mengutamakan jalan lebih lebar dan menghindari gang terlalu sempit.',
  },
};

export const CHECKPOINT_CATEGORY_LABELS: Record<CheckpointCategory, string> = {
  start: 'Start',
  checkpoint: 'Pos Cek',
  water: 'Pos Air / Istirahat',
  interval: 'Tanda Interval',
  finish: 'Finish',
};

export const WORKOUT_TYPE_HINTS: Record<WorkoutType, string> = {
  easy: 'Tempo santai — masih bisa berbicara sambil lari.',
  walk: 'Jalan kaki mantap dengan postur tegak dan langkah stabil.',
  interval: 'Selang-seling cepat dan santai antar checkpoint.',
  tempo: 'Tempo sedang-cepat yang dijaga stabil sepanjang sesi.',
  long_run: 'Lari santai jarak lebih jauh untuk melatih daya tahan.',
  recovery: 'Tempo sangat ringan untuk membantu otot pulih.',
  rest: 'Hari istirahat atau peregangan ringan.',
};

export const RPE_SCALE_LABELS: Record<number, string> = {
  1: 'Sangat santai',
  2: 'Ringan & nyaman',
  3: 'Sedang, mulai berkeringat',
  4: 'Berat, napas pendek',
  5: 'Maksimal, hampir habis tenaga',
};

export function describeGpsAccuracy(accuracyM: number | null, isSim: boolean): {
  label: string;
  tone: 'good' | 'fair' | 'poor' | 'idle';
} {
  if (isSim) return { label: 'Mode Simulasi (tanpa GPS)', tone: 'good' };
  if (accuracyM == null) return { label: 'Mencari sinyal GPS...', tone: 'idle' };
  if (accuracyM <= 12) return { label: `Sinyal bagus (±${Math.round(accuracyM)} m)`, tone: 'good' };
  if (accuracyM <= 25) return { label: `Sinyal cukup (±${Math.round(accuracyM)} m)`, tone: 'fair' };
  return { label: `Sinyal lemah (±${Math.round(accuracyM)} m)`, tone: 'poor' };
}

export function formatPaceTickFromMin(paceMinDecimal: number): string {
  if (!Number.isFinite(paceMinDecimal) || paceMinDecimal <= 0) return '0:00';
  const totalSec = Math.round(paceMinDecimal * 60);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
