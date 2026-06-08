'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useCompany } from '@/context/CompanyContext';
import { Button } from '@/components/ui/Button';
import { getSystemSettings } from '@/lib/firestore/systemSettings';

type AuthMode = 'login' | 'forgot' | 'reset' | '2fa';

export default function LoginForm() {
  const { signIn, signInWithGoogle, signOut } = useAuth();
  const { company } = useCompany();
  const router = useRouter();
  const [twoFactorEmail, setTwoFactorEmail] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  
  // Forgot password states
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const isDisabled = useMemo(
    () => email.trim().length === 0 || password.trim().length === 0 || loading,
    [email, password, loading]
  );

  // On local development, log in directly without the 2FA step.
  const isLocalhost = () => {
    if (typeof window === 'undefined') return false;
    const host = window.location.hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  };

  const beginTwoFactor = async (signedInEmail: string) => {
    const res = await fetch('/api/auth/send-2fa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: signedInEmail }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to send verification code');
    setTwoFactorEmail(signedInEmail);
    setMessage(data.message || 'Verification code sent to your email.');
    setMode('2fa');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      await signIn(email.trim(), password);
      const settings = await getSystemSettings();
      if (settings.twoFactorAuth && !isLocalhost()) {
        try {
          await beginTwoFactor(email.trim());
        } catch (twoFactorErr) {
          await signOut();
          throw twoFactorErr;
        }
      } else {
        router.push('/');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign in failed';
      setError(msg.replace('Firebase: ', '').replace(/\(auth\/.*\)\.?/, '').trim());
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setMessage('');
    setLoading(true);
    try {
      await signInWithGoogle();
      const settings = await getSystemSettings();
      const signedInEmail = email.trim();
      if (settings.twoFactorAuth && signedInEmail && !isLocalhost()) {
        try {
          await beginTwoFactor(signedInEmail);
        } catch (twoFactorErr) {
          await signOut();
          throw twoFactorErr;
        }
      } else {
        router.push('/');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign in failed';
      setError(msg.replace('Firebase: ', '').replace(/\(auth\/.*\)\.?/, '').trim());
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyTwoFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: twoFactorEmail, otp: twoFactorCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid code');
      router.push('/');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid code');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelTwoFactor = async () => {
    await signOut();
    setMode('login');
    setTwoFactorCode('');
    setTwoFactorEmail('');
    setMessage('');
    setError('');
  };

  const handleResendTwoFactor = async () => {
    if (!twoFactorEmail) return;
    setError('');
    setMessage('');
    setLoading(true);
    try {
      await beginTwoFactor(twoFactorEmail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resend code');
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send OTP');
      setMessage(data.message);
      setMode('reset');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), otp }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Invalid OTP');
      setMessage('OTP verified! Please enter your new password.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Invalid OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match');
      setLoading(false);
      return;
    }
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters');
      setLoading(false);
      return;
    }
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), newPassword }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to reset password');
      setMessage('Password reset successfully! Please login with your new password.');
      setTimeout(() => {
        setMode('login');
        setEmail('');
        setPassword('');
        setOtp('');
        setNewPassword('');
        setConfirmPassword('');
        setMessage('');
      }, 2000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to reset password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      <div className="text-center">
        {mode === 'login' && (
          <>
            <h1 className="text-2xl font-semibold text-foreground">Welcome Back</h1>
            <p className="text-sm text-muted mt-2">Sign in to continue to {company.companyName}.</p>
            <p className="text-xs text-gray-400 mt-3 bg-blue-50 border border-blue-100 rounded-lg p-2">
              💡 Managers: Use your email and password to login. Message other managers from Chat.
            </p>
          </>
        )}
        {mode === 'forgot' && (
          <>
            <h1 className="text-2xl font-semibold text-gray-900">Forgot Password</h1>
            <p className="text-sm text-gray-500 mt-2">Enter your email to receive an OTP</p>
          </>
        )}
        {mode === 'reset' && (
          <>
            <h1 className="text-2xl font-semibold text-gray-900">Reset Password</h1>
            <p className="text-sm text-gray-500 mt-2">Enter OTP and your new password</p>
          </>
        )}
        {mode === '2fa' && (
          <>
            <h1 className="text-2xl font-semibold text-gray-900">Two-Factor Verification</h1>
            <p className="text-sm text-gray-500 mt-2">Enter the 6-digit code sent to {twoFactorEmail}</p>
          </>
        )}
      </div>

      {error && (
        <div className="mt-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div className="mt-4 px-4 py-3 rounded-lg bg-green-50 border border-green-200 text-sm text-green-700">
          {message}
        </div>
      )}

      {mode === 'login' && (
        <form className="mt-8 space-y-5" onSubmit={handleSubmit}>
        <div>
          <label className="block text-xs font-semibold text-gray-700">
            Email <span className="text-rose-500">*</span>
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter email"
            className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold text-gray-700">
              Password <span className="text-rose-500">*</span>
            </label>
            <button type="button" onClick={() => setMode('forgot')} className="text-xs text-gray-500 hover:text-gray-700">
              Forgot password?
            </button>
          </div>
          <div className="relative mt-2">
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              type={showPassword ? 'text' : 'password'}
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="button"
              className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 inline-flex items-center justify-center rounded-md text-gray-500 hover:bg-gray-100"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              onClick={() => setShowPassword((s) => !s)}
            >
              {showPassword ? (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-5.523 0-10-7-10-7a19.38 19.38 0 014.318-4.773M9.88 9.88a3 3 0 104.243 4.243" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3l18 18" />
                </svg>
              ) : (
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.477 0 8.268 2.943 9.542 7-1.274 4.057-5.065 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              )}
            </button>
          </div>
        </div>

        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="w-4 h-4 rounded border-gray-300"
          />
          Remember me
        </label>

        <Button type="submit" disabled={isDisabled} loading={loading} className="w-full">
          Sign in
        </Button>

        <div className="flex items-center gap-3">
          <div className="h-px bg-gray-200 flex-1" />
          <span className="text-xs text-gray-400">Sign in with</span>
          <div className="h-px bg-gray-200 flex-1" />
        </div>

        <div className="flex items-center justify-center gap-3">
          {/* Google */}
          <button
            type="button"
            onClick={handleGoogle}
            disabled={loading}
            className="w-10 h-10 rounded-lg inline-flex items-center justify-center border border-gray-200 transition-colors bg-rose-50 hover:bg-rose-100 text-rose-700 disabled:opacity-50"
            title="Google"
            aria-label="Google"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#EA4335" d="M12 10.2v3.9h5.45c-.22 1.4-1.6 4.1-5.45 4.1-3.28 0-5.95-2.71-5.95-6.05S8.72 6.2 12 6.2c1.87 0 3.13.8 3.85 1.5l2.62-2.5C16.88 3.7 14.7 2.7 12 2.7 6.96 2.7 2.9 6.8 2.9 12s4.06 9.3 9.1 9.3c5.26 0 8.74-3.7 8.74-8.9 0-.6-.06-1.05-.14-1.5H12z" />
            </svg>
          </button>
        </div>

        <p className="text-center text-sm text-gray-500">
          Don&apos;t have an account?{' '}
          <a className="text-blue-600 font-semibold hover:underline" href="/signup">
            Signup
          </a>
        </p>
      </form>
      )}

      {mode === 'forgot' && (
        <form className="mt-8 space-y-5" onSubmit={handleForgotPassword}>
          <div>
            <label className="block text-xs font-semibold text-gray-700">
              Email <span className="text-rose-500">*</span>
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <button
            type="submit"
            disabled={!email.trim() || loading}
            className="w-full rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:hover:bg-blue-600 text-white py-2.5 text-sm font-semibold shadow-sm"
          >
            {loading ? 'Sending OTP…' : 'Send OTP'}
          </button>

          <button
            type="button"
            onClick={() => setMode('login')}
            className="w-full text-sm text-gray-500 hover:text-gray-700"
          >
            Back to Login
          </button>
        </form>
      )}

      {mode === 'reset' && (
        <form className="mt-8 space-y-5" onSubmit={handleResetPassword}>
          <div>
            <label className="block text-xs font-semibold text-gray-700">
              OTP <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              placeholder="Enter 6-digit OTP"
              maxLength={6}
              className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700">
              New Password <span className="text-rose-500">*</span>
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password"
              className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700">
              Confirm Password <span className="text-rose-500">*</span>
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <button
            type="submit"
            disabled={!otp || !newPassword || !confirmPassword || loading}
            className="w-full rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:hover:bg-blue-600 text-white py-2.5 text-sm font-semibold shadow-sm"
          >
            {loading ? 'Resetting…' : 'Reset Password'}
          </button>

          <button
            type="button"
            onClick={() => setMode('login')}
            className="w-full text-sm text-gray-500 hover:text-gray-700"
          >
            Back to Login
          </button>
        </form>
      )}

      {mode === '2fa' && (
        <form className="mt-8 space-y-5" onSubmit={handleVerifyTwoFactor}>
          <div>
            <label className="block text-xs font-semibold text-gray-700">
              Verification Code <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={twoFactorCode}
              onChange={(e) => setTwoFactorCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Enter 6-digit code"
              maxLength={6}
              inputMode="numeric"
              autoFocus
              className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm tracking-[0.5em] text-center focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <button
            type="submit"
            disabled={twoFactorCode.length !== 6 || loading}
            className="w-full rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:hover:bg-blue-600 text-white py-2.5 text-sm font-semibold shadow-sm"
          >
            {loading ? 'Verifying…' : 'Verify & Continue'}
          </button>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={handleResendTwoFactor}
              disabled={loading}
              className="text-blue-600 hover:text-blue-700 disabled:opacity-50"
            >
              Resend code
            </button>
            <button
              type="button"
              onClick={handleCancelTwoFactor}
              className="text-gray-500 hover:text-gray-700"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
