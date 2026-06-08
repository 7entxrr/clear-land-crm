'use client';

import React, { useEffect, useState } from 'react';
import {
  createChannelPartner,
  updateChannelPartner,
  type ChannelPartner,
  type CPStatus,
  type CPExperience,
} from '@/lib/firestore/channelPartners';
import { resolveExecutive, writeActivityLogSafe } from '@/lib/firestore/writeActivityLog';
import { uploadImageToStorage, deleteStorageObject } from '@/lib/storage/uploadImage';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';

const EMPTY_FORM = {
  name: '',
  phone: '',
  alternatePhone: '',
  email: '',
  password: '',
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
  status: 'Inactive' as CPStatus,
  notes: '',
};

type Props = {
  open: boolean;
  onClose: () => void;
  partner: ChannelPartner | null;
  onSaved: () => void;
};

export default function ChannelPartnerFormModal({ open, onClose, partner, onSaved }: Props) {
  const { user } = useAuth();
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (partner) {
      setForm({
        name: partner.name,
        phone: partner.phone,
        alternatePhone: partner.alternatePhone ?? '',
        email: partner.email ?? '',
        password: partner.password ?? '',
        companyName: partner.companyName ?? '',
        reraNumber: partner.reraNumber ?? '',
        aadhaarNumber: partner.aadhaarNumber ?? '',
        panNumber: partner.panNumber ?? '',
        profileImageUrl: partner.profileImageUrl ?? '',
        profileImagePath: partner.profileImagePath ?? '',
        city: partner.city,
        area: partner.area ?? '',
        experience: partner.experience,
        projectsDealt: partner.projectsDealt ?? '',
        status: partner.status,
        notes: partner.notes ?? '',
      });
    } else {
      setForm({ ...EMPTY_FORM });
    }
  }, [open, partner]);

  if (!open) return null;

  const handleImageUpload = async (file: File) => {
    setUploadingImage(true);
    try {
      const { url, path } = await uploadImageToStorage(file, 'channel-partners/avatars');
      const previousPath = form.profileImagePath;
      setForm((f) => ({ ...f, profileImageUrl: url, profileImagePath: path }));
      if (previousPath && previousPath !== path) {
        void deleteStorageObject(previousPath);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to upload image');
    } finally {
      setUploadingImage(false);
    }
  };

  const writeCpLog = async (
    p: Partial<ChannelPartner>,
    logsType: string,
    details: string,
    remark = '',
  ) => {
    await writeActivityLogSafe({
      logsType,
      details,
      executive: resolveExecutive(user),
      remark,
      project: p.projectsDealt || p.companyName || '',
      stage: p.status || '',
      source: p.city || '',
      entityType: 'Channel Partner',
    });
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.phone.trim() || !form.city.trim()) {
      toast.error('Name, phone, and city are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        phone: form.phone.trim(),
        alternatePhone: form.alternatePhone.trim() || undefined,
        email: form.email.trim() || undefined,
        password: form.password.trim() || undefined,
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
        status: form.status,
        notes: form.notes.trim() || undefined,
      };
      if (partner) {
        await updateChannelPartner(partner.id, payload);
        await writeCpLog(
          { ...partner, ...payload },
          'CP Merged',
          `Channel partner updated: ${payload.name}`,
          payload.notes || '',
        );
        toast.success('Channel partner updated');
      } else {
        await createChannelPartner(payload);
        await writeCpLog(
          payload,
          'CP Transferred',
          `New channel partner added: ${payload.name}`,
          payload.city,
        );
        toast.success('Channel partner added');
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save channel partner');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">
          {partner ? 'Edit Channel Partner' : 'Add Channel Partner'}
        </h3>
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Profile Image</label>
            <div className="flex items-center gap-3">
              {form.profileImageUrl ? (
                <img
                  src={form.profileImageUrl}
                  alt="Preview"
                  className="w-14 h-14 rounded-full object-cover border border-gray-200"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-400 text-xs">
                  No Image
                </div>
              )}
              <label className="px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 cursor-pointer">
                {uploadingImage ? 'Uploading…' : 'Upload Image'}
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
            <label className="block text-xs font-medium text-gray-600 mb-1">Name *</label>
            <input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Contact person name"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Phone *</label>
              <input
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Mobile number"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Alternate Phone</label>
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
              placeholder="email@example.com"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Portal password</label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Partner portal login"
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                title={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 right-2 my-auto flex items-center justify-center h-7 w-7 rounded text-gray-500 hover:text-gray-700 hover:bg-gray-100"
              >
                {showPassword ? (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.542-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.542 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                    />
                  </svg>
                ) : (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                    />
                  </svg>
                )}
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">City *</label>
              <input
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Experience</label>
              <select
                value={form.experience}
                onChange={(e) => setForm((f) => ({ ...f, experience: e.target.value as CPExperience }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {['Less than 1 year', '1–3 years', '3–5 years', '5–10 years', '10+ years'].map((exp) => (
                  <option key={exp}>{exp}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as CPStatus }))}
                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {['Active', 'Inactive', 'Pending'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Projects Dealt</label>
            <input
              value={form.projectsDealt}
              onChange={(e) => setForm((f) => ({ ...f, projectsDealt: e.target.value }))}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Notes</label>
            <textarea
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              rows={2}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>
        <div className="flex justify-end gap-3 mt-5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !form.name.trim() || !form.phone.trim() || !form.city.trim()}
            className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Saving…' : partner ? 'Update' : 'Add Channel Partner'}
          </button>
        </div>
      </div>
    </div>
  );
}
