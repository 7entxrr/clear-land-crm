import { NextRequest, NextResponse } from 'next/server';

// Meta webhook verification (GET)
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);

  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  if (mode === 'subscribe' && token === process.env.INSTAGRAM_WEBHOOK_VERIFY_TOKEN) {
    return new NextResponse(challenge, { status: 200 });
  }

  return new NextResponse('Forbidden', { status: 403 });
}

// Meta webhook events (POST)
export async function POST(request: NextRequest) {
  const body = await request.json();
  console.log('Instagram webhook event:', JSON.stringify(body, null, 2));
  return NextResponse.json({ status: 'ok' });
}
