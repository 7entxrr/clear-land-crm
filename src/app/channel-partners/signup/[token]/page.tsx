'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  getChannelPartnerInviteByToken,
  markInviteSubmitted,
  type ChannelPartnerInvite,
} from '@/lib/firestore/channelPartnerInvites';
import {
  createChannelPartner,
  type CPExperience,
} from '@/lib/firestore/channelPartners';
import { uploadImageToStorage } from '@/lib/storage/uploadImage';
import { toast } from 'sonner';

const EXPERIENCE_OPTIONS: CPExperience[] = [
  'Less than 1 year',
  '1–3 years',
  '3–5 years',
  '5–10 years',
  '10+ years',
];

export default function ChannelPartnerSignupPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;

  const [invite, setInvite] = useState<ChannelPartnerInvite | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    phone: '',
    alternatePhone: '',
    email: '',
    companyName: '',
    reraNumber: '',
    aadhaarNumber: '',
    panNumber: '',
    profileImageUrl: '',
    profileImagePath: '',
    city: '',
    area: '',
    experience: '1–3 years' as CPExperience,
    projectsDealt: '',
    notes: '',
  });

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      try {
        const inv = await getChannelPartnerInviteByToken(token);
        if (cancelled) return;
        if (!inv) {
          setError('This invitation link is invalid or has been removed.');
        } else if (inv.status === 'submitted') {
          setError('This form has already been submitted.');
        } else if (inv.status === 'revoked') {
          setError('This invitation link has been revoked.');
        } else {
          setInvite(inv);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load invitation.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleImageUpload = async (file: File) => {
    setUploadingImage(true);
    try {
      const { url, path } = await uploadImageToStorage(file, 'channel-partners/avatars');
      setForm((f) => ({ ...f, profileImageUrl: url, profileImagePath: path }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to upload image');
    } finally {
      setUploadingImage(false);
    }
  };

  const canSubmit = form.name.trim() && form.phone.trim() && form.city.trim();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite || !canSubmit) return;
    setSubmitting(true);
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        alternatePhone: form.alternatePhone.trim() || undefined,
        email: form.email.trim() || undefined,
        companyName: form.companyName.trim() || undefined,
        reraNumber: form.reraNumber.trim() || undefined,
        aadhaarNumber: form.aadhaarNumber.trim() || undefined,
        panNumber: form.panNumber.trim() || undefined,
        profileImageUrl: form.profileImageUrl.trim() || undefined,
        profileImagePath: form.profileImagePath.trim() || undefined,
        city: form.city.trim(),
        area: form.area.trim() || undefined,
        experience: form.experience,
        projectsDealt: form.projectsDealt.trim() || undefined,
        notes: form.notes.trim() || undefined,
        status: 'Pending' as const,
      };
      const docRef = await createChannelPartner(payload);
      await markInviteSubmitted(invite.id, docRef.id);
      setSubmitted(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit form.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-sm text-gray-500">Loading…</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
        <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-gray-100 p-8 text-center">
          <div className="mx-auto w-12 h-12 rounded-full bg-red-50 flex items-center justify-center text-red-500 text-xl">
            !
          </div>
          <h1 className="mt-4 text-lg font-semibold text-gray-900">Link unavailable</h1>
          <p className="mt-2 text-sm text-gray-600">{error}</p>
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-6">
        <div className="max-w-md w-full bg-white rounded-xl shadow-sm border border-gray-100 p-8 text-center">
          <div className="mx-auto w-12 h-12 rounded-full bg-green-50 flex items-center justify-center text-green-600 text-xl">
            ✓
          </div>
          <h1 className="mt-4 text-lg font-semibold text-gray-900">Thank you!</h1>
          <p className="mt-2 text-sm text-gray-600">
            Your details have been submitted. The Clear Land team will review your information and reach out shortly.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-semibold text-gray-900">Channel Partner Registration</h1>
          <p className="mt-2 text-sm text-gray-600">
            Fill in your details below to register as a Clear Land channel partner.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Profile Image</label>
            <div className="flex items-center gap-3">
              {form.profileImageUrl ? (
                <img
                  src={form.profileImageUrl}
                  alt="Preview"
                  className="w-16 h-16 rounded-full object-cover border border-gray-200"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 text-xs">
                  No Image
                </div>
              )}
              <label className="px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 cursor-pointer">
                {uploadingImage ? 'Uploading…' : 'Upload Photo'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleImageUpload(file);
                  }}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Full Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Your full name"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Mobile *</label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Primary mobile number"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Alternate Mobile</label>
              <input
                value={form.alternatePhone}
                onChange={(e) => setForm((f) => ({ ...f, alternatePhone: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="you@example.com"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Company Name</label>
              <input
                value={form.companyName}
                onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">RERA Number</label>
              <input
                value={form.reraNumber}
                onChange={(e) => setForm((f) => ({ ...f, reraNumber: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Aadhaar Number</label>
              <input
                value={form.aadhaarNumber}
                onChange={(e) => setForm((f) => ({ ...f, aadhaarNumber: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">PAN Number</label>
              <input
                value={form.panNumber}
                onChange={(e) => setForm((f) => ({ ...f, panNumber: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">City *</label>
              <input
                required
                value={form.city}
                onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Area</label>
              <input
                value={form.area}
                onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Experience</label>
            <select
              value={form.experience}
              onChange={(e) => setForm((f) => ({ ...f, experience: e.target.value as CPExperience }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {EXPERIENCE_OPTIONS.map((exp) => (
                <option key={exp}>{exp}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Projects Dealt</label>
            <input
              value={form.projectsDealt}
              onChange={(e) => setForm((f) => ({ ...f, projectsDealt: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="e.g. Lodha Park, Hiranandani Estate"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
            <textarea
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              rows={3}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Anything else you'd like us to know"
            />
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting || !canSubmit}
              className="w-full px-4 py-2.5 text-sm font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Submitting…' : 'Submit Registration'}
            </button>
            <p className="mt-3 text-xs text-gray-400 text-center">
              By submitting, you authorise Clear Land to contact you regarding your application.
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
