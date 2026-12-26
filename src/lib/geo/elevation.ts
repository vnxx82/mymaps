/**
 * Akumulasi kenaikan elevasi dari altitude GPS yang berisik.
 * Referensi ketinggian hanya diperbarui setelah perubahan melewati ambang noise.
 */
export function updateElevationGain(
  referenceAltitudeM: number | null,
  gainM: number,
  newAltitudeM: number | null | undefined,
  thresholdM = 1.0
): { referenceAltitudeM: number | null; gainM: number } {
  if (newAltitudeM == null || !Number.isFinite(newAltitudeM)) {
    return { referenceAltitudeM, gainM };
  }
  if (referenceAltitudeM == null || !Number.isFinite(referenceAltitudeM)) {
    return { referenceAltitudeM: newAltitudeM, gainM };
  }

  const diff = newAltitudeM - referenceAltitudeM;
  if (diff >= thresholdM) {
    return { referenceAltitudeM: newAltitudeM, gainM: gainM + diff };
  }
  if (diff <= -thresholdM) {
    // Turun tidak menambah gain, tetapi referensi ikut turun agar kenaikan berikutnya terhitung.
    return { referenceAltitudeM: newAltitudeM, gainM };
  }
  return { referenceAltitudeM, gainM };
}

export function calculateElevationGain(
  altitudes: (number | null | undefined)[],
  thresholdM = 1.0
): number {
  let ref: number | null = null;
  let gain = 0;
  for (const alt of altitudes) {
    const next = updateElevationGain(ref, gain, alt, thresholdM);
    ref = next.referenceAltitudeM;
    gain = next.gainM;
  }
  return Math.round(gain);
}
