'use client';

import React, { useState } from 'react';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { createLead } from '@/lib/firestore/leads';
import type { Property } from '@/lib/firestore/properties';
import { formatPrice } from '@/lib/properties';
import { toast } from 'sonner';

export default function QuickLeadDialog({
  property,
  open,
  onOpenChange,
  onCreated,
}: {
  property: Property;
  open: boolean;
  onOpenChange: (next: boolean) => void;
  onCreated?: () => void;
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [budget, setBudget] = useState('');
  const [requirement, setRequirement] = useState(
    `Interested in ${property.title} (${formatPrice(property.price)})`,
  );
  const [source, setSource] = useState('Website');
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setName('');
    setPhone('');
    setBudget('');
    setSource('Website');
    setRequirement(`Interested in ${property.title} (${formatPrice(property.price)})`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim()) {
      toast.error('Name and phone are required');
      return;
    }
    setSaving(true);
    try {
      await createLead({
        leadId: Date.now(),
        name: name.trim(),
        primaryNo: phone.trim(),
        status: 'Open',
        leadStage: 'New',
        stageReason: '',
        source: source || 'Website',
        project: property.projectName || property.title,
        tags: [`property:${property.id}`],
        propertyId: property.id,
        propertyTitle: property.title,
        budget: budget.trim(),
        requirement: requirement.trim(),
        subLocation: property.city || property.location,
      });
      toast.success('Lead created');
      reset();
      onOpenChange(false);
      onCreated?.();
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'Failed to create lead');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="New Lead from this Property" className="max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="rounded-lg bg-blue-50 border border-blue-100 px-3 py-2">
            <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide">Property</p>
            <p className="text-sm font-semibold text-blue-900 mt-0.5">{property.title}</p>
            <p className="text-[11px] text-blue-700/80">
              {formatPrice(property.price)} • {property.location}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="lead-name" className="text-xs font-semibold text-gray-600">Full Name *</label>
              <input
                id="lead-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label htmlFor="lead-phone" className="text-xs font-semibold text-gray-600">Phone *</label>
              <input
                id="lead-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label htmlFor="lead-budget" className="text-xs font-semibold text-gray-600">Budget</label>
              <input
                id="lead-budget"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                placeholder="e.g. 50L – 60L"
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="lead-source" className="text-xs font-semibold text-gray-600">Source</label>
              <select
                id="lead-source"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option>Website</option>
                <option>Walk-in</option>
                <option>Referral</option>
                <option>Facebook</option>
                <option>Instagram</option>
                <option>99acres</option>
                <option>MagicBricks</option>
                <option>Other</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="lead-requirement" className="text-xs font-semibold text-gray-600">Requirement / Notes</label>
            <textarea
              id="lead-requirement"
              value={requirement}
              onChange={(e) => setRequirement(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Create Lead'}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
