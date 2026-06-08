'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  IoBusinessOutline,
  IoLocationOutline,
  IoResizeOutline,
  IoBedOutline,
  IoCashOutline,
  IoStarOutline,
  IoImagesOutline,
  IoCheckmarkCircle,
  IoCheckmarkDoneOutline,
} from 'react-icons/io5';
import type {
  PropertyType,
  PropertyStatus,
  AreaUnit,
  AreaMeasurement,
  FacingDirection,
  TransactionType,
  Furnishing,
  PossessionStatus,
  ListedBy,
  OwnershipType,
  WaterSource,
  PowerBackup,
  PriceUnit,
} from '@/lib/firestore/properties';
import { AREA_UNITS, AREA_UNIT_LABEL, toSqft } from '@/lib/properties/units';
import { searchPlaces, getPlaceDetails, type PlaceResult } from '@/lib/googlePlaces';
import { formatPrice } from '@/lib/properties';
import { cn } from '@/lib/utils';

// ========== Types ==========

export type PropertyFormValues = {
  title: string;
  type: PropertyType;
  status: PropertyStatus;
  price: number;
  priceUnit?: PriceUnit;
  pricePerSqft?: number;
  negotiable?: boolean;
  maintenanceCharges?: number;
  brokerage?: string;
  loanAvailable?: boolean;

  location: string;
  addressLine?: string;
  locality?: string;
  subLocality?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pincode?: string;
  coordinates?: { lat: number; lng: number };

  bedrooms: number;
  bathrooms: number;
  balconies?: number;
  parkingCovered?: number;
  parkingOpen?: number;
  floor?: number;
  totalFloors?: number;
  furnishing?: Furnishing;
  furnishingItems?: string[];
  facing?: FacingDirection;
  ageOfProperty?: string;
  possessionStatus?: PossessionStatus;
  availableFrom?: string;
  transactionType?: TransactionType;

  area: number;
  primaryArea?: AreaMeasurement;
  carpetArea?: AreaMeasurement;
  builtUpArea?: AreaMeasurement;
  superBuiltUpArea?: AreaMeasurement;
  plotArea?: AreaMeasurement;
  plotLength?: number;
  plotBreadth?: number;
  plotLengthUnit?: 'ft' | 'm';

  projectName?: string;
  builderName?: string;
  reraId?: string;
  reraApproved?: boolean;
  approvals?: string[];
  totalUnits?: number;
  totalTowers?: number;

  surveyNumber?: string;
  khasraNumber?: string;
  gataNumber?: string;
  landUse?: string;
  roadWidth?: number;
  roadWidthUnit?: 'ft' | 'm';
  boundaryWall?: boolean;
  cornerPlot?: boolean;
  openSides?: number;

  waterSource?: WaterSource;
  powerBackup?: PowerBackup;
  ownership?: OwnershipType;
  listedBy?: ListedBy;

  imageUrl?: string;
  images?: string[];
  brochureUrl?: string;
  floorPlanUrl?: string;
  videoUrl?: string;
  virtualTourUrl?: string;

  description?: string;
  features: string[];
};

export const EMPTY_PROPERTY_FORM: PropertyFormValues = {
  title: '',
  type: 'Apartment',
  status: 'Available',
  price: 0,
  priceUnit: 'Lakh',
  transactionType: 'Resale',
  listedBy: 'Owner',
  ownership: 'Freehold',
  possessionStatus: 'Ready to Move',
  negotiable: false,
  location: '',
  bedrooms: 2,
  bathrooms: 2,
  balconies: 0,
  parkingCovered: 0,
  parkingOpen: 0,
  furnishing: 'Unfurnished',
  facing: 'East',
  area: 0,
  primaryArea: { value: 0, unit: 'sqft' },
  carpetArea: { value: 0, unit: 'sqft' },
  builtUpArea: { value: 0, unit: 'sqft' },
  superBuiltUpArea: { value: 0, unit: 'sqft' },
  plotArea: { value: 0, unit: 'sqyd' },
  plotLengthUnit: 'ft',
  roadWidthUnit: 'ft',
  approvals: [],
  furnishingItems: [],
  images: [],
  features: [],
};

// ========== Constants ==========

const RESIDENTIAL_TYPES: PropertyType[] = [
  'Apartment',
  'Villa',
  'Independent House',
  'Builder Floor',
  'Penthouse',
  'Studio',
  'Duplex',
  'Residence',
  'Farmhouse',
];

const PLOT_TYPES: PropertyType[] = [
  'Plots',
  'Open Plot',
  'Residential Plot',
  'Agricultural Land',
  'Commercial Land',
  'Industrial Land',
  'Farm Land',
];

const COMMERCIAL_TYPES: PropertyType[] = ['Office Space', 'Shop', 'Showroom', 'Warehouse'];

const PROJECT_TYPES: PropertyType[] = ['Project / Building'];

const FACING_OPTIONS: FacingDirection[] = [
  'North',
  'South',
  'East',
  'West',
  'North-East',
  'North-West',
  'South-East',
  'South-West',
];

const FURNISHING_ITEMS = [
  'Modular Kitchen',
  'AC',
  'Geyser',
  'TV',
  'Fridge',
  'Microwave',
  'Washing Machine',
  'Bed',
  'Wardrobe',
  'Sofa',
  'Dining Table',
  'Curtains',
  'Light Fittings',
  'Fans',
  'Chimney',
  'Water Purifier',
];

const FEATURES_RESIDENTIAL = [
  'Swimming Pool',
  'Gym / Fitness Center',
  'Garden',
  'Clubhouse',
  "Children's Play Area",
  'Lift',
  'Power Backup',
  '24x7 Security',
  'CCTV',
  'Parking',
  'Balcony',
  'Spa',
  'Jogging Track',
  'Indoor Games',
  'Vastu Compliant',
  'Rain Water Harvesting',
];

const FEATURES_PLOT = [
  'Boundary Wall',
  'Corner Plot',
  'Gated Community',
  'Park Facing',
  'Electricity Connection',
  'Water Connection',
  'Sewerage',
  'Internal Road',
];

const FEATURES_COMMERCIAL = [
  'Reception',
  'Lift',
  'Conference Room',
  'Pantry',
  'Cafeteria',
  'Power Backup',
  'CCTV',
  'Parking',
  '24x7 Access',
  'Loading / Unloading',
];

const APPROVALS = [
  'RERA',
  'BBMP',
  'BDA',
  'DTCP',
  'Municipal',
  'Gram Panchayat',
  'CIDCO',
  'MHADA',
  'Bank Approved',
];

// ========== Helpers ==========

function isPlotLike(type: PropertyType): boolean {
  return PLOT_TYPES.includes(type);
}
function isResidential(type: PropertyType): boolean {
  return RESIDENTIAL_TYPES.includes(type);
}
function isCommercial(type: PropertyType): boolean {
  return COMMERCIAL_TYPES.includes(type);
}
function isProject(type: PropertyType): boolean {
  return PROJECT_TYPES.includes(type);
}

function getFeaturesFor(type: PropertyType): string[] {
  if (isPlotLike(type)) return FEATURES_PLOT;
  if (isCommercial(type)) return FEATURES_COMMERCIAL;
  return FEATURES_RESIDENTIAL;
}

function getAreaSqft(v: PropertyFormValues): number {
  if (v.superBuiltUpArea?.value) return toSqft(v.superBuiltUpArea.value, v.superBuiltUpArea.unit);
  if (v.builtUpArea?.value) return toSqft(v.builtUpArea.value, v.builtUpArea.unit);
  if (v.carpetArea?.value) return toSqft(v.carpetArea.value, v.carpetArea.unit);
  if (v.plotArea?.value) return toSqft(v.plotArea.value, v.plotArea.unit);
  if (v.primaryArea?.value) return toSqft(v.primaryArea.value, v.primaryArea.unit);
  return 0;
}

// ========== Step Definitions ==========

type StepId =
  | 'type'
  | 'basic'
  | 'location'
  | 'area'
  | 'configuration'
  | 'pricing'
  | 'amenities'
  | 'media'
  | 'review';

type Step = {
  id: StepId;
  label: string;
  shortLabel: string;
  icon: React.ReactNode;
  description: string;
  validate?: (v: PropertyFormValues) => string | null;
};

const STEPS: Step[] = [
  {
    id: 'type',
    label: 'Property Type',
    shortLabel: 'Type',
    icon: <IoBusinessOutline />,
    description: "What kind of property are you listing? We'll tailor the next steps based on this.",
  },
  {
    id: 'basic',
    label: 'Basic Details',
    shortLabel: 'Basic',
    icon: <IoCheckmarkCircle />,
    description: 'Give the listing a clear title and tell us how it is being offered.',
    validate: (v) => (v.title.trim() ? null : 'Please give your property a title.'),
  },
  {
    id: 'location',
    label: 'Location',
    shortLabel: 'Location',
    icon: <IoLocationOutline />,
    description: "Where is the property located? The more accurate, the better the leads.",
    validate: (v) => (v.location.trim() ? null : 'A primary location is required.'),
  },
  {
    id: 'area',
    label: 'Area & Dimensions',
    shortLabel: 'Area',
    icon: <IoResizeOutline />,
    description: 'Enter the area in your preferred unit — we convert it to sqft for filters.',
    validate: (v) =>
      getAreaSqft(v) > 0 ? null : 'Please enter at least one area (carpet / built-up / plot).',
  },
  {
    id: 'configuration',
    label: 'Configuration',
    shortLabel: 'Config',
    icon: <IoBedOutline />,
    description: 'Rooms, parking, furnishing, facing — anything that defines the property.',
  },
  {
    id: 'pricing',
    label: 'Pricing & Terms',
    shortLabel: 'Pricing',
    icon: <IoCashOutline />,
    description: 'Set the asking price and key commercial terms.',
  },
  {
    id: 'amenities',
    label: 'Amenities & Approvals',
    shortLabel: 'Amenities',
    icon: <IoStarOutline />,
    description: 'Add the amenities and approvals that make this property stand out.',
  },
  {
    id: 'media',
    label: 'Photos & Media',
    shortLabel: 'Photos',
    icon: <IoImagesOutline />,
    description: 'High-quality photos drive 4× more enquiries. Add as many as you can.',
  },
  {
    id: 'review',
    label: 'Review & Submit',
    shortLabel: 'Review',
    icon: <IoCheckmarkDoneOutline />,
    description: 'Quick scan before publishing.',
  },
];

// ========== Component ==========

export default function PropertyForm({
  value,
  onChange,
  imagePreviews,
  onUpload,
  onRemoveImage,
  uploading,
  onSubmit,
  onCancel,
  submitting = false,
  submitLabel = 'Publish property',
}: {
  value: PropertyFormValues;
  onChange: (next: PropertyFormValues) => void;
  imagePreviews: string[];
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveImage: (idx: number) => void;
  uploading: boolean;
  onSubmit: () => void | Promise<void>;
  onCancel: () => void;
  submitting?: boolean;
  submitLabel?: string;
}) {
  const [stepIndex, setStepIndex] = useState(0);
  const [touched, setTouched] = useState<Record<StepId, boolean>>({} as Record<StepId, boolean>);
  const [stepError, setStepError] = useState<string | null>(null);
  const [placeSuggestions, setPlaceSuggestions] = useState<PlaceResult[]>([]);
  const [showPlaceSuggestions, setShowPlaceSuggestions] = useState(false);

  const update = (patch: Partial<PropertyFormValues>) => onChange({ ...value, ...patch });
  const updateMeasurement = (key: keyof PropertyFormValues, m: Partial<AreaMeasurement>) => {
    const current = (value[key] as AreaMeasurement | undefined) ?? { value: 0, unit: 'sqft' as AreaUnit };
    update({ [key]: { ...current, ...m } } as Partial<PropertyFormValues>);
  };

  const toggleStringArray = (key: 'features' | 'furnishingItems' | 'approvals', item: string) => {
    const current = (value[key] as string[] | undefined) ?? [];
    update({
      [key]: current.includes(item) ? current.filter((x) => x !== item) : [...current, item],
    } as Partial<PropertyFormValues>);
  };

  // Decide which steps apply for the chosen property type
  const activeSteps = useMemo(() => {
    return STEPS.filter((s) => {
      if (s.id === 'configuration' && isPlotLike(value.type)) {
        return true; // we still show — but with plot-relevant fields
      }
      return true;
    });
  }, [value.type]);

  const step = activeSteps[stepIndex];
  const isLastStep = stepIndex === activeSteps.length - 1;
  const isFirstStep = stepIndex === 0;
  const completedThroughIdx = stepIndex;

  // Auto-compute canonical sqft whenever area inputs change
  useEffect(() => {
    const sqft = getAreaSqft(value);
    if (sqft !== value.area) onChange({ ...value, area: sqft });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    value.carpetArea?.value,
    value.carpetArea?.unit,
    value.builtUpArea?.value,
    value.builtUpArea?.unit,
    value.superBuiltUpArea?.value,
    value.superBuiltUpArea?.unit,
    value.plotArea?.value,
    value.plotArea?.unit,
    value.primaryArea?.value,
    value.primaryArea?.unit,
  ]);

  const handleLocationSearch = async (q: string) => {
    update({ location: q });
    if (q.length >= 2) {
      try {
        const results = await searchPlaces(q);
        setPlaceSuggestions(results);
        setShowPlaceSuggestions(true);
      } catch {
        setPlaceSuggestions([]);
      }
    } else {
      setPlaceSuggestions([]);
      setShowPlaceSuggestions(false);
    }
  };

  const selectPlace = async (place: PlaceResult) => {
    update({ location: place.description });
    setShowPlaceSuggestions(false);
    setPlaceSuggestions([]);
    try {
      const coords = await getPlaceDetails(place.placeId);
      if (coords) update({ coordinates: coords });
    } catch {
      /* ignore */
    }
  };

  const goNext = () => {
    setTouched((t) => ({ ...t, [step.id]: true }));
    const err = step.validate?.(value);
    if (err) {
      setStepError(err);
      return;
    }
    setStepError(null);
    if (isLastStep) {
      onSubmit();
      return;
    }
    setStepIndex((i) => Math.min(activeSteps.length - 1, i + 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    setStepError(null);
    if (isFirstStep) {
      onCancel();
      return;
    }
    setStepIndex((i) => Math.max(0, i - 1));
  };

  const goToStep = (i: number) => {
    if (i > stepIndex) {
      // jumping forward: validate every step in between
      for (let j = stepIndex; j < i; j += 1) {
        const e = activeSteps[j].validate?.(value);
        if (e) {
          setStepIndex(j);
          setStepError(e);
          setTouched((t) => ({ ...t, [activeSteps[j].id]: true }));
          return;
        }
      }
    }
    setStepError(null);
    setStepIndex(i);
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Stepper */}
      <Stepper steps={activeSteps} current={stepIndex} completedThrough={completedThroughIdx} onGoTo={goToStep} />

      {/* Step header */}
      <div>
        <div className="flex items-center gap-2 text-blue-600 text-xs font-semibold uppercase tracking-wide">
          <span>Step {stepIndex + 1} of {activeSteps.length}</span>
        </div>
        <h2 className="mt-1 text-xl font-semibold text-gray-900">{step.label}</h2>
        <p className="mt-0.5 text-sm text-gray-500">{step.description}</p>
      </div>

      {stepError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {stepError}
        </div>
      )}

      {/* Step body */}
      <div className="min-h-[280px]">
        {step.id === 'type' && (
          <TypeStep
            value={value}
            onPick={(t) => update({ type: t })}
          />
        )}

        {step.id === 'basic' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FieldFull label="Property title *" hint="Headline that buyers see first. Keep it descriptive.">
              <input
                value={value.title}
                onChange={(e) => update({ title: e.target.value })}
                placeholder="e.g. Spacious 3BHK Apartment in Wakad with garden view"
                className="input-field"
                autoFocus
              />
            </FieldFull>
            <Field label="Listing Status">
              <select
                value={value.status}
                onChange={(e) => update({ status: e.target.value as PropertyStatus })}
                className="input-field"
              >
                {(['Available', 'Under Contract', 'Sold', 'Rented'] as PropertyStatus[]).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Transaction Type">
              <select
                value={value.transactionType ?? 'Resale'}
                onChange={(e) => update({ transactionType: e.target.value as TransactionType })}
                className="input-field"
              >
                {(['New', 'Resale', 'Rent / Lease'] as TransactionType[]).map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Listed By">
              <select
                value={value.listedBy ?? 'Owner'}
                onChange={(e) => update({ listedBy: e.target.value as ListedBy })}
                className="input-field"
              >
                {(['Owner', 'Builder', 'Dealer', 'Agent'] as ListedBy[]).map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Ownership">
              <select
                value={value.ownership ?? 'Freehold'}
                onChange={(e) => update({ ownership: e.target.value as OwnershipType })}
                className="input-field"
              >
                {(['Freehold', 'Leasehold', 'Co-operative Society', 'Power of Attorney'] as OwnershipType[]).map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Possession">
              <select
                value={value.possessionStatus ?? 'Ready to Move'}
                onChange={(e) => update({ possessionStatus: e.target.value as PossessionStatus })}
                className="input-field"
              >
                {(['Ready to Move', 'Under Construction'] as PossessionStatus[]).map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <Field label="Available From">
              <input
                type="date"
                value={value.availableFrom ?? ''}
                onChange={(e) => update({ availableFrom: e.target.value })}
                className="input-field"
              />
            </Field>
            <Field label="Age of Property">
              <select
                value={value.ageOfProperty ?? ''}
                onChange={(e) => update({ ageOfProperty: e.target.value })}
                className="input-field"
              >
                <option value="">Select…</option>
                <option>New Construction</option>
                <option>Less than 1 year</option>
                <option>1-5 years</option>
                <option>5-10 years</option>
                <option>10-20 years</option>
                <option>20+ years</option>
              </select>
            </Field>
          </div>
        )}

        {step.id === 'location' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FieldFull label="Search location *" hint="Start typing to get suggestions from Google.">
              <div className="relative">
                <input
                  value={value.location}
                  onChange={(e) => handleLocationSearch(e.target.value)}
                  onFocus={() => {
                    if (value.location.length >= 2) setShowPlaceSuggestions(true);
                  }}
                  onBlur={() => setTimeout(() => setShowPlaceSuggestions(false), 200)}
                  placeholder="Search city, locality, landmark…"
                  className="input-field"
                />
                {showPlaceSuggestions && placeSuggestions.length > 0 && (
                  <div className="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                    {placeSuggestions.map((p) => (
                      <button
                        key={p.placeId}
                        type="button"
                        onClick={() => selectPlace(p)}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 border-b last:border-b-0"
                      >
                        {p.description}
                      </button>
                    ))}
                  </div>
                )}
                {value.coordinates && (
                  <p className="text-[10px] text-gray-500 mt-1">
                    Coordinates: {value.coordinates.lat.toFixed(6)}, {value.coordinates.lng.toFixed(6)}
                  </p>
                )}
              </div>
            </FieldFull>

            <FieldFull label="Address line">
              <input
                value={value.addressLine ?? ''}
                onChange={(e) => update({ addressLine: e.target.value })}
                placeholder="Building / society name, street"
                className="input-field"
              />
            </FieldFull>

            <Field label="Locality">
              <input value={value.locality ?? ''} onChange={(e) => update({ locality: e.target.value })} className="input-field" />
            </Field>
            <Field label="Sub-locality">
              <input value={value.subLocality ?? ''} onChange={(e) => update({ subLocality: e.target.value })} className="input-field" />
            </Field>
            <Field label="Landmark">
              <input value={value.landmark ?? ''} onChange={(e) => update({ landmark: e.target.value })} className="input-field" />
            </Field>
            <Field label="City">
              <input value={value.city ?? ''} onChange={(e) => update({ city: e.target.value })} className="input-field" />
            </Field>
            <Field label="State">
              <input value={value.state ?? ''} onChange={(e) => update({ state: e.target.value })} className="input-field" />
            </Field>
            <Field label="Pincode">
              <input value={value.pincode ?? ''} onChange={(e) => update({ pincode: e.target.value })} className="input-field" maxLength={6} />
            </Field>
          </div>
        )}

        {step.id === 'area' && (
          <div className="space-y-3">
            {!isPlotLike(value.type) && (
              <>
                <MeasurementInput label="Carpet area" value={value.carpetArea} onChange={(m) => updateMeasurement('carpetArea', m)} />
                <MeasurementInput label="Built-up area" value={value.builtUpArea} onChange={(m) => updateMeasurement('builtUpArea', m)} />
                <MeasurementInput label="Super built-up area" value={value.superBuiltUpArea} onChange={(m) => updateMeasurement('superBuiltUpArea', m)} />
              </>
            )}
            {(isPlotLike(value.type) || value.type === 'Villa' || value.type === 'Independent House' || value.type === 'Farmhouse') && (
              <MeasurementInput
                label={isPlotLike(value.type) ? 'Plot area *' : 'Plot area'}
                value={value.plotArea}
                onChange={(m) => updateMeasurement('plotArea', m)}
              />
            )}
            {isPlotLike(value.type) && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <Field label="Length">
                  <input
                    type="number"
                    value={value.plotLength ?? ''}
                    onChange={(e) => update({ plotLength: e.target.value === '' ? undefined : Number(e.target.value) })}
                    className="input-field"
                  />
                </Field>
                <Field label="Breadth">
                  <input
                    type="number"
                    value={value.plotBreadth ?? ''}
                    onChange={(e) => update({ plotBreadth: e.target.value === '' ? undefined : Number(e.target.value) })}
                    className="input-field"
                  />
                </Field>
                <Field label="Unit">
                  <select
                    value={value.plotLengthUnit ?? 'ft'}
                    onChange={(e) => update({ plotLengthUnit: e.target.value as 'ft' | 'm' })}
                    className="input-field"
                  >
                    <option value="ft">Feet</option>
                    <option value="m">Meter</option>
                  </select>
                </Field>
              </div>
            )}
            <div className="rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2 text-xs text-blue-800">
              Saved canonical area for filtering: <strong>{value.area.toLocaleString('en-IN')} sqft</strong>
            </div>
          </div>
        )}

        {step.id === 'configuration' && (
          <ConfigurationStep
            value={value}
            update={update}
            toggleFurnishingItem={(item) => toggleStringArray('furnishingItems', item)}
          />
        )}

        {step.id === 'pricing' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Field label="Price (₹) *">
              <input
                type="number"
                value={value.price || ''}
                onChange={(e) => update({ price: Number(e.target.value) })}
                className="input-field"
                placeholder="0"
              />
            </Field>
            <Field label="Price unit">
              <select
                value={value.priceUnit ?? 'Lakh'}
                onChange={(e) => update({ priceUnit: e.target.value as PriceUnit })}
                className="input-field"
              >
                {(['Lakh', 'Crore', 'Absolute', 'Per sqft'] as PriceUnit[]).map((u) => (
                  <option key={u}>{u}</option>
                ))}
              </select>
            </Field>
            <Field label="Price per sqft (₹)">
              <input
                type="number"
                value={value.pricePerSqft ?? ''}
                onChange={(e) => update({ pricePerSqft: e.target.value === '' ? undefined : Number(e.target.value) })}
                className="input-field"
              />
            </Field>
            <Field label="Maintenance / month (₹)">
              <input
                type="number"
                value={value.maintenanceCharges ?? ''}
                onChange={(e) => update({ maintenanceCharges: e.target.value === '' ? undefined : Number(e.target.value) })}
                className="input-field"
              />
            </Field>
            <Field label="Brokerage">
              <input
                value={value.brokerage ?? ''}
                onChange={(e) => update({ brokerage: e.target.value })}
                placeholder="e.g. 1% or No brokerage"
                className="input-field"
              />
            </Field>
            <Field label="Loan available">
              <select
                value={value.loanAvailable ? 'yes' : 'no'}
                onChange={(e) => update({ loanAvailable: e.target.value === 'yes' })}
                className="input-field"
              >
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </Field>
            <FieldFull label="">
              <label className="inline-flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={!!value.negotiable}
                  onChange={(e) => update({ negotiable: e.target.checked })}
                  className="w-4 h-4"
                />
                Price negotiable
              </label>
            </FieldFull>
          </div>
        )}

        {step.id === 'amenities' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-2">Amenities</h3>
              <p className="text-xs text-gray-500 mb-2">Select all the amenities available with this property.</p>
              <div className="flex flex-wrap gap-2">
                {getFeaturesFor(value.type).map((f) => (
                  <TogglePill
                    key={f}
                    label={f}
                    active={value.features.includes(f)}
                    onClick={() => toggleStringArray('features', f)}
                  />
                ))}
              </div>
            </div>

            {(isResidential(value.type) || isProject(value.type) || isCommercial(value.type)) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Field label="Project / Society name">
                  <input
                    value={value.projectName ?? ''}
                    onChange={(e) => update({ projectName: e.target.value })}
                    className="input-field"
                  />
                </Field>
                <Field label="Builder / Developer">
                  <input
                    value={value.builderName ?? ''}
                    onChange={(e) => update({ builderName: e.target.value })}
                    className="input-field"
                  />
                </Field>
                <Field label="RERA ID">
                  <input value={value.reraId ?? ''} onChange={(e) => update({ reraId: e.target.value })} className="input-field" />
                </Field>
                <Field label="RERA approved">
                  <select
                    value={value.reraApproved ? 'yes' : 'no'}
                    onChange={(e) => update({ reraApproved: e.target.value === 'yes' })}
                    className="input-field"
                  >
                    <option value="no">No</option>
                    <option value="yes">Yes</option>
                  </select>
                </Field>
                {isProject(value.type) && (
                  <>
                    <Field label="Total units">
                      <input
                        type="number"
                        value={value.totalUnits ?? ''}
                        onChange={(e) => update({ totalUnits: e.target.value === '' ? undefined : Number(e.target.value) })}
                        className="input-field"
                      />
                    </Field>
                    <Field label="Total towers / blocks">
                      <input
                        type="number"
                        value={value.totalTowers ?? ''}
                        onChange={(e) => update({ totalTowers: e.target.value === '' ? undefined : Number(e.target.value) })}
                        className="input-field"
                      />
                    </Field>
                  </>
                )}
                <FieldFull label="Other approvals">
                  <div className="flex flex-wrap gap-2">
                    {APPROVALS.map((a) => (
                      <TogglePill
                        key={a}
                        label={a}
                        active={!!value.approvals?.includes(a)}
                        onClick={() => toggleStringArray('approvals', a)}
                      />
                    ))}
                  </div>
                </FieldFull>
              </div>
            )}

            {isPlotLike(value.type) && (
              <div className="border-t border-gray-100 pt-4">
                <h3 className="text-sm font-semibold text-gray-700 mb-3">Plot / land details</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field label="Survey number">
                    <input value={value.surveyNumber ?? ''} onChange={(e) => update({ surveyNumber: e.target.value })} className="input-field" />
                  </Field>
                  <Field label="Khasra number">
                    <input value={value.khasraNumber ?? ''} onChange={(e) => update({ khasraNumber: e.target.value })} className="input-field" />
                  </Field>
                  <Field label="Land use / zoning">
                    <input
                      value={value.landUse ?? ''}
                      onChange={(e) => update({ landUse: e.target.value })}
                      placeholder="Residential, Agricultural, Mixed…"
                      className="input-field"
                    />
                  </Field>
                  <Field label="Road width">
                    <input
                      type="number"
                      value={value.roadWidth ?? ''}
                      onChange={(e) => update({ roadWidth: e.target.value === '' ? undefined : Number(e.target.value) })}
                      className="input-field"
                    />
                  </Field>
                  <Field label="Road width unit">
                    <select
                      value={value.roadWidthUnit ?? 'ft'}
                      onChange={(e) => update({ roadWidthUnit: e.target.value as 'ft' | 'm' })}
                      className="input-field"
                    >
                      <option value="ft">Feet</option>
                      <option value="m">Meter</option>
                    </select>
                  </Field>
                  <Field label="Open sides">
                    <select
                      value={value.openSides ?? ''}
                      onChange={(e) => update({ openSides: e.target.value === '' ? undefined : Number(e.target.value) })}
                      className="input-field"
                    >
                      <option value="">Select…</option>
                      <option value={1}>1</option>
                      <option value={2}>2</option>
                      <option value={3}>3</option>
                      <option value={4}>4</option>
                    </select>
                  </Field>
                  <FieldFull label="">
                    <div className="flex flex-wrap gap-4 text-sm">
                      <label className="inline-flex items-center gap-2 text-gray-700">
                        <input
                          type="checkbox"
                          checked={!!value.boundaryWall}
                          onChange={(e) => update({ boundaryWall: e.target.checked })}
                          className="w-4 h-4"
                        />
                        Boundary wall
                      </label>
                      <label className="inline-flex items-center gap-2 text-gray-700">
                        <input
                          type="checkbox"
                          checked={!!value.cornerPlot}
                          onChange={(e) => update({ cornerPlot: e.target.checked })}
                          className="w-4 h-4"
                        />
                        Corner plot
                      </label>
                    </div>
                  </FieldFull>
                </div>
              </div>
            )}
          </div>
        )}

        {step.id === 'media' && (
          <div className="space-y-4">
            <FieldFull label="Property photos" hint="JPG / PNG / WebP. First image becomes the cover photo.">
              <div className="rounded-xl border-2 border-dashed border-gray-300 hover:border-blue-400 transition-colors bg-gray-50/40 p-4 text-center">
                <input
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  multiple
                  onChange={onUpload}
                  disabled={uploading}
                  className="w-full text-sm"
                />
                {uploading && <p className="text-xs text-blue-600 mt-1">Uploading…</p>}
              </div>
              {imagePreviews.length > 0 && (
                <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-2">
                  {imagePreviews.map((url, idx) => (
                    <div key={idx} className="relative group">
                      <img src={url} alt={`Preview ${idx + 1}`} className="h-24 w-full object-cover rounded-lg border border-gray-200" />
                      {idx === 0 && (
                        <span className="absolute bottom-1 left-1 px-1.5 py-0.5 bg-black/60 text-white text-[10px] rounded">Cover</span>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveImage(idx)}
                        className="absolute top-1 right-1 w-5 h-5 bg-red-500 text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-xs"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </FieldFull>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Floor plan URL"><input value={value.floorPlanUrl ?? ''} onChange={(e) => update({ floorPlanUrl: e.target.value })} className="input-field" /></Field>
              <Field label="Brochure URL"><input value={value.brochureUrl ?? ''} onChange={(e) => update({ brochureUrl: e.target.value })} className="input-field" /></Field>
              <Field label="Video URL (YouTube etc.)"><input value={value.videoUrl ?? ''} onChange={(e) => update({ videoUrl: e.target.value })} className="input-field" /></Field>
              <Field label="Virtual tour URL"><input value={value.virtualTourUrl ?? ''} onChange={(e) => update({ virtualTourUrl: e.target.value })} className="input-field" /></Field>
            </div>

            <FieldFull label="Description" hint="Highlight nearby landmarks, recent renovations, or anything that sets this property apart.">
              <textarea
                value={value.description ?? ''}
                onChange={(e) => update({ description: e.target.value })}
                className="input-field h-32"
                placeholder="Detailed description…"
              />
            </FieldFull>
          </div>
        )}

        {step.id === 'review' && <ReviewStep value={value} imagePreviews={imagePreviews} onJump={goToStep} steps={activeSteps} />}
      </div>

      {/* Footer */}
      <div className="sticky -bottom-6 -mx-6 mt-2 px-6 py-3 bg-white border-t border-gray-100 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={goBack}
          disabled={submitting}
          className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
        >
          {isFirstStep ? 'Cancel' : '← Back'}
        </button>

        <div className="hidden sm:block text-xs text-gray-400">
          {isLastStep ? 'Ready to publish' : `Next: ${activeSteps[stepIndex + 1]?.shortLabel ?? ''}`}
        </div>

        <button
          type="button"
          onClick={goNext}
          disabled={submitting || (isLastStep && !value.title.trim()) || (isLastStep && !value.location.trim())}
          className="px-5 py-2 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {submitting ? 'Saving…' : isLastStep ? submitLabel : 'Next →'}
        </button>
      </div>

      <style jsx>{`
        :global(.input-field) {
          width: 100%;
          border: 1px solid #d1d5db;
          border-radius: 0.5rem;
          padding: 0.5rem 0.75rem;
          font-size: 0.875rem;
          background: #fff;
        }
        :global(.input-field:focus) {
          outline: none;
          box-shadow: 0 0 0 2px rgb(59 130 246 / 0.45);
          border-color: rgb(59 130 246);
        }
        :global(textarea.input-field) {
          resize: vertical;
          min-height: 6rem;
        }
      `}</style>
    </div>
  );
}

// ========== Sub-components ==========

function Stepper({
  steps,
  current,
  completedThrough,
  onGoTo,
}: {
  steps: Step[];
  current: number;
  completedThrough: number;
  onGoTo: (i: number) => void;
}) {
  return (
    <div className="overflow-x-auto -mx-2 px-2">
      <ol className="flex items-center min-w-max gap-1">
        {steps.map((s, i) => {
          const isCurrent = i === current;
          const isDone = i < completedThrough;
          return (
            <li key={s.id} className="flex items-center">
              <button
                type="button"
                onClick={() => onGoTo(i)}
                className={cn(
                  'flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition-colors',
                  isCurrent
                    ? 'bg-blue-600 text-white'
                    : isDone
                    ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    : 'bg-gray-100 text-gray-500 hover:bg-gray-200',
                )}
                title={s.label}
              >
                <span
                  className={cn(
                    'w-5 h-5 rounded-full inline-flex items-center justify-center text-[10px] font-bold',
                    isCurrent ? 'bg-white/20' : isDone ? 'bg-emerald-100' : 'bg-white',
                  )}
                >
                  {isDone ? '✓' : i + 1}
                </span>
                <span className="whitespace-nowrap">{s.shortLabel}</span>
              </button>
              {i < steps.length - 1 && (
                <span className={cn('mx-1 h-px w-4 sm:w-6', i < completedThrough ? 'bg-emerald-300' : 'bg-gray-200')} />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function TypeStep({ value, onPick }: { value: PropertyFormValues; onPick: (t: PropertyType) => void }) {
  const groups: { label: string; items: PropertyType[]; tone: string }[] = [
    { label: 'Residential', items: RESIDENTIAL_TYPES, tone: 'blue' },
    { label: 'Plot / Land', items: PLOT_TYPES, tone: 'emerald' },
    { label: 'Commercial', items: COMMERCIAL_TYPES, tone: 'amber' },
    { label: 'Project / Building', items: PROJECT_TYPES, tone: 'violet' },
  ];
  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <div key={g.label}>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">{g.label}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {g.items.map((t) => {
              const active = value.type === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => onPick(t)}
                  className={cn(
                    'rounded-xl border px-3 py-3 text-left text-sm font-medium transition-all',
                    active
                      ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-sm ring-1 ring-blue-100'
                      : 'border-gray-200 bg-white text-gray-700 hover:border-blue-300 hover:bg-blue-50/40',
                  )}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function ConfigurationStep({
  value,
  update,
  toggleFurnishingItem,
}: {
  value: PropertyFormValues;
  update: (patch: Partial<PropertyFormValues>) => void;
  toggleFurnishingItem: (item: string) => void;
}) {
  if (isPlotLike(value.type)) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Facing">
          <select
            value={value.facing ?? ''}
            onChange={(e) => update({ facing: e.target.value as FacingDirection })}
            className="input-field"
          >
            <option value="">Select…</option>
            {FACING_OPTIONS.map((f) => (
              <option key={f}>{f}</option>
            ))}
          </select>
        </Field>
        <Field label="Water source">
          <select
            value={value.waterSource ?? ''}
            onChange={(e) => update({ waterSource: e.target.value as WaterSource })}
            className="input-field"
          >
            <option value="">Select…</option>
            <option>Municipal</option>
            <option>Borewell</option>
            <option>Both</option>
            <option>Tanker</option>
          </select>
        </Field>
        <Field label="Power backup">
          <select
            value={value.powerBackup ?? ''}
            onChange={(e) => update({ powerBackup: e.target.value as PowerBackup })}
            className="input-field"
          >
            <option value="">Select…</option>
            <option>None</option>
            <option>Partial</option>
            <option>Full</option>
          </select>
        </Field>
        <FieldFull label="">
          <p className="text-xs text-gray-500">More plot-specific details (Survey/Khasra, road width, corner plot…) appear on the next step.</p>
        </FieldFull>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Field label="Bedrooms">
        <input
          type="number"
          min={0}
          value={value.bedrooms}
          onChange={(e) => update({ bedrooms: Number(e.target.value) })}
          className="input-field"
        />
      </Field>
      <Field label="Bathrooms">
        <input
          type="number"
          min={0}
          value={value.bathrooms}
          onChange={(e) => update({ bathrooms: Number(e.target.value) })}
          className="input-field"
        />
      </Field>
      <Field label="Balconies">
        <input
          type="number"
          min={0}
          value={value.balconies ?? 0}
          onChange={(e) => update({ balconies: Number(e.target.value) })}
          className="input-field"
        />
      </Field>
      <Field label="Floor (this property)">
        <input
          type="number"
          value={value.floor ?? ''}
          onChange={(e) => update({ floor: e.target.value === '' ? undefined : Number(e.target.value) })}
          className="input-field"
        />
      </Field>
      <Field label="Total floors">
        <input
          type="number"
          value={value.totalFloors ?? ''}
          onChange={(e) => update({ totalFloors: e.target.value === '' ? undefined : Number(e.target.value) })}
          className="input-field"
        />
      </Field>
      <Field label="Facing">
        <select
          value={value.facing ?? ''}
          onChange={(e) => update({ facing: e.target.value as FacingDirection })}
          className="input-field"
        >
          <option value="">Select…</option>
          {FACING_OPTIONS.map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </Field>
      <Field label="Furnishing">
        <select
          value={value.furnishing ?? 'Unfurnished'}
          onChange={(e) => update({ furnishing: e.target.value as Furnishing })}
          className="input-field"
        >
          {(['Furnished', 'Semi-Furnished', 'Unfurnished'] as Furnishing[]).map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </Field>
      <Field label="Covered parking">
        <input
          type="number"
          min={0}
          value={value.parkingCovered ?? 0}
          onChange={(e) => update({ parkingCovered: Number(e.target.value) })}
          className="input-field"
        />
      </Field>
      <Field label="Open parking">
        <input
          type="number"
          min={0}
          value={value.parkingOpen ?? 0}
          onChange={(e) => update({ parkingOpen: Number(e.target.value) })}
          className="input-field"
        />
      </Field>
      <Field label="Water source">
        <select
          value={value.waterSource ?? ''}
          onChange={(e) => update({ waterSource: e.target.value as WaterSource })}
          className="input-field"
        >
          <option value="">Select…</option>
          <option>Municipal</option>
          <option>Borewell</option>
          <option>Both</option>
          <option>Tanker</option>
        </select>
      </Field>
      <Field label="Power backup">
        <select
          value={value.powerBackup ?? ''}
          onChange={(e) => update({ powerBackup: e.target.value as PowerBackup })}
          className="input-field"
        >
          <option value="">Select…</option>
          <option>None</option>
          <option>Partial</option>
          <option>Full</option>
        </select>
      </Field>

      {(value.furnishing === 'Furnished' || value.furnishing === 'Semi-Furnished') && (
        <FieldFull label="Furnishing inventory">
          <div className="flex flex-wrap gap-2">
            {FURNISHING_ITEMS.map((item) => (
              <TogglePill
                key={item}
                label={item}
                active={!!value.furnishingItems?.includes(item)}
                onClick={() => toggleFurnishingItem(item)}
              />
            ))}
          </div>
        </FieldFull>
      )}
    </div>
  );
}

function ReviewStep({
  value,
  imagePreviews,
  onJump,
  steps,
}: {
  value: PropertyFormValues;
  imagePreviews: string[];
  onJump: (i: number) => void;
  steps: Step[];
}) {
  const findStep = (id: StepId) => steps.findIndex((s) => s.id === id);
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) =>
    v ? (
      <div className="flex justify-between gap-3 py-1 text-sm border-b border-gray-100 last:border-0">
        <span className="text-gray-500">{k}</span>
        <span className="text-gray-800 text-right">{v}</span>
      </div>
    ) : null;

  return (
    <div className="space-y-4">
      <ReviewCard title="Property" onEdit={() => onJump(findStep('type'))}>
        <Row k="Type" v={value.type} />
        <Row k="Status" v={value.status} />
        <Row k="Transaction" v={value.transactionType} />
        <Row k="Listed by" v={value.listedBy} />
        <Row k="Possession" v={value.possessionStatus} />
        <Row k="Available from" v={value.availableFrom} />
      </ReviewCard>

      <ReviewCard title="Basics" onEdit={() => onJump(findStep('basic'))}>
        <Row k="Title" v={value.title} />
        <Row k="Ownership" v={value.ownership} />
        <Row k="Age" v={value.ageOfProperty} />
      </ReviewCard>

      <ReviewCard title="Location" onEdit={() => onJump(findStep('location'))}>
        <Row k="Location" v={value.location} />
        <Row k="Address" v={value.addressLine} />
        <Row k="City" v={value.city} />
        <Row k="State" v={value.state} />
        <Row k="Pincode" v={value.pincode} />
      </ReviewCard>

      <ReviewCard title="Area" onEdit={() => onJump(findStep('area'))}>
        <Row k="Carpet" v={value.carpetArea?.value ? `${value.carpetArea.value} ${AREA_UNIT_LABEL[value.carpetArea.unit]}` : null} />
        <Row k="Built-up" v={value.builtUpArea?.value ? `${value.builtUpArea.value} ${AREA_UNIT_LABEL[value.builtUpArea.unit]}` : null} />
        <Row k="Super built-up" v={value.superBuiltUpArea?.value ? `${value.superBuiltUpArea.value} ${AREA_UNIT_LABEL[value.superBuiltUpArea.unit]}` : null} />
        <Row k="Plot" v={value.plotArea?.value ? `${value.plotArea.value} ${AREA_UNIT_LABEL[value.plotArea.unit]}` : null} />
        <Row k="Canonical" v={`${value.area.toLocaleString('en-IN')} sqft`} />
      </ReviewCard>

      <ReviewCard title="Configuration" onEdit={() => onJump(findStep('configuration'))}>
        {!isPlotLike(value.type) && (
          <>
            <Row k="Bedrooms" v={value.bedrooms} />
            <Row k="Bathrooms" v={value.bathrooms} />
            <Row k="Balconies" v={value.balconies} />
            <Row k="Floor" v={value.floor ? `${value.floor} of ${value.totalFloors ?? '?'}` : null} />
            <Row k="Furnishing" v={value.furnishing} />
            <Row k="Parking" v={(value.parkingCovered ?? 0) + (value.parkingOpen ?? 0) ? `${value.parkingCovered ?? 0} covered + ${value.parkingOpen ?? 0} open` : null} />
          </>
        )}
        <Row k="Facing" v={value.facing} />
        <Row k="Water" v={value.waterSource} />
        <Row k="Power backup" v={value.powerBackup} />
      </ReviewCard>

      <ReviewCard title="Pricing" onEdit={() => onJump(findStep('pricing'))}>
        <Row k="Price" v={value.price ? `${formatPrice(value.price)}${value.priceUnit && value.priceUnit !== 'Absolute' ? ` (${value.priceUnit})` : ''}` : null} />
        <Row k="Price / sqft" v={value.pricePerSqft ? `₹ ${value.pricePerSqft.toLocaleString('en-IN')}` : null} />
        <Row k="Maintenance" v={value.maintenanceCharges ? `₹ ${value.maintenanceCharges.toLocaleString('en-IN')} / mo` : null} />
        <Row k="Brokerage" v={value.brokerage} />
        <Row k="Loan" v={value.loanAvailable ? 'Yes' : 'No'} />
        <Row k="Negotiable" v={value.negotiable ? 'Yes' : 'No'} />
      </ReviewCard>

      <ReviewCard title="Amenities" onEdit={() => onJump(findStep('amenities'))}>
        <Row k="Features" v={value.features.length ? value.features.join(', ') : null} />
        <Row k="RERA ID" v={value.reraId} />
        <Row k="Project" v={value.projectName} />
        <Row k="Builder" v={value.builderName} />
        <Row k="Approvals" v={value.approvals?.length ? value.approvals.join(', ') : null} />
      </ReviewCard>

      <ReviewCard title="Media" onEdit={() => onJump(findStep('media'))}>
        <Row k="Photos" v={imagePreviews.length ? `${imagePreviews.length} uploaded` : 'None'} />
        <Row k="Floor plan" v={value.floorPlanUrl} />
        <Row k="Brochure" v={value.brochureUrl} />
        <Row k="Video" v={value.videoUrl} />
        <Row k="Description" v={value.description ? `${value.description.slice(0, 80)}${value.description.length > 80 ? '…' : ''}` : null} />
      </ReviewCard>
    </div>
  );
}

function ReviewCard({ title, onEdit, children }: { title: string; onEdit: () => void; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-sm font-semibold text-gray-800">{title}</h4>
        <button type="button" onClick={onEdit} className="text-xs text-blue-600 hover:text-blue-700 font-medium">
          Edit
        </button>
      </div>
      <div className="space-y-0">{children}</div>
    </div>
  );
}

function TogglePill({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'px-3 py-1.5 rounded-full text-xs border transition-colors',
        active
          ? 'bg-blue-600 border-blue-600 text-white'
          : 'border-gray-300 text-gray-700 bg-white hover:border-blue-300 hover:bg-blue-50',
      )}
    >
      {label}
    </button>
  );
}

function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div>
      {label && <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>}
      {children}
      {hint && <p className="text-[11px] text-gray-400 mt-1">{hint}</p>}
    </div>
  );
}

function FieldFull({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="md:col-span-2">
      {label && <label className="block text-xs font-medium text-gray-600 mb-1">{label}</label>}
      {children}
      {hint && <p className="text-[11px] text-gray-400 mt-1">{hint}</p>}
    </div>
  );
}

function MeasurementInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value: AreaMeasurement | undefined;
  onChange: (m: Partial<AreaMeasurement>) => void;
}) {
  const v = value ?? { value: 0, unit: 'sqft' as AreaUnit };
  return (
    <div className="grid grid-cols-[1fr_140px] gap-2 items-end">
      <Field label={label}>
        <input
          type="number"
          min={0}
          value={v.value || ''}
          onChange={(e) => onChange({ value: Number(e.target.value) })}
          placeholder="0"
          className="input-field"
        />
      </Field>
      <Field label="Unit">
        <select value={v.unit} onChange={(e) => onChange({ unit: e.target.value as AreaUnit })} className="input-field">
          {AREA_UNITS.map((u) => (
            <option key={u} value={u}>
              {AREA_UNIT_LABEL[u]}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}
