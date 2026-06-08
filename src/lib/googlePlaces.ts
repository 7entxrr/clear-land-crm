export type PlaceResult = {
  placeId: string;
  description: string;
  mainText?: string;
  secondaryText?: string;
};

export type PlaceCoordinates = {
  lat: number;
  lng: number;
};

type PredictionResponse = {
  predictions?: Array<{
    place_id: string;
    description: string;
    structured_formatting?: { main_text?: string; secondary_text?: string };
  }>;
};

/**
 * Look up place suggestions for a query string.
 * Calls our server proxy at /api/places/search so the Google API key never
 * leaves the server and CORS is avoided.
 */
export async function searchPlaces(query: string): Promise<PlaceResult[]> {
  const q = query?.trim();
  if (!q || q.length < 2) return [];

  try {
    const res = await fetch(`/api/places/search?query=${encodeURIComponent(q)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      console.warn('searchPlaces: proxy responded with', res.status);
      return [];
    }
    const data = (await res.json()) as PredictionResponse;
    return (data.predictions ?? []).map((p) => ({
      placeId: p.place_id,
      description: p.description,
      mainText: p.structured_formatting?.main_text,
      secondaryText: p.structured_formatting?.secondary_text,
    }));
  } catch (err) {
    console.error('searchPlaces failed', err);
    return [];
  }
}

/**
 * Resolve a placeId to lat/lng via our server proxy.
 */
export async function getPlaceDetails(placeId: string): Promise<PlaceCoordinates | null> {
  if (!placeId) return null;
  try {
    const res = await fetch(`/api/places/details?placeId=${encodeURIComponent(placeId)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { lat?: number; lng?: number };
    if (typeof data.lat !== 'number' || typeof data.lng !== 'number') return null;
    return { lat: data.lat, lng: data.lng };
  } catch (err) {
    console.error('getPlaceDetails failed', err);
    return null;
  }
}
