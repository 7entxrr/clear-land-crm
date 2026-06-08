'use client';

import React, { useState, useCallback } from 'react';
import Image from 'next/image';
import { getEmployees } from '@/lib/firestore/employees';
import { getLeads } from '@/lib/firestore/leads';
import { getChannelPartners } from '@/lib/firestore/channelPartners';
import { resolveExecutive, writeActivityLogSafe } from '@/lib/firestore/writeActivityLog';
import { useAuth } from '@/context/AuthContext';

interface RecipientEntry {
  phone: string;
  name: string;
  email?: string;
  source: 'employee' | 'lead' | 'partner';
  selected: boolean;
}

interface WhatsAppMessage {
  phone: string;
  name: string;
  message: string;
  timestamp: Date;
  status: 'pending' | 'sent' | 'failed';
}

const WhatsAppClient = () => {
  const { user } = useAuth();
  const [recipients, setRecipients] = useState<RecipientEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<'crm' | 'manual'>('crm');
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceTab, setSourceTab] = useState<'employee' | 'lead' | 'partner'>('employee');
  const [manualPhones, setManualPhones] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<WhatsAppMessage[]>([]);
  const [showGuide, setShowGuide] = useState(false);

  // Load CRM recipients on mount
  React.useEffect(() => {
    loadCrmRecipients();
  }, []);

  const loadCrmRecipients = async () => {
    setLoading(true);
    setError('');
    try {
      const [employees, leads, partners] = await Promise.all([
        getEmployees(),
        getLeads(),
        getChannelPartners(),
      ]);

      const entries: RecipientEntry[] = [
        ...employees
          .filter(e => e.phone)
          .map(e => ({
            phone: e.phone,
            name: e.name,
            email: e.email,
            source: 'employee' as const,
            selected: false,
          })),
        ...leads
          .filter(l => l.primaryNo)
          .map(l => ({
            phone: l.primaryNo,
            name: l.name,
            source: 'lead' as const,
            selected: false,
          })),
        ...partners
          .filter(p => p.phone)
          .map(p => ({
            phone: p.phone,
            name: p.name,
            source: 'partner' as const,
            selected: false,
          })),
      ];

      // Deduplicate by phone number
      const seen = new Set<string>();
      const deduped = entries.filter(e => {
        if (seen.has(e.phone)) return false;
        seen.add(e.phone);
        return true;
      });

      setRecipients(deduped);
    } catch (err) {
      setError((err as Error).message ?? 'Failed to load recipients');
    } finally {
      setLoading(false);
    }
  };

  const filteredRecipients = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return recipients
      .filter(r => r.source === sourceTab)
      .filter(r => !q || r.name.toLowerCase().includes(q) || r.phone.includes(q));
  }, [recipients, sourceTab, searchQuery]);

  const selectedCount = React.useMemo(
    () => recipients.filter(r => r.selected).length,
    [recipients],
  );

  const handleToggleRecipient = (phone: string) => {
    setRecipients(prev =>
      prev.map(r => r.phone === phone ? { ...r, selected: !r.selected } : r)
    );
  };

  const handleSend = async () => {
    const selectedCrm = recipients.filter(r => r.selected);
    const manual = manualPhones
      .split(/[\s,;]+/)
      .map(s => s.trim())
      .filter(s => s.length > 0 && /^\+?[\d\s\-()]{7,}$/.test(s))
      .map(phone => ({
        phone,
        name: phone,
        selected: true,
        source: 'manual' as const,
      }));

    const allRecipients = [...selectedCrm, ...manual];
    if (!allRecipients.length || !message.trim()) return;

    setSending(true);
    const newMessages: WhatsAppMessage[] = [];

    for (const recipient of allRecipients) {
      try {
        // In a real implementation, this would call your WhatsApp API
        // For now, we're simulating the send
        await simulateSendMessage(recipient.phone, message);

        newMessages.push({
          phone: recipient.phone,
          name: recipient.name,
          message,
          timestamp: new Date(),
          status: 'sent',
        });

        await writeActivityLogSafe({
          logsType: 'WhatsApp Message',
          details: `WhatsApp sent to ${recipient.name} (${recipient.phone})`,
          executive: resolveExecutive(user),
          remark: message.slice(0, 120),
          project: '',
          stage: 'Sent',
          source: recipient.source,
          entityType: 'Contact',
        });
      } catch (err) {
        newMessages.push({
          phone: recipient.phone,
          name: recipient.name,
          message,
          timestamp: new Date(),
          status: 'failed',
        });
      }
    }

    setMessages(prev => [...newMessages, ...prev]);
    setSending(false);
    setMessage('');
    setRecipients(prev => prev.map(r => ({ ...r, selected: false })));
  };

  const simulateSendMessage = (phone: string, text: string) => {
    return new Promise((resolve) => {
      setTimeout(() => {
        resolve(true);
      }, 500);
    });
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100 overflow-hidden">
      <div className="flex h-[calc(100vh-8.5rem)] min-h-[520px]">
        {/* Left Sidebar */}
        <aside className="w-64 border-r border-gray-200 bg-gray-50/60 flex flex-col shrink-0">
          {/* Header */}
          <div className="p-4 border-b border-gray-200">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-10 h-10 rounded-full bg-green-500 text-white flex items-center justify-center text-lg font-semibold overflow-hidden">
                <Image
                  src="/whatsapp.png"
                  alt="WhatsApp"
                  width={40}
                  height={40}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-gray-800 truncate">WhatsApp</p>
                <p className="text-xs text-gray-400">Ready</p>
              </div>
            </div>
            <button
              onClick={() => setShowGuide(!showGuide)}
              className="w-full text-xs text-blue-600 hover:text-blue-700 py-1.5 px-2 bg-blue-50 rounded border border-blue-200 transition-colors"
            >
              📖 Guide
            </button>
          </div>

          {/* Tabs */}
          <div className="flex border-b border-gray-200 px-3 py-2">
            <button
              onClick={() => setActiveTab('crm')}
              className={`flex-1 px-2 py-1 text-xs font-medium rounded ${
                activeTab === 'crm'
                  ? 'bg-green-100 text-green-700'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              CRM
            </button>
            <button
              onClick={() => setActiveTab('manual')}
              className={`flex-1 px-2 py-1 text-xs font-medium rounded ${
                activeTab === 'manual'
                  ? 'bg-green-100 text-green-700'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              Manual
            </button>
          </div>

          {/* Content */}
          {activeTab === 'crm' ? (
            <>
              {/* Source Tabs */}
              <div className="flex border-b border-gray-200 px-3 py-2 gap-1">
                {(['employee', 'lead', 'partner'] as const).map(tab => (
                  <button
                    key={tab}
                    onClick={() => setSourceTab(tab)}
                    className={`flex-1 px-2 py-1 text-xs font-medium rounded transition-colors ${
                      sourceTab === tab
                        ? 'bg-blue-100 text-blue-700'
                        : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    {tab === 'employee' ? 'Emp' : tab === 'lead' ? 'Lead' : 'Part'}
                  </button>
                ))}
              </div>

              {/* Search */}
              <div className="px-3 py-2 border-b border-gray-200">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search…"
                  className="w-full text-xs border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-green-500"
                />
              </div>

              {/* Recipients List */}
              <div className="flex-1 overflow-y-auto">
                {loading ? (
                  <div className="flex items-center justify-center h-32 text-gray-500 text-xs">
                    Loading…
                  </div>
                ) : error ? (
                  <div className="p-3 text-xs text-red-600">{error}</div>
                ) : filteredRecipients.length === 0 ? (
                  <div className="flex items-center justify-center h-32 text-gray-400 text-xs">
                    No recipients
                  </div>
                ) : (
                  <ul className="divide-y divide-gray-200">
                    {filteredRecipients.map(r => (
                      <li key={r.phone} className="px-3 py-2 hover:bg-gray-100">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={r.selected}
                            onChange={() => handleToggleRecipient(r.phone)}
                            className="w-4 h-4 rounded border-gray-300 text-green-600"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-xs font-medium text-gray-900 truncate">{r.name}</p>
                            <p className="text-xs text-gray-500 truncate">{r.phone}</p>
                          </div>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Selected Count */}
              <div className="border-t border-gray-200 px-3 py-2 bg-white text-xs text-gray-600">
                Selected: {selectedCount}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col p-3 gap-2">
              <p className="text-xs font-semibold text-gray-600">Phone numbers:</p>
              <textarea
                value={manualPhones}
                onChange={e => setManualPhones(e.target.value)}
                placeholder="+91 98765 43210&#10;+91 98765 43211"
                className="flex-1 text-xs border border-gray-300 rounded px-2 py-1 focus:outline-none focus:ring-2 focus:ring-green-500 resize-none"
              />
              <p className="text-xs text-gray-500">
                Found: {manualPhones.split(/[\s,;]+/).filter(s => /^\+?[\d\s\-()]{7,}$/.test(s)).length}
              </p>
            </div>
          )}
        </aside>

        {/* Main Content */}
        <section className="flex-1 flex flex-col">
          {/* Header */}
          <div className="px-6 py-4 border-b border-gray-200 bg-white">
            <h2 className="text-lg font-semibold text-gray-900 mb-2">Send WhatsApp Messages</h2>
            <p className="text-sm text-gray-600">Send bulk messages to your contacts</p>
          </div>

          {/* Message Composer */}
          <div className="flex-1 flex flex-col p-6 gap-4">
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-gray-700">Message</label>
              <textarea
                value={message}
                onChange={e => setMessage(e.target.value)}
                disabled={sending}
                placeholder="Write your WhatsApp message…"
                className="w-full h-32 px-4 py-3 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500 disabled:opacity-50 resize-none"
              />
              <div className="text-xs text-gray-500">
                {message.length} characters
              </div>
            </div>

            <button
              onClick={handleSend}
              disabled={
                sending ||
                (activeTab === 'crm' ? selectedCount === 0 : manualPhones.trim() === '') ||
                !message.trim()
              }
              className="bg-green-600 hover:bg-green-700 text-white px-6 py-3 rounded-lg text-sm font-medium disabled:opacity-50 transition-colors flex items-center justify-center gap-2 w-fit"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
              {sending ? 'Sending…' : `Send to ${activeTab === 'crm' ? selectedCount : manualPhones.split(/[\s,;]+/).filter(s => /^\+?[\d\s\-()]{7,}$/.test(s)).length} contact${activeTab === 'crm' ? (selectedCount !== 1 ? 's' : '') : 's'}`}
            </button>

            {/* Message History */}
            {messages.length > 0 && (
              <div className="border-t border-gray-200 pt-4">
                <h3 className="text-sm font-semibold text-gray-900 mb-3">Message History</h3>
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {messages.map((msg, i) => (
                    <div
                      key={i}
                      className={`text-xs p-3 rounded-lg border ${
                        msg.status === 'sent'
                          ? 'bg-green-50 border-green-200'
                          : msg.status === 'failed'
                          ? 'bg-red-50 border-red-200'
                          : 'bg-gray-50 border-gray-200'
                      }`}
                    >
                      <div className="font-medium text-gray-900">
                        {msg.status === 'sent' ? '✓' : msg.status === 'failed' ? '✗' : '⏳'} {msg.name} ({msg.phone})
                      </div>
                      <div className="text-gray-700 mt-1">{msg.message}</div>
                      <div className="text-gray-500 text-xs mt-1">
                        {msg.timestamp.toLocaleTimeString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Guide Modal */}
      {showGuide && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-lg p-8 space-y-6">
            <div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">How to Send WhatsApp Messages</h3>
              <p className="text-sm text-gray-600">Two ways to send bulk messages:</p>
            </div>
            <div className="space-y-4">
              <div className="p-4 bg-green-50 rounded-lg border border-green-200">
                <p className="font-semibold text-sm text-green-900 mb-1">📋 From CRM</p>
                <p className="text-xs text-green-800">Select contacts from Employees, Leads, or Partners</p>
              </div>
              <div className="p-4 bg-blue-50 rounded-lg border border-blue-200">
                <p className="font-semibold text-sm text-blue-900 mb-1">✏️ Manual Numbers</p>
                <p className="text-xs text-blue-800">Paste phone numbers separated by commas or new lines</p>
              </div>
            </div>
            <button
              onClick={() => setShowGuide(false)}
              className="w-full bg-green-600 hover:bg-green-700 text-white px-4 py-2.5 rounded-lg text-sm font-medium transition-colors"
            >
              Got it!
            </button>
          </div>
        </div>
      )}

    </div>
  );
};

export default WhatsAppClient;
