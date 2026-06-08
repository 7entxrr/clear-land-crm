'use client';

import React, { useEffect, useState } from 'react';

interface DateTimePickerDialogProps {
  open: boolean;
  title: string;
  description?: string;
  /** Default value (Date or 'YYYY-MM-DDTHH:mm') — defaults to "now" if omitted. */
  initialValue?: Date | string | null;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: (date: Date) => void;
}

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function dateToInputValue(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export default function DateTimePickerDialog({
  open,
  title,
  description,
  initialValue,
  confirmLabel = 'Save',
  onCancel,
  onConfirm,
}: DateTimePickerDialogProps) {
  const [value, setValue] = useState('');

  useEffect(() => {
    if (!open) return;
    if (initialValue instanceof Date) {
      setValue(dateToInputValue(initialValue));
    } else if (typeof initialValue === 'string' && initialValue.trim()) {
      setValue(initialValue);
    } else {
      const now = new Date();
      now.setMinutes(now.getMinutes() + 30 - (now.getMinutes() % 30));
      setValue(dateToInputValue(now));
    }
  }, [open, initialValue]);

  if (!open) return null;

  const handleConfirm = () => {
    if (!value) return;
    const parts = value.split(/[T:-]/).map((p) => Number(p));
    if (parts.length < 5 || parts.some((n) => Number.isNaN(n))) return;
    const [y, m, d, hh, mm] = parts;
    const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
    if (Number.isNaN(dt.getTime())) return;
    onConfirm(dt);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-sm">
        <div className="px-5 py-4 border-b border-gray-200">
          <h3 className="text-base font-semibold text-gray-900">{title}</h3>
          {description && (
            <p className="text-xs text-gray-500 mt-1">{description}</p>
          )}
        </div>
        <div className="px-5 py-4 space-y-3">
          <label className="block text-xs font-medium text-gray-600">
            Date &amp; time
          </label>
          <input
            type="datetime-local"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            autoFocus
          />
        </div>
        <div className="px-5 py-4 border-t border-gray-200 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!value}
            className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-60"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
