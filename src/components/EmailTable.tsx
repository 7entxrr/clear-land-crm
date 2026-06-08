'use client';

import React, { useMemo, useState } from 'react';

const EmailTable = () => {
  const [searchTerm, setSearchTerm] = useState('');

  const emails = [
    {
      id: 1,
      to: 'Sneha Gupta',
      subject: 'Site visit confirmation',
      status: 'Sent',
      time: 'Apr 30, 2026, 3:10 PM',
    },
    {
      id: 2,
      to: 'Rajesh Kumar',
      subject: 'Follow up on requirements',
      status: 'Draft',
      time: 'Apr 30, 2026, 1:42 PM',
    },
    {
      id: 3,
      to: 'Priya Sharma',
      subject: 'Project brochure',
      status: 'Scheduled',
      time: 'Apr 30, 2026, 11:30 AM',
    },
    {
      id: 4,
      to: 'Dhruvil',
      subject: 'Meeting notes',
      status: 'Sent',
      time: 'Apr 29, 2026, 6:05 PM',
    },
  ];

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return emails;
    return emails.filter((e) => [e.to, e.subject, e.status, e.time].some((v) => v.toLowerCase().includes(q)));
  }, [emails, searchTerm]);

  const badgeClass = (status: string) => {
    switch (status) {
      case 'Sent':
        return 'bg-green-100 text-green-700';
      case 'Draft':
        return 'bg-gray-100 text-gray-700';
      case 'Scheduled':
        return 'bg-yellow-100 text-yellow-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100">
      <div className="p-4 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8m-18 8h18a2 2 0 002-2V8a2 2 0 00-2-2H3a2 2 0 00-2 2v6a2 2 0 002 2z" />
            </svg>
            <h2 className="text-lg font-semibold text-gray-800">Email</h2>
          </div>

          <div className="flex items-center space-x-3">
            <button className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center space-x-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              <span>Compose Email</span>
            </button>

            <div className="relative">
              <input
                type="text"
                placeholder="Search..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="border border-gray-300 rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-64"
              />
              <svg className="w-5 h-5 text-gray-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="text-left text-sm text-gray-500 border-b border-gray-200 bg-gray-50">
              <th className="p-3 font-medium">#</th>
              <th className="p-3 font-medium">To</th>
              <th className="p-3 font-medium">Subject</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">Time</th>
              <th className="p-3 font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((e) => (
              <tr key={e.id} className="border-b border-gray-100 text-sm hover:bg-blue-50 transition-colors">
                <td className="p-3">{e.id}</td>
                <td className="p-3 font-medium">{e.to}</td>
                <td className="p-3">{e.subject}</td>
                <td className="p-3">
                  <span className={`px-2 py-1 rounded-full text-xs ${badgeClass(e.status)}`}>{e.status}</span>
                </td>
                <td className="p-3">{e.time}</td>
                <td className="p-3">
                  <div className="flex items-center space-x-2">
                    <button className="p-1 hover:bg-gray-100 rounded" title="View">
                      <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    </button>
                    <button className="p-1 hover:bg-gray-100 rounded" title="More">
                      <svg className="w-4 h-4 text-gray-500" fill="currentColor" viewBox="0 0 20 20">
                        <path d="M10 6a2 2 0 110-4 2 2 0 010 4zM10 12a2 2 0 110-4 2 2 0 010 4zM10 18a2 2 0 110-4 2 2 0 010 4z" />
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default EmailTable;

