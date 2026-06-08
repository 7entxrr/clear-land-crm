import { NextRequest, NextResponse } from 'next/server';
import { doc, getDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';

export async function POST(request: NextRequest) {
  try {
    const { email, otp } = await request.json();
    if (!email || !otp) {
      return NextResponse.json({ error: 'Email and OTP are required' }, { status: 400 });
    }

    const key = String(email).trim().toLowerCase();
    const snap = await getDoc(doc(db, 'twoFactorOtps', key));
    if (!snap.exists()) {
      return NextResponse.json({ error: 'No verification request found. Please sign in again.' }, { status: 400 });
    }
    const data = snap.data() as { otp?: string; expiresAt?: string };
    if (!data.otp || !data.expiresAt) {
      return NextResponse.json({ error: 'Invalid verification state. Please sign in again.' }, { status: 400 });
    }
    if (new Date(data.expiresAt).getTime() < Date.now()) {
      await deleteDoc(doc(db, 'twoFactorOtps', key));
      return NextResponse.json({ error: 'Verification code expired. Please sign in again.' }, { status: 400 });
    }
    if (String(data.otp) !== String(otp).trim()) {
      return NextResponse.json({ error: 'Incorrect code.' }, { status: 400 });
    }

    await deleteDoc(doc(db, 'twoFactorOtps', key));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('verify-2fa error', err);
    return NextResponse.json({ error: 'Verification failed' }, { status: 500 });
  }
}
