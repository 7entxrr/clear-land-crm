'use client';

import React, { useState } from 'react';
import { referCpLead } from '@/lib/firestore/cpPortal/leads';
import { toast } from 'sonner';

export default function CpReferLeadDialog({
  partnerName,
  partnerOptions = [],
  open,
  onClose,
  onSuccess,
}: {
  partnerName: string;
  partnerOptions?: string[];
  open: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [project, setProject] = useState('');
  const [referredBy, setReferredBy] = useState(partnerName);
  const [saving, setSaving] = useState(false);

  const showPartnerPick = partnerOptions.length > 0;

  if (!open) return null;

  const reset = () => {
    setName('');
    setPhone('');
    setNote('');
    setProject('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const partner = (showPartnerPick ? referredBy : partnerName).trim();
    if (!partner) {
      toast.error('Select a channel partner');
      return;
    }
    if (!name.trim() || !phone.trim()) {
      toast.error('Name and phone are required');
      return;
    }
    setSaving(true);
    try {
      await referCpLead(partner, { name, phone, note, project });
      toast.success('Lead referred successfully');
      reset();
      onSuccess?.();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add lead');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900">Refer a Lead</h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
            ✕
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          {showPartnerPick && (
            <div>
              <label className="text-sm font-medium text-gray-700">Channel partner *</label>
              <select
                value={referredBy}
                onChange={(e) => setReferredBy(e.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="">Select partner</option>
                {partnerOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="text-sm font-medium text-gray-700">Full name *</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              placeholder="Customer name"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">Phone *</label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              placeholder="10-digit mobile"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">Project</label>
            <input
              value={project}
              onChange={(e) => setProject(e.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              placeholder="Optional"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">Note</label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              placeholder="Requirements, budget, etc."
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-lg bg-blue-600 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Submit Lead'}
          </button>
        </form>
      </div>
    </div>
  );
}
