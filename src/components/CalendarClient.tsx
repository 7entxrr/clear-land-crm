'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  getEvents,
  createEvent,
  updateEvent,
  deleteEvent,
  type CalendarEvent,
  type EventColor,
} from '@/lib/firestore/events';
import { getAttendance, type AttendanceRecord } from '@/lib/firestore/attendance';
import { getTasks, type Task } from '@/lib/firestore/tasks';
import { getBookings, type Booking } from '@/lib/firestore/bookings';

type ViewMode = 'month' | 'week' | 'day' | 'list';

const pad2 = (n: number) => String(n).padStart(2, '0');
const toKey = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

const startOfMonthGrid = (year: number, monthIndex: number) => {
  const first = new Date(year, monthIndex, 1);
  const day = first.getDay(); // 0..6 Sun..Sat
  return new Date(year, monthIndex, 1 - day);
};

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const startOfWeek = (d: Date) => {
  const day = d.getDay();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
};

const getWeekDays = (d: Date) => {
  const start = startOfWeek(d);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
};

const colorClass: Record<CalendarEvent['color'], string> = {
  blue: 'bg-blue-100 text-blue-800 border-blue-200',
  green: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  orange: 'bg-orange-100 text-orange-800 border-orange-200',
  purple: 'bg-purple-100 text-purple-800 border-purple-200',
  red: 'bg-rose-100 text-rose-800 border-rose-200',
};

export default function CalendarClient() {
  const router = useRouter();
  const today = useMemo(() => new Date(), []);
  const [cursor, setCursor] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [view, setView] = useState<ViewMode>('month');
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [leads, setLeads] = useState<Task[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    date: '',
    endDate: '',
    color: 'blue' as EventColor,
    allDay: false,
    description: '',
    location: '',
  });

  const load = async () => {
    try {
      const [eventsData, attendanceData, tasksData, bookingsData] = await Promise.all([
        getEvents(),
        getAttendance(),
        getTasks(),
        getBookings(),
      ]);
      setEvents(eventsData);
      setAttendance(attendanceData);
      // Keep only leads with an intentionally set schedule date (not auto-set at creation)
      setLeads(tasksData.filter(t =>
        t.dueDate && t.createdAt && Math.abs(t.dueDate.seconds - t.createdAt.seconds) > 5
      ));
      setBookings(bookingsData.filter(b => b.visitDate !== null));
    } catch (err: unknown) {
      setFetchError((err as Error).message ?? 'Failed to load data');
    }
  };

  useEffect(() => { load(); }, []);

  const viewTitle = useMemo(() => {
    if (view === 'month') {
      return cursor.toLocaleString(undefined, { month: 'long', year: 'numeric' }).toUpperCase();
    } else if (view === 'week') {
      const weekStart = startOfWeek(cursor);
      const weekEnd = addDays(weekStart, 6);
      return `${weekStart.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} - ${weekEnd.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
    } else if (view === 'day') {
      return cursor.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    } else {
      return 'ALL EVENTS';
    }
  }, [cursor, view]);

  const gridStart = useMemo(() => startOfMonthGrid(cursor.getFullYear(), cursor.getMonth()), [cursor]);

  const days = useMemo(() => Array.from({ length: 42 }, (_, i) => addDays(gridStart, i)), [gridStart]);

  const weekDays = useMemo(() => getWeekDays(cursor), [cursor]);

  const handlePrevious = () => {
    if (view === 'month') {
      setCursor((d) => new Date(d.getFullYear(), d.getMonth() - 1, 1));
    } else if (view === 'week') {
      setCursor((d) => addDays(d, -7));
    } else if (view === 'day') {
      setCursor((d) => addDays(d, -1));
    }
  };

  const handleNext = () => {
    if (view === 'month') {
      setCursor((d) => new Date(d.getFullYear(), d.getMonth() + 1, 1));
    } else if (view === 'week') {
      setCursor((d) => addDays(d, 7));
    } else if (view === 'day') {
      setCursor((d) => addDays(d, 1));
    }
  };

  const handleToday = () => {
    const now = new Date();
    if (view === 'month') {
      setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
    } else {
      setCursor(now);
    }
  };

  const legend = [
    { label: 'New Event Planning', color: 'bg-emerald-500' },
    { label: 'Meeting', color: 'bg-blue-500' },
    { label: 'Lead Follow-up', color: 'bg-orange-500' },
    { label: 'Site Visit (Booking)', color: 'bg-purple-500' },
    { label: 'Employee Check-in', color: 'bg-rose-500' },
  ];

  const eventsByDay = useMemo(() => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const map = new Map<string, any[]>();
    for (const e of events) {
      const key = toKey(e.date.toDate());
      map.set(key, [...(map.get(key) ?? []), { ...e, type: 'event' }]);
    }

    // Attendance check-ins
    for (const record of attendance) {
      const key = toKey(record.date.toDate());
      const attendanceEvent = {
        id: record.id,
        title: `✓ ${record.name} - Checked In`,
        date: record.date,
        color: 'green' as EventColor,
        allDay: false,
        description: `${record.department} • ${record.role}`,
        location: `Lat: ${record.latitude?.toFixed(4)}, Lng: ${record.longitude?.toFixed(4)}`,
        type: 'attendance',
      };
      map.set(key, [...(map.get(key) ?? []), attendanceEvent]);
    }

    // Lead schedule dates
    for (const lead of leads) {
      if (!lead.dueDate) continue;
      const key = toKey(lead.dueDate.toDate());
      const time = lead.dueDate.toDate().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      const leadEvent = {
        id: `lead-${lead.id}`,
        title: `📞 ${lead.title}`,
        date: lead.dueDate,
        color: 'orange' as EventColor,
        allDay: false,
        description: `${time} · ${lead.source ?? ''} · ${lead.assigneeName ?? 'Unassigned'}`,
        location: lead.phoneNumber ?? '',
        type: 'lead',
      };
      map.set(key, [...(map.get(key) ?? []), leadEvent]);
    }

    // Booking visit dates
    for (const booking of bookings) {
      if (!booking.visitDate) continue;
      const key = toKey(booking.visitDate.toDate());
      const time = booking.visitDate.toDate().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
      const bookingEvent = {
        id: `booking-${booking.id}`,
        title: `🏠 ${booking.clientName}`,
        date: booking.visitDate,
        color: 'purple' as EventColor,
        allDay: false,
        description: `${time} · ${booking.propertyTitle} · ${booking.agentName ?? 'No agent'}`,
        location: booking.clientPhone ?? '',
        type: 'booking',
      };
      map.set(key, [...(map.get(key) ?? []), bookingEvent]);
    }

    return map;
  }, [events, attendance, leads, bookings]);

  const openAdd = (date?: Date) => {
    setEditingId(null);
    setSelectedDate(date || null);
    setForm({
      title: '',
      date: date ? date.toISOString().slice(0, 10) : '',
      endDate: '',
      color: 'blue',
      allDay: false,
      description: '',
      location: '',
    });
    setShowModal(true);
  };

  const openEdit = (event: CalendarEvent) => {
    setEditingId(event.id);
    setSelectedDate(event.date.toDate());
    setForm({
      title: event.title,
      date: event.date.toDate().toISOString().slice(0, 10),
      endDate: event.endDate ? event.endDate.toDate().toISOString().slice(0, 10) : '',
      color: event.color,
      allDay: event.allDay,
      description: event.description || '',
      location: event.location || '',
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.title.trim() || !form.date) return;
    setSaving(true);
    try {
      const { date, endDate, ...rest } = form;
      const payload = {
        ...rest,
        date: { toDate: () => new Date(date) } as any,
        endDate: endDate ? { toDate: () => new Date(endDate) } as any : null,
      };
      if (editingId) {
        await updateEvent(editingId, payload);
      } else {
        await createEvent(payload);
      }
      await load();
      setShowModal(false);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteEvent(id);
    setDeleteId(null);
    await load();
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
      {fetchError && (
        <div className="m-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
          {fetchError}
        </div>
      )}
      <div className="flex flex-col xl:flex-row">
        {/* Main calendar */}
        <div className="flex-1 border-b xl:border-b-0 xl:border-r border-gray-200">
          <div className="p-4 border-b border-gray-200 bg-white">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePrevious}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-700"
                  aria-label="Previous"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-700"
                  aria-label="Next"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={handleToday}
                  className="ml-2 px-3 h-9 inline-flex items-center justify-center rounded-lg border border-gray-200 hover:bg-gray-50 text-sm text-gray-700"
                >
                  Today
                </button>
              </div>

              <div className="text-center">
                <p className="text-sm font-semibold text-gray-900">{viewTitle}</p>
              </div>

              <div className="flex items-center justify-end">
                <div className="inline-flex rounded-lg bg-gray-100 p-1">
                  {(['month', 'week', 'day', 'list'] as ViewMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setView(m)}
                      className={`px-3 py-1.5 text-xs rounded-md ${
                        view === m ? 'bg-gray-900 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900'
                      }`}
                    >
                      {m[0]!.toUpperCase() + m.slice(1)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* View Content */}
          {view === 'month' && (
            <div className="overflow-x-auto">
              <div className="min-w-[920px]">
                <div className="grid grid-cols-7 border-b border-gray-200 bg-gray-50">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                    <div key={d} className="px-3 py-2 text-xs font-semibold text-gray-600 border-r last:border-r-0 border-gray-200">
                      {d}
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7">
                  {days.map((d, idx) => {
                    const inMonth = d.getMonth() === cursor.getMonth();
                    const isToday = sameDay(d, today);
                    const key = toKey(d);
                    const dayEvents = eventsByDay.get(key) ?? [];

                    return (
                      <div
                        key={`${key}-${idx}`}
                        onClick={() => inMonth && openAdd(d)}
                        className={`h-28 border-r border-b border-gray-200 last:border-r-0 p-2 relative cursor-pointer hover:bg-blue-50/30 transition-colors ${
                          inMonth ? 'bg-white' : 'bg-gray-50/40'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className={`text-xs font-semibold ${
                              inMonth ? 'text-gray-800' : 'text-gray-400'
                            } ${isToday ? 'px-2 py-0.5 rounded bg-gray-900 text-white' : ''}`}
                          >
                            {d.getDate()}
                          </span>
                        </div>

                        <div className="mt-2 space-y-1">
                          {dayEvents.slice(0, 2).map((e) => (
                            <div
                              key={e.id}
                              onClick={(ev) => { ev.stopPropagation(); if (e.type === 'event') openEdit(e as CalendarEvent); else if (e.type === 'lead') setSelectedLeadId(e.id.replace('lead-', '')); else if (e.type === 'booking') setSelectedBookingId(e.id.replace('booking-', '')); }}
                              className={`text-[11px] px-2 py-1 rounded border ${colorClass[e.color as EventColor] ?? colorClass.blue} truncate cursor-pointer hover:opacity-80`}
                              title={e.title}
                            >
                              {e.title}
                            </div>
                          ))}
                          {dayEvents.length > 2 ? (
                            <div className="text-[11px] text-gray-500">+{dayEvents.length - 2} more</div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {view === 'week' && (
            <div className="overflow-x-auto">
              <div className="min-w-[920px]">
                <div className="grid grid-cols-7 border-b border-gray-200 bg-gray-50">
                  {weekDays.map((d) => (
                    <div key={toKey(d)} className="px-3 py-2 text-xs font-semibold text-gray-600 border-r last:border-r-0 border-gray-200 text-center">
                      <div>{d.toLocaleDateString(undefined, { weekday: 'short' })}</div>
                      <div className={`text-sm ${sameDay(d, today) ? 'text-blue-600 font-bold' : 'text-gray-800'}`}>
                        {d.getDate()}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-7">
                  {weekDays.map((d) => {
                    const key = toKey(d);
                    const dayEvents = eventsByDay.get(key) ?? [];

                    return (
                      <div
                        key={key}
                        onClick={() => openAdd(d)}
                        className="min-h-[400px] border-r border-b border-gray-200 last:border-r-0 p-2 cursor-pointer hover:bg-blue-50/30 transition-colors"
                      >
                        <div className="space-y-2">
                          {dayEvents.map((e) => (
                            <div
                              key={e.id}
                              onClick={(ev) => { ev.stopPropagation(); if (e.type === 'event') openEdit(e as CalendarEvent); else if (e.type === 'lead') setSelectedLeadId(e.id.replace('lead-', '')); else if (e.type === 'booking') setSelectedBookingId(e.id.replace('booking-', '')); }}
                              className={`text-xs px-2 py-2 rounded border ${colorClass[e.color as EventColor] ?? colorClass.blue} cursor-pointer hover:opacity-80`}
                              title={e.title}
                            >
                              <div className="font-medium truncate">{e.title}</div>
                              {e.description && <div className="text-[10px] opacity-75 truncate">{e.description}</div>}
                            </div>
                          ))}
                          {dayEvents.length === 0 && (
                            <div className="text-xs text-gray-400 text-center pt-4">No events</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {view === 'day' && (
            <div className="p-4">
              <div className="space-y-3">
                {events
                  .filter(e => sameDay(e.date.toDate(), cursor))
                  .map((e) => (
                    <div
                      key={e.id}
                      onClick={() => openEdit(e)}
                      className={`p-4 rounded-lg border cursor-pointer hover:opacity-80 transition-colors ${colorClass[e.color]}`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <h4 className="font-semibold text-sm">{e.title}</h4>
                          {e.description && <p className="text-xs mt-1 opacity-75">{e.description}</p>}
                          {e.location && <p className="text-xs mt-1 opacity-75">📍 {e.location}</p>}
                        </div>
                        {e.allDay && <span className="text-xs px-2 py-1 rounded bg-white/20">All Day</span>}
                      </div>
                    </div>
                  ))}
                {events.filter(e => sameDay(e.date.toDate(), cursor)).length === 0 && (
                  <div className="text-center py-12 text-gray-400">
                    <p className="text-sm">No events for this day</p>
                    <button onClick={() => openAdd(cursor)} className="mt-2 text-blue-600 hover:text-blue-700 text-sm">
                      + Add an event
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {view === 'list' && (
            <div className="p-4">
              <div className="space-y-3">
                {events
                  .sort((a, b) => a.date.toDate().getTime() - b.date.toDate().getTime())
                  .map((e) => (
                    <div
                      key={e.id}
                      onClick={() => openEdit(e)}
                      className={`p-4 rounded-lg border cursor-pointer hover:opacity-80 transition-colors ${colorClass[e.color]}`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <h4 className="font-semibold text-sm">{e.title}</h4>
                            {e.allDay && <span className="text-xs px-2 py-0.5 rounded bg-white/20">All Day</span>}
                          </div>
                          <p className="text-xs mt-1 opacity-75">
                            {e.date.toDate().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                          </p>
                          {e.description && <p className="text-xs mt-1 opacity-75">{e.description}</p>}
                          {e.location && <p className="text-xs mt-1 opacity-75">📍 {e.location}</p>}
                        </div>
                      </div>
                    </div>
                  ))}
                {events.length === 0 && (
                  <div className="text-center py-12 text-gray-400">
                    <p className="text-sm">No events yet</p>
                    <button onClick={() => openAdd()} className="mt-2 text-blue-600 hover:text-blue-700 text-sm">
                      + Add your first event
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right sidebar */}
        <aside className="w-full xl:w-[360px] bg-white">
          <div className="p-4 border-b border-gray-200">
            <button 
              onClick={() => openAdd()}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-lg text-sm font-semibold shadow-sm"
            >
              + Create New Event
            </button>
            <p className="text-xs text-gray-500 mt-3">
              Click a day cell to add an event
            </p>

            <div className="mt-4 space-y-2">
              {legend.map((l) => (
                <div key={l.label} className="flex items-center gap-2 text-sm">
                  <span className={`w-2.5 h-2.5 rounded-full ${l.color}`} />
                  <span className="text-sm text-gray-700">{l.label}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="p-4">
            <div className="rounded-xl border border-gray-200 bg-gray-50/40 p-4">
              <p className="text-sm font-semibold text-gray-900">Tip</p>
              <p className="text-xs text-gray-500 mt-1">
                Click a day cell to add an event. Click on an event to edit it.
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">{editingId ? 'Edit Event' : 'Add Event'}</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Title *</label>
                <input 
                  value={form.title} 
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} 
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                  placeholder="Event title" 
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Date *</label>
                  <input 
                    type="date" 
                    value={form.date} 
                    onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} 
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">End Date</label>
                  <input 
                    type="date" 
                    value={form.endDate} 
                    onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))} 
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">Color</label>
                  <select 
                    value={form.color} 
                    onChange={(e) => setForm((f) => ({ ...f, color: e.target.value as EventColor }))} 
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {['blue', 'green', 'orange', 'purple', 'red'].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="flex items-center pt-6">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={form.allDay} 
                      onChange={(e) => setForm((f) => ({ ...f, allDay: e.target.checked }))} 
                      className="w-4 h-4 rounded border-gray-300" 
                    />
                    <span className="text-sm text-gray-700">All Day</span>
                  </label>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Description</label>
                <textarea 
                  value={form.description} 
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} 
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 h-20 resize-none" 
                  placeholder="Optional description" 
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Location</label>
                <input 
                  value={form.location} 
                  onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))} 
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" 
                  placeholder="Optional location" 
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button 
                onClick={() => setShowModal(false)} 
                className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              {editingId && (
                <button 
                  onClick={() => setDeleteId(editingId)} 
                  className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700"
                >
                  Delete
                </button>
              )}
              <button 
                onClick={handleSave} 
                disabled={saving || !form.title.trim() || !form.date} 
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Saving…' : editingId ? 'Update' : 'Add Event'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm mx-4 p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Delete Event?</h3>
            <p className="text-sm text-gray-500 mb-6">This action cannot be undone.</p>
            <div className="flex justify-end gap-3">
              <button 
                onClick={() => setDeleteId(null)} 
                className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Cancel
              </button>
              <button 
                onClick={() => handleDelete(deleteId)} 
                className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Booking Detail Modal */}
      {selectedBookingId && (() => {
        const booking = bookings.find(b => b.id === selectedBookingId);
        if (!booking) return null;
        const visitDate = booking.visitDate?.toDate();
        const statusColors: Record<string, string> = {
          'Confirmed': 'bg-green-100 text-green-700',
          'Pending': 'bg-yellow-100 text-yellow-700',
          'Cancelled': 'bg-red-100 text-red-700',
          'Completed': 'bg-blue-100 text-blue-700',
        };
        const statusColor = statusColors[booking.status] ?? 'bg-gray-100 text-gray-700';
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setSelectedBookingId(null)}>
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4" onClick={e => e.stopPropagation()}>
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-gray-900">{booking.clientName}</h3>
                    <p className="text-xs text-gray-500">Site Visit Booking</p>
                  </div>
                </div>
                <button onClick={() => setSelectedBookingId(null)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Body */}
              <div className="px-6 py-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-400 mb-1">Phone</p>
                    <p className="text-sm font-medium text-gray-800">{booking.clientPhone || '—'}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-400 mb-1">Property</p>
                    <p className="text-sm font-medium text-gray-800 truncate">{booking.propertyTitle || '—'}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-400 mb-1">Agent</p>
                    <p className="text-sm font-medium text-gray-800">{booking.agentName || 'Unassigned'}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-400 mb-1">Amount</p>
                    <p className="text-sm font-medium text-gray-800">₹{booking.amount?.toLocaleString('en-IN') ?? '—'}</p>
                  </div>
                </div>

                <div className="bg-purple-50 border border-purple-100 rounded-lg p-3 flex items-center gap-3">
                  <svg className="w-5 h-5 text-purple-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <div>
                    <p className="text-xs text-purple-600 font-medium">Visit Scheduled For</p>
                    <p className="text-sm font-semibold text-purple-800">
                      {visitDate?.toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) ?? '—'}
                    </p>
                  </div>
                </div>

                {booking.notes && (
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-400 mb-1">Notes</p>
                    <p className="text-sm text-gray-700">{booking.notes}</p>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500">Status:</span>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${statusColor}`}>{booking.status}</span>
                </div>
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between gap-3">
                <button
                  onClick={() => setSelectedBookingId(null)}
                  className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700"
                >
                  Close
                </button>
                <button
                  onClick={() => { setSelectedBookingId(null); router.push('/bookings'); }}
                  className="flex items-center gap-2 px-4 py-2 text-sm bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-medium transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                  </svg>
                  Go to Bookings
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Lead Detail Modal */}
      {selectedLeadId && (() => {
        const lead = leads.find(l => l.id === selectedLeadId);
        if (!lead) return null;
        const scheduleDate = lead.dueDate?.toDate();
        const statusColors: Record<string, string> = {
          'Open': 'bg-green-100 text-green-700',
          'Called': 'bg-blue-100 text-blue-700',
          'Site Visit': 'bg-indigo-100 text-indigo-700',
          'Booked': 'bg-purple-100 text-purple-700',
          'Not Interested': 'bg-red-100 text-red-700',
          'Untouched': 'bg-orange-100 text-orange-700',
        };
        const statusColor = statusColors[lead.status] ?? 'bg-gray-100 text-gray-700';
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setSelectedLeadId(null)}>
            <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4" onClick={e => e.stopPropagation()}>
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-gray-900">{lead.title}</h3>
                    <p className="text-xs text-gray-500">Scheduled Lead</p>
                  </div>
                </div>
                <button onClick={() => setSelectedLeadId(null)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Body */}
              <div className="px-6 py-4 space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-400 mb-1">Phone</p>
                    <p className="text-sm font-medium text-gray-800">{lead.phoneNumber || '—'}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-400 mb-1">Source</p>
                    <p className="text-sm font-medium text-gray-800">{lead.source || '—'}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-400 mb-1">Assigned To</p>
                    <p className="text-sm font-medium text-gray-800">{lead.assigneeName || 'Unassigned'}</p>
                  </div>
                  <div className="bg-gray-50 rounded-lg p-3">
                    <p className="text-xs text-gray-400 mb-1">Stage</p>
                    <p className="text-sm font-medium text-gray-800">{lead.stage || 'New'}</p>
                  </div>
                </div>

                <div className="bg-orange-50 border border-orange-100 rounded-lg p-3 flex items-center gap-3">
                  <svg className="w-5 h-5 text-orange-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <div>
                    <p className="text-xs text-orange-600 font-medium">Scheduled For</p>
                    <p className="text-sm font-semibold text-orange-800">
                      {scheduleDate?.toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) ?? '—'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500">Status:</span>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${statusColor}`}>{lead.status}</span>
                </div>
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between gap-3">
                <button
                  onClick={() => setSelectedLeadId(null)}
                  className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 text-gray-700"
                >
                  Close
                </button>
                <button
                  onClick={() => { setSelectedLeadId(null); router.push('/leads'); }}
                  className="flex items-center gap-2 px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 8l4 4m0 0l-4 4m4-4H3" />
                  </svg>
                  Go to Leads
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

