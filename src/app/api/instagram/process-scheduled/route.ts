import { NextRequest, NextResponse } from 'next/server';
import { getDueScheduledPosts, updateScheduledPost } from '@/lib/firestore/scheduledPosts';
import { uploadToInstagram } from '@/lib/instagram';

// Called by Vercel Cron (vercel.json) every 5 minutes.
// Protect with CRON_SECRET env var.
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = request.headers.get('authorization');
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  }

  try {
    const duePosts = await getDueScheduledPosts();

    if (duePosts.length === 0) {
      return NextResponse.json({ processed: 0 });
    }

    const results = [];

    for (const post of duePosts) {
      await updateScheduledPost(post.id, { status: 'posting' });

      const errors: string[] = [];

      for (const account of post.accounts) {
        const result = await uploadToInstagram(
          post.imageUrl,
          post.caption,
          account.accessToken,
          account.userId
        );
        if (!result.success) {
          errors.push(`@${account.username}: ${result.error ?? 'unknown error'}`);
        }
      }

      const allOk = errors.length === 0;
      await updateScheduledPost(post.id, {
        status: allOk ? 'posted' : 'failed',
        postedAt: new Date().toISOString(),
        ...(errors.length > 0 && { errorMessage: errors.join(' | ') }),
      });

      results.push({ id: post.id, success: allOk, errors });
    }

    return NextResponse.json({ processed: results.length, results });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
