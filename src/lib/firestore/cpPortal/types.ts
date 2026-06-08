import type { Timestamp } from 'firebase/firestore';

export type CpLeadStatus = 'New' | 'Contacted' | 'Converted' | string;

export interface CpLead {
  id: string;
  name: string;
  phone: string;
  status: CpLeadStatus;
  source: string;
  referredBy: string;
  createdAt: Timestamp | null;
  email?: string;
  note?: string;
  callResponseAt?: Timestamp | null;
  callStatus?: string;
  project?: string;
}

export interface CpCall {
  id: string;
  leadId: string;
  leadName: string;
  partnerName: string;
  note: string;
  duration: number;
  status: string;
  timestamp: Timestamp | null;
}

export interface CpFollowup {
  id: string;
  leadId: string;
  leadName: string;
  partnerName: string;
  note: string;
  scheduledDate: Timestamp | null;
  status: 'Pending' | 'Completed' | string;
  createdAt: Timestamp | null;
}

export interface CpSiteVisit {
  id: string;
  taskId: string;
  leadName: string;
  employeeName: string;
  latitude?: number;
  longitude?: number;
  accuracy?: number;
  imageUrls: string[];
  imageCount: number;
  timestamp: Timestamp | null;
  date?: string;
}

export interface CpPartnerProfile {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  mobile?: string;
  password?: string;
  status: string;
}

export type CpLeadFilter = 'All' | 'New' | 'Contacted' | 'Converted';
