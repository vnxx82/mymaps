import type { RecapTemplateId } from '../types/domain';

export type RecapMetricKey =
  | 'distance'
  | 'duration'
  | 'pace'
  | 'elevation'
  | 'startTime'
  | 'heartRate';

export interface RecapTemplateDefinition {
  id: RecapTemplateId;
  label: string;
  description: string;
  hasMap: boolean;
  metrics: RecapMetricKey[];
}

export const ALL_RECAP_METRICS: RecapMetricKey[] = [
  'distance',
  'duration',
  'pace',
  'elevation',
  'startTime',
  'heartRate',
];

/**
 * Template rekap aktivitas: dari satu informasi saja hingga gabungan peta + semua metrik.
 * Semua informasi wajib tercakup: Peta, Jarak, Waktu Tempuh, Elevasi, Pace, Waktu Mulai, Heart Rate.
 */
export const RECAP_TEMPLATES: RecapTemplateDefinition[] = [
  {
    id: 'complete',
    label: 'Lengkap',
    description: 'Peta + jarak, waktu, pace, elevasi, waktu mulai, heart rate',
    hasMap: true,
    metrics: [...ALL_RECAP_METRICS],
  },
  {
    id: 'map',
    label: 'Peta Saja',
    description: 'Hanya peta rute & replay perjalanan',
    hasMap: true,
    metrics: [],
  },
  {
    id: 'distance',
    label: 'Jarak Saja',
    description: 'Hanya total jarak tempuh',
    hasMap: false,
    metrics: ['distance'],
  },
  {
    id: 'duration',
    label: 'Waktu Tempuh Saja',
    description: 'Hanya durasi bergerak',
    hasMap: false,
    metrics: ['duration'],
  },
  {
    id: 'map-distance',
    label: 'Peta + Jarak',
    description: 'Peta rute dan total jarak',
    hasMap: true,
    metrics: ['distance'],
  },
  {
    id: 'map-duration',
    label: 'Peta + Waktu Tempuh',
    description: 'Peta rute dan durasi bergerak',
    hasMap: true,
    metrics: ['duration'],
  },
  {
    id: 'distance-duration',
    label: 'Jarak + Waktu Tempuh',
    description: 'Dua informasi utama tanpa peta',
    hasMap: false,
    metrics: ['distance', 'duration'],
  },
  {
    id: 'distance-duration-pace',
    label: 'Jarak + Waktu + Pace',
    description: 'Tiga informasi utama tanpa peta',
    hasMap: false,
    metrics: ['distance', 'duration', 'pace'],
  },
  {
    id: 'map-distance-duration',
    label: 'Peta + Jarak + Waktu',
    description: 'Peta dengan dua informasi utama',
    hasMap: true,
    metrics: ['distance', 'duration'],
  },
];

export const RECAP_TEMPLATE_STORAGE_KEY = 'mymaps_recap_template';

export function getRecapTemplate(id: RecapTemplateId | string | null | undefined): RecapTemplateDefinition {
  return RECAP_TEMPLATES.find((t) => t.id === id) ?? RECAP_TEMPLATES[0];
}

export function loadRecapTemplatePreference(): RecapTemplateId {
  if (typeof localStorage === 'undefined') return 'complete';
  try {
    const saved = localStorage.getItem(RECAP_TEMPLATE_STORAGE_KEY);
    return getRecapTemplate(saved).id;
  } catch {
    return 'complete';
  }
}

export function saveRecapTemplatePreference(id: RecapTemplateId): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(RECAP_TEMPLATE_STORAGE_KEY, id);
  } catch {
    // Abaikan penyimpanan browser yang diblokir
  }
}
