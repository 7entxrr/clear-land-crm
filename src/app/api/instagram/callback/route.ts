import { NextRequest, NextResponse } from 'next/server';
import { exchangeCodeForToken } from '@/lib/instagram';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');
  const error = searchParams.get('error');

  const closePopup = (data: object) => {
    const json = JSON.stringify(data);
    return new NextResponse(
      `<!DOCTYPE html><html><body><script>
        window.opener && window.opener.postMessage(${json}, '*');
        window.close();
      </script></body></html>`,
      { headers: { 'Content-Type': 'text/html' } }
    );
  };

  if (error) return closePopup({ type: 'instagram_error', error });
  if (!code) return closePopup({ type: 'instagram_error', error: 'no_code' });

  try {
    const account = await exchangeCodeForToken(code);
    return closePopup({ type: 'instagram_connected', account });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'token_exchange_failed';
    return closePopup({ type: 'instagram_error', error: message });
  }
}
