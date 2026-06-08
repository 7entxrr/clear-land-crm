import { NextResponse } from 'next/server';
import { addDoc, collection, getDocs, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { LOG_REPORT_TYPES } from '@/lib/firestore/logTypes';

const SAMPLE_DETAILS: Record<string, { details: string; entityType: string; project: string; source: string; stage: string }> = {
  'Lead Added': { details: 'Sample: New lead created — Rajesh Kumar', entityType: 'Lead', project: 'Royal Green County', source: 'Facebook', stage: 'New' },
  'Lead Returned': { details: 'Sample: Lead returned — Priya Sharma', entityType: 'Lead', project: 'Aaa Constructions', source: 'Google Ads', stage: 'Returned' },
  'Lead Transferred': { details: 'Sample: Lead assigned to Abhishek Singh', entityType: 'Lead', project: 'Abhinandan Homes', source: 'WhatsApp', stage: 'Open' },
  'Lead Stage Changed': { details: 'Sample: Lead status changed to Interested', entityType: 'Lead', project: '9homes', source: 'Referral', stage: 'On Followup' },
  'Contact Transferred': { details: 'Sample: Contact assigned to Rahul Verma', entityType: 'Contact', project: 'Royal Green County', source: 'CRM', stage: 'Open' },
  'Contact Merged': { details: 'Sample: Duplicate contacts merged for Amit Patel', entityType: 'Contact', project: 'Aaa Constructions', source: 'CRM', stage: 'Merged' },
  'Contact Stage Changed': { details: 'Sample: Contact stage updated to Site Visit Done', entityType: 'Contact', project: 'Abhinandan Homes', source: 'Walk-in', stage: 'Site Visit Done' },
  'WhatsApp Message': { details: 'Sample: WhatsApp sent to Vikram Singh (+91-8877665544)', entityType: 'Contact', project: '', source: 'WhatsApp', stage: 'Sent' },
  'CP Merged': { details: 'Sample: Channel partner profile updated — BuildRight Associates', entityType: 'Channel Partner', project: 'Multi-project', source: 'Mumbai', stage: 'Active' },
  'CP Transferred': { details: 'Sample: New channel partner onboarded — Skyline Realtors', entityType: 'Channel Partner', project: 'Premium listings', source: 'Delhi', stage: 'Active' },
  'Property Stage Changed': { details: 'Sample: Property status changed to Sold — Crystal House', entityType: 'Property', project: 'Crystal House', source: 'Madrid, Spain', stage: 'Sold' },
  'Property Transferred': { details: 'Sample: Property listed — The Country House', entityType: 'Property', project: 'The Country House', source: 'West Midlands, UK', stage: 'Available' },
};

export async function POST() {
  try {
    const existing = await getDocs(collection(db, 'activityLogs'));
    if (!existing.empty) {
      return NextResponse.json({
        ok: true,
        seeded: 0,
        message: 'Activity logs already exist — skipped seeding',
      });
    }

    const now = new Date();
    const dateStr = now.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    let seeded = 0;
    for (const logsType of LOG_REPORT_TYPES) {
      const sample = SAMPLE_DETAILS[logsType];
      await addDoc(collection(db, 'activityLogs'), {
        date: dateStr,
        details: sample.details,
        executive: 'Admin User',
        remark: 'Seeded sample log',
        project: sample.project,
        stage: sample.stage,
        source: sample.source,
        logsType,
        entityType: sample.entityType,
        clientCreatedAt: now.toISOString(),
        createdAt: serverTimestamp(),
      });
      seeded += 1;
    }

    return NextResponse.json({ ok: true, seeded });
  } catch (error) {
    console.error('Seed activity logs error:', error);
    return NextResponse.json({ error: 'Failed to seed activity logs' }, { status: 500 });
  }
}
