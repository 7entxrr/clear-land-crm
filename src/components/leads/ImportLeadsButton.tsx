'use client';

import React, { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { createLead } from '@/lib/firestore/leads';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { parseLeadsFile, type ParsedLeadRow, type ParseLeadsResult } from '@/lib/leads/import-parser';
import { toast } from 'sonner';

export type ImportLeadsButtonProps = {
  startingLeadId: number;
  onImported: () => void | Promise<void>;
};

export default function ImportLeadsButton({ startingLeadId, onImported }: ImportLeadsButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ParseLeadsResult | null>(null);
  const [fileName, setFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  const reset = () => {
    setResult(null);
    setFileName('');
    setShowDiagnostics(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleFile = async (file: File) => {
    try {
      const parsed = await parseLeadsFile(file);
      if (parsed.rows.length === 0) {
        toast.error('No usable rows found. Expected at least Name or Phone columns.');
        return;
      }
      setFileName(file.name);
      setResult(parsed);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not parse spreadsheet');
    }
  };

  const validRows = (rows: ParsedLeadRow[]) =>
    rows.filter((row) => row.name.trim() && row.primaryNo.trim());

  const handleConfirm = async () => {
    if (!result) return;
    const valid = validRows(result.rows);
    if (valid.length === 0) {
      toast.error('Each row needs at least a Name and a usable phone number.');
      return;
    }

    setImporting(true);
    let nextId = startingLeadId + 1;
    let succeeded = 0;
    let failed = 0;
    for (const row of valid) {
      try {
        await createLead({
          leadId: nextId++,
          name: row.name.trim(),
          primaryNo: row.primaryNo.trim(),
          source: row.source.trim() || 'Other',
          project: '',
          leadStage: 'New',
          status: 'Open',
          stageReason: '',
          tags: [],
        });
        succeeded += 1;
      } catch (err) {
        console.error('Failed to import lead', row, err);
        failed += 1;
      }
    }

    setImporting(false);
    const skipped = result.rows.length - valid.length;
    if (succeeded > 0) {
      const extras = [
        skipped > 0 ? `${skipped} skipped` : null,
        failed > 0 ? `${failed} failed` : null,
      ].filter(Boolean);
      toast.success(
        `Imported ${succeeded} lead${succeeded === 1 ? '' : 's'}${
          extras.length > 0 ? ` · ${extras.join(', ')}` : ''
        }`,
      );
    } else {
      toast.error('No leads were imported.');
    }
    reset();
    await onImported();
  };

  const handleTemplateDownload = () => {
    const ws = XLSX.utils.aoa_to_sheet([
      ['Name', 'Number', 'Source'],
      ['John Doe', '9876543210', 'Facebook'],
      ['Jane Roe', '9123456789', 'Channel Partner'],
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Leads');
    XLSX.writeFile(wb, 'leads-template.xlsx');
  };

  const columnLabel = (idx: number | undefined) =>
    idx == null ? 'not detected' : `column ${idx + 1}`;

  const totalValid = result ? validRows(result.rows).length : 0;

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="px-4 py-2 rounded-lg bg-white border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 inline-flex items-center gap-2"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5-5m0 0l5 5m-5-5v12" />
        </svg>
        Import Excel
      </button>

      <Dialog open={result !== null} onOpenChange={(open) => { if (!open) reset(); }}>
        <DialogContent className="max-w-3xl">
          <div className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Import leads from Excel</h2>
                <p className="text-xs text-gray-500 mt-1">
                  {fileName ? <>From <span className="font-medium">{fileName}</span> · </> : null}
                  Sheet: <span className="font-medium">{result?.sheetName}</span> · {result?.rows.length ?? 0} usable row{(result?.rows.length ?? 0) === 1 ? '' : 's'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleTemplateDownload}
                className="text-xs text-blue-600 hover:underline whitespace-nowrap"
              >
                Download template
              </button>
            </div>

            {result && (
              <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50/60 p-3 text-xs text-blue-900">
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <span><strong>Name:</strong> {columnLabel(result.detectedColumns.name)}</span>
                  <span><strong>Phone:</strong> {columnLabel(result.detectedColumns.primaryNo)}</span>
                  <span><strong>Source:</strong> {columnLabel(result.detectedColumns.source)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDiagnostics((s) => !s)}
                  className="mt-1 text-[11px] text-blue-700 hover:underline"
                >
                  {showDiagnostics ? 'Hide' : 'Show'} detection details
                </button>
                {showDiagnostics && (
                  <ul className="list-disc ml-5 mt-1 space-y-0.5">
                    {result.diagnostics.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="mt-3 border border-gray-200 rounded-lg overflow-hidden">
              <div className="max-h-[22rem] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-gray-600 sticky top-0">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">Row</th>
                      <th className="text-left px-3 py-2 font-medium">Name</th>
                      <th className="text-left px-3 py-2 font-medium">Number</th>
                      <th className="text-left px-3 py-2 font-medium">Source</th>
                      <th className="text-left px-3 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result?.rows.map((row) => {
                      const willImport = row.name.trim() && row.primaryNo.trim();
                      return (
                        <tr
                          key={row.rowIndex}
                          className={`border-t border-gray-100 ${willImport ? '' : 'bg-red-50'}`}
                        >
                          <td className="px-3 py-2 text-gray-500">{row.rowIndex}</td>
                          <td className="px-3 py-2 text-gray-800">
                            {row.name || <span className="text-red-500">—</span>}
                          </td>
                          <td className="px-3 py-2 text-gray-800">
                            {row.primaryNo || <span className="text-red-500">—</span>}
                          </td>
                          <td className="px-3 py-2 text-gray-800">{row.source || 'Other'}</td>
                          <td className="px-3 py-2 text-[11px]">
                            {willImport ? (
                              <span className="text-emerald-700">Will import</span>
                            ) : (
                              <span className="text-red-600">{row.notes.join(', ') || 'Skipped'}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <p className="text-xs text-gray-500 mt-3">
              The importer guesses Name, Phone, and Source from headers <em>or</em> column content.
              If a column is wrong, fix the header in the file (e.g. <code>Name</code>, <code>Phone</code>, <code>Source</code>) and re-upload.
            </p>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={reset}
                disabled={importing}
                className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={importing || totalValid === 0}
                className="px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700 disabled:opacity-50"
              >
                {importing ? 'Importing…' : `Import ${totalValid} lead${totalValid === 1 ? '' : 's'}`}
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
