import { NextRequest, NextResponse } from 'next/server';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { sendOTPEmail, generateOTP } from '@/lib/email';
import { getSystemSettings } from '@/lib/firestore/systemSettings';

export async function POST(request: NextRequest) {
  try {
    const { email } = await request.json();

    if (!email) {
      return NextResponse.json(
        { error: 'Email is required' },
        { status: 400 }
      );
    }

    // Check if user exists in Firestore
    const userDoc = await getDoc(doc(db, 'employees', email));
    
    if (!userDoc.exists()) {
      // Don't reveal if user exists for security
      return NextResponse.json(
        { message: 'If an account exists, an OTP will be sent to your email.' },
        { status: 200 }
      );
    }

    // Generate OTP
    const otp = generateOTP();
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    // Store OTP in Firestore
    await setDoc(doc(db, 'passwordResets', email), {
      otp,
      expiresAt: expiresAt.toISOString(),
      createdAt: serverTimestamp(),
    }, { merge: true });

    const settings = await getSystemSettings();
    if (!settings.emailNotifications) {
      return NextResponse.json(
        { error: 'Email notifications are disabled. Ask an admin to enable them.' },
        { status: 400 },
      );
    }

    const emailResult = await sendOTPEmail(email, otp);

    if (!emailResult.success) {
      return NextResponse.json(
        { error: 'Failed to send OTP email' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      message: 'OTP sent successfully to your email'
    });

  } catch (error) {
    console.error('Forgot password error:', error);
    return NextResponse.json(
      { error: 'Failed to process request' },
      { status: 500 }
    );
  }
}
