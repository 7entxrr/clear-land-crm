import { NextRequest, NextResponse } from 'next/server';

async function fetchAccount(token: string) {
  const res = await fetch(
    `https://graph.instagram.com/v21.0/me?fields=id,username,profile_picture_url&access_token=${token}`
  );
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return {
    id: data.id,
    username: data.username,
    profilePicture: data.profile_picture_url || null,
    accessToken: token,
    userId: data.id,
    connectedAt: new Date().toISOString(),
  };
}

export async function GET(request: NextRequest) {
  const queryToken = request.nextUrl.searchParams.get('token');
  const token = queryToken || process.env.INSTAGRAM_ACCESS_TOKEN;

  if (!token || token === '<paste token here>') {
    return NextResponse.json({ error: 'No token provided' }, { status: 404 });
  }

  try {
    const account = await fetchAccount(token);
    return NextResponse.json(account);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to fetch account';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
