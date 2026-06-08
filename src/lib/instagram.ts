export type InstagramAccount = {
  id: string;
  username: string;
  userId: string;
  accessToken: string;
  profilePicture?: string;
  connectedAt?: string;
};

export type UploadResult = {
  success: boolean;
  postId?: string;
  error?: string;
};

const STORAGE_KEY = 'instagram_connected_accounts';
const GRAPH_BASE = 'https://graph.instagram.com';

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function isInstagramConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_INSTAGRAM_APP_ID &&
      process.env.NEXT_PUBLIC_INSTAGRAM_REDIRECT_URI,
  );
}

export function getConnectedAccounts(): InstagramAccount[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as InstagramAccount[]) : [];
  } catch {
    return [];
  }
}

export function saveConnectedAccount(account: InstagramAccount): void {
  if (!isBrowser()) return;
  const existing = getConnectedAccounts().filter((a) => a.id !== account.id);
  const next = [...existing, { ...account, connectedAt: account.connectedAt ?? new Date().toISOString() }];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export function removeConnectedAccount(accountId: string): void {
  if (!isBrowser()) return;
  const next = getConnectedAccounts().filter((a) => a.id !== accountId);
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export async function exchangeCodeForToken(code: string): Promise<InstagramAccount> {
  const appId = process.env.NEXT_PUBLIC_INSTAGRAM_APP_ID;
  const appSecret = process.env.INSTAGRAM_APP_SECRET;
  const redirectUri = process.env.NEXT_PUBLIC_INSTAGRAM_REDIRECT_URI;
  if (!appId || !appSecret || !redirectUri) {
    throw new Error('instagram_not_configured');
  }

  const tokenRes = await fetch('https://api.instagram.com/oauth/access_token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: appId,
      client_secret: appSecret,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri,
      code,
    }),
  });
  if (!tokenRes.ok) throw new Error('token_exchange_failed');
  const tokenJson: { access_token?: string; user_id?: number | string } = await tokenRes.json();
  if (!tokenJson.access_token || !tokenJson.user_id) throw new Error('token_exchange_failed');

  const longLivedRes = await fetch(
    `${GRAPH_BASE}/access_token?grant_type=ig_exchange_token&client_secret=${appSecret}&access_token=${tokenJson.access_token}`,
  );
  const longLived: { access_token?: string } = longLivedRes.ok ? await longLivedRes.json() : {};
  const accessToken = longLived.access_token ?? tokenJson.access_token;

  const profileRes = await fetch(
    `${GRAPH_BASE}/me?fields=id,username&access_token=${accessToken}`,
  );
  const profile: { id?: string; username?: string } = profileRes.ok ? await profileRes.json() : {};

  const userId = String(tokenJson.user_id);
  return {
    id: profile.id ?? userId,
    userId,
    username: profile.username ?? `ig_${userId}`,
    accessToken,
    connectedAt: new Date().toISOString(),
  };
}

export async function uploadToInstagram(
  imageUrl: string,
  caption: string,
  accessToken: string,
  userId: string,
): Promise<UploadResult> {
  if (!imageUrl) return { success: false, error: 'missing_image_url' };
  if (!accessToken || !userId) return { success: false, error: 'missing_credentials' };

  try {
    const createRes = await fetch(`${GRAPH_BASE}/${userId}/media`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        image_url: imageUrl,
        caption,
        access_token: accessToken,
      }),
    });
    const createJson: { id?: string; error?: { message?: string } } = await createRes.json();
    if (!createRes.ok || !createJson.id) {
      return { success: false, error: createJson.error?.message ?? 'media_create_failed' };
    }

    const publishRes = await fetch(`${GRAPH_BASE}/${userId}/media_publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        creation_id: createJson.id,
        access_token: accessToken,
      }),
    });
    const publishJson: { id?: string; error?: { message?: string } } = await publishRes.json();
    if (!publishRes.ok || !publishJson.id) {
      return { success: false, error: publishJson.error?.message ?? 'media_publish_failed' };
    }
    return { success: true, postId: publishJson.id };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : 'unknown_error' };
  }
}
