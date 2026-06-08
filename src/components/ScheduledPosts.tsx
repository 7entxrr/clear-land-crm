'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  getScheduledPosts,
  createScheduledPost,
  deleteScheduledPost,
  type ScheduledPost,
} from '@/lib/firestore/scheduledPosts';
import { getConnectedAccounts, type InstagramAccount } from '@/lib/instagram';

type TabFilter = 'all' | 'scheduled' | 'posted' | 'failed';

const TABS: { label: string; value: TabFilter }[] = [
  { label: 'All',      value: 'all' },
  { label: 'Upcoming', value: 'scheduled' },
  { label: 'Posted',   value: 'posted' },
  { label: 'Failed',   value: 'failed' },
];

const STATUS_META: Record<string, { label: string; bg: string; text: string; dot: string }> = {
  scheduled: { label: 'Scheduled', bg: 'bg-amber-50',   text: 'text-amber-700',   dot: 'bg-amber-400' },
  posting:   { label: 'Posting…',  bg: 'bg-blue-50',    text: 'text-blue-700',    dot: 'bg-blue-400 animate-pulse' },
  posted:    { label: 'Posted',    bg: 'bg-emerald-50', text: 'text-emerald-700', dot: 'bg-emerald-500' },
  failed:    { label: 'Failed',    bg: 'bg-red-50',     text: 'text-red-600',     dot: 'bg-red-400' },
};

const PROPERTY_TYPES = [
  'Residential Plot', 'Commercial Plot', 'Apartment', 'Villa',
  'Independent House', 'Office Space', 'Shop', 'Warehouse', 'Land', 'Farm House',
];

function timeUntil(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  if (diff <= 0) return 'Due now';
  const mins  = Math.floor(diff / 60000);
  const hours = Math.floor(mins / 60);
  const days  = Math.floor(hours / 24);
  if (days  > 0) return `in ${days}d ${hours % 24}h`;
  if (hours > 0) return `in ${hours}h ${mins % 60}m`;
  return `in ${mins}m`;
}

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
}

const inputCls = "w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-purple-500 transition-colors";

export default function ScheduledPosts() {
  const [posts, setPosts]       = useState<ScheduledPost[]>([]);
  const [loading, setLoading]   = useState(true);
  const [tab, setTab]           = useState<TabFilter>('all');
  const [accounts, setAccounts] = useState<InstagramAccount[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [deleteId, setDeleteId]   = useState<string | null>(null);
  const [saving, setSaving]     = useState(false);
  const [saveError, setSaveError] = useState('');

  // Form state
  const [imageFile, setImageFile]       = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [caption, setCaption]           = useState('');
  const [propertyType, setPropertyType] = useState('');
  const [propertyLink, setPropertyLink] = useState('');
  const [schedDate, setSchedDate]       = useState('');
  const [schedTime, setSchedTime]       = useState('09:00');
  const [selectedIds, setSelectedIds]   = useState<string[]>([]);

  const load = async () => {
    setLoading(true);
    try { setPosts(await getScheduledPosts()); }
    finally { setLoading(false); }
  };

  useEffect(() => {
    load();
    setAccounts(getConnectedAccounts());
  }, []);

  const filtered = useMemo(() => {
    if (tab === 'all')       return posts;
    if (tab === 'scheduled') return posts.filter((p) => p.status === 'scheduled' || p.status === 'posting');
    return posts.filter((p) => p.status === tab);
  }, [posts, tab]);

  const tabCount = (t: TabFilter) => {
    if (t === 'all')       return posts.length;
    if (t === 'scheduled') return posts.filter((p) => p.status === 'scheduled' || p.status === 'posting').length;
    return posts.filter((p) => p.status === t).length;
  };

  const openModal = () => {
    setImageFile(null); setImagePreview(null);
    setCaption(''); setPropertyType(''); setPropertyLink('');
    setSchedDate(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
    setSchedTime('09:00');
    setSelectedIds(accounts.length === 1 ? [accounts[0].id] : []);
    setSaveError('');
    setShowModal(true);
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    const reader = new FileReader();
    reader.onloadend = () => setImagePreview(reader.result as string);
    reader.readAsDataURL(file);
  };

  const toggleAccount = (id: string) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]
    );

  const handleSchedule = async () => {
    if (!imageFile || selectedIds.length === 0 || !schedDate) return;
    setSaving(true); setSaveError('');
    try {
      // Upload image
      const fd = new FormData();
      fd.append('files', imageFile);
      const uploadRes = await fetch('/api/upload', { method: 'POST', body: fd });
      if (!uploadRes.ok) throw new Error('Image upload failed');
      const uploadData = await uploadRes.json();
      const imageUrl = uploadData.files?.[0]?.url;
      if (!imageUrl) throw new Error('No image URL returned');

      // Build full caption
      let fullCaption = caption;
      if (propertyType) fullCaption = `🏠 ${propertyType}\n\n${fullCaption}`;
      if (propertyLink)  fullCaption = `${fullCaption}\n\n🔗 ${propertyLink}`;

      // Snapshot selected accounts (with tokens) into the document
      const postAccounts = accounts
        .filter((a) => selectedIds.includes(a.id))
        .map((a) => ({
          id: a.id,
          username: a.username,
          accessToken: a.accessToken,
          userId: a.userId,
          ...(a.profilePicture && { profilePicture: a.profilePicture }),
        }));

      const scheduledAt = new Date(`${schedDate}T${schedTime}:00`).toISOString();

      await createScheduledPost({
        imageUrl,
        caption: fullCaption,
        propertyType,
        propertyLink,
        accounts: postAccounts,
        scheduledAt,
        status: 'scheduled',
      });

      await load();
      setShowModal(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to schedule post');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteScheduledPost(id);
    setDeleteId(null);
    await load();
  };

  const canSchedule = !!imageFile && selectedIds.length > 0 && !!schedDate;

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">

      {/* Header */}
      <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
            <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
          <div>
            <h2 className="text-base font-semibold text-gray-900">Scheduled Posts</h2>
            <p className="text-xs text-gray-400">{posts.length} post{posts.length !== 1 ? 's' : ''} total</p>
          </div>
        </div>
        <button
          onClick={openModal}
          disabled={accounts.length === 0}
          title={accounts.length === 0 ? 'Connect an Instagram account first' : ''}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" />
          </svg>
          Schedule Post
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex items-center gap-1 px-6 border-b border-gray-100 overflow-x-auto">
        {TABS.map((t) => {
          const active = tab === t.value;
          return (
            <button
              key={t.value}
              onClick={() => setTab(t.value)}
              className={`flex items-center gap-1.5 px-3 py-3 text-xs font-medium whitespace-nowrap border-b-2 transition-colors -mb-px ${
                active ? 'border-purple-500 text-purple-600' : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              {t.label}
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] leading-none ${active ? 'bg-purple-500 text-white' : 'bg-gray-200 text-gray-600'}`}>
                {tabCount(t.value)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="p-6">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-sm text-gray-400">
            <svg className="w-5 h-5 animate-spin mr-2 text-purple-400" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Loading…
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16">
            <div className="w-14 h-14 rounded-2xl bg-gray-100 flex items-center justify-center">
              <svg className="w-7 h-7 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            </div>
            <div className="text-center">
              <p className="text-sm font-medium text-gray-600">
                {tab === 'all' ? 'No posts scheduled yet' : `No ${tab} posts`}
              </p>
              <p className="text-xs text-gray-400 mt-0.5">
                {accounts.length === 0 ? 'Connect an Instagram account first' : 'Click "Schedule Post" to create one'}
              </p>
            </div>
            {tab === 'all' && accounts.length > 0 && (
              <button
                onClick={openModal}
                className="mt-1 px-4 py-2 bg-gradient-to-r from-purple-500 to-pink-500 text-white text-sm rounded-xl hover:from-purple-600 hover:to-pink-600"
              >
                Schedule First Post
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((post) => {
              const sm = STATUS_META[post.status] ?? STATUS_META.scheduled;
              const isPending = post.status === 'scheduled' || post.status === 'posting';
              return (
                <div
                  key={post.id}
                  className="border border-gray-200 rounded-2xl overflow-hidden group hover:shadow-md hover:border-purple-200 transition-all"
                >
                  {/* Image */}
                  <div className="aspect-square bg-gray-100 relative overflow-hidden">
                    {post.imageUrl ? (
                      <img src={post.imageUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <svg className="w-10 h-10 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                      </div>
                    )}
                    {/* Status badge */}
                    <span className={`absolute top-2 left-2 flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium ${sm.bg} ${sm.text}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${sm.dot}`} />
                      {sm.label}
                    </span>
                    {/* Delete button — appears on hover */}
                    <button
                      onClick={() => setDeleteId(post.id)}
                      className="absolute top-2 right-2 w-7 h-7 bg-white/90 rounded-lg flex items-center justify-center text-red-400 hover:text-red-600 shadow-sm opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>

                  {/* Card body */}
                  <div className="p-3 space-y-2.5">
                    {/* Caption */}
                    <p className="text-sm text-gray-800 line-clamp-2 leading-snug min-h-[2.5rem]">
                      {post.caption || <span className="text-gray-400 italic text-xs">No caption</span>}
                    </p>

                    {/* Target accounts */}
                    <div className="flex items-center gap-2">
                      <div className="flex -space-x-2">
                        {post.accounts.slice(0, 4).map((a) =>
                          a.profilePicture ? (
                            <img key={a.id} src={a.profilePicture} alt={a.username} title={`@${a.username}`} className="w-6 h-6 rounded-full ring-2 ring-white" />
                          ) : (
                            <div key={a.id} title={`@${a.username}`} className="w-6 h-6 rounded-full bg-gradient-to-br from-purple-400 to-pink-400 ring-2 ring-white flex items-center justify-center text-white text-[9px] font-bold">
                              {a.username.charAt(0).toUpperCase()}
                            </div>
                          )
                        )}
                        {post.accounts.length > 4 && (
                          <div className="w-6 h-6 rounded-full bg-gray-200 ring-2 ring-white flex items-center justify-center text-gray-600 text-[9px] font-bold">
                            +{post.accounts.length - 4}
                          </div>
                        )}
                      </div>
                      <span className="text-xs text-gray-400">
                        {post.accounts.map((a) => `@${a.username}`).join(', ')}
                      </span>
                    </div>

                    {/* Scheduled time */}
                    <div className="flex items-center justify-between pt-1.5 border-t border-gray-100">
                      <div className="flex items-center gap-1 text-xs text-gray-500">
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                        {fmtTime(post.scheduledAt)}
                      </div>
                      {isPending && (
                        <span className="text-xs font-semibold text-purple-500">{timeUntil(post.scheduledAt)}</span>
                      )}
                    </div>

                    {post.errorMessage && (
                      <p className="text-xs text-red-500 bg-red-50 rounded-lg px-2 py-1 break-words">{post.errorMessage}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ─── Schedule Post Modal ─── */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">

            {/* Modal header */}
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                  <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
                <h3 className="text-base font-semibold text-gray-900">Schedule Instagram Post</h3>
              </div>
              <button onClick={() => setShowModal(false)} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-400">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            {/* Modal body — two columns */}
            <div className="flex overflow-y-auto flex-1">

              {/* Left: image */}
              <div className="w-2/5 p-5 border-r border-gray-100 flex flex-col gap-3 shrink-0">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Image *</p>
                <div className="flex-1 border-2 border-dashed border-gray-200 rounded-xl overflow-hidden hover:border-purple-300 transition-colors">
                  {imagePreview ? (
                    <div className="relative aspect-square">
                      <img src={imagePreview} alt="Preview" className="w-full h-full object-cover" />
                      <button
                        onClick={() => { setImageFile(null); setImagePreview(null); }}
                        className="absolute top-2 right-2 w-7 h-7 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-600 shadow"
                      >
                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
                      </button>
                    </div>
                  ) : (
                    <label htmlFor="sched-img" className="flex flex-col items-center justify-center gap-3 p-8 cursor-pointer h-full min-h-[180px]">
                      <div className="w-12 h-12 rounded-xl bg-gray-100 flex items-center justify-center">
                        <svg className="w-6 h-6 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                      </div>
                      <div className="text-center">
                        <p className="text-xs font-medium text-gray-600">Click to upload</p>
                        <p className="text-[11px] text-gray-400 mt-0.5">JPG · PNG · WEBP</p>
                      </div>
                      <input type="file" accept="image/*" onChange={handleImageSelect} className="hidden" id="sched-img" />
                    </label>
                  )}
                </div>
              </div>

              {/* Right: form */}
              <div className="flex-1 p-5 space-y-4 overflow-y-auto">

                {/* Caption */}
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">Caption</label>
                  <textarea
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Write your Instagram caption…"
                    maxLength={2200}
                    className={`${inputCls} h-24 resize-none`}
                  />
                  <p className="text-[11px] text-gray-400 text-right mt-1">{caption.length}/2200</p>
                </div>

                {/* Property type */}
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">Property Type</label>
                  <select value={propertyType} onChange={(e) => setPropertyType(e.target.value)} className={inputCls}>
                    <option value="">None</option>
                    {PROPERTY_TYPES.map((t) => <option key={t}>{t}</option>)}
                  </select>
                </div>

                {/* Property link */}
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">Property Link</label>
                  <input
                    type="url"
                    value={propertyLink}
                    onChange={(e) => setPropertyLink(e.target.value)}
                    placeholder="https://your-site.com/property/…"
                    className={inputCls}
                  />
                </div>

                {/* Date + Time */}
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">Schedule Date & Time *</label>
                  <div className="flex gap-2">
                    <input
                      type="date"
                      value={schedDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setSchedDate(e.target.value)}
                      className={`flex-1 ${inputCls}`}
                    />
                    <input
                      type="time"
                      value={schedTime}
                      onChange={(e) => setSchedTime(e.target.value)}
                      className={`w-28 ${inputCls}`}
                    />
                  </div>
                </div>

                {/* Account selector */}
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">
                    Post To * <span className="text-gray-400 normal-case font-normal">(select one or more)</span>
                  </label>
                  {accounts.length === 0 ? (
                    <p className="text-xs text-gray-500 bg-gray-50 rounded-xl px-3 py-3">
                      No accounts connected. Add an Instagram account first.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {accounts.map((a) => {
                        const sel = selectedIds.includes(a.id);
                        return (
                          <label
                            key={a.id}
                            className={`flex items-center gap-3 p-2.5 rounded-xl border cursor-pointer transition-colors ${
                              sel ? 'border-purple-300 bg-purple-50' : 'border-gray-200 hover:bg-gray-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={sel}
                              onChange={() => toggleAccount(a.id)}
                              className="w-4 h-4 rounded accent-purple-500"
                            />
                            {a.profilePicture ? (
                              <img src={a.profilePicture} alt={a.username} className="w-7 h-7 rounded-full" />
                            ) : (
                              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-purple-400 to-pink-400 flex items-center justify-center text-white text-xs font-bold shrink-0">
                                {a.username.charAt(0).toUpperCase()}
                              </div>
                            )}
                            <div>
                              <p className="text-sm font-medium text-gray-800">@{a.username}</p>
                              <p className="text-[11px] text-gray-400">Instagram Business</p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>

                {saveError && (
                  <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5 text-sm text-red-600">
                    <svg className="w-4 h-4 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                    {saveError}
                  </div>
                )}
              </div>
            </div>

            {/* Modal footer */}
            <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between bg-gray-50/50 shrink-0">
              <p className="text-xs text-gray-400">Auto-posted by cron at scheduled time</p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm font-medium border border-gray-200 rounded-xl hover:bg-gray-50 text-gray-700"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSchedule}
                  disabled={saving || !canSchedule}
                  className="px-5 py-2 text-sm font-medium bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-xl hover:from-purple-600 hover:to-pink-600 disabled:opacity-50 shadow-sm flex items-center gap-2"
                >
                  {saving ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                      </svg>
                      Scheduling…
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                      Schedule Post
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirm */}
      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6">
            <div className="w-12 h-12 rounded-2xl bg-red-100 flex items-center justify-center mx-auto mb-4">
              <svg className="w-6 h-6 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </div>
            <h3 className="text-base font-semibold text-gray-900 text-center mb-1">Delete Scheduled Post?</h3>
            <p className="text-sm text-gray-500 text-center mb-6">This will cancel the scheduled post permanently.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteId(null)} className="flex-1 px-4 py-2 text-sm border border-gray-200 rounded-xl hover:bg-gray-50 font-medium text-gray-700">Cancel</button>
              <button onClick={() => handleDelete(deleteId)} className="flex-1 px-4 py-2 text-sm bg-red-600 text-white rounded-xl hover:bg-red-700 font-medium">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
