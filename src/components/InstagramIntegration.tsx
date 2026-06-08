'use client';

import React, { useState, useEffect } from 'react';
import {
  getConnectedAccounts,
  saveConnectedAccount,
  removeConnectedAccount,
  uploadToInstagram,
  isInstagramConfigured,
  type InstagramAccount,
} from '@/lib/instagram';

const IgIcon = ({ className }: { className?: string }) => (
  <svg className={className} fill="currentColor" viewBox="0 0 24 24">
    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
  </svg>
);

export default function InstagramIntegration() {
  const [accounts, setAccounts] = useState<InstagramAccount[]>([]);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<InstagramAccount | null>(null);
  const [uploadImage, setUploadImage] = useState<File | null>(null);
  const [uploadCaption, setUploadCaption] = useState('');
  const [propertyType, setPropertyType] = useState('');
  const [propertyLink, setPropertyLink] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<{ success: boolean; message: string } | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [showAddTokenModal, setShowAddTokenModal] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [isValidatingToken, setIsValidatingToken] = useState(false);

  useEffect(() => {
    loadAccounts();
    autoConnectStoredAccount();
  }, []);

  const loadAccounts = () => setAccounts(getConnectedAccounts());

  const autoConnectStoredAccount = async () => {
    const existing = getConnectedAccounts();
    try {
      const res = await fetch('/api/instagram/stored-account');
      if (!res.ok) return;
      const account = await res.json();
      if (account.error) return;
      if (!existing.some((a) => a.id === account.id)) {
        saveConnectedAccount(account);
        loadAccounts();
      }
    } catch { /* silently ignore */ }
  };

  const handleAddAccountByToken = async () => {
    if (!tokenInput.trim()) return;
    setIsValidatingToken(true);
    setTokenError(null);
    try {
      const res = await fetch(`/api/instagram/stored-account?token=${encodeURIComponent(tokenInput.trim())}`);
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || 'Invalid token');
      saveConnectedAccount(data);
      loadAccounts();
      setShowAddTokenModal(false);
      setTokenInput('');
    } catch (err) {
      setTokenError(err instanceof Error ? err.message : 'Failed to validate token');
    } finally {
      setIsValidatingToken(false);
    }
  };

  const handleDisconnect = (accountId: string) => {
    removeConnectedAccount(accountId);
    loadAccounts();
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setUploadImage(file);
      const reader = new FileReader();
      reader.onloadend = () => setImagePreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleUpload = async () => {
    if (!selectedAccount || !uploadImage) return;
    setIsUploading(true);
    setUploadResult(null);
    try {
      const formData = new FormData();
      formData.append('files', uploadImage);
      const uploadResponse = await fetch('/api/upload', { method: 'POST', body: formData });
      if (!uploadResponse.ok) throw new Error('Failed to upload image');
      const uploadData = await uploadResponse.json();
      const imageUrl = uploadData.files?.[0]?.url;

      let fullCaption = uploadCaption;
      if (propertyType) fullCaption = `🏠 ${propertyType}\n\n${fullCaption}`;
      if (propertyLink)  fullCaption = `${fullCaption}\n\n🔗 ${propertyLink}`;

      const result = await uploadToInstagram(imageUrl, fullCaption, selectedAccount.accessToken, selectedAccount.userId);
      setUploadResult({
        success: result.success,
        message: result.success ? 'Post uploaded successfully to Instagram!' : result.error || 'Failed to upload post',
      });
      if (result.success) {
        setTimeout(() => {
          setUploadImage(null); setUploadCaption(''); setPropertyType('');
          setPropertyLink(''); setImagePreview(null); setUploadResult(null);
        }, 2000);
      }
    } catch (error) {
      setUploadResult({ success: false, message: error instanceof Error ? error.message : 'An error occurred' });
    } finally {
      setIsUploading(false);
    }
  };

  const closeUploadModal = () => {
    setShowUploadModal(false); setSelectedAccount(null); setUploadImage(null);
    setUploadCaption(''); setPropertyType(''); setPropertyLink('');
    setImagePreview(null); setUploadResult(null);
  };

  const inputCls = "w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent bg-gray-50 focus:bg-white transition-colors";

  return (
    <>
      {/* Config warning */}
      {!isInstagramConfigured() && (
        <div className="flex items-start gap-3 bg-amber-50 border border-amber-200 rounded-2xl px-5 py-4">
          <svg className="w-5 h-5 text-amber-500 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <div>
            <p className="text-sm font-semibold text-amber-800">Instagram not configured</p>
            <p className="text-xs text-amber-700 mt-0.5">Set <code className="bg-amber-100 px-1 rounded">NEXT_PUBLIC_INSTAGRAM_APP_ID</code>, <code className="bg-amber-100 px-1 rounded">INSTAGRAM_APP_SECRET</code> and <code className="bg-amber-100 px-1 rounded">NEXT_PUBLIC_INSTAGRAM_REDIRECT_URI</code> to enable OAuth.</p>
          </div>
        </div>
      )}

      {/* Accounts card */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
              <IgIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-gray-900">Instagram Accounts</h3>
              <p className="text-xs text-gray-400">{accounts.length} account{accounts.length !== 1 ? 's' : ''} connected</p>
            </div>
          </div>
          <button
            onClick={() => setShowAddTokenModal(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 shadow-sm"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4" /></svg>
            Add Account
          </button>
        </div>

        {/* Accounts list */}
        <div className="p-4">
          {accounts.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-12 border-2 border-dashed border-gray-200 rounded-2xl">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-100 to-pink-100 flex items-center justify-center">
                <IgIcon className="w-8 h-8 text-purple-300" />
              </div>
              <div className="text-center">
                <p className="text-sm font-medium text-gray-600">No accounts connected</p>
                <p className="text-xs text-gray-400 mt-0.5">Add your Instagram access token to get started</p>
              </div>
              <button
                onClick={() => setShowAddTokenModal(true)}
                className="mt-1 px-4 py-2 bg-gradient-to-r from-purple-500 to-pink-500 text-white text-sm rounded-xl hover:from-purple-600 hover:to-pink-600"
              >
                Connect Account
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {accounts.map((account) => (
                <div
                  key={account.id}
                  className="border border-gray-200 rounded-2xl p-4 flex flex-col gap-3 hover:border-purple-200 hover:shadow-sm transition-all"
                >
                  <div className="flex items-center gap-3">
                    {account.profilePicture ? (
                      <img src={account.profilePicture} alt={account.username} className="w-12 h-12 rounded-full ring-2 ring-purple-200" />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-purple-400 to-pink-400 flex items-center justify-center text-white text-lg font-bold ring-2 ring-purple-200">
                        {account.username.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-900 text-sm truncate">@{account.username}</p>
                      <p className="text-xs text-gray-400">Connected {new Date(account.connectedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => { setSelectedAccount(account); setShowUploadModal(true); }}
                      className="flex-1 py-1.5 text-xs font-medium bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-xl hover:from-purple-600 hover:to-pink-600"
                    >
                      Upload Post
                    </button>
                    <button
                      onClick={() => handleDisconnect(account.id)}
                      className="px-3 py-1.5 text-xs font-medium border border-gray-200 rounded-xl hover:bg-gray-50 text-gray-600"
                    >
                      Disconnect
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Add Token Modal */}
      {showAddTokenModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                  <IgIcon className="w-4 h-4 text-white" />
                </div>
                <h3 className="text-base font-semibold text-gray-900">Add Instagram Account</h3>
              </div>
              <button
                onClick={() => { setShowAddTokenModal(false); setTokenInput(''); setTokenError(null); }}
                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-400"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            <div className="px-6 py-5 space-y-4">
              <div className="bg-purple-50 border border-purple-100 rounded-xl p-4">
                <p className="text-xs font-semibold text-purple-800 mb-2">How to get your access token</p>
                <ol className="text-xs text-purple-700 space-y-1 list-decimal list-inside">
                  <li>Go to <strong>developers.facebook.com</strong> → Your App</li>
                  <li>Open <strong>Instagram → API Setup</strong></li>
                  <li>Click <strong>Generate token</strong> next to your account</li>
                  <li>Copy and paste it below</li>
                </ol>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">Access Token</label>
                <textarea
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Paste your Instagram access token here…"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500 h-28 resize-none font-mono bg-gray-50 focus:bg-white"
                />
              </div>

              {tokenError && (
                <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5 text-sm text-red-700">
                  <svg className="w-4 h-4 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  {tokenError}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-3 bg-gray-50/50">
              <button
                onClick={() => { setShowAddTokenModal(false); setTokenInput(''); setTokenError(null); }}
                className="px-4 py-2 text-sm font-medium border border-gray-200 rounded-xl hover:bg-gray-50 text-gray-700"
              >
                Cancel
              </button>
              <button
                onClick={handleAddAccountByToken}
                disabled={!tokenInput.trim() || isValidatingToken}
                className="px-5 py-2 text-sm font-medium bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-xl hover:from-purple-600 hover:to-pink-600 disabled:opacity-50 shadow-sm"
              >
                {isValidatingToken ? 'Connecting…' : 'Connect Account'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Modal */}
      {showUploadModal && selectedAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-purple-500 to-pink-500 flex items-center justify-center">
                  <IgIcon className="w-4 h-4 text-white" />
                </div>
                <h3 className="text-base font-semibold text-gray-900">Upload to Instagram</h3>
              </div>
              <button onClick={closeUploadModal} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-400">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>

            <div className="flex divide-x divide-gray-100 max-h-[70vh] overflow-y-auto">
              {/* Left: image upload */}
              <div className="w-2/5 p-5 flex flex-col gap-3">
                <div className="flex items-center gap-2.5 p-3 bg-gradient-to-r from-purple-50 to-pink-50 border border-purple-100 rounded-xl">
                  {selectedAccount.profilePicture ? (
                    <img src={selectedAccount.profilePicture} alt={selectedAccount.username} className="w-9 h-9 rounded-full ring-1 ring-purple-200" />
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-gradient-to-br from-purple-400 to-pink-400 flex items-center justify-center text-white text-sm font-bold">
                      {selectedAccount.username.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <p className="text-sm font-medium text-gray-800">@{selectedAccount.username}</p>
                    <p className="text-xs text-gray-500">Posting to this account</p>
                  </div>
                </div>

                <div className="flex-1">
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">Image *</label>
                  <div className="border-2 border-dashed border-gray-200 rounded-xl overflow-hidden hover:border-purple-300 transition-colors">
                    {imagePreview ? (
                      <div className="relative">
                        <img src={imagePreview} alt="Preview" className="w-full object-cover aspect-square" />
                        <button
                          onClick={() => { setUploadImage(null); setImagePreview(null); }}
                          className="absolute top-2 right-2 w-7 h-7 bg-red-500 text-white rounded-full flex items-center justify-center hover:bg-red-600 shadow"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                      </div>
                    ) : (
                      <label htmlFor="ig-image-upload" className="flex flex-col items-center justify-center gap-2 p-8 cursor-pointer">
                        <div className="w-12 h-12 rounded-xl bg-gray-100 flex items-center justify-center">
                          <svg className="w-6 h-6 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                        </div>
                        <p className="text-xs text-gray-500 text-center">Click to upload<br /><span className="text-gray-400">JPG, PNG, WEBP</span></p>
                        <input type="file" accept="image/*" onChange={handleImageSelect} className="hidden" id="ig-image-upload" />
                      </label>
                    )}
                  </div>
                </div>
              </div>

              {/* Right: form */}
              <div className="flex-1 p-5 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">Property Type</label>
                  <select value={propertyType} onChange={(e) => setPropertyType(e.target.value)} className={inputCls}>
                    <option value="">Select property type</option>
                    {['Residential Plot','Commercial Plot','Apartment','Villa','Independent House','Office Space','Shop','Warehouse','Land','Farm House'].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">Property Link</label>
                  <input
                    type="url"
                    value={propertyLink}
                    onChange={(e) => setPropertyLink(e.target.value)}
                    placeholder="https://your-site.com/property/123"
                    className={inputCls}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1.5">Caption</label>
                  <textarea
                    value={uploadCaption}
                    onChange={(e) => setUploadCaption(e.target.value)}
                    placeholder="Write a caption for your post…"
                    className={`${inputCls} h-32 resize-none`}
                  />
                </div>

                {uploadResult && (
                  <div className={`flex items-start gap-2 rounded-xl px-3 py-2.5 text-sm border ${uploadResult.success ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
                    {uploadResult.success
                      ? <svg className="w-4 h-4 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                      : <svg className="w-4 h-4 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
                    {uploadResult.message}
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-4 border-t border-gray-100 flex justify-end gap-3 bg-gray-50/50">
              <button onClick={closeUploadModal} className="px-4 py-2 text-sm font-medium border border-gray-200 rounded-xl hover:bg-gray-50 text-gray-700">
                Cancel
              </button>
              <button
                onClick={handleUpload}
                disabled={!uploadImage || isUploading}
                className="px-5 py-2 text-sm font-medium bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-xl hover:from-purple-600 hover:to-pink-600 disabled:opacity-50 shadow-sm flex items-center gap-2"
              >
                {isUploading ? (
                  <>
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg>
                    Uploading…
                  </>
                ) : (
                  <>
                    <IgIcon className="w-4 h-4" />
                    Post to Instagram
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
