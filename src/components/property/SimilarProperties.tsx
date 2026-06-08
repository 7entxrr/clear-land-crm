'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { getSimilarProperties, type Property } from '@/lib/firestore/properties';
import { formatPrice } from '@/lib/properties';

export default function SimilarProperties({ property }: { property: Property }) {
  const [items, setItems] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    getSimilarProperties(property, 6)
      .then(setItems)
      .catch((err) => {
        console.warn('SimilarProperties load failed', err);
        setItems([]);
      })
      .finally(() => setLoading(false));
  }, [property]);

  if (!loading && items.length === 0) return null;

  return (
    <section className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-gray-800">Similar Properties</h2>
        <Link href="/property" className="text-xs font-semibold text-blue-600 hover:text-blue-700">
          See all →
        </Link>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded-lg border border-gray-100 overflow-hidden">
              <div className="h-32 bg-gray-100 animate-pulse" />
              <div className="p-3 space-y-2">
                <div className="h-3 bg-gray-100 rounded animate-pulse w-3/4" />
                <div className="h-3 bg-gray-100 rounded animate-pulse w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {items.map((p) => {
            const cover = (p.images && p.images[0]) || p.imageUrl;
            return (
              <Link
                key={p.id}
                href={`/property/${p.id}`}
                className="rounded-lg border border-gray-100 overflow-hidden hover:shadow-md transition group bg-white"
              >
                <div className="relative h-32 bg-gray-100">
                  {cover ? (
                    <img
                      src={cover}
                      alt={p.title}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-gray-300">
                      <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4-4 4 4 8-8" />
                      </svg>
                    </div>
                  )}
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-white/95 text-[10px] font-semibold text-gray-700">
                    {p.type}
                  </span>
                </div>
                <div className="p-3">
                  <p className="text-sm font-semibold text-gray-900 truncate group-hover:text-blue-700">{p.title}</p>
                  <p className="text-xs text-gray-500 truncate mt-0.5">{p.location}</p>
                  <div className="flex items-center justify-between mt-2">
                    <p className="text-sm font-bold text-gray-900">{formatPrice(p.price)}</p>
                    {p.area > 0 && (
                      <p className="text-[11px] text-gray-500">{p.area.toLocaleString('en-IN')} sqft</p>
                    )}
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
