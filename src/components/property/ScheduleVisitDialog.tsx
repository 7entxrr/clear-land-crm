'use client';

import React, { useState } from 'react';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { createReception } from '@/lib/firestore/receptions';
import type { Property } from '@/lib/firestore/properties';
import { Timestamp } from 'firebase/firestore';
import { useAuth } from '@/context/AuthContext';
import { toast } from 'sonner';

export default function ScheduleVisitDialog({
  property,
  open,
  onOpenChange,
}: {
  property: Property;
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const { user } = useAuth();
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [visitorEmail, setVisitorEmail] = useState('');
  const [scheduledDate, setScheduledDate] = useState<string>('');
  const [noOfVisitors, setNoOfVisitors] = useState<number>(1);
  const [remark, setRemark] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitorName.trim() || !visitorPhone.trim() || !scheduledDate) {
      toast.error('Name, phone and date are required');
      return;
    }
    setSaving(true);
    try {
      await createReception({
        visitorName: visitorName.trim(),
        visitorPhone: visitorPhone.trim(),
        visitorEmail: visitorEmail.trim(),
        source: 'Property Page',
        noOfVisitors: noOfVisitors || 1,
        purposeOfVisit: `Site visit for ${property.title}`,
        project: property.projectName || property.title,
        budget: '',
        unitTypes: property.type,
        channelPartner: '',
        cpPresent: false,
        preSalesAgent: '',
        sourcingManager: '',
        closingManager: '',
        leadStage: 'New',
        remark: remark.trim(),
        visitStatus: 'Scheduled',
        createdBy: user?.displayName || user?.email || 'System',
        date: Timestamp.fromDate(new Date(scheduledDate)),
        scheduledDate,
      });
      toast.success('Site visit scheduled');
      setVisitorName('');
      setVisitorPhone('');
      setVisitorEmail('');
      setScheduledDate('');
      setNoOfVisitors(1);
      setRemark('');
      onOpenChange(false);
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'Failed to schedule visit');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Schedule a Site Visit" className="max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="rounded-lg bg-emerald-50 border border-emerald-100 px-3 py-2">
            <p className="text-xs font-semibold text-emerald-700 uppercase tracking-wide">Property</p>
            <p className="text-sm font-semibold text-emerald-900 mt-0.5">{property.title}</p>
            <p className="text-[11px] text-emerald-700/80">{property.location}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="visit-name" className="text-xs font-semibold text-gray-600">Visitor Name *</label>
              <input
                id="visit-name"
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label htmlFor="visit-phone" className="text-xs font-semibold text-gray-600">Phone *</label>
              <input
                id="visit-phone"
                value={visitorPhone}
                onChange={(e) => setVisitorPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="visit-email" className="text-xs font-semibold text-gray-600">Email</label>
              <input
                id="visit-email"
                type="email"
                value={visitorEmail}
                onChange={(e) => setVisitorEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label htmlFor="visit-date" className="text-xs font-semibold text-gray-600">Date & Time *</label>
              <input
                id="visit-date"
                type="datetime-local"
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label htmlFor="visit-count" className="text-xs font-semibold text-gray-600"># of Visitors</label>
              <input
                id="visit-count"
                type="number"
                min={1}
                value={noOfVisitors}
                onChange={(e) => setNoOfVisitors(Number(e.target.value) || 1)}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div>
            <label htmlFor="visit-remark" className="text-xs font-semibold text-gray-600">Remark</label>
            <textarea
              id="visit-remark"
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              rows={2}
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
              className="px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Schedule Visit'}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
