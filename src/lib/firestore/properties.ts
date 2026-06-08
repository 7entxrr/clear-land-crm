import {
  collection,
  doc,
  addDoc,
  updateDoc,
  deleteDoc,
  getDocs,
  getDoc,
  query,
  orderBy,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase';

export type PropertyType =
  | 'Villa'
  | 'Residence'
  | 'Apartment'
  | 'Duplex'
  | 'Plots'
  | 'Independent House'
  | 'Builder Floor'
  | 'Penthouse'
  | 'Studio'
  | 'Farmhouse'
  | 'Office Space'
  | 'Shop'
  | 'Showroom'
  | 'Warehouse'
  | 'Open Plot'
  | 'Residential Plot'
  | 'Industrial Land'
  | 'Agricultural Land'
  | 'Commercial Land'
  | 'Farm Land'
  | 'Project / Building';

export type PropertyStatus = 'Available' | 'Sold' | 'Under Contract' | 'Rented';

export type AreaUnit =
  | 'sqft'
  | 'sqm'
  | 'sqyd'
  | 'acre'
  | 'hectare'
  | 'bigha'
  | 'guntha'
  | 'kanal'
  | 'marla'
  | 'cent'
  | 'ground';

export type FacingDirection =
  | 'North'
  | 'South'
  | 'East'
  | 'West'
  | 'North-East'
  | 'North-West'
  | 'South-East'
  | 'South-West';

export type TransactionType = 'New' | 'Resale' | 'Rent / Lease';
export type Furnishing = 'Furnished' | 'Semi-Furnished' | 'Unfurnished';
export type PossessionStatus = 'Ready to Move' | 'Under Construction';
export type ListedBy = 'Owner' | 'Builder' | 'Dealer' | 'Agent';
export type OwnershipType = 'Freehold' | 'Leasehold' | 'Co-operative Society' | 'Power of Attorney';
export type WaterSource = 'Municipal' | 'Borewell' | 'Both' | 'Tanker';
export type PowerBackup = 'None' | 'Partial' | 'Full';
export type PriceUnit = 'Lakh' | 'Crore' | 'Absolute' | 'Per sqft';

export interface AreaMeasurement {
  value: number;
  unit: AreaUnit;
}

export interface Property {
  id: string;
  title: string;
  type: PropertyType;
  status: PropertyStatus;
  price: number;
  location: string;
  bedrooms: number;
  bathrooms: number;
  /** Canonical area in sqft used by list/grid/filter. Computed from primary area if a unit is provided. */
  area: number;
  imageUrl?: string;
  images?: string[];
  description?: string;
  features: string[];
  agentId?: string;
  createdAt: Timestamp | null;
  updatedAt?: Timestamp | null;
  statusHistory?: Array<{ status: PropertyStatus; at: Timestamp | null; by?: string }>;
  coordinates?: {
    lat: number;
    lng: number;
  };

  // ------- Extended (99acres-style) fields. All optional. -------

  /** Primary area entered by user (could be plot/super-builtup depending on type). */
  primaryArea?: AreaMeasurement;
  carpetArea?: AreaMeasurement;
  builtUpArea?: AreaMeasurement;
  superBuiltUpArea?: AreaMeasurement;
  plotArea?: AreaMeasurement;
  plotLength?: number;
  plotBreadth?: number;
  plotLengthUnit?: 'ft' | 'm';

  // Pricing
  priceUnit?: PriceUnit;
  pricePerSqft?: number;
  negotiable?: boolean;
  brokerage?: string;
  maintenanceCharges?: number;
  loanAvailable?: boolean;

  // Configuration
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

  // Project / Building
  projectName?: string;
  builderName?: string;
  reraId?: string;
  reraApproved?: boolean;
  approvals?: string[];
  totalUnits?: number;
  totalTowers?: number;

  // Address breakdown
  addressLine?: string;
  locality?: string;
  subLocality?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pincode?: string;

  // Plot / Land specific
  surveyNumber?: string;
  khasraNumber?: string;
  gataNumber?: string;
  landUse?: string;
  roadWidth?: number;
  roadWidthUnit?: 'ft' | 'm';
  boundaryWall?: boolean;
  cornerPlot?: boolean;
  openSides?: number;

  // Utilities & misc
  waterSource?: WaterSource;
  powerBackup?: PowerBackup;
  ownership?: OwnershipType;
  listedBy?: ListedBy;
  brochureUrl?: string;
  floorPlanUrl?: string;
  videoUrl?: string;
  virtualTourUrl?: string;
}

const propertiesRef = collection(db, 'properties');

export async function getProperties(): Promise<Property[]> {
  const q = query(propertiesRef, orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Property));
}

export async function getProperty(id: string): Promise<Property | null> {
  const snap = await getDoc(doc(db, 'properties', id));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() } as Property;
}

export async function createProperty(data: Omit<Property, 'id' | 'createdAt'>) {
  return addDoc(propertiesRef, { ...data, createdAt: serverTimestamp() });
}

export async function updateProperty(id: string, data: Partial<Omit<Property, 'id'>>) {
  await updateDoc(doc(db, 'properties', id), { ...data, updatedAt: serverTimestamp() });
}

export async function deleteProperty(id: string) {
  await deleteDoc(doc(db, 'properties', id));
}

/**
 * Best-effort similar properties query. Avoids composite indexes by fetching
 * a small recent slice and filtering/scoring client-side.
 */
export async function getSimilarProperties(property: Property, max = 6): Promise<Property[]> {
  const q = query(propertiesRef, orderBy('createdAt', 'desc'));
  const snap = await getDocs(q);
  const all = snap.docs
    .map((d) => ({ id: d.id, ...d.data() } as Property))
    .filter((p) => p.id !== property.id);

  const targetCity = (property.city ?? property.location ?? '').toLowerCase().trim();
  const targetPrice = property.price || 0;

  const scored = all.map((p) => {
    let score = 0;
    if (p.type === property.type) score += 4;
    const c = (p.city ?? p.location ?? '').toLowerCase().trim();
    if (targetCity && c && c.includes(targetCity)) score += 3;
    if (targetPrice && p.price) {
      const ratio = Math.min(targetPrice, p.price) / Math.max(targetPrice, p.price);
      score += ratio * 2;
    }
    if (p.bedrooms && property.bedrooms && p.bedrooms === property.bedrooms) score += 1;
    return { p, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, max).map((s) => s.p);
}
