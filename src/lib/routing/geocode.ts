export interface GeocodeResult {
  placeId: string;
  displayName: string;
  shortName: string;
  lat: number;
  lng: number;
}

/**
 * Pencarian alamat / lokasi gratis via OpenStreetMap Nominatim.
 * Prioritaskan hasil Indonesia, dengan fallback global jika tidak ditemukan.
 */
export async function searchPlaces(query: string, signal?: AbortSignal): Promise<GeocodeResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 3) return [];

  const runQuery = async (withIdBias: boolean): Promise<GeocodeResult[]> => {
    const params = new URLSearchParams({
      format: 'json',
      q: trimmed,
      limit: '5',
      addressdetails: '0',
    });
    if (withIdBias) {
      params.set('countrycodes', 'id');
    }
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: {
        'Accept-Language': 'id,en',
      },
      signal,
    });
    if (!res.ok) throw new Error(`Geocode HTTP ${res.status}`);
    const data = (await res.json()) as Array<{
      place_id: number | string;
      display_name: string;
      lat: string;
      lon: string;
    }>;
    return data.map((item) => {
      const parts = item.display_name.split(',').map((s) => s.trim());
      return {
        placeId: String(item.place_id),
        displayName: item.display_name,
        shortName: parts.slice(0, 2).join(', '),
        lat: Number(item.lat),
        lng: Number(item.lon),
      };
    });
  };

  const idResults = await runQuery(true);
  if (idResults.length > 0) return idResults;
  return runQuery(false);
}
