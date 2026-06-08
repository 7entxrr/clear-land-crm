const STORAGE_KEY = 'channel_partner_session';

export type PartnerSession = {
  partnerName: string;
  createdAt: string;
};

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function getPartnerSession(): PartnerSession | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PartnerSession;
    if (!parsed.partnerName) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setPartnerSession(partnerName: string): void {
  if (!isBrowser()) return;
  const session: PartnerSession = {
    partnerName,
    createdAt: new Date().toISOString(),
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearPartnerSession(): void {
  if (!isBrowser()) return;
  window.localStorage.removeItem(STORAGE_KEY);
}
