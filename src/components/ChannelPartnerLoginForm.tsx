'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { getChannelPartnerByEmail, loginChannelPartner } from '@/lib/firestore/cpPortal/auth';
import { useChannelPartner } from '@/context/ChannelPartnerContext';

export default function ChannelPartnerLoginForm() {
  const router = useRouter();
  const { signIn } = useChannelPartner();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const goToPortal = (partnerName: string) => {
    signIn(partnerName);
    router.push('/channel-partners/portal');
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const partner = await loginChannelPartner(email, password);
      goToPortal(partner.name);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      const userEmail = result.user.email;
      if (!userEmail) throw new Error('Google account has no email.');

      const partner = await getChannelPartnerByEmail(userEmail);
      if (!partner) {
        throw new Error('You are not registered as a channel partner. Please contact the administrator.');
      }
      const status = String(partner.status ?? '').toLowerCase();
      if (status !== 'active') {
        throw new Error('Your account is not active. Please contact the administrator.');
      }
      goToPortal(partner.name);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign in failed';
      setError(msg.replace('Firebase: ', '').replace(/\(auth\/.*\)\.?/, '').trim());
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md">
      <div className="text-center">
        <h1 className="text-2xl font-semibold text-gray-900">Channel Partner Login</h1>
        <p className="text-sm text-gray-500 mt-2">Sign in to manage your leads and activity</p>
      </div>

      {error && (
        <div className="mt-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleEmailLogin} className="mt-8 space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="partner@example.com"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <div className="relative my-6">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-gray-200" />
        </div>
        <div className="relative flex justify-center text-xs">
          <span className="bg-white px-2 text-gray-500">or</span>
        </div>
      </div>

      <button
        type="button"
        onClick={handleGoogleLogin}
        disabled={loading}
        className="w-full flex items-center justify-center gap-3 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 disabled:opacity-50 text-gray-700 py-3 text-sm font-semibold shadow-sm"
      >
        <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#EA4335"
            d="M12 10.2v3.9h5.45c-.22 1.4-1.6 4.1-5.45 4.1-3.28 0-5.95-2.71-5.95-6.05S8.72 6.2 12 6.2c1.87 0 3.13.8 3.85 1.5l2.62-2.5C16.88 3.7 14.7 2.7 12 2.7 6.96 2.7 2.9 6.8 2.9 12s4.06 9.3 9.1 9.3c5.26 0 8.74-3.7 8.74-8.9 0-.6-.06-1.05-.14-1.5H12z"
          />
        </svg>
        Sign in with Google
      </button>

      <div className="mt-6 text-center">
        <a href="/" className="text-xs text-gray-500 hover:text-gray-700">
          Back to home
        </a>
      </div>
    </div>
  );
}

function motion({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={className}>{children}</div>;
}
