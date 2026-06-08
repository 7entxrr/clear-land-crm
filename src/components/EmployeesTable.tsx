'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  getEmployees,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  type Employee,
  type EmployeeStatus,
} from '@/lib/firestore/employees';
import { Dialog, DialogContent } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { toast } from 'sonner';
import { Timestamp } from 'firebase/firestore';
import { uploadImageToStorage, deleteStorageObject } from '@/lib/storage/uploadImage';

const EMPTY_FORM = {
  name: '',
  email: '',
  password: '',
  phone: '',
  status: 'Active' as EmployeeStatus,
  department: '',
  isSiteVisitor: false,
  avatarUrl: '',
  avatarPath: '',
  aadhaarNumber: '',
  panNumber: '',
  bankName: '',
  bankAccountNumber: '',
  bankIfsc: '',
};

const EmployeesTable = () => {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [fetchError, setFetchError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const load = () =>
    getEmployees()
      .then(setEmployees)
      .catch((err) => setFetchError(err.message ?? 'Failed to load employees'));

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((e) =>
      [e.name, e.email, e.phone, e.status, e.department, e.aadhaarNumber ?? '', e.panNumber ?? '', e.bankName ?? '', e.bankAccountNumber ?? ''].some((v) =>
        v.toLowerCase().includes(q)
      )
    );
  }, [employees, searchTerm]);

  const statusColor = (s: string) =>
    s === 'Active' ? 'bg-green-100 text-green-700' : s === 'On Leave' ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-700';

  const openAdd = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM });
    setShowModal(true);
  };

  const openEdit = (e: Employee) => {
    setEditingId(e.id);
    setForm({
      name: e.name,
      email: e.email,
      password: '',
      phone: e.phone,
      status: e.status,
      department: e.department,
      isSiteVisitor: e.isSiteVisitor ?? false,
      avatarUrl: e.avatarUrl ?? '',
      avatarPath: e.avatarPath ?? '',
      aadhaarNumber: e.aadhaarNumber ?? '',
      panNumber: e.panNumber ?? '',
      bankName: e.bankName ?? '',
      bankAccountNumber: e.bankAccountNumber ?? '',
      bankIfsc: e.bankIfsc ?? '',
    });
    setShowPassword(false);
    setShowModal(true);
  };

  const handleAvatarUpload = async (file: File) => {
    setUploadingAvatar(true);
    try {
      const { url, path } = await uploadImageToStorage(file, 'employees/avatars');
      const previousPath = form.avatarPath;
      setForm((f) => ({ ...f, avatarUrl: url, avatarPath: path }));
      if (previousPath && previousPath !== path) {
        void deleteStorageObject(previousPath);
      }
    } catch (err) {
      toast.error((err as Error).message || 'Failed to upload image');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.email.trim()) return;
    if (!editingId && !form.password.trim()) {
      toast.error('Set a password so the employee can sign in');
      return;
    }
    setSaving(true);
    try {
      const trimmedPassword = form.password.trim();
      if (editingId) {
        // Only update the password when the admin actually entered a new one,
        // otherwise we'd wipe the existing credential.
        const { password, ...rest } = form;
        const patch = trimmedPassword ? { ...rest, password: trimmedPassword } : rest;
        await updateEmployee(editingId, patch);
        toast.success(trimmedPassword ? 'Employee updated · password reset' : 'Employee updated');
      } else {
        await createEmployee({
          ...form,
          password: trimmedPassword,
          joinedAt: Timestamp.now(),
        });
        toast.success('Employee added');
      }
      await load();
      setShowModal(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save employee');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteEmployee(id);
      setDeleteId(null);
      await load();
      toast.success('Employee removed');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to remove employee');
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-100">
      {fetchError && (
        <div className="m-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{fetchError}</div>
      )}

      <div className="p-4 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a4 4 0 00-4-4h-1m-4 6H2v-2a4 4 0 014-4h5m3-4a4 4 0 10-8 0 4 4 0 008 0zm6 4a3 3 0 10-6 0 3 3 0 006 0z" />
            </svg>
            <div>
              <h2 className="text-lg font-semibold text-gray-800">Employees</h2>
              <p className="text-xs text-gray-500">{filtered.length} of {employees.length} members</p>
            </div>
          </div>
          <div className="flex items-center space-x-3">
            <button onClick={openAdd} className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
              Add Employee
            </button>
            <div className="relative">
              <input type="text" placeholder="Search..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="border border-gray-300 rounded-lg pl-10 pr-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 w-64" />
              <svg className="w-5 h-5 text-gray-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="text-left text-sm text-gray-500 border-b border-gray-200 bg-gray-50">
              <th className="p-3 font-medium">#</th>
              <th className="p-3 font-medium">Image</th>
              <th className="p-3 font-medium">Name</th>
              <th className="p-3 font-medium">Email</th>
              <th className="p-3 font-medium">Department</th>
              <th className="p-3 font-medium">Phone</th>
              <th className="p-3 font-medium">Aadhaar</th>
              <th className="p-3 font-medium">PAN</th>
              <th className="p-3 font-medium">Bank Details</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">Joined</th>
              <th className="p-3 font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((e, idx) => (
              <tr key={e.id} className="border-b border-gray-100 text-sm hover:bg-blue-50/60 transition-colors">
                <td className="p-3 text-gray-600">{idx + 1}</td>
                <td className="p-3">
                  {e.avatarUrl ? (
                    <img src={e.avatarUrl} alt={e.name} className="w-10 h-10 rounded-full object-cover border border-gray-200" />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-gray-500 text-xs font-semibold">
                      {e.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                </td>
                <td className="p-3 font-medium">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/employees/${e.id}`}
                      className="text-blue-600 hover:text-blue-800 hover:underline font-semibold"
                    >
                      {e.name}
                    </Link>
                    {e.isSiteVisitor && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-indigo-100 text-indigo-700">Site Visitor</span>
                    )}
                  </div>
                </td>
                <td className="p-3 text-gray-700">{e.email}</td>
                <td className="p-3 text-gray-700">{e.department || '—'}</td>
                <td className="p-3 text-gray-700 font-mono text-xs">{e.phone || '—'}</td>
                <td className="p-3 text-gray-700 font-mono text-xs">{e.aadhaarNumber || '—'}</td>
                <td className="p-3 text-gray-700 font-mono text-xs">{e.panNumber || '—'}</td>
                <td className="p-3 text-gray-700 text-xs">
                  {e.bankName || e.bankAccountNumber || e.bankIfsc
                    ? `${e.bankName || 'Bank'}${e.bankAccountNumber ? ` • ${e.bankAccountNumber}` : ''}${e.bankIfsc ? ` • ${e.bankIfsc}` : ''}`
                    : '—'}
                </td>
                <td className="p-3">
                  <span className={`px-2 py-1 rounded-full text-xs ${statusColor(e.status)}`}>{e.status}</span>
                </td>
                <td className="p-3 text-gray-700">
                  {e.joinedAt ? e.joinedAt.toDate().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                </td>
                <td className="p-3">
                  <div className="flex items-center gap-2">
                    <button onClick={() => openEdit(e)} className="p-1 hover:bg-gray-100 rounded" title="Edit">
                      <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                    </button>
                    <button onClick={() => setDeleteId(e.id)} className="p-1 hover:bg-red-50 rounded" title="Delete">
                      <svg className="w-4 h-4 text-red-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={12} className="p-8 text-center text-sm text-gray-400">{employees.length === 0 ? 'No employees yet. Add your first team member.' : 'No results match the search.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Add/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg mx-4 p-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">{editingId ? 'Edit Employee' : 'Add Employee'}</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Profile Image</label>
                <div className="flex items-center gap-3">
                  {form.avatarUrl ? (
                    <img src={form.avatarUrl} alt="Avatar" className="w-14 h-14 rounded-full object-cover border border-gray-200" />
                  ) : (
                    <div className="w-14 h-14 rounded-full bg-gray-100 border border-gray-200 flex items-center justify-center text-xs text-gray-400">
                      No Image
                    </div>
                  )}
                  <label className="px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 cursor-pointer">
                    {uploadingAvatar ? 'Uploading...' : 'Upload Image'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleAvatarUpload(file);
                      }}
                    />
                  </label>
                  {form.avatarUrl && (
                    <button type="button" onClick={() => setForm((f) => ({ ...f, avatarUrl: '' }))} className="text-xs text-red-600 hover:underline">
                      Remove
                    </button>
                  )}
                </div>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Full Name *</label>
                <input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Full name" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Email *</label>
                <input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="email@example.com" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">
                  Password {editingId ? '' : '*'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    className="w-full border border-gray-300 rounded-lg pl-3 pr-10 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder={editingId ? 'Leave blank to keep current' : 'Set a sign-in password'}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-[11px] font-medium"
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
                <p className="text-[10px] text-gray-500 mt-1">
                  {editingId
                    ? 'Type a new password to reset it; leave blank to keep current.'
                    : 'Used by the employee to sign in with their email.'}
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Phone</label>
                <input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="+91-" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Status</label>
                <select value={form.status} onChange={(e) => setForm((f) => ({ ...f, status: e.target.value as EmployeeStatus }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500">
                  {['Active', 'Inactive', 'On Leave'].map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Department</label>
                <input value={form.department} onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Sales, Operations, etc." />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Aadhaar Number</label>
                <input value={form.aadhaarNumber} onChange={(e) => setForm((f) => ({ ...f, aadhaarNumber: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="12-digit Aadhaar" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">PAN Number</label>
                <input value={form.panNumber} onChange={(e) => setForm((f) => ({ ...f, panNumber: e.target.value.toUpperCase() }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 uppercase" placeholder="ABCDE1234F" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Bank Name</label>
                <input value={form.bankName} onChange={(e) => setForm((f) => ({ ...f, bankName: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Bank name" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Account Number</label>
                <input value={form.bankAccountNumber} onChange={(e) => setForm((f) => ({ ...f, bankAccountNumber: e.target.value }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500" placeholder="Account number" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">IFSC</label>
                <input value={form.bankIfsc} onChange={(e) => setForm((f) => ({ ...f, bankIfsc: e.target.value.toUpperCase() }))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 uppercase" placeholder="IFSC code" />
              </div>
              <div className="col-span-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.isSiteVisitor} onChange={(e) => setForm((f) => ({ ...f, isSiteVisitor: e.target.checked }))} className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                  <span className="text-xs font-medium text-gray-600">Site Visitor</span>
                </label>
                <p className="text-[10px] text-gray-500 mt-1">Can be assigned to site visits</p>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button
                onClick={handleSave}
                disabled={
                  saving ||
                  !form.name.trim() ||
                  !form.email.trim() ||
                  (!editingId && !form.password.trim())
                }
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {saving ? 'Saving…' : editingId ? 'Update' : 'Add Employee'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      <Dialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <DialogContent title="Remove employee?" description="This action cannot be undone." className="max-w-sm">
          <div className="flex justify-end gap-3 mt-4">
            <Button variant="secondary" onClick={() => setDeleteId(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => deleteId && handleDelete(deleteId)}>Remove</Button>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
};

export default EmployeesTable;
