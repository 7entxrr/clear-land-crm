'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { getAttendanceByEmployee, type AttendanceRecord } from '@/lib/firestore/attendance';
import type { Employee } from '@/lib/firestore/employees';

const pad2 = (n: number) => String(n).padStart(2, '0');
const toKey = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const startOfMonthGrid = (year: number, monthIndex: number) => {
  const first = new Date(year, monthIndex, 1);
  const day = first.getDay();
  return new Date(year, monthIndex, 1 - day);
};

const addDays = (d: Date, n: number) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

const daysInMonth = (year: number, monthIndex: number) =>
  new Date(year, monthIndex + 1, 0).getDate();

const formatTime = (ts: { toDate: () => Date } | null | undefined) => {
  if (!ts) return '—';
  try {
    return ts.toDate().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '—';
  }
};

const formatHours = (hours: number | undefined) => {
  if (hours == null || Number.isNaN(hours)) return '—';
  if (hours <= 0) return '0h';
  const totalMinutes = Math.round(hours * 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
};

interface EmployeeAttendanceCalendarProps {
  employee: Employee;
}

function parseDateInput(value: string): Date | null {
  if (!value) return null;
  const [y, m, d] = value.split('-').map((p) => Number(p));
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

function toDateInput(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export default function EmployeeAttendanceCalendar({
  employee,
}: EmployeeAttendanceCalendarProps) {
  const today = useMemo(() => new Date(), []);
  const [cursor, setCursor] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [rangeStart, setRangeStart] = useState<string>('');
  const [rangeEnd, setRangeEnd] = useState<string>('');
  const [rangeMode, setRangeMode] = useState(false);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const activeRange = useMemo(() => {
    if (!rangeMode) return null;
    const start = parseDateInput(rangeStart);
    const end = parseDateInput(rangeEnd);
    if (!start || !end) return null;
    return start <= end ? { start, end } : { start: end, end: start };
  }, [rangeMode, rangeStart, rangeEnd]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        setLoading(true);
        setError('');
        const startDate = activeRange
          ? activeRange.start
          : new Date(cursor.getFullYear(), cursor.getMonth(), 1);
        const endDate = activeRange
          ? activeRange.end
          : new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0);
        // Prefer the document id; fall back to the e-mail (legacy data).
        const records = employee.id
          ? await getAttendanceByEmployee(employee.id, startDate, endDate)
          : [];
        const recordsByEmail =
          records.length === 0 && employee.email
            ? await getAttendanceByEmployee(employee.email, startDate, endDate)
            : records;
        if (!cancelled) setAttendance(recordsByEmail);
      } catch (err) {
        if (!cancelled) {
          setError((err as Error).message ?? 'Failed to load attendance');
          setAttendance([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [cursor, employee.id, employee.email, activeRange]);

  const applyRange = () => {
    if (!rangeStart || !rangeEnd) {
      setError('Choose both From and To dates.');
      return;
    }
    setError('');
    setSelectedDate(null);
    setRangeMode(true);
    const start = parseDateInput(rangeStart);
    if (start) {
      setCursor(new Date(start.getFullYear(), start.getMonth(), 1));
    }
  };

  const clearRange = () => {
    setRangeMode(false);
    setRangeStart('');
    setRangeEnd('');
    setError('');
    setSelectedDate(null);
  };

  const setQuickRange = (days: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - (days - 1));
    setRangeStart(toDateInput(start));
    setRangeEnd(toDateInput(end));
    setRangeMode(true);
    setSelectedDate(null);
    setCursor(new Date(start.getFullYear(), start.getMonth(), 1));
  };

  const setMonthToDate = () => {
    const end = new Date();
    const start = new Date(end.getFullYear(), end.getMonth(), 1);
    setRangeStart(toDateInput(start));
    setRangeEnd(toDateInput(end));
    setRangeMode(true);
    setSelectedDate(null);
    setCursor(new Date(start.getFullYear(), start.getMonth(), 1));
  };

  const gridStart = useMemo(
    () => startOfMonthGrid(cursor.getFullYear(), cursor.getMonth()),
    [cursor],
  );
  const days = useMemo(
    () => Array.from({ length: 42 }, (_, i) => addDays(gridStart, i)),
    [gridStart],
  );

  const attendanceByDay = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const record of attendance) {
      map.set(record.dateString, record);
    }
    return map;
  }, [attendance]);

  const handlePrevious = () =>
    setCursor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1));
  const handleNext = () =>
    setCursor((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1));
  const handleToday = () =>
    setCursor(new Date(today.getFullYear(), today.getMonth(), 1));

  const monthName = cursor
    .toLocaleString('en-US', { month: 'long', year: 'numeric' })
    .toUpperCase();

  const selectedDateAttendance = useMemo(() => {
    if (!selectedDate) return null;
    return attendanceByDay.get(toKey(selectedDate)) ?? null;
  }, [selectedDate, attendanceByDay]);

  const totalDaysInScope = useMemo(() => {
    if (activeRange) {
      const ms = activeRange.end.getTime() - activeRange.start.getTime();
      return Math.max(1, Math.round(ms / 86_400_000) + 1);
    }
    return daysInMonth(cursor.getFullYear(), cursor.getMonth());
  }, [activeRange, cursor]);

  const percent = totalDaysInScope
    ? Math.round((attendance.length / totalDaysInScope) * 100)
    : 0;

  const totalHoursInScope = useMemo(
    () =>
      attendance.reduce((sum, r) => sum + (r.hoursWorked != null ? r.hoursWorked : 0), 0),
    [attendance],
  );

  const rangeRecords = useMemo(
    () =>
      [...attendance].sort((a, b) =>
        a.dateString.localeCompare(b.dateString),
      ),
    [attendance],
  );

  const rangeLabel = activeRange
    ? `${activeRange.start.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })} → ${activeRange.end.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })}`
    : '';

  return (
    <div className="border-t border-gray-200 pt-4">
      <h4 className="text-sm font-semibold text-gray-800 mb-3">Attendance Calendar</h4>

      {error && (
        <div className="mb-3 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
          {error}
        </div>
      )}

      <div className="mb-3 rounded-lg border border-gray-200 bg-gray-50 p-3 space-y-2">
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex flex-col">
            <label className="text-[10px] uppercase tracking-wide text-gray-500 mb-1">
              From
            </label>
            <input
              type="date"
              value={rangeStart}
              max={rangeEnd || undefined}
              onChange={(e) => setRangeStart(e.target.value)}
              className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex flex-col">
            <label className="text-[10px] uppercase tracking-wide text-gray-500 mb-1">
              To
            </label>
            <input
              type="date"
              value={rangeEnd}
              min={rangeStart || undefined}
              onChange={(e) => setRangeEnd(e.target.value)}
              className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <button
            type="button"
            onClick={applyRange}
            className="h-[30px] rounded-md bg-blue-600 px-3 text-xs font-medium text-white hover:bg-blue-700"
          >
            Apply
          </button>
          {rangeMode && (
            <button
              type="button"
              onClick={clearRange}
              className="h-[30px] rounded-md border border-gray-300 bg-white px-3 text-xs text-gray-600 hover:bg-gray-50"
            >
              Clear
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          <QuickRangeBtn label="Last 7 days" onClick={() => setQuickRange(7)} />
          <QuickRangeBtn label="Last 30 days" onClick={() => setQuickRange(30)} />
          <QuickRangeBtn label="Last 90 days" onClick={() => setQuickRange(90)} />
          <QuickRangeBtn label="Month to date" onClick={setMonthToDate} />
        </div>
        {rangeMode && activeRange && (
          <p className="text-[11px] text-gray-500">
            Showing <span className="font-medium text-gray-700">{rangeLabel}</span> ·{' '}
            {attendance.length} record{attendance.length === 1 ? '' : 's'} ·{' '}
            {totalDaysInScope} day{totalDaysInScope === 1 ? '' : 's'} in range
          </p>
        )}
      </div>

      {loading ? (
        <div className="text-center py-8">
          <div className="inline-block w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-xs text-gray-500 mt-2">Loading attendance…</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handlePrevious}
              className="w-7 h-7 inline-flex items-center justify-center rounded border border-gray-200 hover:bg-gray-50 text-gray-600"
              title="Previous"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M15 19l-7-7 7-7"
                />
              </svg>
            </button>

            <p className="text-xs font-semibold text-gray-700 flex-1 text-center">
              {monthName}
            </p>

            <button
              type="button"
              onClick={handleNext}
              className="w-7 h-7 inline-flex items-center justify-center rounded border border-gray-200 hover:bg-gray-50 text-gray-600"
              title="Next"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 5l7 7-7 7"
                />
              </svg>
            </button>

            <button
              type="button"
              onClick={handleToday}
              className="px-2 h-7 inline-flex items-center justify-center rounded border border-gray-200 hover:bg-gray-50 text-xs text-gray-600"
            >
              Today
            </button>
          </div>

          <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
            <div className="grid grid-cols-7 gap-0 bg-gray-50">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div
                  key={d}
                  className="px-2 py-2 text-center text-xs font-semibold text-gray-600 border-b border-gray-200"
                >
                  {d}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-0">
              {days.map((d, idx) => {
                const inMonth = d.getMonth() === cursor.getMonth();
                const isToday = sameDay(d, today);
                const key = toKey(d);
                const rec = attendanceByDay.get(key);
                const isSelected = selectedDate && sameDay(d, selectedDate);
                const checkedOut = !!rec?.checkOutTime;
                const inRange =
                  !activeRange ||
                  (d >= activeRange.start &&
                    d <= addDays(activeRange.end, 0) &&
                    d.getTime() <= activeRange.end.getTime());

                return (
                  <button
                    key={`${key}-${idx}`}
                    onClick={() => setSelectedDate(isSelected ? null : d)}
                    className={`aspect-square border-r border-b border-gray-200 last:border-r-0 p-1 text-center transition-colors ${
                      inMonth ? 'bg-white hover:bg-blue-50' : 'bg-gray-50'
                    } ${isToday ? 'ring-2 ring-inset ring-blue-400' : ''} ${
                      isSelected ? 'bg-blue-100' : ''
                    } ${rec ? (checkedOut ? 'bg-emerald-50/70 hover:bg-emerald-50' : 'bg-amber-50/60 hover:bg-amber-50') : ''} ${
                      !inRange ? 'opacity-30' : ''
                    }`}
                    title={
                      rec
                        ? `Check-in: ${formatTime(rec.checkInTime)}${
                            rec.checkOutTime ? ` · Out: ${formatTime(rec.checkOutTime)}` : ' · Not checked out'
                          }`
                        : undefined
                    }
                  >
                    <div className="flex flex-col items-center justify-center h-full gap-0.5">
                      <div
                        className={`text-xs font-semibold ${
                          inMonth ? 'text-gray-800' : 'text-gray-400'
                        }`}
                      >
                        {d.getDate()}
                      </div>
                      {rec && (
                        <div className="flex items-center gap-0.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              checkedOut ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                            aria-hidden
                          />
                          {rec.hoursWorked != null && rec.hoursWorked > 0 && (
                            <span className="text-[9px] text-gray-500 leading-none">
                              {formatHours(rec.hoursWorked)}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedDate && selectedDateAttendance && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 space-y-3">
              <p className="text-xs font-semibold text-emerald-900">
                {selectedDate.toLocaleDateString('en-IN', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </p>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <DetailTile
                  label="Check-in"
                  value={formatTime(selectedDateAttendance.checkInTime)}
                  tone="emerald"
                />
                <DetailTile
                  label="Check-out"
                  value={
                    selectedDateAttendance.checkOutTime
                      ? formatTime(selectedDateAttendance.checkOutTime)
                      : 'Not checked out'
                  }
                  tone={selectedDateAttendance.checkOutTime ? 'emerald' : 'amber'}
                />
                <DetailTile
                  label="Hours worked"
                  value={formatHours(selectedDateAttendance.hoursWorked)}
                  tone="blue"
                />
                <DetailTile
                  label="Status"
                  value={
                    selectedDateAttendance.checkOutTime
                      ? 'Completed'
                      : 'In progress'
                  }
                  tone={selectedDateAttendance.checkOutTime ? 'emerald' : 'amber'}
                />
              </div>

              {(selectedDateAttendance.checkInLatitude != null ||
                selectedDateAttendance.checkOutLatitude != null) && (
                <div className="space-y-1 text-[11px] text-gray-600">
                  {selectedDateAttendance.checkInLatitude != null &&
                    selectedDateAttendance.checkInLongitude != null && (
                      <a
                        href={`https://www.google.com/maps?q=${selectedDateAttendance.checkInLatitude},${selectedDateAttendance.checkInLongitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="block text-blue-600 hover:underline"
                      >
                        📍 Check-in:{' '}
                        {selectedDateAttendance.checkInLatitude.toFixed(4)},{' '}
                        {selectedDateAttendance.checkInLongitude.toFixed(4)}
                        {selectedDateAttendance.checkInAccuracy != null &&
                          ` · ±${Math.round(selectedDateAttendance.checkInAccuracy)}m`}
                      </a>
                    )}
                  {selectedDateAttendance.checkOutLatitude != null &&
                    selectedDateAttendance.checkOutLongitude != null && (
                      <a
                        href={`https://www.google.com/maps?q=${selectedDateAttendance.checkOutLatitude},${selectedDateAttendance.checkOutLongitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="block text-blue-600 hover:underline"
                      >
                        📍 Check-out:{' '}
                        {selectedDateAttendance.checkOutLatitude.toFixed(4)},{' '}
                        {selectedDateAttendance.checkOutLongitude.toFixed(4)}
                        {selectedDateAttendance.checkOutAccuracy != null &&
                          ` · ±${Math.round(selectedDateAttendance.checkOutAccuracy)}m`}
                      </a>
                    )}
                </div>
              )}

              {(selectedDateAttendance.checkInSelfieUrl ||
                selectedDateAttendance.checkOutSelfieUrl) && (
                <div className="grid grid-cols-2 gap-2">
                  {selectedDateAttendance.checkInSelfieUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewImage(selectedDateAttendance.checkInSelfieUrl!)
                      }
                      className="group"
                    >
                      <p className="text-[10px] text-gray-500 mb-1">Check-in selfie</p>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={selectedDateAttendance.checkInSelfieUrl}
                        alt="Check-in"
                        className="w-full h-32 object-cover rounded border border-emerald-200 group-hover:opacity-90"
                      />
                    </button>
                  )}
                  {selectedDateAttendance.checkOutSelfieUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewImage(selectedDateAttendance.checkOutSelfieUrl!)
                      }
                      className="group"
                    >
                      <p className="text-[10px] text-gray-500 mb-1">Check-out selfie</p>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={selectedDateAttendance.checkOutSelfieUrl}
                        alt="Check-out"
                        className="w-full h-32 object-cover rounded border border-emerald-200 group-hover:opacity-90"
                      />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {selectedDate && !selectedDateAttendance && (
            <div className="border border-gray-200 rounded-lg p-3 bg-gray-50 text-center">
              <p className="text-xs text-gray-500">
                No attendance record for{' '}
                {selectedDate.toLocaleDateString('en-IN', {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                })}
              </p>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="border border-gray-200 rounded p-2 bg-white">
              <p className="text-gray-500">Days Attended</p>
              <p className="text-lg font-bold text-green-600">{attendance.length}</p>
            </div>
            <div className="border border-gray-200 rounded p-2 bg-white">
              <p className="text-gray-500">
                {activeRange ? 'In Range' : 'This Month'}
              </p>
              <p className="text-lg font-bold text-blue-600">{percent}%</p>
            </div>
            <div className="border border-gray-200 rounded p-2 bg-white">
              <p className="text-gray-500">Total Hours</p>
              <p className="text-lg font-bold text-indigo-600">
                {formatHours(totalHoursInScope)}
              </p>
            </div>
          </div>

          {activeRange && rangeRecords.length > 0 && (
            <div className="rounded-lg border border-gray-200 bg-white">
              <div className="px-3 py-2 border-b border-gray-100 flex items-center justify-between">
                <p className="text-xs font-semibold text-gray-700">
                  Attendance in range
                </p>
                <span className="text-[11px] text-gray-500">
                  {rangeRecords.length} record{rangeRecords.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-gray-100">
                {rangeRecords.map((rec) => {
                  const dayDate = parseDateInput(rec.dateString) ?? rec.checkInTime.toDate();
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      onClick={() => setSelectedDate(dayDate)}
                      className="w-full px-3 py-2 text-left hover:bg-gray-50 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-gray-800">
                          {dayDate.toLocaleDateString('en-IN', {
                            weekday: 'short',
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </p>
                        <p className="text-[11px] text-gray-500 truncate">
                          In {formatTime(rec.checkInTime)} ·{' '}
                          {rec.checkOutTime ? `Out ${formatTime(rec.checkOutTime)}` : 'Not checked out'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`inline-block w-2 h-2 rounded-full mr-1 align-middle ${
                            rec.checkOutTime ? 'bg-emerald-500' : 'bg-amber-500'
                          }`}
                        />
                        <span className="text-[11px] font-semibold text-gray-700">
                          {formatHours(rec.hoursWorked)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {activeRange && rangeRecords.length === 0 && (
            <div className="rounded-lg border border-dashed border-gray-200 bg-gray-50 px-3 py-6 text-center text-xs text-gray-500">
              No attendance records in this range.
            </div>
          )}
        </div>
      )}

      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setPreviewImage(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewImage}
            alt="Selfie preview"
            className="max-h-[90vh] max-w-[90vw] object-contain rounded-lg"
          />
          <button
            type="button"
            onClick={() => setPreviewImage(null)}
            className="absolute top-4 right-4 text-white text-3xl"
            aria-label="Close preview"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}

function QuickRangeBtn({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-md border border-gray-200 bg-white px-2 py-1 text-[11px] text-gray-600 hover:bg-gray-100"
    >
      {label}
    </button>
  );
}

function DetailTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: 'emerald' | 'amber' | 'blue';
}) {
  const toneClass: Record<typeof tone, string> = {
    emerald: 'bg-white border-emerald-200 text-emerald-700',
    amber: 'bg-white border-amber-200 text-amber-700',
    blue: 'bg-white border-blue-200 text-blue-700',
  };
  return (
    <div className={`rounded-md border px-2 py-1.5 ${toneClass[tone]}`}>
      <p className="text-[10px] uppercase tracking-wide text-gray-500">{label}</p>
      <p className="text-sm font-semibold mt-0.5">{value}</p>
    </div>
  );
}
