import { describe, expect, it } from 'vitest';
import { calculateElevationGain, updateElevationGain } from '../src/lib/geo/elevation';

describe('akumulasi elevasi dari altitude GPS', () => {
  it('mengabaikan naik-turun kecil di bawah ambang noise', () => {
    const result = calculateElevationGain([100, 100.4, 100.2, 100.6, 100.9]);
    expect(result).toBe(0);
  });

  it('menjumlahkan kenaikan setelah melewati ambang dan tidak menghitung turunan', () => {
    // 100 -> 105 (+5), 103 turun (referensi ikut turun), 106 (+3), 110 (+4) = +12
    const result = calculateElevationGain([100, 105, 103, 106, 110]);
    expect(result).toBe(12);
  });

  it('melewati nilai altitude kosong dan memakai ambang kustom', () => {
    const result = calculateElevationGain([null, 50, undefined, 52.5, null, 51, 55], 2);
    // referensi 50 -> 52.5 (+2.5) -> 51 turun -> 55 (+2.5) = 5
    expect(result).toBe(5);
  });

  it('updateElevationGain mengembalikan state yang sama untuk input tidak valid', () => {
    const initial = { referenceAltitudeM: 10, gainM: 4 };
    expect(updateElevationGain(10, 4, null)).toEqual(initial);
    expect(updateElevationGain(10, 4, Number.NaN)).toEqual(initial);
    expect(updateElevationGain(null, 0, 25)).toEqual({ referenceAltitudeM: 25, gainM: 0 });
  });
});
