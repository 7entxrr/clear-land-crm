'use client';

import React, { useState } from 'react';

const ReportTable = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRows, setSelectedRows] = useState<number[]>([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(20);

  const reports = [
    {
      id: 1,
      reportName: 'Daily Sales Report',
      type: 'Sales',
      generatedBy: 'Admin',
      generatedDate: 'Apr 28, 2026',
      period: 'Apr 27, 2026',
      status: 'Completed',
      downloadCount: 15,
    },
    {
      id: 2,
      reportName: 'Lead Conversion Report',
      type: 'Leads',
      generatedBy: 'Abhishek Singh',
      generatedDate: 'Apr 27, 2026',
      period: 'Apr 1-26, 2026',
      status: 'Completed',
      downloadCount: 8,
    },
    {
      id: 3,
      reportName: 'Agent Performance Report',
      type: 'Performance',
      generatedBy: 'Admin',
      generatedDate: 'Apr 26, 2026',
      period: 'Apr 2026',
      status: 'Completed',
      downloadCount: 22,
    },
    {
      id: 4,
      reportName: 'Site Visit Report',
      type: 'Site Visit',
      generatedBy: 'Rahul Verma',
      generatedDate: 'Apr 25, 2026',
      period: 'Apr 24, 2026',
      status: 'Completed',
      downloadCount: 5,
    },
    {
      id: 5,
      reportName: 'Monthly Revenue Report',
      type: 'Revenue',
      generatedBy: 'Admin',
      generatedDate: 'Apr 24, 2026',
      period: 'Mar 2026',
      status: 'Completed',
      downloadCount: 30,
    },
  ];

  const getStatusColor = (status: string) => {
    const colors: { [key: string]: string } = {
      'Completed': 'bg-green-100 text-green-700',
      'Processing': 'bg-yellow-100 text-yellow-700',
      'Failed': 'bg-red-100 text-red-700',
    };
    return colors[status] || 'bg-gray-100 text-gray-700';
  };

  const getTypeColor = (type: string) => {
    const colors: { [key: string]: string } = {
      'Sales': 'bg-blue-100 text-blue-700',
      'Leads': 'bg-purple-100 text-purple-700',
      'Performance': 'bg-orange-100 text-orange-700',
      'Site Visit': 'bg-teal-100 text-teal-700',
      'Revenue': 'bg-green-100 text-green-700',
    };
    return colors[type] || 'bg-gray-100 text-gray-700';
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedRows(reports.map((report) => report.id));
    } else {
      setSelectedRows([]);
    }
  };

  const handleSelectRow = (id: number) => {
    if (selectedRows.includes(id)) {
      setSelectedRows(selectedRows.filter((rowId) => rowId !== id));
    } else {
      setSelectedRows([...selectedRows, id]);
    }
  };

  const filteredReports = reports.filter((report) =>
    report.reportName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    report.type.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const totalPages = Math.ceil(filteredReports.length / rowsPerPage);
  const startIndex = (currentPage - 1) * rowsPerPage;
  const endIndex = startIndex + rowsPerPage;
  const currentReports = filteredReports.slice(startIndex, endIndex);

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100">
      <div className="p-4 border-b border-gray-200">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center space-x-2">
            <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            <h2 className="text-lg font-semibold text-gray-800">Reports</h2>
          </div>
          <div className="flex items-center space-x-4">
            <button className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">
              + Generate Report
            </button>
            <div className="relative">
              <input
                type="text"
                placeholder="Search..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="border border-gray-300 rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-64"
              />
              <svg
                className="w-5 h-5 text-gray-400 absolute left-3 top-2.5"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="text-left text-sm text-gray-500 border-b border-gray-200 bg-gray-50">
              <th className="p-3 font-medium">
                <input
                  type="checkbox"
                  checked={selectedRows.length === reports.length}
                  onChange={handleSelectAll}
                  className="w-4 h-4 rounded border-gray-300"
                />
              </th>
              <th className="p-3 font-medium">#</th>
              <th className="p-3 font-medium">REPORT NAME</th>
              <th className="p-3 font-medium">TYPE</th>
              <th className="p-3 font-medium">GENERATED BY</th>
              <th className="p-3 font-medium">GENERATED DATE</th>
              <th className="p-3 font-medium">PERIOD</th>
              <th className="p-3 font-medium">STATUS</th>
              <th className="p-3 font-medium">DOWNLOADS</th>
              <th className="p-3 font-medium">ACTION</th>
            </tr>
          </thead>
          <tbody>
            {currentReports.map((report, index) => (
              <tr key={report.id} className="border-b border-gray-100 text-sm hover:bg-blue-50 transition-colors">
                <td className="p-3">
                  <input
                    type="checkbox"
                    checked={selectedRows.includes(report.id)}
                    onChange={() => handleSelectRow(report.id)}
                    className="w-4 h-4 rounded border-gray-300"
                  />
                </td>
                <td className="p-3">{startIndex + index + 1}</td>
                <td className="p-3 font-medium">{report.reportName}</td>
                <td className="p-3">
                  <span className={`px-2 py-1 rounded-full text-xs ${getTypeColor(report.type)}`}>
                    {report.type}
                  </span>
                </td>
                <td className="p-3">{report.generatedBy}</td>
                <td className="p-3">{report.generatedDate}</td>
                <td className="p-3">{report.period}</td>
                <td className="p-3">
                  <span className={`px-2 py-1 rounded-full text-xs ${getStatusColor(report.status)}`}>
                    {report.status}
                  </span>
                </td>
                <td className="p-3 font-medium">{report.downloadCount}</td>
                <td className="p-3">
                  <div className="flex items-center space-x-2">
                    <button className="p-1 hover:bg-gray-100 rounded" title="Download">
                      <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                    </button>
                    <button className="p-1 hover:bg-gray-100 rounded" title="View">
                      <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    </button>
                    <button className="p-1 hover:bg-gray-100 rounded" title="Delete">
                      <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="p-4 border-t border-gray-200 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <span className="text-sm text-gray-600">Show</span>
          <select
            value={rowsPerPage}
            onChange={(e) => setRowsPerPage(Number(e.target.value))}
            className="border border-gray-300 rounded px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
          <span className="text-sm text-gray-600">entries</span>
        </div>
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
            className="px-3 py-1 border border-gray-300 rounded text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            Previous
          </button>
          {[...Array(totalPages)].map((_, index) => (
            <button
              key={index + 1}
              onClick={() => setCurrentPage(index + 1)}
              className={`px-3 py-1 rounded text-sm ${
                currentPage === index + 1
                  ? 'bg-blue-600 text-white'
                  : 'border border-gray-300 hover:bg-gray-50'
              }`}
            >
              {index + 1}
            </button>
          ))}
          <button
            onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
            className="px-3 py-1 border border-gray-300 rounded text-sm hover:bg-gray-50 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
};

export default ReportTable;
