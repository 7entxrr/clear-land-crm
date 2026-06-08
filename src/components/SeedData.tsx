'use client';

import React, { useState } from 'react';
import { collection, addDoc, getDocs, deleteDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';

const SEED_LEADS = [
  { leadId: 1001, name: 'Rajesh Kumar', primaryNo: '+91-9876543210', status: 'Open', leadStage: 'New', stageReason: 'Initial inquiry', source: 'Facebook', project: 'Royal Green County', tags: ['Hot', 'Budget: 50L'] },
  { leadId: 1002, name: 'Priya Sharma', primaryNo: '+91-9123456789', status: 'Untouched', leadStage: 'On Followup', stageReason: 'No response', source: 'Google Ads', project: 'Aaa Constructions', tags: ['Warm'] },
  { leadId: 1003, name: 'Amit Patel', primaryNo: '+91-9988776655', status: 'Open', leadStage: 'Site Visit Done', stageReason: 'Visited 3BHK unit', source: 'WhatsApp', project: 'Abhinandan Homes', tags: ['Hot', 'Priority'] },
  { leadId: 1004, name: 'Sneha Gupta', primaryNo: '+91-9000112233', status: 'Delay - 3 days', leadStage: 'Ringing', stageReason: 'Phone not reachable', source: 'IVR', project: '9homes', tags: ['Cold'] },
  { leadId: 1005, name: 'Vikram Singh', primaryNo: '+91-8877665544', status: 'Open', leadStage: 'Re-visit Scheduled', stageReason: 'Wants to revisit', source: 'Referral', project: 'Abhinav Ajay Tower', tags: ['Hot', 'VIP'] },
  { leadId: 1006, name: 'Anita Desai', primaryNo: '+91-7766554433', status: 'Untouched', leadStage: 'New', stageReason: '', source: 'Facebook', project: 'Royal Green County', tags: [] },
  { leadId: 1007, name: 'Rohit Mehta', primaryNo: '+91-6655443322', status: 'Open', leadStage: 'Open', stageReason: 'Discussing pricing', source: 'Google Ads', project: 'Aaa Constructions', tags: ['Warm'] },
  { leadId: 1008, name: 'Deepa Nair', primaryNo: '+91-5544332211', status: 'Delay - 1 week', leadStage: 'On Followup', stageReason: 'Out of town', source: 'Email', project: 'Abhinandan Homes', tags: [] },
];

const SEED_EMPLOYEES = [
  { name: 'Abhishek Singh', email: 'abhishek@clearland.in', phone: '+91-98765-43210', role: 'Agent', status: 'Active', department: 'Sales', joinedAt: Timestamp.fromDate(new Date('2024-01-15')) },
  { name: 'Rahul Verma', email: 'rahul@clearland.in', phone: '+91-91234-56789', role: 'Agent', status: 'Active', department: 'Pre-Sales', joinedAt: Timestamp.fromDate(new Date('2024-03-01')) },
  { name: 'Admin User', email: 'admin@clearland.in', phone: '+91-99999-00000', role: 'Admin', status: 'Active', department: 'Management', joinedAt: Timestamp.fromDate(new Date('2023-06-01')) },
  { name: 'Sneha Operations', email: 'sneha@clearland.in', phone: '+91-99887-66554', role: 'Support', status: 'Inactive', department: 'Operations', joinedAt: Timestamp.fromDate(new Date('2024-02-10')) },
  { name: 'Kiran Manager', email: 'kiran@clearland.in', phone: '+91-88776-65543', role: 'Manager', status: 'Active', department: 'Sales', joinedAt: Timestamp.fromDate(new Date('2023-11-20')) },
];

const SEED_BOOKINGS = [
  { clientName: 'Rajesh Kumar', clientPhone: '+91-9876543210', propertyId: '', propertyTitle: 'Aaa Const - 3BHK-1205', agentName: 'Abhishek Singh', status: 'Confirmed', bookingDate: Timestamp.fromDate(new Date('2026-04-01')), visitDate: Timestamp.fromDate(new Date('2026-04-05')), amount: 5000000, notes: 'Site visit completed' },
  { clientName: 'Priya Sharma', clientPhone: '+91-9123456789', propertyId: '', propertyTitle: 'Abhinav Ajay Tower - 2BHK-805', agentName: 'Admin User', status: 'Pending', bookingDate: Timestamp.fromDate(new Date('2026-04-02')), visitDate: Timestamp.fromDate(new Date('2026-04-10')), amount: 3500000, notes: '' },
  { clientName: 'Amit Patel', clientPhone: '+91-9988776655', propertyId: '', propertyTitle: '9homes - 4BHK-1502', agentName: 'Rahul Verma', status: 'Confirmed', bookingDate: Timestamp.fromDate(new Date('2026-04-03')), visitDate: Timestamp.fromDate(new Date('2026-04-08')), amount: 7500000, notes: '' },
  { clientName: 'Sneha Gupta', clientPhone: '+91-9000112233', propertyId: '', propertyTitle: 'Abhinandan Homes - 3BHK-1001', agentName: 'Admin User', status: 'Cancelled', bookingDate: Timestamp.fromDate(new Date('2026-04-04')), visitDate: Timestamp.fromDate(new Date('2026-04-09')), amount: 4500000, notes: 'Client not interested' },
  { clientName: 'Vikram Singh', clientPhone: '+91-8877665544', propertyId: '', propertyTitle: 'Royal Green County - 2BHK-603', agentName: 'Abhishek Singh', status: 'Confirmed', bookingDate: Timestamp.fromDate(new Date('2026-04-05')), visitDate: Timestamp.fromDate(new Date('2026-04-15')), amount: 2800000, notes: '' },
];

const SEED_TASKS = [
  { title: 'Follow up with Rajesh Kumar', description: 'Call regarding 3BHK unit pricing', status: 'Todo', priority: 'High', assigneeName: 'Abhishek Singh', relatedLeadId: '', dueDate: Timestamp.fromDate(new Date('2026-05-02')), completedAt: null },
  { title: 'Schedule site visit for Priya Sharma', description: 'Priya wants to see 2BHK options', status: 'In Progress', priority: 'Medium', assigneeName: 'Rahul Verma', relatedLeadId: '', dueDate: Timestamp.fromDate(new Date('2026-05-03')), completedAt: null },
  { title: 'Send brochure to Amit Patel', description: 'Email digital brochure for 4BHK', status: 'Done', priority: 'Low', assigneeName: 'Admin User', relatedLeadId: '', dueDate: Timestamp.fromDate(new Date('2026-04-30')), completedAt: Timestamp.fromDate(new Date('2026-04-30')) },
  { title: 'Team meeting - Q2 targets', description: 'Review monthly targets and pipeline', status: 'Todo', priority: 'Urgent', assigneeName: 'Admin User', relatedLeadId: '', dueDate: Timestamp.fromDate(new Date('2026-05-05')), completedAt: null },
  { title: 'Update CRM data for April', description: 'Data hygiene for April leads', status: 'Todo', priority: 'Medium', assigneeName: 'Sneha Operations', relatedLeadId: '', dueDate: Timestamp.fromDate(new Date('2026-05-06')), completedAt: null },
];

const SEED_PROPERTIES = [
  { title: 'The Country House', type: 'Villa', status: 'Available', price: 24513999, location: 'West Midlands, UK', bedrooms: 2, bathrooms: 1, area: 458, imageUrl: 'https://images.unsplash.com/photo-1564013799919-ab600027ffc6?auto=format&fit=crop&w=800&q=60', description: 'A beautiful country villa with scenic views.', features: ['Swimming Pool', 'Parking', 'Balcony'] },
  { title: 'Classic White House', type: 'Residence', status: 'Available', price: 30698999, location: 'Hines Canda, Brazil', bedrooms: 3, bathrooms: 2, area: 1324, imageUrl: 'https://images.unsplash.com/photo-1605146769289-440113cc3d00?auto=format&fit=crop&w=800&q=60', description: 'Classic white residence with modern finishes.', features: ['Spa', 'Parking', 'Fitness Center'] },
  { title: 'Vintage Apartment', type: 'Apartment', status: 'Rented', price: 12499999, location: 'Viva Canada, Brazil', bedrooms: 2, bathrooms: 1, area: 1026, imageUrl: 'https://images.unsplash.com/photo-1505691938895-1758d7feb511?auto=format&fit=crop&w=800&q=60', description: 'Charming vintage apartment in prime location.', features: ['Balcony', 'Parking'] },
  { title: 'Whitepace Vintage Villa', type: 'Villa', status: 'Available', price: 34955760, location: 'Contabia, Spain', bedrooms: 4, bathrooms: 2, area: 1704, imageUrl: 'https://images.unsplash.com/photo-1512918728675-ed5a9ecdebfd?auto=format&fit=crop&w=800&q=60', description: 'Spacious vintage villa with private pool.', features: ['Swimming Pool', 'Spa', 'Parking'] },
  { title: 'Duplex Square Valley', type: 'Duplex', status: 'Under Contract', price: 28500000, location: 'Rio de Janeiro, Brazil', bedrooms: 3, bathrooms: 2, area: 1480, imageUrl: 'https://images.unsplash.com/photo-1570129477492-45c003edd2be?auto=format&fit=crop&w=800&q=60', description: 'Modern duplex with open floor plan.', features: ['Balcony', 'Fitness Center'] },
  { title: 'Crystal House', type: 'Villa', status: 'Available', price: 41300000, location: 'Madrid, Spain', bedrooms: 5, bathrooms: 3, area: 2200, imageUrl: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=800&q=60', description: 'Luxury crystal house with panoramic views.', features: ['Swimming Pool', 'Spa', 'Parking', 'Fitness Center'] },
  { title: 'Swimming Pool Side Villa', type: 'Villa', status: 'Available', price: 38000000, location: 'Madrid, Spain', bedrooms: 4, bathrooms: 3, area: 1950, imageUrl: 'https://images.unsplash.com/photo-1523217582562-09d0def993a6?auto=format&fit=crop&w=800&q=60', description: 'Villa with stunning poolside views.', features: ['Swimming Pool', 'Balcony', 'Parking'] },
  { title: 'Crystal House Annexe', type: 'Residence', status: 'Sold', price: 33000000, location: 'Valencia, Spain', bedrooms: 3, bathrooms: 2, area: 1650, imageUrl: 'https://images.unsplash.com/photo-1600047509358-9dc75507daeb?auto=format&fit=crop&w=800&q=60', description: 'Elegant annexe with modern interior.', features: ['Parking', 'Balcony'] },
];

const SEED_ACCOUNTS = [
  { date: '2026-03-12', name: 'Nishant Test', ledger: '5-12 Ledger', debit: 9700, credit: 0, balance: 9700, amountInWords: 'Rupees Nine Thousand Seven Hundred Only', transactionType: 'ONLINE', notes: '' },
  { date: '2026-03-12', name: 'BUGSON SMILES', ledger: 'PRAKASH', debit: 4500, credit: 0, balance: 4500, amountInWords: 'Rupees Four Thousand Five Hundred Only', transactionType: 'CASH', notes: '' },
  { date: '2026-03-13', name: 'Rahul Enterprises', ledger: 'SALES LEDGER', debit: 15000, credit: 0, balance: 15000, amountInWords: 'Rupees Fifteen Thousand Only', transactionType: 'CHEQUE', notes: '' },
  { date: '2026-03-13', name: 'Priya Construction', ledger: 'BUILDING MATERIALS', debit: 0, credit: 8000, balance: -8000, amountInWords: 'Rupees Eight Thousand Only', transactionType: 'ONLINE', notes: '' },
  { date: '2026-03-14', name: 'Amit Traders', ledger: 'PURCHASE LEDGER', debit: 12000, credit: 0, balance: 12000, amountInWords: 'Rupees Twelve Thousand Only', transactionType: 'CASH', notes: '' },
  { date: '2026-03-15', name: 'Sneha Properties', ledger: 'RENT ACCOUNT', debit: 0, credit: 25000, balance: -25000, amountInWords: 'Rupees Twenty Five Thousand Only', transactionType: 'CHEQUE', notes: '' },
  { date: '2026-03-15', name: 'Vikram Services', ledger: 'SERVICE CHARGES', debit: 5000, credit: 0, balance: 5000, amountInWords: 'Rupees Five Thousand Only', transactionType: 'UPI', notes: '' },
];

const SEED_CAMPAIGNS = [
  { campaignName: 'Summer Sale 2026', type: 'Email', startDate: '2026-04-01', endDate: '2026-04-30', targetAudience: 'Leads', status: 'Active', budget: 50000, spent: 25000, leadsGenerated: 150, description: 'Email blast to all leads' },
  { campaignName: 'Facebook Ads Q2', type: 'Social Media', startDate: '2026-04-05', endDate: '2026-06-30', targetAudience: 'New Customers', status: 'Active', budget: 100000, spent: 40000, leadsGenerated: 320, description: 'Q2 Facebook ad campaign' },
  { campaignName: 'Google Search Ads', type: 'PPC', startDate: '2026-03-15', endDate: '2026-05-15', targetAudience: 'Hot Leads', status: 'Active', budget: 75000, spent: 60000, leadsGenerated: 210, description: 'Google search advertising' },
  { campaignName: 'WhatsApp Blast', type: 'WhatsApp', startDate: '2026-04-10', endDate: '2026-04-10', targetAudience: 'Existing Leads', status: 'Completed', budget: 10000, spent: 10000, leadsGenerated: 85, description: 'One-time WhatsApp campaign' },
  { campaignName: 'SMS Campaign May', type: 'SMS', startDate: '2026-05-01', endDate: '2026-05-15', targetAudience: 'All Contacts', status: 'Scheduled', budget: 15000, spent: 0, leadsGenerated: 0, description: 'Upcoming SMS campaign' },
];

const SEED_COLLECTIONS = ['leads', 'employees', 'bookings', 'tasks', 'properties', 'accounts', 'campaigns', 'activityLogs'];

type SeedStatus = 'idle' | 'seeding' | 'done' | 'error';
type ClearStatus = 'idle' | 'confirming' | 'clearing' | 'done' | 'error';

export default function SeedData() {
  const [status, setStatus] = useState<SeedStatus>('idle');
  const [log, setLog] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const [clearStatus, setClearStatus] = useState<ClearStatus>('idle');
  const [clearLog, setClearLog] = useState<string[]>([]);

  const addLog = (msg: string) => setLog((prev) => [...prev, msg]);
  const addClearLog = (msg: string) => setClearLog((prev) => [...prev, msg]);

  const handleClearAll = async () => {
    if (clearStatus === 'confirming') {
      setClearStatus('clearing');
      setClearLog([]);
      try {
        addClearLog('Deleting all data…');
        for (let i = 0; i < SEED_COLLECTIONS.length; i++) {
          const name = SEED_COLLECTIONS[i];
          const snap = await getDocs(collection(db, name));
          await Promise.all(snap.docs.map((d) => deleteDoc(d.ref)));
          addClearLog(`🗑️  ${name}: deleted ${snap.size} documents`);
        }
        addClearLog('');
        addClearLog('All data cleared. The app will now show empty state.');
        setClearStatus('done');
        // Reset seed button so user can re-seed if needed
        setStatus('idle');
        setLog([]);
      } catch (err: any) {
        addClearLog(`Error: ${err.message}`);
        setClearStatus('error');
      }
    } else {
      setClearStatus('confirming');
    }
  };

  const seedCollection = async (name: string, data: Record<string, unknown>[]) => {
    const ref = collection(db, name);
    // Check if already has data
    const existing = await getDocs(ref);
    if (!existing.empty) {
      addLog(`⚠️  ${name}: already has ${existing.size} documents — skipping`);
      return;
    }
    for (const item of data) {
      await addDoc(ref, { ...item, createdAt: serverTimestamp() });
    }
    addLog(`✅ ${name}: seeded ${data.length} documents`);
  };

  const handleSeed = async () => {
    setStatus('seeding');
    setLog([]);
    setProgress(0);

    try {
      addLog('Starting data seed...');

      await seedCollection('leads', SEED_LEADS as any);
      setProgress(100);

      addLog('');
      addLog('Seed complete! Refresh the page to see the leads.');
      setStatus('done');
    } catch (err: any) {
      addLog(`Error: ${err.message}`);
      setStatus('error');
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
      <div className="flex items-start gap-4 mb-6">
        <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
          <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 7v10c0 2.21 3.582 4 8 4s8-1.79 8-4V7M4 7c0 2.21 3.582 4 8 4s8-1.79 8-4M4 7c0-2.21 3.582-4 8-4s8 1.79 8 4m0 5c0 2.21-3.582 4-8 4s-8-1.79-8-4" />
          </svg>
        </div>
        <div>
          <h3 className="text-base font-semibold text-gray-800">Seed Sample Data</h3>
          <p className="text-sm text-gray-500 mt-1">
            Populate Firestore with sample leads. Tasks and Site Visits are derived from lead stages automatically.
            <br />
            <span className="text-amber-600 font-medium">Only seeds if the leads collection is empty — existing data is preserved.</span>
          </p>
        </div>
      </div>

      {status === 'seeding' && (
        <div className="mb-4">
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full bg-blue-600 rounded-full transition-all duration-500" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-xs text-gray-500 mt-1">{progress}% complete</p>
        </div>
      )}

      {log.length > 0 && (
        <div className="mb-4 bg-gray-50 rounded-lg p-4 max-h-48 overflow-y-auto">
          {log.map((l, i) => (
            <p key={i} className="text-xs font-mono text-gray-700 leading-6">{l}</p>
          ))}
        </div>
      )}

      <button
        onClick={handleSeed}
        disabled={status === 'seeding'}
        className={`px-5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
          status === 'done' ? 'bg-green-600 text-white hover:bg-green-700' :
          status === 'error' ? 'bg-red-600 text-white hover:bg-red-700' :
          'bg-blue-600 text-white hover:bg-blue-700'
        } disabled:opacity-50`}
      >
        {status === 'seeding' ? 'Seeding…' :
         status === 'done' ? 'Seeded Successfully' :
         status === 'error' ? 'Retry Seed' :
         'Seed Sample Data'}
      </button>

      {/* Clear All Data */}
      <div className="mt-8 pt-6 border-t border-gray-200">
        <div className="flex items-start gap-4 mb-4">
          <div className="w-10 h-10 bg-red-100 rounded-lg flex items-center justify-center flex-shrink-0">
            <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
            </svg>
          </div>
          <div>
            <h3 className="text-base font-semibold text-gray-800">Clear All Data</h3>
            <p className="text-sm text-gray-500 mt-1">
              Permanently delete every document in leads, employees, bookings, tasks, properties, accounts, and campaigns.
              <br />
              <span className="text-red-600 font-medium">This cannot be undone. Use only to remove sample data before entering real data.</span>
            </p>
          </div>
        </div>

        {clearLog.length > 0 && (
          <div className="mb-4 bg-gray-50 rounded-lg p-4 max-h-40 overflow-y-auto">
            {clearLog.map((l, i) => (
              <p key={i} className="text-xs font-mono text-gray-700 leading-6">{l}</p>
            ))}
          </div>
        )}

        <div className="flex items-center gap-3">
          <button
            onClick={handleClearAll}
            disabled={clearStatus === 'clearing'}
            className={`px-5 py-2.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 ${
              clearStatus === 'confirming'
                ? 'bg-red-600 text-white hover:bg-red-700'
                : clearStatus === 'done'
                ? 'bg-green-600 text-white hover:bg-green-700'
                : clearStatus === 'error'
                ? 'bg-red-600 text-white hover:bg-red-700'
                : 'border border-red-500 text-red-600 bg-white hover:bg-red-50'
            }`}
          >
            {clearStatus === 'clearing' ? 'Clearing…' :
             clearStatus === 'confirming' ? 'Yes, Delete Everything' :
             clearStatus === 'done' ? 'Cleared Successfully' :
             clearStatus === 'error' ? 'Retry Clear' :
             'Clear All Data'}
          </button>
          {clearStatus === 'confirming' && (
            <button
              onClick={() => setClearStatus('idle')}
              className="px-5 py-2.5 rounded-lg text-sm font-medium border border-gray-300 text-gray-600 bg-white hover:bg-gray-50"
            >
              Cancel
            </button>
          )}
        </div>
        {clearStatus === 'confirming' && (
          <p className="mt-2 text-xs text-red-500">
            Click &quot;Yes, Delete Everything&quot; again to confirm — this will delete all documents in all collections.
          </p>
        )}
      </div>
    </div>
  );
}
