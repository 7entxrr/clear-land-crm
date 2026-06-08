import { NextRequest, NextResponse } from 'next/server';

const GOOGLE_PLACES_API_KEY =
  process.env.GOOGLE_PLACES_API_KEY ||
  process.env.NEXT_PUBLIC_GOOGLE_PLACES_API_KEY ||
  'AIzaSyCY7rArtF49q1sSkDDJaSmC0pLl04EKV7I';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const placeId = searchParams.get('placeId');

  if (!placeId) {
    return NextResponse.json({ error: 'placeId is required' }, { status: 400 });
  }

  if (!GOOGLE_PLACES_API_KEY) {
    return NextResponse.json({ error: 'Places API key not configured' }, { status: 500 });
  }

  try {
    const response = await fetch(
      `https://maps.googleapis.com/maps/api/place/details/json?place_id=${placeId}&fields=geometry&key=${GOOGLE_PLACES_API_KEY}`
    );

    const data = await response.json();

    if (data.status !== 'OK' || !data.result?.geometry?.location) {
      return NextResponse.json({ error: 'Failed to get place details' }, { status: 400 });
    }

    return NextResponse.json({
      lat: data.result.geometry.location.lat,
      lng: data.result.geometry.location.lng,
    });
  } catch (error) {
    console.error('Error getting place details:', error);
    return NextResponse.json({ error: 'Failed to get place details' }, { status: 500 });
  }
}
