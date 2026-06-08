'use client';

import { useState, useEffect } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { getEmployees, type Employee, type EmployeeStatus, type EmployeeRole, createEmployee, updateEmployee, deleteEmployee } from '@/lib/firestore/employees';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { toast } from 'sonner';

type EditingUser = Employee | null;

interface CompanySettings {
  companyName: string;
  email: string;
  phone: string;
  address: string;
}

interface SystemSettings {
  emailNotifications: boolean;
  twoFactorAuth: boolean;
}

export default function ManagePage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingUser, setEditingUser] = useState<EditingUser>(null);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    role: 'Manager' as EmployeeRole,
    department: '',
    status: 'Active' as EmployeeStatus,
  });
  
  const [companySettings, setCompanySettings] = useState<CompanySettings>({
    companyName: '',
    email: '',
    phone: '',
    address: '',
  });
  
  const [systemSettings, setSystemSettings] = useState<SystemSettings>({
    emailNotifications: true,
    twoFactorAuth: false,
  });
  
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      try {
        // Load employees
        const data = await getEmployees();
        const managers = data.filter((emp) => emp.role === 'Manager');
        setEmployees(managers);
        
        // Load company settings
        const companyDoc = await getDoc(doc(db, 'settings', 'company'));
        if (companyDoc.exists()) {
          setCompanySettings(companyDoc.data() as CompanySettings);
        }
        
        // Load system settings
        const systemDoc = await getDoc(doc(db, 'settings', 'system'));
        if (systemDoc.exists()) {
          setSystemSettings(systemDoc.data() as SystemSettings);
        }
        
        setLoading(false);
      } catch (error) {
        console.error('Error loading data:', error);
        setLoading(false);
      }
    };
    loadData();
  }, []);

  const handleSaveSettings = async () => {
    if (!companySettings.companyName.trim()) {
      toast.error('Please enter a company name.');
      return;
    }
    setSaving(true);
    try {
      await setDoc(doc(db, 'settings', 'company'), {
        ...companySettings,
        companyName: companySettings.companyName.trim(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'settings', 'system'), {
        ...systemSettings,
        updatedAt: serverTimestamp(),
      });

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('company-settings:updated'));
      }
      toast.success(`Settings saved. "${companySettings.companyName.trim()}" applied across the app.`);
    } catch (error) {
      console.error('Error saving settings:', error);
      toast.error('Failed to save settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelSettings = async () => {
    try {
      const companyDoc = await getDoc(doc(db, 'settings', 'company'));
      if (companyDoc.exists()) {
        setCompanySettings(companyDoc.data() as CompanySettings);
      } else {
        setCompanySettings({
          companyName: '',
          email: '',
          phone: '',
          address: '',
        });
      }
      
      const systemDoc = await getDoc(doc(db, 'settings', 'system'));
      if (systemDoc.exists()) {
        setSystemSettings(systemDoc.data() as SystemSettings);
      } else {
        setSystemSettings({
          emailNotifications: true,
          twoFactorAuth: false,
        });
      }
    } catch (error) {
      console.error('Error resetting settings:', error);
    }
  };

  const handleEdit = (employee: Employee) => {
    setEditingUser(employee);
    setFormData({
      name: employee.name || '',
      email: employee.email || '',
      phone: employee.phone || '',
      password: employee.password || '',
      role: employee.role || 'Manager',
      department: employee.department || '',
      status: employee.status || 'Active',
    });
  };

  const handleSaveEdit = async () => {
    if (!editingUser) return;
    
    // Validate required fields
    if (!formData.name || !formData.email || !formData.password) {
      alert('Please fill in all required fields (Name, Email, Password)');
      return;
    }

    try {
      // Check if this is a new user (temporary ID)
      const isNewUser = editingUser.id === String(Date.now()) || 
                        !employees.find(e => e.id === editingUser.id);

      if (isNewUser) {
        // Create new employee in Firebase
        const newEmployee = await createEmployee({
          name: formData.name,
          email: formData.email,
          phone: formData.phone,
          password: formData.password,
          role: formData.role,
          department: formData.department,
          status: formData.status,
          joinedAt: null,
          isSiteVisitor: false,
        });
        
        // Add to local state
        setEmployees([...employees, { id: newEmployee.id, ...formData, joinedAt: null, createdAt: null } as Employee]);
      } else {
        // Update existing employee in Firebase
        await updateEmployee(editingUser.id, {
          name: formData.name,
          email: formData.email,
          phone: formData.phone,
          password: formData.password,
          role: formData.role,
          department: formData.department,
          status: formData.status,
        });
        
        // Update local state
        const updatedEmployees = employees.map((emp) =>
          emp.id === editingUser.id ? { ...emp, ...formData } : emp
        );
        setEmployees(updatedEmployees);
      }
      
      setEditingUser(null);
      alert('User saved successfully!');
    } catch (error) {
      console.error('Error saving user:', error);
      alert('Failed to save user. Please try again.');
    }
  };

  const handleAddUser = () => {
    setEditingUser({
      id: Date.now().toString(),
      name: '',
      email: '',
      phone: '',
      password: '',
      role: 'Manager',
      department: '',
      status: 'Active',
      joinedAt: null,
      createdAt: null,
    } as Employee);
    setFormData({
      name: '',
      email: '',
      phone: '',
      password: '',
      role: 'Manager',
      department: '',
      status: 'Active',
    });
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to remove this user?')) return;
    
    try {
      await deleteEmployee(id);
      setEmployees(employees.filter((emp) => emp.id !== id));
      alert('User removed successfully!');
    } catch (error) {
      console.error('Error deleting user:', error);
      alert('Failed to remove user. Please try again.');
    }
  };

  return (
    <DashboardLayout>
      <div className="bg-white rounded-lg shadow-sm border border-gray-100 p-6">
        <h2 className="text-lg font-semibold text-gray-800 mb-6">Manage Settings</h2>

        <div className="space-y-6">
          <div className="border-b border-gray-200 pb-6">
            <h3 className="text-md font-medium text-gray-700 mb-4">Company Settings</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-2">Company Name</label>
                <input
                  type="text"
                  value={companySettings.companyName}
                  onChange={(e) => setCompanySettings({ ...companySettings, companyName: e.target.value })}
                  placeholder="e.g. Acme Properties Pvt. Ltd."
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-2">Email (Admin)</label>
                <input
                  type="email"
                  value={companySettings.email}
                  onChange={(e) => setCompanySettings({ ...companySettings, email: e.target.value })}
                  placeholder="hello@yourcompany.com"
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-gray-500 mt-1">
                  All transactional emails (2FA codes, password reset, admin notifications) are sent <strong>from</strong> this address, and a copy is delivered <strong>to</strong> this address.
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-2">Phone</label>
                <input
                  type="tel"
                  value={companySettings.phone}
                  onChange={(e) => setCompanySettings({ ...companySettings, phone: e.target.value })}
                  placeholder="+91-XXXXXXXXXX"
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-2">Address</label>
                <input
                  type="text"
                  value={companySettings.address}
                  onChange={(e) => setCompanySettings({ ...companySettings, address: e.target.value })}
                  placeholder="Office address"
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          <div className="border-b border-gray-200 pb-6">
            <h3 className="text-md font-medium text-gray-700 mb-4">User Management</h3>
            <div className="space-y-4">
              {loading ? (
                <div className="text-center py-8 text-gray-500">Loading users...</div>
              ) : employees.length === 0 ? (
                <div className="text-center py-8 text-gray-500">No managers or team leads found</div>
              ) : (
                employees.map((employee) => (
                  <div key={employee.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                    <div>
                      <p className="font-medium text-gray-800">{employee.name}</p>
                      <p className="text-sm text-gray-500">{employee.email}</p>
                      <p className="text-xs text-gray-400 mt-1">
                        {employee.department} • {employee.role}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleEdit(employee)}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition-colors"
                      >
                        Edit
                      </button>
                      <button
                        onClick={() => handleDelete(employee.id)}
                        className="px-4 py-2 bg-red-100 text-red-600 rounded-lg text-sm hover:bg-red-200 transition-colors"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))
              )}
              <button
                onClick={handleAddUser}
                className="w-full px-4 py-3 border-2 border-blue-600 text-blue-600 rounded-lg text-sm font-medium hover:bg-blue-50 transition-colors"
              >
                + Add New User
              </button>
            </div>
          </div>

          <div className="border-b border-gray-200 pb-6">
            <h3 className="text-md font-medium text-gray-700 mb-4">System Settings</h3>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-gray-800">Email Notifications</p>
                  <p className="text-sm text-gray-500">Master switch for transactional emails (password reset, 2FA codes). Turn off to silence all outbound mail.</p>
                  {systemSettings.emailNotifications && !companySettings.email.trim() && (
                    <p className="text-xs text-amber-700 mt-1 bg-amber-50 border border-amber-200 rounded px-2 py-1 inline-block">
                      Set the Company Email above — it&apos;s used as the sender and admin recipient.
                    </p>
                  )}
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={systemSettings.emailNotifications}
                    onChange={(e) => setSystemSettings({ ...systemSettings, emailNotifications: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-gray-800">Two-Factor Authentication</p>
                  <p className="text-sm text-gray-500">After password login, require a 6-digit code emailed to the user.</p>
                  {systemSettings.twoFactorAuth && !systemSettings.emailNotifications && (
                    <p className="text-xs text-amber-700 mt-1 bg-amber-50 border border-amber-200 rounded px-2 py-1 inline-block">
                      Email Notifications must be enabled for 2FA codes to be delivered.
                    </p>
                  )}
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={systemSettings.twoFactorAuth}
                    onChange={(e) => setSystemSettings({ ...systemSettings, twoFactorAuth: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end space-x-4">
            <button 
              onClick={handleCancelSettings}
              disabled={saving}
              className="px-6 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button 
              onClick={handleSaveSettings}
              disabled={saving}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">
                {editingUser.id && employees.find(e => e.id === editingUser.id) ? 'Edit User' : 'Add New User'}
              </h3>
              <button
                onClick={() => setEditingUser(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="px-6 py-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Name</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Full Name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Email</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Email Address"
                />
                <p className="text-xs text-gray-500 mt-1">Managers use this email to login to the dashboard</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Phone</label>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Phone Number"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Password *</label>
                <input
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Password for login"
                  required
                />
                <p className="text-xs text-gray-500 mt-1">Manager will use this password to login</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Role</label>
                <input
                  type="text"
                  value="Manager"
                  disabled
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-gray-50 text-gray-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Department</label>
                <input
                  type="text"
                  value={formData.department}
                  onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Department Name"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
                <select
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as EmployeeStatus })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                  <option value="On Leave">On Leave</option>
                </select>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-gray-200 flex justify-end gap-3">
              <button
                onClick={() => setEditingUser(null)}
                className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEdit}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition-colors"
              >
                Save User
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
