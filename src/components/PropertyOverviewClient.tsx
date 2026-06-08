'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { formatPrice } from '@/lib/properties';
import {
  updateProperty,
  type Property,
  type PropertyStatus,
} from '@/lib/firestore/properties';
import { formatAreaMeasurement } from '@/lib/properties/units';
import { downloadPropertyPdf } from '@/lib/properties/exportPdf';
import { useCompany } from '@/context/CompanyContext';
import { toast } from 'sonner';
import { Timestamp } from 'firebase/firestore';

import EmiCalculator from '@/components/property/EmiCalculator';
import LinkedLeads from '@/components/property/LinkedLeads';
import SimilarProperties from '@/components/property/SimilarProperties';
import QuickLeadDialog from '@/components/property/QuickLeadDialog';
import ScheduleVisitDialog from '@/components/property/ScheduleVisitDialog';

const isValidCoordinate = (value: unknown, min: number, max: number): value is number => {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
};

// ---------- Helpers ----------

function fmtBool(b: boolean | undefined): string | null {
  if (b === undefined) return null;
  return b ? 'Yes' : 'No';
}

function fmtList(items: string[] | undefined): string | null {
  if (!items || items.length === 0) return null;
  return items.join(', ');
}

function nonEmpty(v: string | null | undefined): string | null {
  return v && v.trim().length > 0 ? v : null;
}

function tsToDate(ts: Timestamp | Date | string | null | undefined): Date | null {
  if (!ts) return null;
  if (ts instanceof Timestamp) return ts.toDate();
  if (ts instanceof Date) return ts;
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatDate(ts: Timestamp | Date | string | null | undefined): string | null {
  const d = tsToDate(ts);
  if (!d) return null;
  return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
}

// ---------- Icons ----------

const Icon = {
  Bed: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M3 18v-7a3 3 0 013-3h12a3 3 0 013 3v7M3 18h18M3 18v2M21 18v2M7 11a2 2 0 100-4 2 2 0 000 4z" />
    </svg>
  ),
  Bath: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M4 11h16v2a5 5 0 01-5 5H9a5 5 0 01-5-5v-2zm2 0V8a3 3 0 013-3h.5M16 18l1 2M8 18l-1 2" />
    </svg>
  ),
  Ruler: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M3 17L17 3l4 4L7 21l-4-4zM6 14l2 2M9 11l2 2M12 8l2 2M15 5l2 2" />
    </svg>
  ),
  Compass: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="9" strokeWidth={1.7} />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M14.5 9.5L13 13l-3.5 1.5L11 11l3.5-1.5z" />
    </svg>
  ),
  Car: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M3 13l2-6a2 2 0 012-1.5h10a2 2 0 012 1.5l2 6m-18 0v5a1 1 0 001 1h2v-3h12v3h2a1 1 0 001-1v-5m-18 0h18M7 16h.01M17 16h.01" />
    </svg>
  ),
  Sofa: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M3 12a2 2 0 012-2h0a2 2 0 012 2v3h10v-3a2 2 0 012-2h0a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5zm4 3V8a3 3 0 013-3h4a3 3 0 013 3v7" />
    </svg>
  ),
  Key: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M15 7a4 4 0 11-3.4 6.1L7 17.5V21h3.5l2.6-2.6 2-2A4 4 0 0015 7zm0 0a3 3 0 100 6 3 3 0 000-6z" />
    </svg>
  ),
  Tag: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M7 7h.01M5 3h7l9 9-7 7-9-9V3z" />
    </svg>
  ),
  Rupee: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M6 4h12M6 8h12M9 12c2 0 4 0 4-2.5M6 12h7M6 20l8-8" />
    </svg>
  ),
  Map: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l5.447 2.724A1 1 0 0021 18.382V7.618a1 1 0 00-1.447-.894L15 9m0 8V9m0 0L9 7" />
    </svg>
  ),
  Pin: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M12 2C8.134 2 5 5.134 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.866-3.134-7-7-7z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M12 11a2 2 0 100-4 2 2 0 000 4z" />
    </svg>
  ),
  Phone: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M3 5a2 2 0 012-2h2.28a1 1 0 01.95.68l1.5 4.49a1 1 0 01-.23 1.02L8 11a11 11 0 005 5l1.81-1.5a1 1 0 011.02-.23l4.5 1.5a1 1 0 01.67.95V19a2 2 0 01-2 2h-1C9.82 21 3 14.18 3 6V5z" />
    </svg>
  ),
  WhatsApp: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="currentColor" viewBox="0 0 24 24">
      <path d="M.057 24l1.687-6.163A11.867 11.867 0 0 1 .002 11.85C0 5.31 5.31 0 11.85 0a11.79 11.79 0 0 1 8.413 3.488a11.82 11.82 0 0 1 3.48 8.405c-.003 6.54-5.314 11.85-11.85 11.85a11.86 11.86 0 0 1-5.66-1.439L.057 24Zm6.598-3.807a9.86 9.86 0 0 0 5.022 1.378h.005c5.448 0 9.886-4.434 9.889-9.885a9.823 9.823 0 0 0-2.893-6.991a9.825 9.825 0 0 0-6.989-2.898c-5.452 0-9.887 4.434-9.889 9.884a9.86 9.86 0 0 0 1.511 5.26l.235.374l-1 3.65l3.741-.989l.368.217Zm5.448-4.4c.272.121.451.18.51.282c.06.1.06.602-.13 1.183c-.19.58-1.099 1.114-1.575 1.184c-.426.063-.965.09-1.557-.099c-.36-.114-.823-.27-1.42-.526c-2.502-1.078-4.137-3.601-4.262-3.768c-.124-.166-1.025-1.363-1.025-2.6c0-1.238.65-1.847.882-2.099c.231-.252.503-.315.67-.315c.169 0 .337.002.485.01c.155.008.363-.058.568.434c.21.508.715 1.755.778 1.881c.063.126.105.273.021.44c-.083.169-.125.273-.246.42c-.122.149-.255.331-.366.444c-.122.124-.249.258-.107.506c.14.249.625 1.032 1.343 1.673c.922.823 1.7 1.078 1.95 1.198c.249.124.394.103.539-.063c.146-.166.624-.728.79-.978c.166-.249.331-.207.557-.124c.226.083 1.439.678 1.685.802Z" />
    </svg>
  ),
  Share: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M4 12v7a1 1 0 001 1h14a1 1 0 001-1v-7M16 6l-4-4-4 4M12 2v14" />
    </svg>
  ),
  Download: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V4" />
    </svg>
  ),
  Plus: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v14m-7-7h14" />
    </svg>
  ),
  Calendar: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M8 7V3m8 4V3M5 11h14M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  ),
  Maximize: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.7} d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4" />
    </svg>
  ),
  Check: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
    </svg>
  ),
  Star: (cls = 'w-4 h-4') => (
    <svg className={cls} fill="currentColor" viewBox="0 0 24 24">
      <path d="M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.62L12 2 9.19 8.62 2 9.24l5.46 4.73L5.82 21z" />
    </svg>
  ),
};

// ---------- Image Gallery ----------

function ImageGallery({
  images,
  title,
  topLeftBadges,
  onShare,
}: {
  images: string[];
  title: string;
  topLeftBadges: React.ReactNode;
  onShare: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const hasImages = images.length > 0;
  const current = hasImages ? images[index] : '';
  const touchStartX = useRef<number | null>(null);

  const prev = useCallback(
    () => setIndex((i) => (i - 1 + images.length) % images.length),
    [images.length],
  );
  const next = useCallback(
    () => setIndex((i) => (i + 1) % images.length),
    [images.length],
  );

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      else if (e.key === 'ArrowLeft') prev();
      else if (e.key === 'ArrowRight') next();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [lightboxOpen, prev, next]);

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const dx = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
    if (Math.abs(dx) > 50) (dx < 0 ? next : prev)();
    touchStartX.current = null;
  };

  return (
    <div>
      <div
        className="relative bg-gray-900 aspect-[16/9] sm:aspect-[16/8] max-h-[520px] w-full overflow-hidden"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        {hasImages ? (
          <img
            src={current}
            alt={`${title} – photo ${index + 1}`}
            onClick={() => setLightboxOpen(true)}
            className="absolute inset-0 h-full w-full object-cover transition-opacity duration-300 cursor-zoom-in"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-gray-100 to-gray-200">
            <svg className="w-16 h-16 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
            </svg>
          </div>
        )}

        <div className="absolute top-4 left-4 flex flex-wrap items-center gap-2 z-10">
          {topLeftBadges}
        </div>

        <div className="absolute top-4 right-4 z-10 flex items-center gap-2">
          {hasImages && (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              className="w-9 h-9 rounded-lg bg-white/95 hover:bg-white flex items-center justify-center text-gray-700 shadow-sm"
              title="Fullscreen"
              aria-label="Open fullscreen"
            >
              {Icon.Maximize('w-4 h-4')}
            </button>
          )}
          <button
            type="button"
            onClick={onShare}
            className="w-9 h-9 rounded-lg bg-white/95 hover:bg-white flex items-center justify-center text-gray-700 shadow-sm"
            title="Share property"
            aria-label="Share property"
          >
            {Icon.Share('w-4 h-4')}
          </button>
        </div>

        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={prev}
              className="absolute left-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/90 hover:bg-white flex items-center justify-center text-gray-800 shadow-sm"
              aria-label="Previous photo"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              type="button"
              onClick={next}
              className="absolute right-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full bg-white/90 hover:bg-white flex items-center justify-center text-gray-800 shadow-sm"
              aria-label="Next photo"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>

            <div className="absolute bottom-3 right-3 z-10 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="rounded-full bg-white/95 hover:bg-white text-gray-800 text-xs px-3 py-1 font-semibold shadow-sm"
              >
                View all {images.length} photos
              </button>
              <div className="rounded-full bg-black/60 text-white text-xs px-2.5 py-1 font-medium">
                {index + 1} / {images.length}
              </div>
            </div>
          </>
        )}
      </div>

      {images.length > 1 && (
        <div className="bg-white px-3 py-2 border-t border-gray-100 overflow-x-auto">
          <div className="flex gap-2">
            {images.map((src, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIndex(i)}
                className={`shrink-0 rounded-md overflow-hidden border-2 transition ${
                  i === index ? 'border-blue-500' : 'border-transparent hover:border-gray-300'
                }`}
                aria-label={`Show photo ${i + 1}`}
              >
                <img src={src} alt={`Thumbnail ${i + 1}`} className="h-14 w-20 object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* All photos grid modal */}
      {showAll && (
        <div
          className="fixed inset-0 z-[55] bg-black/90 overflow-y-auto"
          onClick={() => setShowAll(false)}
          role="dialog"
          aria-modal="true"
        >
          <div className="sticky top-0 bg-black/80 backdrop-blur px-4 py-3 flex items-center justify-between">
            <p className="text-sm font-semibold text-white">{title} • {images.length} photos</p>
            <button
              type="button"
              onClick={() => setShowAll(false)}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
              aria-label="Close"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" onClick={(e) => e.stopPropagation()}>
            {images.map((src, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setIndex(i);
                  setShowAll(false);
                  setLightboxOpen(true);
                }}
                className="rounded-lg overflow-hidden bg-gray-900 group"
              >
                <img src={src} alt={`Photo ${i + 1}`} className="w-full h-56 object-cover group-hover:opacity-90 transition" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Lightbox */}
      {lightboxOpen && hasImages && (
        <div
          className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center"
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label={`${title} photo viewer`}
        >
          <img
            src={current}
            alt={`${title} – full size ${index + 1}`}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[95vh] max-w-[95vw] object-contain cursor-default select-none"
          />

          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
            aria-label="Close"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          {images.length > 1 && (
            <div className="absolute top-4 left-4 rounded-full bg-white/10 text-white text-xs px-3 py-1.5 font-medium">
              {index + 1} / {images.length}
            </div>
          )}

          {images.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  prev();
                }}
                className="absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
                aria-label="Previous photo"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  next();
                }}
                className="absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center"
                aria-label="Next photo"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </>
          )}

          <a
            href={current}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-4 right-4 px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-white text-xs font-medium"
          >
            Open original ↗
          </a>
        </div>
      )}
    </div>
  );
}

// ---------- Location Map ----------

const PropertyLocationMap = ({ property }: { property: Property }) => {
  const lat = property.coordinates?.lat;
  const lng = property.coordinates?.lng;
  const hasCoordinates = isValidCoordinate(lat, -90, 90) && isValidCoordinate(lng, -180, 180);

  if (!hasCoordinates) {
    return (
      <div className="rounded-lg border border-gray-200 overflow-hidden bg-slate-50">
        <div className="h-[280px] w-full flex flex-col items-center justify-center text-center px-6">
          <p className="text-sm font-semibold text-gray-800">Map coordinates unavailable</p>
          <p className="text-xs text-gray-500 mt-1 max-w-sm">
            Edit this property and pick a location suggestion to save an exact pin.
          </p>
        </div>
      </div>
    );
  }

  const mapSrc = `https://maps.google.com/maps?q=${lat},${lng}&z=16&output=embed`;
  const directionsHref = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  const streetViewHref = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}`;
  const nearbyChips = [
    { label: 'Schools', q: 'schools' },
    { label: 'Hospitals', q: 'hospitals' },
    { label: 'Restaurants', q: 'restaurants' },
    { label: 'Metro/Bus', q: 'metro+station' },
    { label: 'ATM', q: 'ATM' },
  ];

  return (
    <div className="rounded-lg border border-gray-200 overflow-hidden bg-gray-950">
      <div className="relative h-[380px] w-full">
        <iframe
          title={`${property.title} location map`}
          src={mapSrc}
          className="h-full w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          allowFullScreen
        />
        <div className="absolute left-4 top-4 max-w-[calc(100%-2rem)] rounded-lg bg-white/95 px-3 py-2 shadow-sm border border-white/70">
          <p className="text-xs font-semibold text-gray-900 truncate">{property.location}</p>
          <p className="text-[11px] text-gray-500">
            {lat.toFixed(6)}, {lng.toFixed(6)}
          </p>
        </div>
        <div className="absolute bottom-4 right-4 flex flex-wrap gap-2 justify-end">
          <a
            href={streetViewHref}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg bg-white/95 px-3 py-2 text-xs font-semibold text-gray-800 hover:bg-white shadow-sm"
          >
            Street View
          </a>
          <a
            href={directionsHref}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg bg-gray-900 px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-black"
          >
            Get Directions
          </a>
        </div>
      </div>

      <div className="bg-white px-4 py-3 border-t border-gray-200">
        <p className="text-xs font-semibold text-gray-600 mb-2">Explore nearby on Google Maps</p>
        <div className="flex flex-wrap gap-2">
          {nearbyChips.map((c) => (
            <a
              key={c.q}
              href={`https://www.google.com/maps/search/${c.q}/@${lat},${lng},15z`}
              target="_blank"
              rel="noreferrer"
              className="px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 text-xs font-medium border border-blue-100 hover:bg-blue-100"
            >
              {c.label} nearby
            </a>
          ))}
        </div>
      </div>
    </div>
  );
};

// ---------- Section primitives ----------

type Row = { k: string; v: string | null | undefined };

function DetailSection({ id, title, rows }: { id?: string; title: string; rows: Row[] }) {
  const visible = rows.filter((r) => r.v !== null && r.v !== undefined && String(r.v).trim() !== '');
  if (visible.length === 0) return null;
  return (
    <section id={id} className="border border-gray-200 rounded-xl bg-white overflow-hidden scroll-mt-28">
      <header className="px-4 py-2.5 border-b border-gray-100 bg-gray-50">
        <h3 className="text-sm font-semibold text-gray-800">{title}</h3>
      </header>
      <div className="divide-y divide-gray-100">
        {visible.map((row) => (
          <div key={row.k} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 px-4 py-2.5">
            <span className="text-xs text-gray-500">{row.k}</span>
            <span className="text-sm text-gray-900 font-medium text-right break-words sm:max-w-[60%]">{row.v}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function StatTile({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="border border-gray-200 rounded-lg p-3 bg-white">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600 shrink-0">
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-[11px] text-gray-500 font-semibold uppercase tracking-wide">{label}</p>
          <p className="text-sm font-semibold text-gray-900 truncate">{value}</p>
        </div>
      </div>
    </div>
  );
}

// ---------- Sticky tab nav ----------

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'details', label: 'Details' },
  { id: 'amenities', label: 'Amenities' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'location', label: 'Location' },
  { id: 'activity', label: 'Activity' },
] as const;

function StickyTabs({ activeId }: { activeId: string }) {
  const onClick = (id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY - 96;
      window.scrollTo({ top: y, behavior: 'smooth' });
    }
  };
  return (
    <div className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-gray-200">
      <nav className="px-2 sm:px-4 overflow-x-auto">
        <ul className="flex items-center gap-1 sm:gap-2 min-w-max">
          {TABS.map((t) => (
            <li key={t.id}>
              <a
                href={`#${t.id}`}
                onClick={onClick(t.id)}
                className={`inline-flex items-center px-3 py-2.5 text-sm font-medium border-b-2 transition ${
                  activeId === t.id
                    ? 'border-blue-600 text-blue-700'
                    : 'border-transparent text-gray-600 hover:text-gray-900'
                }`}
              >
                {t.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

// ---------- Activity timeline ----------

function ActivityTimeline({ property }: { property: Property }) {
  const items: { at: Date; title: string; description?: string }[] = [];
  const created = tsToDate(property.createdAt);
  if (created) {
    items.push({ at: created, title: 'Property listed', description: `Listed as ${property.type}` });
  }
  const updated = tsToDate(property.updatedAt);
  if (updated && created && updated.getTime() - created.getTime() > 60_000) {
    items.push({ at: updated, title: 'Property updated', description: 'Details or status modified' });
  }
  if (property.statusHistory) {
    property.statusHistory.forEach((h) => {
      const d = tsToDate(h.at);
      if (d) items.push({ at: d, title: `Status changed to ${h.status}`, description: h.by ? `by ${h.by}` : undefined });
    });
  }
  items.sort((a, b) => b.at.getTime() - a.at.getTime());

  return (
    <section id="activity" className="border border-gray-200 rounded-xl bg-white overflow-hidden scroll-mt-28">
      <header className="px-4 py-2.5 border-b border-gray-100 bg-gray-50">
        <h3 className="text-sm font-semibold text-gray-800">Activity Timeline</h3>
      </header>
      <div className="p-4">
        {items.length === 0 ? (
          <p className="text-sm text-gray-500">No activity recorded yet.</p>
        ) : (
          <ol className="relative border-l border-gray-200 ml-2 space-y-4">
            {items.map((it, i) => (
              <li key={i} className="ml-4">
                <span className="absolute -left-1.5 mt-1 h-3 w-3 rounded-full bg-blue-500 ring-4 ring-blue-50" />
                <p className="text-sm font-semibold text-gray-900">{it.title}</p>
                {it.description && <p className="text-xs text-gray-500">{it.description}</p>}
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {it.at.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

// ---------- Main ----------

const PropertyOverviewClient = ({ property: initialProperty }: { property: Property }) => {
  const { company } = useCompany();
  const [property, setProperty] = useState<Property>(initialProperty);
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [leadDialogOpen, setLeadDialogOpen] = useState(false);
  const [visitDialogOpen, setVisitDialogOpen] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [leadsRefreshKey, setLeadsRefreshKey] = useState(0);

  useEffect(() => {
    setProperty(initialProperty);
  }, [initialProperty]);

  const images = useMemo(() => {
    const list: string[] = [];
    if (property.images && property.images.length > 0) list.push(...property.images);
    else if (property.imageUrl) list.push(property.imageUrl);
    return list.filter(Boolean);
  }, [property]);

  // Track active tab while scrolling
  useEffect(() => {
    const sections = TABS.map((t) => document.getElementById(t.id)).filter(Boolean) as HTMLElement[];
    if (sections.length === 0) return;
    const obs = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) setActiveTab(visible[0].target.id);
      },
      { rootMargin: '-100px 0px -60% 0px', threshold: [0.1, 0.25, 0.5, 0.75] },
    );
    sections.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [property.id]);

  const handleShare = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const shareData = {
      title: property.title,
      text: `${property.title} • ${formatPrice(property.price)} • ${property.location}`,
      url,
    };
    try {
      if (typeof navigator !== 'undefined' && 'share' in navigator) {
        await (navigator as Navigator & { share: (data: ShareData) => Promise<void> }).share(shareData);
        toast.success('Shared!');
        return;
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied to clipboard');
    } catch {
      toast.error('Could not copy link. Address bar: ' + url);
    }
  };

  const handleStatusChange = async (next: PropertyStatus) => {
    if (next === property.status) return;
    setStatusSaving(true);
    try {
      await updateProperty(property.id, { status: next });
      setProperty((p) => ({ ...p, status: next }));
      toast.success(`Marked as ${next}`);
    } catch (err) {
      console.error(err);
      toast.error(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setStatusSaving(false);
    }
  };

  // --- Compute display values ---

  const statusBadge = useMemo(() => {
    const map: Record<string, string> = {
      Available: 'bg-emerald-500',
      'Under Contract': 'bg-amber-500',
      Sold: 'bg-red-500',
      Rented: 'bg-blue-500',
    };
    return map[property.status] ?? 'bg-gray-500';
  }, [property.status]);

  const txLabel = useMemo(() => {
    if (property.transactionType === 'Rent / Lease') return 'For Rent';
    if (property.transactionType === 'New') return 'New Launch';
    if (property.transactionType === 'Resale') return 'For Sale';
    if (property.status === 'Rented') return 'Rented';
    if (property.status === 'Sold') return 'Sold';
    return 'For Sale';
  }, [property.transactionType, property.status]);

  const fullAddress = [
    property.addressLine,
    property.locality,
    property.subLocality,
    property.landmark,
    property.city,
    property.state,
    property.pincode,
  ]
    .filter((p) => p && String(p).trim())
    .join(', ');

  const priceCaption = useMemo(() => {
    const parts: string[] = [];
    if (property.priceUnit && property.priceUnit !== 'Absolute') parts.push(property.priceUnit);
    if (property.negotiable) parts.push('Negotiable');
    if (property.loanAvailable) parts.push('Loan available');
    return parts.join(' • ');
  }, [property]);

  // ----- Highlights (auto-picked top selling points) -----
  const highlights = useMemo(() => {
    const list: string[] = [];
    if (property.reraApproved) list.push('RERA Approved');
    if (property.cornerPlot) list.push('Corner Plot');
    if (property.boundaryWall) list.push('Boundary Wall');
    if (property.roadWidth) list.push(`${property.roadWidth} ${property.roadWidthUnit ?? 'ft'} road`);
    if (property.facing) list.push(`${property.facing} facing`);
    if (property.possessionStatus) list.push(property.possessionStatus);
    if (property.furnishing && property.furnishing !== 'Unfurnished') list.push(property.furnishing);
    if (property.loanAvailable) list.push('Loan available');
    if (property.negotiable) list.push('Negotiable');
    return list.slice(0, 6);
  }, [property]);

  const basicRows: Row[] = [
    { k: 'Property Type', v: property.type },
    { k: 'Listing Status', v: property.status },
    { k: 'Transaction', v: property.transactionType ?? null },
    { k: 'Listed By', v: property.listedBy ?? null },
    { k: 'Ownership', v: property.ownership ?? null },
    { k: 'Possession', v: property.possessionStatus ?? null },
    { k: 'Available From', v: property.availableFrom ?? null },
    { k: 'Age of Property', v: property.ageOfProperty ?? null },
    { k: 'Listed On', v: formatDate(property.createdAt) },
  ];

  const locationRows: Row[] = [
    { k: 'Primary Location', v: property.location },
    { k: 'Address', v: property.addressLine ?? null },
    { k: 'Locality', v: property.locality ?? null },
    { k: 'Sub-locality', v: property.subLocality ?? null },
    { k: 'Landmark', v: property.landmark ?? null },
    { k: 'City', v: property.city ?? null },
    { k: 'State', v: property.state ?? null },
    { k: 'Pincode', v: property.pincode ?? null },
    {
      k: 'Coordinates',
      v:
        property.coordinates?.lat && property.coordinates?.lng
          ? `${property.coordinates.lat.toFixed(6)}, ${property.coordinates.lng.toFixed(6)}`
          : null,
    },
  ];

  const areaRows: Row[] = [
    { k: 'Carpet Area', v: property.carpetArea?.value ? formatAreaMeasurement(property.carpetArea) : null },
    { k: 'Built-up Area', v: property.builtUpArea?.value ? formatAreaMeasurement(property.builtUpArea) : null },
    { k: 'Super Built-up Area', v: property.superBuiltUpArea?.value ? formatAreaMeasurement(property.superBuiltUpArea) : null },
    { k: 'Plot Area', v: property.plotArea?.value ? formatAreaMeasurement(property.plotArea) : null },
    {
      k: 'Plot Dimensions',
      v:
        property.plotLength && property.plotBreadth
          ? `${property.plotLength} × ${property.plotBreadth} ${property.plotLengthUnit ?? 'ft'}`
          : null,
    },
    { k: 'Total Area (sqft)', v: property.area ? `${property.area.toLocaleString('en-IN')} sqft` : null },
  ];

  const configRows: Row[] = [
    { k: 'Bedrooms', v: property.bedrooms ? String(property.bedrooms) : null },
    { k: 'Bathrooms', v: property.bathrooms ? String(property.bathrooms) : null },
    { k: 'Balconies', v: property.balconies ? String(property.balconies) : null },
    {
      k: 'Floor',
      v: property.floor !== undefined && property.floor !== null
        ? `${property.floor}${property.totalFloors ? ` of ${property.totalFloors}` : ''}`
        : null,
    },
    { k: 'Facing', v: property.facing ?? null },
    { k: 'Furnishing', v: property.furnishing ?? null },
    { k: 'Furnishing Inventory', v: fmtList(property.furnishingItems) },
    { k: 'Covered Parking', v: property.parkingCovered ? String(property.parkingCovered) : null },
    { k: 'Open Parking', v: property.parkingOpen ? String(property.parkingOpen) : null },
    { k: 'Water Source', v: property.waterSource ?? null },
    { k: 'Power Backup', v: property.powerBackup ?? null },
  ];

  const pricingRows: Row[] = [
    { k: 'Price', v: property.price ? formatPrice(property.price) : null },
    { k: 'Price Unit', v: property.priceUnit ?? null },
    { k: 'Price per sqft', v: property.pricePerSqft ? `₹ ${property.pricePerSqft.toLocaleString('en-IN')}` : null },
    { k: 'Maintenance', v: property.maintenanceCharges ? `₹ ${property.maintenanceCharges.toLocaleString('en-IN')} / month` : null },
    { k: 'Brokerage', v: nonEmpty(property.brokerage ?? null) },
    { k: 'Loan Available', v: fmtBool(property.loanAvailable) },
    { k: 'Negotiable', v: fmtBool(property.negotiable) },
  ];

  const projectRows: Row[] = [
    { k: 'Project / Society', v: nonEmpty(property.projectName ?? null) },
    { k: 'Builder', v: nonEmpty(property.builderName ?? null) },
    { k: 'RERA ID', v: nonEmpty(property.reraId ?? null) },
    { k: 'RERA Approved', v: property.reraApproved !== undefined ? fmtBool(property.reraApproved) : null },
    { k: 'Total Units', v: property.totalUnits ? String(property.totalUnits) : null },
    { k: 'Total Towers', v: property.totalTowers ? String(property.totalTowers) : null },
    { k: 'Other Approvals', v: fmtList(property.approvals) },
  ];

  const plotRows: Row[] = [
    { k: 'Survey Number', v: nonEmpty(property.surveyNumber ?? null) },
    { k: 'Khasra Number', v: nonEmpty(property.khasraNumber ?? null) },
    { k: 'Gata Number', v: nonEmpty(property.gataNumber ?? null) },
    { k: 'Land Use', v: nonEmpty(property.landUse ?? null) },
    {
      k: 'Road Width',
      v: property.roadWidth ? `${property.roadWidth} ${property.roadWidthUnit ?? 'ft'}` : null,
    },
    { k: 'Open Sides', v: property.openSides ? String(property.openSides) : null },
    { k: 'Boundary Wall', v: fmtBool(property.boundaryWall) },
    { k: 'Corner Plot', v: fmtBool(property.cornerPlot) },
  ];

  const mediaRows: Row[] = [
    { k: 'Floor Plan', v: nonEmpty(property.floorPlanUrl ?? null) },
    { k: 'Brochure', v: nonEmpty(property.brochureUrl ?? null) },
    { k: 'Video', v: nonEmpty(property.videoUrl ?? null) },
    { k: 'Virtual Tour', v: nonEmpty(property.virtualTourUrl ?? null) },
  ];

  const STATUSES: PropertyStatus[] = ['Available', 'Under Contract', 'Sold', 'Rented'];

  return (
    <div className="space-y-4">
      {/* Breadcrumb */}
      <nav aria-label="breadcrumb" className="text-xs text-gray-500">
        <ol className="flex items-center gap-1.5 flex-wrap">
          <li>
            <Link href="/" className="hover:text-gray-700">Dashboard</Link>
          </li>
          <li aria-hidden="true">/</li>
          <li>
            <Link href="/property" className="hover:text-gray-700">Properties</Link>
          </li>
          {property.city && (
            <>
              <li aria-hidden="true">/</li>
              <li className="text-gray-600">{property.city}</li>
            </>
          )}
          <li aria-hidden="true">/</li>
          <li className="text-gray-900 font-medium truncate max-w-[40ch]">{property.title}</li>
        </ol>
      </nav>

      {/* Sticky tabs */}
      <StickyTabs activeId={activeTab} />

      {/* 2-column desktop layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-start">
        {/* ============ LEFT (content) ============ */}
        <div className="space-y-4 min-w-0">
          {/* Hero / Overview card */}
          <section id="overview" className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden scroll-mt-28">
            <ImageGallery
              images={images}
              title={property.title}
              onShare={handleShare}
              topLeftBadges={
                <>
                  <span className={`px-2.5 py-1 rounded text-xs font-semibold text-white ${statusBadge}`}>{txLabel}</span>
                  <span className="px-2.5 py-1 rounded text-xs font-semibold bg-white/95 text-gray-800">{property.type}</span>
                  {property.reraApproved && (
                    <span className="px-2.5 py-1 rounded text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      RERA
                    </span>
                  )}
                </>
              }
            />

            <div className="p-5 sm:p-6">
              {/* Title + price */}
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1 className="text-xl sm:text-2xl font-bold text-gray-900">{property.title}</h1>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500 mt-1.5">
                    <span className="inline-flex items-center gap-1">
                      {Icon.Pin('w-4 h-4')}
                      {fullAddress || property.location}
                    </span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-2xl sm:text-3xl font-bold text-gray-900">{formatPrice(property.price)}</p>
                  {priceCaption && <p className="text-[11px] text-gray-500 mt-0.5">{priceCaption}</p>}
                  {property.pricePerSqft ? (
                    <p className="text-[11px] text-gray-500">₹ {property.pricePerSqft.toLocaleString('en-IN')} / sqft</p>
                  ) : null}
                </div>
              </div>

              {/* Highlights strip */}
              {highlights.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {highlights.map((h) => (
                    <span
                      key={h}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-50 to-orange-50 text-amber-800 text-xs font-semibold border border-amber-100"
                    >
                      <span className="text-amber-500">{Icon.Star('w-3 h-3')}</span>
                      {h}
                    </span>
                  ))}
                </div>
              )}

              {/* Description */}
              {property.description && property.description.trim() && (
                <p className="text-sm text-gray-600 leading-6 mt-4 whitespace-pre-line">{property.description}</p>
              )}

              {/* Overview tiles */}
              <h2 className="text-sm font-semibold text-gray-800 mt-6 mb-3">Property Overview</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                <StatTile label="Price" value={formatPrice(property.price)} icon={Icon.Rupee()} />
                {property.area > 0 && (
                  <StatTile label="Area" value={`${property.area.toLocaleString('en-IN')} sqft`} icon={Icon.Ruler()} />
                )}
                {property.bedrooms > 0 && (
                  <StatTile label="Bedrooms" value={`${property.bedrooms} BHK`} icon={Icon.Bed()} />
                )}
                {property.bathrooms > 0 && (
                  <StatTile label="Bathrooms" value={`${property.bathrooms} Bath`} icon={Icon.Bath()} />
                )}
                {(property.parkingCovered || property.parkingOpen) && (
                  <StatTile
                    label="Parking"
                    value={`${(property.parkingCovered ?? 0) + (property.parkingOpen ?? 0)} spot${
                      (property.parkingCovered ?? 0) + (property.parkingOpen ?? 0) === 1 ? '' : 's'
                    }`}
                    icon={Icon.Car()}
                  />
                )}
                {property.furnishing && (
                  <StatTile label="Furnishing" value={property.furnishing} icon={Icon.Sofa()} />
                )}
                {property.facing && (
                  <StatTile label="Facing" value={property.facing} icon={Icon.Compass()} />
                )}
                {property.possessionStatus && (
                  <StatTile label="Possession" value={property.possessionStatus} icon={Icon.Key()} />
                )}
                <StatTile label="Type" value={property.type} icon={Icon.Tag()} />
              </div>

              {/* Amenities */}
              <div id="amenities" className="scroll-mt-28">
                {property.features && property.features.length > 0 && (
                  <>
                    <h2 className="text-sm font-semibold text-gray-800 mt-6 mb-3">Amenities & Features</h2>
                    <div className="flex flex-wrap gap-2">
                      {property.features.map((f) => (
                        <span
                          key={f}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-blue-50 text-blue-700 text-xs font-medium border border-blue-100"
                        >
                          {Icon.Check('w-3 h-3')}
                          {f}
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* Detail sections */}
          <div id="details" className="grid grid-cols-1 lg:grid-cols-2 gap-4 scroll-mt-28">
            <DetailSection title="Basic Details" rows={basicRows} />
            <DetailSection title="Location" rows={locationRows} />
            <DetailSection title="Area & Dimensions" rows={areaRows} />
            <DetailSection title="Configuration" rows={configRows} />
            <DetailSection title="Project & Approvals" rows={projectRows} />
            <DetailSection title="Plot / Land Details" rows={plotRows} />
          </div>

          {/* Pricing & EMI */}
          <DetailSection id="pricing-table" title="Pricing & Terms" rows={pricingRows} />
          <EmiCalculator price={property.price} />

          {/* Media links */}
          {mediaRows.some((r) => r.v) && (
            <section className="border border-gray-200 rounded-xl bg-white overflow-hidden">
              <header className="px-4 py-2.5 border-b border-gray-100 bg-gray-50">
                <h3 className="text-sm font-semibold text-gray-800">Media & Documents</h3>
              </header>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4">
                {mediaRows
                  .filter((r) => r.v)
                  .map((r) => (
                    <a
                      key={r.k}
                      href={r.v as string}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-3 rounded-lg border border-gray-200 hover:border-blue-400 hover:bg-blue-50/40 text-sm font-medium text-blue-700 text-center"
                    >
                      Open {r.k.toLowerCase()}
                    </a>
                  ))}
              </div>
            </section>
          )}

          {/* Location map */}
          <section id="location" className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 scroll-mt-28">
            <h2 className="text-sm font-semibold text-gray-800 mb-3">Property Location</h2>
            <PropertyLocationMap property={property} />
          </section>

          {/* Linked leads (CRM-specific) */}
          <LinkedLeads propertyId={property.id} refreshKey={leadsRefreshKey} />

          {/* Activity timeline */}
          <ActivityTimeline property={property} />

          {/* Similar properties */}
          <SimilarProperties property={property} />
        </div>

        {/* ============ RIGHT (sticky sidebar) ============ */}
        <aside className="hidden lg:block">
          <div className="sticky top-20 space-y-3">
            {/* Price block */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5">
              <p className="text-[11px] uppercase tracking-wide text-gray-500 font-semibold">{txLabel}</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{formatPrice(property.price)}</p>
              {property.pricePerSqft ? (
                <p className="text-xs text-gray-500 mt-0.5">₹ {property.pricePerSqft.toLocaleString('en-IN')} / sqft</p>
              ) : null}
              <div className="mt-2 flex flex-wrap gap-1.5">
                {property.negotiable && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-100 font-semibold">Negotiable</span>
                )}
                {property.loanAvailable && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100 font-semibold">Loan available</span>
                )}
                {property.reraApproved && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-100 font-semibold">RERA</span>
                )}
              </div>

              <div className="mt-4 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setLeadDialogOpen(true)}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700"
                >
                  {Icon.Plus('w-4 h-4')}
                  New Lead
                </button>
                <button
                  type="button"
                  onClick={() => setVisitDialogOpen(true)}
                  className="inline-flex items-center justify-center gap-2 px-3 py-2.5 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  {Icon.Calendar('w-4 h-4')}
                  Schedule Visit
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => downloadPropertyPdf(property, company.companyName)}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                  >
                    {Icon.Download('w-4 h-4')}
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                  >
                    {Icon.Share('w-4 h-4')}
                    Share
                  </button>
                </div>
              </div>
            </div>

            {/* Status switcher */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
              <p className="text-xs font-semibold text-gray-600 mb-2">Listing Status</p>
              <div className="grid grid-cols-2 gap-1.5">
                {STATUSES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={statusSaving}
                    onClick={() => handleStatusChange(s)}
                    className={`px-2 py-2 text-xs font-semibold rounded-lg border transition ${
                      property.status === s
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-white text-gray-700 border-gray-200 hover:border-blue-300 hover:bg-blue-50'
                    } disabled:opacity-60`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {/* Agent / Company card */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
              <p className="text-xs font-semibold text-gray-600 mb-2">Listed by</p>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-semibold">
                  {(company.companyName || 'C').slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900 truncate">{company.companyName}</p>
                  {company.phone && <p className="text-xs text-gray-500 truncate">{company.phone}</p>}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-3">
                {company.phone && (
                  <a
                    href={`tel:${company.phone}`}
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50"
                  >
                    {Icon.Phone('w-4 h-4')}
                    Call
                  </a>
                )}
                {company.phone && (
                  <a
                    href={`https://wa.me/${company.phone.replace(/[^\d]/g, '')}?text=${encodeURIComponent(`Hi, I'm interested in ${property.title} (${formatPrice(property.price)})`)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg bg-emerald-500 text-white hover:bg-emerald-600"
                  >
                    <span className="text-white">{Icon.WhatsApp('w-4 h-4')}</span>
                    WhatsApp
                  </a>
                )}
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile sticky action bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-200 shadow-[0_-4px_16px_rgba(0,0,0,0.05)] px-3 py-2 flex items-center gap-2">
        {company.phone ? (
          <a
            href={`tel:${company.phone}`}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-semibold rounded-lg border border-gray-300 text-gray-700"
          >
            {Icon.Phone('w-4 h-4')}
            Call
          </a>
        ) : null}
        {company.phone ? (
          <a
            href={`https://wa.me/${company.phone.replace(/[^\d]/g, '')}?text=${encodeURIComponent(`Hi, I'm interested in ${property.title}`)}`}
            target="_blank"
            rel="noreferrer"
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-semibold rounded-lg bg-emerald-500 text-white"
          >
            <span className="text-white">{Icon.WhatsApp('w-4 h-4')}</span>
            WhatsApp
          </a>
        ) : null}
        <button
          type="button"
          onClick={() => setVisitDialogOpen(true)}
          className="flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-semibold rounded-lg bg-blue-600 text-white"
        >
          {Icon.Calendar('w-4 h-4')}
          Visit
        </button>
      </div>
      <div className="lg:hidden h-14" aria-hidden="true" />

      {/* Dialogs */}
      <QuickLeadDialog
        property={property}
        open={leadDialogOpen}
        onOpenChange={setLeadDialogOpen}
        onCreated={() => setLeadsRefreshKey((k) => k + 1)}
      />
      <ScheduleVisitDialog
        property={property}
        open={visitDialogOpen}
        onOpenChange={setVisitDialogOpen}
      />
    </div>
  );
};

export default PropertyOverviewClient;
