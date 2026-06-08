'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  getProperties,
  createProperty,
  updateProperty,
  deleteProperty,
  type Property,
  type PropertyType,
} from '@/lib/firestore/properties';
import { formatPrice } from '@/lib/properties';
import { resolveExecutive, writeActivityLogSafe } from '@/lib/firestore/writeActivityLog';
import { useAuth } from '@/context/AuthContext';
import { useCompany } from '@/context/CompanyContext';
import { downloadPropertyPdf } from '@/lib/properties/exportPdf';
import PropertyForm, { EMPTY_PROPERTY_FORM, type PropertyFormValues } from '@/components/PropertyForm';

type FeatureFilter = 'All' | 'Spa' | 'Swimming Pool' | 'Parking' | 'Balcony' | 'Fitness Center';

const PropertyGrid = () => {
  const { user } = useAuth();
  const { company } = useCompany();

  const [properties, setProperties] = useState<Property[]>([]);
  const [location, setLocation] = useState('All');
  const [excludedTypes, setExcludedTypes] = useState<Set<PropertyType>>(new Set());
  const [bedroom, setBedroom] = useState<'All' | 2 | 3 | 4 | 5>('All');
  const [bathroom, setBathroom] = useState<'All' | 2 | 3 | 4 | 5>('All');
  const [feature, setFeature] = useState<FeatureFilter>('All');
  const [minPrice, setMinPrice] = useState(0);
  const [maxPrice, setMaxPrice] = useState(100000000);
  const [query, setQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<PropertyFormValues>({ ...EMPTY_PROPERTY_FORM });
  const [saving, setSaving] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);

  const load = () => getProperties().then(setProperties).catch(() => {});
  useEffect(() => { load(); }, []);

  const locations = useMemo(() => ['All', ...Array.from(new Set(properties.map((p) => p.location))).sort()], [properties]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return properties
      .filter((p) => (location === 'All' ? true : p.location === location))
      .filter((p) => !excludedTypes.has(p.type))
      .filter((p) => (bedroom === 'All' ? true : p.bedrooms === bedroom))
      .filter((p) => (bathroom === 'All' ? true : p.bathrooms === bathroom))
      .filter((p) => (feature === 'All' ? true : p.features.includes(feature)))
      .filter((p) => p.price >= minPrice && p.price <= maxPrice)
      .filter((p) => {
        if (!q) return true;
        return [p.title, p.type, p.location].join(' ').toLowerCase().includes(q);
      });
  }, [bathroom, bedroom, feature, location, maxPrice, minPrice, properties, query, excludedTypes]);

  const toggleType = (t: PropertyType) =>
    setExcludedTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...EMPTY_PROPERTY_FORM });
    setImagePreviews([]);
    setShowModal(true);
  };

  const openEdit = (p: Property) => {
    setEditingId(p.id);
    setForm({
      ...EMPTY_PROPERTY_FORM,
      ...p,
      images: p.images ?? [],
      features: p.features ?? [],
      description: p.description ?? '',
    } as PropertyFormValues);
    setImagePreviews(p.images ?? (p.imageUrl ? [p.imageUrl] : []));
    setShowModal(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploading(true);
    try {
      const formData = new FormData();
      Array.from(files).forEach((file) => {
        formData.append('files', file);
      });

      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Upload failed');
      }

      const data = await response.json();
      const newUrls = data.files.map((f: any) => f.url);
      setForm((f) => ({ 
        ...f, 
        images: [...(f.images || []), ...newUrls],
        imageUrl: f.images?.[0] || newUrls[0] || '',
      }));
      setImagePreviews((prev) => [...prev, ...newUrls]);
    } catch (error) {
      console.error('Upload error:', error);
      alert('Failed to upload images. Please try again.');
    } finally {
      setUploading(false);
      // Reset file input
      e.target.value = '';
    }
  };

  const handleRemoveImage = (index: number) => {
    const newImages = imagePreviews.filter((_, i) => i !== index);
    setImagePreviews(newImages);
    setForm((f) => ({
      ...f,
      images: newImages,
      imageUrl: newImages[0] || '',
    }));
  };

  const writePropertyLog = async (
    property: Partial<Property> | PropertyFormValues,
    logsType: string,
    details: string,
    remark = '',
  ) => {
    await writeActivityLogSafe({
      logsType,
      details,
      executive: resolveExecutive(user),
      remark,
      project: property.title || '',
      stage: property.status || '',
      source: property.location || '',
      entityType: 'Property',
    });
  };

  const handleSave = async () => {
    if (!form.title.trim() || !form.location.trim()) return;
    setSaving(true);
    try {
      const payload = stripUndefined(form) as Omit<Property, 'id' | 'createdAt'>;
      if (editingId) {
        const existing = properties.find((p) => p.id === editingId);
        await updateProperty(editingId, payload);
        if (existing && existing.status !== form.status) {
          await writePropertyLog(
            form,
            'Property Stage Changed',
            `Property status changed to ${form.status}: ${form.title}`,
            form.location,
          );
        } else {
          await writePropertyLog(
            form,
            'Property Transferred',
            `Property updated: ${form.title}`,
            form.location,
          );
        }
      } else {
        await createProperty(payload);
        await writePropertyLog(
          form,
          'Property Transferred',
          `New property listed: ${form.title}`,
          form.location,
        );
      }
      await load();
      setShowModal(false);
    } finally {
      setSaving(false);
    }
  };

  // Recursively drop `undefined` values so Firestore won't reject them.
  function stripUndefined<T>(input: T): T {
    if (Array.isArray(input)) {
      return input.map((item) => stripUndefined(item)) as unknown as T;
    }
    if (input && typeof input === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
        if (v === undefined) continue;
        out[k] = stripUndefined(v);
      }
      return out as T;
    }
    return input;
  }

  const handleDelete = async (id: string) => {
    const property = properties.find((p) => p.id === id);
    await deleteProperty(id);
    if (property) {
      await writePropertyLog(
        property,
        'Property Stage Changed',
        `Property removed: ${property.title}`,
        property.location,
      );
    }
    setDeleteId(null);
    await load();
  };

  const statusBadge = (s: string) => {
    const m: Record<string, string> = { Available: 'bg-green-100 text-green-700', Sold: 'bg-red-100 text-red-700', 'Under Contract': 'bg-yellow-100 text-yellow-700', Rented: 'bg-blue-100 text-blue-700' };
    return m[s] ?? 'bg-gray-100 text-gray-700';
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Filters */}
      <aside className="xl:col-span-3">
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-5 sticky top-20">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-gray-800">Filters</h2>
            <button type="button" onClick={() => { setLocation('All'); setExcludedTypes(new Set()); setBedroom('All'); setBathroom('All'); setFeature('All'); setMinPrice(0); setMaxPrice(100000000); setQuery(''); }} className="text-xs text-gray-500 hover:text-gray-700">Reset</button>
          </div>

          <div className="space-y-5">
            <div>
              <p className="text-xs font-semibold text-gray-500 mb-2">LOCATION</p>
              <select value={location} onChange={(e) => setLocation(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                {locations.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>

            <div>
              <p className="text-xs font-semibold text-gray-500 mb-2">PROPERTY TYPE</p>
              <div className="grid grid-cols-4 gap-2">
                {(['Villa', 'Residence', 'Apartment', 'Duplex', 'Plots'] as PropertyType[]).map((t) => (
                  <button key={t} type="button" onClick={() => toggleType(t)} className={`px-2 py-2 rounded-lg text-xs border text-center ${!excludedTypes.has(t) ? 'bg-blue-50 border-blue-200 text-blue-700' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}`} title={t}>{t[0]}</button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-gray-500 mb-2">BEDROOM</p>
              <div className="grid grid-cols-2 gap-2 text-sm">
                {(['All', 2, 3, 4, 5] as const).map((b) => (
                  <label key={String(b)} className="flex items-center gap-2 text-sm text-gray-700">
                    <input type="radio" name="bedroom" checked={bedroom === b} onChange={() => setBedroom(b)} className="w-4 h-4" />
                    <span>{b === 'All' ? 'Select All' : `${b} Bed`}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-gray-500 mb-2">PRICE RANGE</p>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <input type="number" value={minPrice} onChange={(e) => setMinPrice(Number(e.target.value))} className="w-1/2 border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                  <span className="text-xs text-gray-500">to</span>
                  <input type="number" value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))} className="w-1/2 border border-gray-300 rounded-lg px-3 py-2 text-sm" />
                </div>
                <div className="text-[11px] text-gray-500">{formatPrice(minPrice)} – {formatPrice(maxPrice)}</div>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-gray-500 mb-2">BATHROOM</p>
              <div className="grid grid-cols-2 gap-2 text-sm">
                {(['All', 2, 3, 4, 5] as const).map((b) => (
                  <label key={String(b)} className="flex items-center gap-2 text-sm text-gray-700">
                    <input type="radio" name="bathroom" checked={bathroom === b} onChange={() => setBathroom(b)} className="w-4 h-4" />
                    <span>{b === 'All' ? 'Select All' : `${b} Bath`}</span>
                  </label>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-gray-500 mb-2">FEATURES</p>
              <div className="grid grid-cols-2 gap-2 text-sm">
                {(['All', 'Spa', 'Swimming Pool', 'Parking', 'Balcony', 'Fitness Center'] as const).map((f) => (
                  <label key={f} className="flex items-center gap-2 text-sm text-gray-700">
                    <input type="radio" name="feature" checked={feature === f} onChange={() => setFeature(f)} className="w-4 h-4" />
                    <span>{f}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Grid */}
      <section className="xl:col-span-9">
        <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-5 mb-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-gray-900">Properties</h2>
              <p className="text-xs text-gray-500">Showing <span className="font-medium text-gray-700">{filtered.length}</span> of {properties.length} results</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative hidden md:block">
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search here..." className="w-72 border border-gray-300 rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" />
                <svg className="w-5 h-5 text-gray-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              </div>
              <button onClick={openAdd} className="bg-gray-900 hover:bg-black text-white px-4 py-2 rounded-lg text-sm font-medium">Add Property</button>
            </div>
          </div>
        </div>

        {properties.length === 0 && (
          <div className="text-center py-16 text-gray-400 text-sm">No properties yet. Click "Add Property" or seed sample data from the Manage page.</div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-6">
          {filtered.map((p) => (
            <div key={p.id} className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden group">
              <div className="relative">
                {p.images && p.images.length > 0 ? (
                  <img src={p.images[0]} alt={p.title} className="h-44 w-full object-cover" />
                ) : p.imageUrl ? (
                  <img src={p.imageUrl} alt={p.title} className="h-44 w-full object-cover" />
                ) : (
                  <div className="h-44 w-full bg-gradient-to-br from-gray-100 to-gray-200 flex items-center justify-center">
                    <svg className="w-12 h-12 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>
                  </div>
                )}
                {p.images && p.images.length > 1 && (
                  <div className="absolute bottom-3 left-3">
                    <span className="px-2 py-1 rounded-full text-[10px] font-medium bg-black/60 text-white">
                      +{p.images.length - 1} more
                    </span>
                  </div>
                )}
                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <span className="px-2 py-1 rounded-full text-[11px] font-medium bg-white/90 text-gray-800">{p.type}</span>
                </div>
                <div className="absolute top-3 right-3 flex items-center gap-1">
                  <button onClick={() => downloadPropertyPdf(p, company.companyName)} className="w-8 h-8 rounded-lg bg-white/90 hover:bg-white flex items-center justify-center text-gray-600" title="Download PDF">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V4" /></svg>
                  </button>
                  <button onClick={() => openEdit(p)} className="w-8 h-8 rounded-lg bg-white/90 hover:bg-white flex items-center justify-center text-gray-600" title="Edit">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                  </button>
                  <button onClick={() => setDeleteId(p.id)} className="w-8 h-8 rounded-lg bg-white/90 hover:bg-red-50 flex items-center justify-center text-red-500" title="Delete">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                  </button>
                </div>
                <div className="absolute bottom-3 right-3">
                  <span className={`px-2 py-1 rounded-full text-[11px] font-medium ${statusBadge(p.status)}`}>{p.status}</span>
                </div>
              </div>

              <div className="p-4">
                <h3 className="text-sm font-semibold text-gray-900 truncate" title={p.title}>{p.title}</h3>
                <p className="text-xs text-gray-500 mt-1 truncate" title={p.location}>{p.location}</p>

                <div className="mt-3 flex items-center gap-4 text-xs text-gray-600">
                  {p.type !== 'Plots' && (
                    <span className="inline-flex items-center gap-1">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 10V7a2 2 0 012-2h6a2 2 0 012 2v3M7 20h10a2 2 0 002-2v-7H5v7a2 2 0 002 2z" /></svg>
                      {p.bedrooms} Bed
                    </span>
                  )}
                  {p.type !== 'Plots' && (
                    <span className="inline-flex items-center gap-1">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10M7 21a2 2 0 01-2-2V9a5 5 0 0110 0v10a2 2 0 01-2 2M7 21V11m10 10V11" /></svg>
                      {p.bathrooms} Bath
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 18h16M8 6v12m8-12v12" /></svg>
                    {p.area} sqft
                  </span>
                </div>

                {p.features.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {p.features.slice(0, 3).map((f) => (
                      <span key={f} className="px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded text-[10px]">{f}</span>
                    ))}
                  </div>
                )}

                <div className="mt-4 flex items-center justify-between">
                  <p className="text-sm font-semibold text-gray-900">{formatPrice(p.price)}</p>
                  <Link href={`/property/${p.id}`} className="text-xs font-medium text-blue-600 hover:text-blue-700">Read More →</Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Add/Edit Property Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl my-8">
            <div className="px-6 pt-6 pb-2 border-b border-gray-100 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-semibold text-gray-900">{editingId ? 'Edit Property' : 'Add a new property'}</h3>
                <p className="text-xs text-gray-500 mt-0.5">Follow the steps below to publish a complete, high-quality listing.</p>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="text-gray-400 hover:text-gray-600"
                aria-label="Close"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="px-6 py-5">
              <PropertyForm
                value={form}
                onChange={setForm}
                imagePreviews={imagePreviews}
                onUpload={handleImageUpload}
                onRemoveImage={handleRemoveImage}
                uploading={uploading}
                onSubmit={handleSave}
                onCancel={() => setShowModal(false)}
                submitting={saving}
                submitLabel={editingId ? 'Update property' : 'Publish property'}
              />
            </div>
          </div>
        </div>
      )}

      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm mx-4 p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Delete Property?</h3>
            <p className="text-sm text-gray-500 mb-6">This action cannot be undone.</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setDeleteId(null)} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={() => handleDelete(deleteId)} className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PropertyGrid;
