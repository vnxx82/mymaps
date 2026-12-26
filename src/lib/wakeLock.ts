type WakeLockSentinelLike = {
  release: () => Promise<void>;
};

let activeSentinel: WakeLockSentinelLike | null = null;

export async function requestWakeLock(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return false;
  try {
    const nav = navigator as Navigator & {
      wakeLock: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    activeSentinel = await nav.wakeLock.request('screen');
    return true;
  } catch {
    return false;
  }
}

export async function releaseWakeLock(): Promise<void> {
  if (!activeSentinel) return;
  try {
    await activeSentinel.release();
  } catch {
    // Abaikan
  } finally {
    activeSentinel = null;
  }
}
