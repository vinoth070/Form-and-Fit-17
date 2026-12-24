import { Lock, ShieldCheck, Upload, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../../context/StoreContext';
import { getPublicAppConfig } from '../../lib/envConfig';
import {
  fetchAllCustomRunwaysAdmin,
  fetchAuditLogsAdmin,
  fetchInvitationsAdmin,
  fetchStaffRolesAdmin,
  fetchSupabaseStorageUsage,
  inviteStaffMember,
  revokeInvitation,
  saveStoreSettings,
  setStaffActive,
  uploadPublicImage,
} from '../../lib/firestoreService';
import { formatDateTime } from '../../lib/format';
import { MAX_APP_STORAGE_BYTES } from '../../lib/storageLimits';
import type {
  AdminInvitationRecord,
  AuditLogRecord,
  CustomRunwayConfig,
  StaffRoleRecord,
  StaffRoleType,
} from '../../types/commerce';

export function AdminTeamPage() {
  const { isOwner } = useStore();
  const [staff, setStaff] = useState<StaffRoleRecord[]>([]);
  const [invites, setInvites] = useState<AdminInvitationRecord[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Exclude<StaffRoleType, 'owner'>>('catalogue_manager');
  const [msg, setMsg] = useState<string | null>(null);

  const load = async () => {
    const [s, i] = await Promise.all([fetchStaffRolesAdmin(), fetchInvitationsAdmin()]);
    setStaff(s);
    setInvites(i);
  };

  useEffect(() => {
    if (isOwner) load().catch(() => {});
  }, [isOwner]);

  if (!isOwner) {
    return <p className="text-[14px] text-rose-200">Only the verified store owner can invite or revoke admin team members.</p>;
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-[rgba(243,237,226,0.12)] pb-5">
        <p className="m-0 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">Access Control</p>
        <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">Team &amp; Role Invitations</h1>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await inviteStaffMember(email, role);
          setEmail('');
          setMsg('Invitation created. Ask them to sign in with that verified email to accept automatically.');
          await load();
        }}
        className="flex flex-wrap items-end gap-3 border border-[rgba(216,195,154,0.28)] bg-[#0f0f11] p-6"
      >
        <div className="flex-1 min-w-[240px]">
          <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Staff Email</label>
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
          />
        </div>
        <div>
          <label className="text-[11px] uppercase tracking-[0.14em] text-[#a69e90]">Assigned Role</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as Exclude<StaffRoleType, 'owner'>)}
            className="mt-1 h-10 border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
          >
            <option value="catalogue_manager">Catalogue Manager</option>
            <option value="order_manager">Order Manager</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <button type="submit" className="btn-champagne inline-flex h-10 cursor-pointer items-center gap-2 px-5 text-[11px] font-semibold uppercase tracking-[0.12em]">
          <UserPlus size={14} />
          <span>Invite Staff</span>
        </button>
      </form>

      {msg && <p className="m-0 text-[13px] text-emerald-300">{msg}</p>}

      <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5">
        <h2 className="m-0 font-display text-[22px] text-[#f3ede2]">Pending / Past Invitations</h2>
        <div className="mt-3 space-y-2">
          {invites.length === 0 ? (
            <p className="text-[13px] text-[#a69e90]">No invitations issued yet.</p>
          ) : (
            invites.map((inv) => (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(243,237,226,0.08)] pb-2 text-[13px]">
                <span>
                  {inv.email} — <strong className="text-[#d8c39a]">{inv.role}</strong> ({inv.status})
                </span>
                {inv.status === 'pending' && (
                  <button
                    type="button"
                    onClick={async () => {
                      await revokeInvitation(inv.email);
                      await load();
                    }}
                    className="cursor-pointer border border-rose-500/40 bg-transparent px-3 py-1 text-[11px] text-rose-300"
                  >
                    Revoke
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <div className="border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-5">
        <h2 className="m-0 font-display text-[22px] text-[#f3ede2]">Active Staff Accounts</h2>
        <div className="mt-3 space-y-2">
          {staff.map((st) => (
            <div key={st.uid} className="flex flex-wrap items-center justify-between gap-2 border-b border-[rgba(243,237,226,0.08)] pb-2 text-[13px]">
              <span>
                {st.email} — <strong className="text-[#d8c39a]">{st.role}</strong> ({st.isActive ? 'Active' : 'Disabled'})
              </span>
              {st.role !== 'owner' && (
                <button
                  type="button"
                  onClick={async () => {
                    await setStaffActive(st.uid, st.email, st.role, !st.isActive);
                    await load();
                  }}
                  className="cursor-pointer border border-[rgba(243,237,226,0.2)] bg-transparent px-3 py-1 text-[11px] text-[#f3ede2]"
                >
                  {st.isActive ? 'Disable' : 'Enable'}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function AdminSettingsPage() {
  const { settings, isAdminOrOwner, refreshSettings } = useStore();
  const [form, setForm] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [qrUploadPct, setQrUploadPct] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [customRunways, setCustomRunways] = useState<CustomRunwayConfig[]>([]);
  const envConfig = useMemo(() => getPublicAppConfig(), []);

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  useEffect(() => {
    if (!isAdminOrOwner) return;
    fetchAllCustomRunwaysAdmin()
      .then((list) => setCustomRunways(list.filter((r) => r.status === 'published' && (r.models || []).length > 0)))
      .catch(() => {});
  }, [isAdminOrOwner]);

  if (!isAdminOrOwner) {
    return <p className="text-[14px] text-rose-200">Only owner/admin accounts can modify store settings.</p>;
  }

  const qrIsUnsaved = (form.qrImageUrl || '').trim() !== (settings.qrImageUrl || '').trim();

  const handleQrUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(null);
    setMsg(null);
    setUploadingQr(true);
    setQrUploadPct(0);
    try {
      let usedBytes = 0;
      let effectiveQuota = MAX_APP_STORAGE_BYTES;
      try {
        const usage = await fetchSupabaseStorageUsage();
        usedBytes = usage.combinedUsedBytes ?? usage.usedBytes ?? 0;
        effectiveQuota = Math.min(
          MAX_APP_STORAGE_BYTES,
          usage.configuredQuotaBytes && usage.configuredQuotaBytes > 0
            ? usage.configuredQuotaBytes
            : MAX_APP_STORAGE_BYTES
        );
      } catch {
        // Server upload route still enforces atomic 700 MiB cap
        effectiveQuota =
          form.storageQuotaBytes > 0
            ? Math.min(MAX_APP_STORAGE_BYTES, form.storageQuotaBytes)
            : MAX_APP_STORAGE_BYTES;
      }
      const uploaded = await uploadPublicImage({
        file,
        folder: 'payment-qr',
        ownerId: 'upi-qr',
        onProgress: setQrUploadPct,
        quotaBytes: effectiveQuota,
        usedBytes,
        visibility: 'published',
      });
      setForm((prev) => ({
        ...prev,
        qrImageUrl: uploaded.url,
        qrStoragePath: uploaded.storagePath,
      }));
      setMsg('QR image uploaded to form-fit-media/payment-qr. Click "Save Settings" below to publish it live across all customers and devices.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'QR upload failed. You may also paste a public HTTPS image URL.');
    } finally {
      setUploadingQr(false);
      setQrUploadPct(null);
      e.target.value = '';
    }
  };

  const inputCls =
    'mt-1 h-10 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2] outline-none focus:border-[#d8c39a]';

  return (
    <div className="space-y-6">
      <div className="border-b border-[rgba(243,237,226,0.12)] pb-5">
        <p className="m-0 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">Configuration</p>
        <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">Store &amp; Payment Settings</h1>
      </div>

      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          setMsg(null);
          setErr(null);
          try {
            await saveStoreSettings(form);
            await refreshSettings();
            setMsg('Store settings saved.');
          } catch (error) {
            setErr(error instanceof Error ? error.message : 'Failed to save settings.');
          } finally {
            setSaving(false);
          }
        }}
        className="space-y-6"
      >
        {/* Payment QR Settings */}
        <div className="grid grid-cols-1 gap-4 border border-[rgba(216,195,154,0.3)] bg-[#0f0f11] p-6 sm:grid-cols-2">
          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 font-display text-[22px] text-[#f3ede2]">Official UPI QR Payment</h2>
            <span
              className={`border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                qrIsUnsaved
                  ? 'border-amber-400/45 bg-amber-400/12 text-amber-200'
                  : form.qrImageUrl
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                  : 'border-[rgba(243,237,226,0.2)] text-[#a69e90]'
              }`}
            >
              {qrIsUnsaved ? 'Unsaved Changes — Click Save Settings' : form.qrImageUrl ? 'Live Across All Devices' : 'No QR Set'}
            </span>
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">UPI ID / VPA</label>
            <input value={form.upiId || ''} onChange={(e) => setForm({ ...form, upiId: e.target.value })} placeholder="yourstore@upi" className={inputCls} />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Payee Name</label>
            <input value={form.payeeName || ''} onChange={(e) => setForm({ ...form, payeeName: e.target.value })} className={inputCls} />
          </div>
          <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
            <label className={`btn-outline-luxury inline-flex h-10 items-center gap-2 px-4 text-[11px] uppercase tracking-[0.12em] ${uploadingQr ? 'opacity-50 pointer-events-none' : 'cursor-pointer'}`}>
              <Upload size={14} />
              <span>{uploadingQr ? `Uploading QR${qrUploadPct !== null ? ` · ${qrUploadPct}%` : '...'}` : 'Upload QR Image'}</span>
              <input type="file" disabled={uploadingQr} accept="image/jpeg,image/png,image/webp,image/avif" onChange={handleQrUpload} className="sr-only" />
            </label>
            <input
              placeholder="Or paste public https:// QR image URL"
              value={form.qrImageUrl || ''}
              onChange={(e) => {
                const nextUrl = e.target.value;
                setForm((prev) => ({
                  ...prev,
                  qrImageUrl: nextUrl,
                  qrStoragePath: nextUrl === settings.qrImageUrl ? prev.qrStoragePath : '',
                }));
              }}
              className="h-10 flex-1 min-w-[240px] border border-[rgba(243,237,226,0.2)] bg-[#141418] px-3 text-[13px] text-[#f3ede2]"
            />
            {form.qrImageUrl && (
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, qrImageUrl: '', qrStoragePath: '' }))}
                className="cursor-pointer border border-rose-500/40 bg-transparent px-3 h-10 text-[11px] uppercase tracking-[0.1em] text-rose-200 hover:bg-rose-500/10"
              >
                Clear QR
              </button>
            )}
          </div>
          {form.qrImageUrl && (
            <div className="sm:col-span-2 max-w-[160px] bg-white p-2">
              <img src={form.qrImageUrl} alt="Store QR Preview" referrerPolicy="no-referrer" className="h-auto w-full object-contain" />
            </div>
          )}
          <div className="sm:col-span-2">
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">UPI Payment Instructions</label>
            <textarea rows={2} value={form.upiInstructions || ''} onChange={(e) => setForm({ ...form, upiInstructions: e.target.value })} className="mt-1 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] p-3 text-[13px] text-[#f3ede2]" />
          </div>
        </div>

        {/* Storefront & Policies */}
        <div className="grid grid-cols-1 gap-4 border border-[rgba(243,237,226,0.12)] bg-[#0f0f11] p-6 sm:grid-cols-2">
          <h2 className="m-0 font-display text-[22px] text-[#f3ede2] sm:col-span-2">Storefront, Shipping &amp; WhatsApp</h2>
          <div>
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">WhatsApp Number (digits w/ country code)</label>
            <input value={form.whatsappNumber || ''} onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value.replace(/\D/g, '') })} className={inputCls} />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Shipping Fee (INR)</label>
            <input type="number" min={0} value={form.shippingFeeInr} onChange={(e) => setForm({ ...form, shippingFeeInr: Number(e.target.value) || 0 })} className={inputCls} />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Free Shipping Above (INR, 0 = disabled)</label>
            <input type="number" min={0} value={form.freeShippingAboveInr || 0} onChange={(e) => setForm({ ...form, freeShippingAboveInr: Number(e.target.value) || 0 })} className={inputCls} />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Opening Hours</label>
            <input value={form.hoursLabel || ''} onChange={(e) => setForm({ ...form, hoursLabel: e.target.value })} className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Store Announcement Banner (optional)</label>
            <input value={form.announcement || ''} onChange={(e) => setForm({ ...form, announcement: e.target.value })} className={inputCls} />
          </div>
          <div className="sm:col-span-2">
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Delivery Policy</label>
            <textarea rows={2} value={form.deliveryPolicy || ''} onChange={(e) => setForm({ ...form, deliveryPolicy: e.target.value })} className="mt-1 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] p-3 text-[13px] text-[#f3ede2]" />
          </div>
          <div className="sm:col-span-2">
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Return / Exchange Policy</label>
            <textarea rows={2} value={form.returnPolicy || ''} onChange={(e) => setForm({ ...form, returnPolicy: e.target.value })} className="mt-1 w-full border border-[rgba(243,237,226,0.2)] bg-[#141418] p-3 text-[13px] text-[#f3ede2]" />
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">
              Manually Configured Store Quota (MB, 0 = unset)
            </label>
            <input
              type="number"
              min={0}
              step={1}
              placeholder="Optional manual safety cap (not Supabase plan)"
              value={form.storageQuotaBytes > 0 ? Math.round(form.storageQuotaBytes / (1024 * 1024)) : 0}
              onChange={(e) => {
                const mb = Math.max(0, Number(e.target.value) || 0);
                setForm({ ...form, storageQuotaBytes: Math.round(mb * 1024 * 1024) });
              }}
              className={inputCls}
            />
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-[#f3ede2]">
            <input type="checkbox" checked={form.maintenanceMode} onChange={(e) => setForm({ ...form, maintenanceMode: e.target.checked })} className="accent-[#d8c39a]" />
            <span>Maintenance Mode Notice</span>
          </label>
        </div>

        {/* Website Sections — Global Runway Control */}
        <div className="grid grid-cols-1 gap-4 border border-[rgba(216,195,154,0.3)] bg-[#0f0f11] p-6 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <h2 className="m-0 font-display text-[22px] text-[#f3ede2]">Website Sections — Runway Control</h2>
            <p className="m-0 mt-1 text-[12.5px] text-[#a69e90]">
              Turn the entire Runway section ON or OFF globally without deleting any runway models, pins, or CMS data.
            </p>
          </div>
          <div className="flex items-center justify-between gap-3 border border-[rgba(243,237,226,0.12)] bg-[#141418] px-4 py-3">
            <div>
              <p className="m-0 text-[13px] font-medium text-[#f3ede2]">Runway Section Enabled</p>
              <p className="m-0 mt-0.5 text-[11px] text-[#a69e90]">
                {form.runwayEnabled === false ? 'Hidden from navigation and homepage.' : 'Visible on the live storefront.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.runwayEnabled !== false}
              onClick={() => setForm({ ...form, runwayEnabled: form.runwayEnabled === false })}
              className={`h-8 min-w-[68px] cursor-pointer border px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] ${
                form.runwayEnabled !== false
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-[rgba(243,237,226,0.22)] bg-[#0b0b0d] text-[#a69e90]'
              }`}
            >
              {form.runwayEnabled !== false ? 'ON' : 'OFF'}
            </button>
          </div>
          <div>
            <label className="text-[11px] uppercase tracking-[0.12em] text-[#a69e90]">Active Runway Source</label>
            <select
              value={
                form.activeRunwayMode === 'custom' && form.activeRunwayId
                  ? `custom:${form.activeRunwayId}`
                  : 'default'
              }
              onChange={(e) => {
                const val = e.target.value;
                if (val.startsWith('custom:')) {
                  setForm({ ...form, activeRunwayMode: 'custom', activeRunwayId: val.slice(7) });
                } else {
                  setForm({ ...form, activeRunwayMode: 'default', activeRunwayId: '' });
                }
              }}
              className={inputCls}
            >
              <option value="default">Default Runway (Original 6-Model Ring)</option>
              {customRunways.map((rwy) => (
                <option key={rwy.id} value={`custom:${rwy.id}`}>
                  Custom: {rwy.name} ({rwy.models.length} models)
                </option>
              ))}
            </select>
          </div>
        </div>

        {err && <p className="m-0 border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-[13px] text-rose-200">{err}</p>}
        {msg && <p className="m-0 border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-[13px] text-emerald-200">{msg}</p>}

        <button type="submit" disabled={saving} className="btn-champagne inline-flex h-12 cursor-pointer items-center px-8 text-[12px] font-semibold uppercase tracking-[0.14em]">
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>

      {/* Read-Only Canonical Environment Variable Readiness (No secrets displayed or stored) */}
      <div className="border border-[rgba(243,237,226,0.14)] bg-[#0f0f11] p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="m-0 flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-[#d8c39a]">
              <ShieldCheck size={14} />
              <span>Environment &amp; Key Compatibility (Read-Only)</span>
            </p>
            <h2 className="m-0 mt-1 font-display text-[22px] text-[#f3ede2]">
              Deployment Variables &amp; Security Boundary
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 border border-[rgba(216,195,154,0.3)] px-3 py-1 text-[10px] uppercase tracking-[0.14em] text-[#d8c39a]">
            <Lock size={11} />
            <span>Secrets Masked &amp; Server-Only</span>
          </span>
        </div>

        <p className="m-0 mt-3 text-[12.5px] leading-relaxed text-[#a69e90]">
          Privileged credentials are never accepted, displayed, or saved in this browser interface, localStorage, or sessionStorage. Configure them only in your trusted server deployment environment. Legacy aliases (<code className="text-[#f3ede2]">SUPABASE_ANON_KEY</code> &rarr; <code className="text-[#d8c39a]">SUPABASE_PUBLISHABLE_KEY</code>, <code className="text-[#f3ede2]">SUPABASE_SERVICE_ROLE_KEY</code> &rarr; <code className="text-[#d8c39a]">SUPABASE_SECRET_KEY</code>) are mapped internally during transition.
        </p>

        {envConfig.validationErrors.length > 0 && (
          <div className="mt-4 border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-[12.5px] text-amber-200">
            {envConfig.validationErrors.map((item) => (
              <p key={item} className="m-0">{item}</p>
            ))}
          </div>
        )}

        <div className="mt-4 overflow-x-auto border border-[rgba(243,237,226,0.1)]">
          <table className="w-full min-w-[640px] border-collapse text-left text-[12.5px]">
            <thead className="bg-[#141418] text-[10px] font-semibold uppercase tracking-[0.15em] text-[#d8c39a]">
              <tr>
                <th className="px-4 py-2.5">Variable Name</th>
                <th className="px-4 py-2.5">Scope</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(243,237,226,0.08)]">
              {envConfig.checklist.map((row) => (
                <tr key={row.canonicalName} className="bg-[#0f0f11]">
                  <td className="px-4 py-2.5 font-mono text-[12px] text-[#f3ede2]">{row.canonicalName}</td>
                  <td className="px-4 py-2.5 text-[11px] uppercase tracking-[0.08em] text-[#a69e90]">
                    {row.scope === 'server_only' ? 'Server Secret' : row.scope === 'firebase_public' ? 'Firebase Public' : 'Public'}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${
                        row.status === 'configured'
                          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
                          : row.status === 'server_managed'
                          ? 'border-[#d8c39a]/40 bg-[#d8c39a]/10 text-[#d8c39a]'
                          : row.status === 'legacy_alias'
                          ? 'border-amber-400/40 bg-amber-400/12 text-amber-200'
                          : row.status === 'invalid'
                          ? 'border-rose-500/40 bg-rose-500/12 text-rose-200'
                          : 'border-[rgba(243,237,226,0.2)] text-[#a69e90]'
                      }`}
                    >
                      {row.status.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-[#c7c0b3]">{row.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminAuditLogsPage() {
  const { isAdminOrOwner } = useStore();
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAdminOrOwner) {
      setLoading(false);
      return;
    }
    fetchAuditLogsAdmin()
      .then(setLogs)
      .finally(() => setLoading(false));
  }, [isAdminOrOwner]);

  if (!isAdminOrOwner) {
    return <p className="text-[14px] text-rose-200">Admin/Owner role required to view audit logs.</p>;
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-[rgba(243,237,226,0.12)] pb-5">
        <p className="m-0 text-[11px] uppercase tracking-[0.2em] text-[#d8c39a]">Compliance &amp; History</p>
        <h1 className="mt-1 font-display text-[34px] font-normal text-[#f3ede2]">Audit Logs</h1>
      </div>

      {loading ? (
        <p className="text-[14px] text-[#a69e90]">Loading logs...</p>
      ) : logs.length === 0 ? (
        <p className="text-[14px] text-[#a69e90]">No admin actions recorded yet.</p>
      ) : (
        <div className="overflow-x-auto border border-[rgba(243,237,226,0.12)]">
          <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
            <thead className="bg-[#141418] text-[10px] font-semibold uppercase tracking-[0.16em] text-[#d8c39a]">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[rgba(243,237,226,0.08)]">
              {logs.map((l) => (
                <tr key={l.id} className="bg-[#0f0f11]">
                  <td className="px-4 py-3 text-[#a69e90]">{formatDateTime(l.createdAt)}</td>
                  <td className="px-4 py-3 text-[#f3ede2]">{l.actorEmail}</td>
                  <td className="px-4 py-3 text-[11px] uppercase text-[#d8c39a]">{l.action}</td>
                  <td className="px-4 py-3 text-[#c7c0b3]">{l.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
