import { describe, expect, it } from 'vitest';
import { parseHeartRateMeasurement } from '../src/lib/heartRate';

describe('parser Bluetooth Heart Rate Measurement (0x2A37)', () => {
  it('membaca format uint8 (flag bit 0 = 0)', () => {
    const view = new DataView(new Uint8Array([0x00, 142]).buffer);
    expect(parseHeartRateMeasurement(view)).toBe(142);
  });

  it('membaca format uint16 little-endian (flag bit 0 = 1)', () => {
    const view = new DataView(new Uint8Array([0x01, 0x2c, 0x01]).buffer); // 300 -> di luar rentang fisiologis
    expect(parseHeartRateMeasurement(view)).toBeNull();

    const valid = new DataView(new Uint8Array([0x01, 0x96, 0x00]).buffer); // 150 bpm
    expect(parseHeartRateMeasurement(valid)).toBe(150);
  });

  it('menolak buffer terlalu pendek dan nilai tidak wajar', () => {
    expect(parseHeartRateMeasurement(new DataView(new Uint8Array([]).buffer))).toBeNull();
    expect(parseHeartRateMeasurement(new DataView(new Uint8Array([0x00]).buffer))).toBeNull();
    expect(parseHeartRateMeasurement(new DataView(new Uint8Array([0x01, 0x96]).buffer))).toBeNull();
    expect(parseHeartRateMeasurement(new DataView(new Uint8Array([0x00, 10]).buffer))).toBeNull();
    expect(parseHeartRateMeasurement(new DataView(new Uint8Array([0x00, 251]).buffer))).toBeNull();
  });

  it('mengabaikan flag tambahan (mis. sensor kontak & energi) dan tetap membaca bpm', () => {
    const view = new DataView(new Uint8Array([0x16, 77]).buffer);
    expect(parseHeartRateMeasurement(view)).toBe(77);
  });
});
