import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest } from '../utils/api';
import {
  CATEGORIES,
  ITEM_CONDITIONS,
  WARRANTY_STATUSES,
  conditionBadgeClass,
  formatDDMMYYYY,
  formatINR,
  warrantyBadgeClass,
} from '../utils/format';
import { QrLabel, downloadQrPng } from '../components/QrLabel';

const EMPTY_FORM = {
  brand_name: '',
  model_name: '',
  category: 'Laptop',
  condition: 'New',
  model_number: '',
  serial_number: '',
  warranty_status: 'Active',
  purchase_price: '',
  purchase_date: '',
  delivery_date: '',
  warranty_start_date: '',
  warranty_end_date: '',
  delivery_address: '',
};

export default function ItemManagementPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  // Filters
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [conditionFilter, setConditionFilter] = useState('');
  const [warrantyFilter, setWarrantyFilter] = useState('');

  // Modals
  const [qrModalItem, setQrModalItem] = useState(null);
  const [viewItem, setViewItem] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [regenerating, setRegenerating] = useState(false);

  const loadItems = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (categoryFilter) qs.set('category', categoryFilter);
      if (conditionFilter) qs.set('condition', conditionFilter);
      if (warrantyFilter) qs.set('warranty_status', warrantyFilter);
      const res = await apiRequest(`/api/items?${qs.toString()}`);
      setItems(res.items);
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, conditionFilter, warrantyFilter]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const setField = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
  };

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    if (!form.brand_name.trim() || !form.model_name.trim() || !form.category) {
      setMessage({ type: 'error', text: 'Brand Name, Model Name, and Category are required.' });
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        const res = await apiRequest(`/api/items/${editingId}`, {
          method: 'PUT',
          body: form,
        });
        setMessage({ type: 'success', text: `Updated ${res.item.asset_id} successfully.` });
        resetForm();
      } else {
        const res = await apiRequest('/api/items', {
          method: 'POST',
          body: form,
        });
        setMessage({
          type: 'success',
          text: `Saved ${res.item.asset_id} and generated unique QR code.`,
        });
        setQrModalItem(res.item);
        resetForm();
      }
      loadItems();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  }

  function startEdit(item) {
    setEditingId(item.id);
    setForm({
      brand_name: item.brand_name || '',
      model_name: item.model_name || '',
      category: item.category || 'Laptop',
      condition: item.condition || 'New',
      model_number: item.model_number || '',
      serial_number: item.serial_number || '',
      warranty_status: item.warranty_status || 'Unknown',
      purchase_price: item.purchase_price ?? '',
      purchase_date: item.purchase_date || '',
      delivery_date: item.delivery_date || '',
      warranty_start_date: item.warranty_start_date || '',
      warranty_end_date: item.warranty_end_date || '',
      delivery_address: item.delivery_address || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    try {
      await apiRequest(`/api/items/${deleteTarget.id}`, { method: 'DELETE' });
      setMessage({
        type: 'success',
        text: `${deleteTarget.asset_id} deleted and its QR code has been revoked.`,
      });
      if (viewItem?.id === deleteTarget.id) setViewItem(null);
      setDeleteTarget(null);
      loadItems();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    }
  }

  async function handleRegenerateQr(item) {
    if (
      !window.confirm(
        `Regenerate QR for ${item.asset_id}? The previous QR sticker will stop working immediately.`
      )
    ) {
      return;
    }
    setRegenerating(true);
    try {
      const res = await apiRequest(`/api/items/${item.id}/regenerate-qr`, { method: 'POST' });
      setViewItem(res.item);
      setQrModalItem(res.item);
      setMessage({ type: 'success', text: res.message });
      loadItems();
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setRegenerating(false);
    }
  }

  const clearFilters = () => {
    setSearch('');
    setCategoryFilter('');
    setConditionFilter('');
    setWarrantyFilter('');
  };

  return (
    <div className="space-y-6">
      <div className="no-print space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Item Management</h1>
            <p className="text-sm text-slate-500">
              Add, edit, search, and manage physical devices with unique Asset IDs and QR codes.
            </p>
          </div>
          <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {items.length} item(s)
          </span>
        </div>

        {message.text && (
          <div
            className={`flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
              message.type === 'error'
                ? 'border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300'
                : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300'
            }`}
          >
            <span>{message.text}</span>
            <button onClick={() => setMessage({ type: '', text: '' })}>
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* A. Add / Edit New Item Form */}
        <form onSubmit={handleSubmit} className="sst-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              {editingId ? 'Edit Item' : 'Add New Item'}
            </h2>
            {editingId && (
              <button type="button" onClick={resetForm} className="sst-btn-secondary !py-1 text-xs">
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="sst-label">Brand Name *</label>
              <input
                required
                className="sst-input"
                placeholder="e.g. ASUS"
                value={form.brand_name}
                onChange={(e) => setField('brand_name', e.target.value)}
              />
            </div>

            <div>
              <label className="sst-label">Model Name *</label>
              <input
                required
                className="sst-input"
                placeholder="e.g. VivoBook 15"
                value={form.model_name}
                onChange={(e) => setField('model_name', e.target.value)}
              />
            </div>

            <div>
              <label className="sst-label">Category *</label>
              <select
                required
                className="sst-input"
                value={form.category}
                onChange={(e) => setField('category', e.target.value)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="sst-label">Condition *</label>
              <select
                required
                className="sst-input"
                value={form.condition}
                onChange={(e) => setField('condition', e.target.value)}
              >
                {ITEM_CONDITIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="sst-label">Model Number</label>
              <input
                className="sst-input"
                placeholder="e.g. X1504VA"
                value={form.model_number}
                onChange={(e) => setField('model_number', e.target.value)}
              />
            </div>

            <div>
              <label className="sst-label">Serial Number</label>
              <input
                className="sst-input font-mono"
                placeholder="e.g. SN123456"
                value={form.serial_number}
                onChange={(e) => setField('serial_number', e.target.value)}
              />
            </div>

            <div>
              <label className="sst-label">Warranty Status</label>
              <select
                className="sst-input"
                value={form.warranty_status}
                onChange={(e) => setField('warranty_status', e.target.value)}
              >
                {WARRANTY_STATUSES.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="sst-label">Purchase Price (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="sst-input"
                placeholder="0.00"
                value={form.purchase_price}
                onChange={(e) => setField('purchase_price', e.target.value)}
              />
            </div>

            <div>
              <label className="sst-label">Purchase Date (optional)</label>
              <input
                type="date"
                className="sst-input"
                value={form.purchase_date}
                onChange={(e) => setField('purchase_date', e.target.value)}
              />
            </div>

            <div>
              <label className="sst-label">Delivery Date (optional)</label>
              <input
                type="date"
                className="sst-input"
                value={form.delivery_date}
                onChange={(e) => setField('delivery_date', e.target.value)}
              />
            </div>

            <div>
              <label className="sst-label">Warranty Start Date (optional)</label>
              <input
                type="date"
                className="sst-input"
                value={form.warranty_start_date}
                onChange={(e) => setField('warranty_start_date', e.target.value)}
              />
            </div>

            <div>
              <label className="sst-label">Warranty End Date (optional)</label>
              <input
                type="date"
                className="sst-input"
                value={form.warranty_end_date}
                onChange={(e) => setField('warranty_end_date', e.target.value)}
              />
            </div>

            <div>
              <label className="sst-label">Delivery Address (optional)</label>
              <input
                className="sst-input"
                placeholder="Address, city, pincode"
                value={form.delivery_address}
                onChange={(e) => setField('delivery_address', e.target.value)}
              />
            </div>
          </div>

          <div className="mt-5 flex justify-end gap-2">
            <button type="button" onClick={resetForm} className="sst-btn-secondary">
              Clear
            </button>
            <button type="submit" disabled={saving} className="sst-btn-primary">
              <Plus className="h-4 w-4" />
              <span>
                {saving
                  ? 'Saving...'
                  : editingId
                  ? 'Update Item'
                  : 'Save Item & Generate QR'}
              </span>
            </button>
          </div>
        </form>

        {/* Search & Filter */}
        <div className="sst-card flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              className="sst-input pl-9"
              placeholder="Search Brand, Model, Model No, Serial No, or Asset ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="sst-input w-40"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            className="sst-input w-40"
            value={conditionFilter}
            onChange={(e) => setConditionFilter(e.target.value)}
          >
            <option value="">All Conditions</option>
            {ITEM_CONDITIONS.map((cond) => (
              <option key={cond} value={cond}>
                {cond}
              </option>
            ))}
          </select>
          <select
            className="sst-input w-44"
            value={warrantyFilter}
            onChange={(e) => setWarrantyFilter(e.target.value)}
          >
            <option value="">All Warranties</option>
            {WARRANTY_STATUSES.map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
          <button type="button" onClick={clearFilters} className="sst-btn-secondary text-xs">
            Clear Filters
          </button>
        </div>

        {/* Items Table */}
        <div className="sst-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 uppercase dark:border-slate-800 dark:bg-slate-900">
                <tr>
                  <th className="px-4 py-3">Asset ID</th>
                  <th className="px-3 py-3">Brand Name</th>
                  <th className="px-3 py-3">Model Name</th>
                  <th className="px-3 py-3">Category</th>
                  <th className="px-3 py-3">Condition</th>
                  <th className="px-3 py-3">Model Number</th>
                  <th className="px-3 py-3">Serial Number</th>
                  <th className="px-3 py-3">Warranty Status</th>
                  <th className="px-3 py-3 text-right">Price</th>
                  <th className="px-3 py-3">QR Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {loading ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-10 text-center text-slate-500">
                      Loading items...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-10 text-center text-slate-500">
                      No items found. Add your first device above.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr
                      key={item.id}
                      className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3 font-mono font-semibold whitespace-nowrap">
                        {item.asset_id}
                      </td>
                      <td className="px-3 py-3 font-medium whitespace-nowrap">
                        {item.brand_name}
                      </td>
                      <td className="px-3 py-3">{item.model_name}</td>
                      <td className="px-3 py-3 whitespace-nowrap">{item.category}</td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${conditionBadgeClass(
                            item.condition
                          )}`}
                        >
                          {item.condition || 'New'}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap text-slate-500">
                        {item.model_number || '—'}
                      </td>
                      <td className="px-3 py-3 font-mono whitespace-nowrap text-slate-500">
                        {item.serial_number || '—'}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${warrantyBadgeClass(
                            item.warranty_status
                          )}`}
                        >
                          {item.warranty_status}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap font-medium">
                        {formatINR(item.purchase_price)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                          {item.qr_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => setViewItem(item)}
                            title="View"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => startEdit(item)}
                            title="Edit"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(item)}
                            title="Delete"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Generated QR Modal (also printable directly) */}
      {qrModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="print-area w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#131720]">
            <div className="no-print mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
                <span>QR Code Ready</span>
              </div>
              <button onClick={() => setQrModalItem(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>
            <QrLabel item={qrModalItem} />
            <div className="no-print mt-4 flex justify-center gap-2">
              <button
                onClick={() => downloadQrPng(qrModalItem.scan_url, qrModalItem.asset_id)}
                className="sst-btn-secondary text-xs"
              >
                <Download className="h-3.5 w-3.5" /> Download QR
              </button>
              <button onClick={() => window.print()} className="sst-btn-primary text-xs">
                <Printer className="h-3.5 w-3.5" /> Print QR
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Item Details Modal (with Regenerate QR) */}
      {viewItem && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#131720]">
            <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold">{viewItem.asset_id}</h3>
                <p className="text-xs text-slate-500">
                  {viewItem.brand_name} {viewItem.model_name}
                </p>
              </div>
              <button onClick={() => setViewItem(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2 text-xs">
                <div><span className="text-slate-500">Category:</span> <strong>{viewItem.category}</strong></div>
                <div><span className="text-slate-500">Condition:</span> <strong>{viewItem.condition || 'New'}</strong></div>
                <div><span className="text-slate-500">Model No:</span> <strong>{viewItem.model_number || '—'}</strong></div>
                <div><span className="text-slate-500">Serial No:</span> <strong className="font-mono">{viewItem.serial_number || '—'}</strong></div>
                <div><span className="text-slate-500">Warranty Status:</span> <strong>{viewItem.warranty_status}</strong></div>
                <div><span className="text-slate-500">Price:</span> <strong>{formatINR(viewItem.purchase_price)}</strong></div>
                <div><span className="text-slate-500">Purchase Date:</span> <strong>{formatDDMMYYYY(viewItem.purchase_date)}</strong></div>
                <div><span className="text-slate-500">Delivery Date:</span> <strong>{formatDDMMYYYY(viewItem.delivery_date)}</strong></div>
                <div><span className="text-slate-500">Warranty Start:</span> <strong>{formatDDMMYYYY(viewItem.warranty_start_date)}</strong></div>
                <div><span className="text-slate-500">Warranty End:</span> <strong>{formatDDMMYYYY(viewItem.warranty_end_date)}</strong></div>
                <div><span className="text-slate-500">Delivery Address:</span> <strong>{viewItem.delivery_address || '—'}</strong></div>
                <div><span className="text-slate-500">QR Ref:</span> <strong className="font-mono">{viewItem.qr_token_ref}</strong></div>
              </div>
              <div className="space-y-3">
                <QrLabel item={viewItem} size="sm" />
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => downloadQrPng(viewItem.scan_url, viewItem.asset_id)}
                    className="sst-btn-secondary !px-2.5 !py-1.5 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" /> PNG
                  </button>
                  <button
                    onClick={() => {
                      setViewItem(null);
                      setQrModalItem(viewItem);
                    }}
                    className="sst-btn-secondary !px-2.5 !py-1.5 text-xs"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print
                  </button>
                </div>
                <button
                  disabled={regenerating}
                  onClick={() => handleRegenerateQr(viewItem)}
                  className="sst-btn-danger w-full !py-1.5 text-xs"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>{regenerating ? 'Regenerating...' : 'Regenerate QR'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-[#131720]">
            <h3 className="text-base font-semibold">Delete Item?</h3>
            <p className="mt-2 text-xs text-slate-500">
              Are you sure you want to delete <strong>{deleteTarget.asset_id}</strong> (
              {deleteTarget.brand_name} {deleteTarget.model_name})? Its QR code will be revoked
              immediately.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setDeleteTarget(null)} className="sst-btn-secondary text-xs">
                Cancel
              </button>
              <button onClick={confirmDelete} className="sst-btn-danger text-xs">
                Delete Item
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

