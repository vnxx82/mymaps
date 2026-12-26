import { afterEach, describe, expect, it } from 'vitest';
import {
  ALL_RECAP_METRICS,
  RECAP_TEMPLATES,
  RECAP_TEMPLATE_STORAGE_KEY,
  getRecapTemplate,
  loadRecapTemplatePreference,
  saveRecapTemplatePreference,
} from '../src/lib/recap';
import type { RecapTemplateId } from '../src/types/domain';

afterEach(() => {
  localStorage.clear();
});

describe('template rekap aktivitas', () => {
  it('menyediakan template satu informasi, gabungan 2–3 informasi, dan rekap lengkap', () => {
    const ids = RECAP_TEMPLATES.map((t) => t.id);
    expect(ids).toContain('map');
    expect(ids).toContain('distance');
    expect(ids).toContain('duration');
    expect(ids).toContain('complete');

    // Satu informasi
    expect(getRecapTemplate('map')).toMatchObject({ hasMap: true, metrics: [] });
    expect(getRecapTemplate('distance')).toMatchObject({ hasMap: false, metrics: ['distance'] });
    expect(getRecapTemplate('duration')).toMatchObject({ hasMap: false, metrics: ['duration'] });

    // Gabungan 2 informasi
    expect(getRecapTemplate('map-distance')).toMatchObject({ hasMap: true, metrics: ['distance'] });
    expect(getRecapTemplate('map-duration')).toMatchObject({ hasMap: true, metrics: ['duration'] });
    expect(getRecapTemplate('distance-duration')).toMatchObject({
      hasMap: false,
      metrics: ['distance', 'duration'],
    });

    // Gabungan 3 informasi
    expect(getRecapTemplate('distance-duration-pace')).toMatchObject({
      hasMap: false,
      metrics: ['distance', 'duration', 'pace'],
    });
    expect(getRecapTemplate('map-distance-duration')).toMatchObject({
      hasMap: true,
      metrics: ['distance', 'duration'],
    });

    // Rekap lengkap memuat semua informasi
    const complete = getRecapTemplate('complete');
    expect(complete.hasMap).toBe(true);
    expect([...complete.metrics].sort()).toEqual([...ALL_RECAP_METRICS].sort());
  });

  it('memuat seluruh informasi wajib: Jarak, Waktu Tempuh, Pace, Elevasi, Waktu Mulai, HR', () => {
    const allMetrics = new Set(RECAP_TEMPLATES.flatMap((t) => t.metrics));
    for (const key of ['distance', 'duration', 'pace', 'elevation', 'startTime', 'heartRate'] as const) {
      expect(allMetrics.has(key)).toBe(true);
    }
    // Waktu Mulai, Elevasi, Pace, dan HR tersedia di template lengkap
    const complete = getRecapTemplate('complete');
    expect(complete.metrics).toContain('elevation');
    expect(complete.metrics).toContain('startTime');
    expect(complete.metrics).toContain('pace');
    expect(complete.metrics).toContain('heartRate');
  });

  it('id unik dan fallback ke template lengkap untuk id tidak dikenal', () => {
    const ids = RECAP_TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(getRecapTemplate('tidak-ada').id).toBe('complete');
    expect(getRecapTemplate(null).id).toBe('complete');
    expect(getRecapTemplate(undefined).id).toBe('complete');
  });

  it('menyimpan dan memuat preferensi template dari localStorage', () => {
    expect(loadRecapTemplatePreference()).toBe('complete');
    saveRecapTemplatePreference('map-distance');
    expect(localStorage.getItem(RECAP_TEMPLATE_STORAGE_KEY)).toBe('map-distance');
    expect(loadRecapTemplatePreference()).toBe('map-distance');

    // Nilai tersimpan yang tidak valid kembali ke template lengkap
    localStorage.setItem(RECAP_TEMPLATE_STORAGE_KEY, 'id-tidak-dikenal');
    expect(loadRecapTemplatePreference()).toBe('complete');
  });

  it('setiap id template bertipe RecapTemplateId yang valid', () => {
    const validIds: RecapTemplateId[] = [
      'complete',
      'map',
      'distance',
      'duration',
      'map-distance',
      'map-duration',
      'distance-duration',
      'distance-duration-pace',
      'map-distance-duration',
    ];
    expect(RECAP_TEMPLATES.map((t) => t.id)).toEqual(validIds);
  });
});
