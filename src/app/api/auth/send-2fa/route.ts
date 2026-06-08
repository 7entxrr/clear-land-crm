import { NextRequest, NextResponse } from 'next/server';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { generateOTP, sendOTPEmail } from '@/lib/email';
import { getSystemSettings } from '@/lib/firestore/systemSettings';

const OTP_EXPIRY_MINUTES = 10;

export async function POST(request: NextRequest) {
  try {
    const { email } = await request.json();
    if (!email || typeof email !== 'string') {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    const settings = await getSystemSettings();
    if (!settings.twoFactorAuth) {
      return NextResponse.json({ error: '2fa_disabled' }, { status: 400 });
    }
    if (!settings.emailNotifications) {
      return NextResponse.json(
        { error: 'Email notifications are disabled. Enable them to use 2FA.' },
        { status: 400 },
      );
    }

    const otp = generateOTP();
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    await setDoc(
      doc(db, 'twoFactorOtps', email.trim().toLowerCase()),
      {
        otp,
        expiresAt: expiresAt.toISOString(),
        createdAt: serverTimestamp(),
      },
      { merge: true },
    );

    const emailResult = await sendOTPEmail(email.trim(), otp);
    if (!emailResult.success) {
      return NextResponse.json(
        { error: emailResult.error ?? 'Failed to send 2FA code' },
        { status: 500 },
      );
    }

    return NextResponse.json({
      message: `A verification code was sent to ${email}. It expires in ${OTP_EXPIRY_MINUTES} minutes.`,
    });
  } catch (err) {
    console.error('send-2fa error', err);
    return NextResponse.json({ error: 'Failed to send 2FA code' }, { status: 500 });
  }
}
