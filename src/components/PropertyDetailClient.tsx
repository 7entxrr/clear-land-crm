'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { getProperty, type Property } from '@/lib/firestore/properties';
import PropertyOverviewClient from '@/components/PropertyOverviewClient';

export default function PropertyDetailClient() {
  const params = useParams();
  const id = typeof params?.id === 'string' ? params.id : Array.isArray(params?.id) ? params.id[0] : '';

  const [property, setProperty] = useState<Property | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getProperty(id)
      .then((p) => {
        setProperty(p);
        setLoading(false);
      })
      .catch((e) => {
        console.error('Error fetching property:', e);
        setError(e instanceof Error ? e.message : 'Failed to load property');
        setLoading(false);
      });
  }, [id]);

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-gray-200 rounded w-1/3" />
          <div className="h-4 bg-gray-200 rounded w-1/2" />
          <div className="h-64 bg-gray-200 rounded" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <h1 className="text-lg font-semibold text-gray-900">Connection Error</h1>
        <p className="text-sm text-gray-600 mt-1">
          Unable to connect to the database. Please check your internet connection and try again.
        </p>
        <p className="text-xs text-gray-500 mt-2">Error: {error}</p>
      </div>
    );
  }

  if (!property) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <h1 className="text-lg font-semibold text-gray-900">Property not found</h1>
        <p className="text-sm text-gray-600 mt-1">This property id does not exist.</p>
      </div>
    );
  }

  return <PropertyOverviewClient property={property} />;
}
