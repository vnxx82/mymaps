/**
 * Integrasi Heart Rate Monitor (Bluetooth LE — Heart Rate Service 0x180D)
 * memakai Web Bluetooth API. Tidak memerlukan library tambahan.
 */
export const HEART_RATE_SERVICE = 0x180d;
export const HEART_RATE_MEASUREMENT_CHARACTERISTIC = 0x2a37;

interface GattCharacteristic extends EventTarget {
  value?: DataView;
  startNotifications(): Promise<GattCharacteristic>;
}

interface GattService {
  getCharacteristic(characteristic: number): Promise<GattCharacteristic>;
}

interface GattServer {
  connected: boolean;
  connect(): Promise<GattServer>;
  disconnect(): void;
  getPrimaryService(service: number): Promise<GattService>;
}

interface HeartRateDevice extends EventTarget {
  name?: string | null;
  gatt?: GattServer;
}

interface BluetoothApi {
  requestDevice(options: {
    filters: { services: number[] }[];
    optionalServices?: number[];
  }): Promise<HeartRateDevice>;
}

function getBluetoothApi(): BluetoothApi | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { bluetooth?: BluetoothApi };
  return nav.bluetooth ?? null;
}

export function isHeartRateSupported(): boolean {
  return Boolean(getBluetoothApi());
}

/**
 * Format Bluetooth SIG Heart Rate Measurement:
 * - bit 0 flag = 1 => nilai uint16, selain itu uint8.
 * - Nilai valid fisiologis 25–250 bpm.
 */
export function parseHeartRateMeasurement(value: DataView): number | null {
  if (!value || value.byteLength < 2) return null;
  const flags = value.getUint8(0);
  const isUint16 = (flags & 0x01) === 0x01;
  if (isUint16 && value.byteLength < 3) return null;
  const bpm = isUint16 ? value.getUint16(1, true) : value.getUint8(1);
  if (!Number.isFinite(bpm) || bpm < 25 || bpm > 250) return null;
  return bpm;
}

export interface HeartRateConnection {
  deviceName: string;
  disconnect: () => void;
}

export async function connectHeartRateSensor(
  onReading: (bpm: number) => void,
  onDisconnected: () => void
): Promise<HeartRateConnection> {
  const bluetooth = getBluetoothApi();
  if (!bluetooth) {
    throw new Error(
      'Browser ini belum mendukung Web Bluetooth. Gunakan Chrome/Edge terbaru (HTTPS atau localhost).'
    );
  }

  const device = await bluetooth.requestDevice({
    filters: [{ services: [HEART_RATE_SERVICE] }],
    optionalServices: [HEART_RATE_SERVICE],
  });
  if (!device.gatt) {
    throw new Error('Perangkat tidak menyediakan layanan GATT.');
  }

  const server = await device.gatt.connect();
  let characteristic: GattCharacteristic | null = null;
  let manualDisconnect = false;

  const handleReading = () => {
    if (!characteristic?.value) return;
    const bpm = parseHeartRateMeasurement(characteristic.value);
    if (bpm != null) onReading(bpm);
  };
  const handleDisconnected = () => {
    if (manualDisconnect) return;
    onDisconnected();
  };

  try {
    const service = await server.getPrimaryService(HEART_RATE_SERVICE);
    characteristic = await service.getCharacteristic(HEART_RATE_MEASUREMENT_CHARACTERISTIC);
    characteristic.addEventListener('characteristicvaluechanged', handleReading);
    device.addEventListener('gattserverdisconnected', handleDisconnected);
    await characteristic.startNotifications();
    handleReading();
  } catch (err) {
    try {
      server.disconnect();
    } catch {
      // Abaikan
    }
    throw err;
  }

  const activeCharacteristic = characteristic;
  return {
    deviceName: device.name?.trim() || 'Sensor Heart Rate',
    disconnect: () => {
      manualDisconnect = true;
      activeCharacteristic.removeEventListener('characteristicvaluechanged', handleReading);
      device.removeEventListener('gattserverdisconnected', handleDisconnected);
      try {
        if (device.gatt?.connected) device.gatt.disconnect();
      } catch {
        // Abaikan
      }
    },
  };
}
