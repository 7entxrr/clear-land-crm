export type ActivityLogInput = {
  date?: string;
  details: string;
  executive?: string;
  remark?: string;
  project?: string;
  stage?: string;
  source?: string;
  logsType: string;
  entityType?: string;
};

export async function createActivityLog(input: ActivityLogInput) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch('/api/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
      signal: controller.signal,
    });

    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(data.error || 'Failed to write activity log');
    }

    return res.json();
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Log write timed out — check Firebase connection');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
