import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Eye,
  Pencil,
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
  WARRANTY_PERIODS,
  WARRANTY_STATUSES,
  calculateWarrantyClient,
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
  serial_number: '',
  purchase_price: '',
  delivery_date: '',
  warranty_period: '',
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

  // Live warranty calculation preview
  const liveWarranty = useMemo(
    () => calculateWarrantyClient(form.delivery_date, form.warranty_period),
    [form.delivery_date, form.warranty_period]
  );

  async function handleSubmit(e) {
    e.preventDefault();
    setMessage({ type: '', text: '' });
    if (!form.brand_name.trim() || !form.model_name.trim() || !form.category || !form.condition) {
      setMessage({
        type: 'error',
        text: 'Brand Name, Model Name, Category, and Condition are required.',
      });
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
      serial_number: item.serial_number || item.model_number || '',
      purchase_price: item.purchase_price ?? '',
      delivery_date: item.delivery_date || '',
      warranty_period: item.warranty_period || '',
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
        text: `${deleteTarget.asset_id} deleted from inventory.`,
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
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">
              Add Item &amp; Stock Management
            </h1>
            <p className="text-sm text-gray-500">
              Register devices, auto-calculate warranty expiry, and generate unique QR codes.
            </p>
          </div>
          <span className="rounded-full border border-pink-200 bg-white/75 px-3.5 py-1.5 text-xs font-semibold text-pink-700 backdrop-blur-md">
            {items.length} item{items.length === 1 ? '' : 's'}
          </span>
        </div>

        {message.text && (
          <div
            className={`flex items-center justify-between rounded-2xl border px-4 py-3 text-xs font-medium backdrop-blur-md ${
              message.type === 'error'
                ? 'border-red-200 bg-red-50/90 text-red-700'
                : 'border-emerald-200 bg-emerald-50/90 text-emerald-700'
            }`}
          >
            <span>{message.text}</span>
            <button onClick={() => setMessage({ type: '', text: '' })} className="ml-2">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Add / Edit Item Form */}
        <form onSubmit={handleSubmit} className="sst-card p-5 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-gray-900">
              {editingId ? 'Edit Inventory Item' : 'Add New Item'}
            </h2>
            {editingId && (
              <button type="button" onClick={resetForm} className="sst-btn-secondary !py-1.5 text-xs">
                Cancel Edit
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {/* Required Fields */}
            <div>
              <label className="sst-label">Brand Name *</label>
              <input
                required
                className="sst-input"
                placeholder="e.g. HP, Dell, Lenovo"
                value={form.brand_name}
                onChange={(e) => setField('brand_name', e.target.value)}
              />
            </div>

            <div>
              <label className="sst-label">Model Name *</label>
              <input
                required
                className="sst-input"
                placeholder="e.g. Latitude 5420"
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

            {/* Optional Fields */}
            <div>
              <label className="sst-label">Model Number / Serial Number</label>
              <input
                className="sst-input font-mono"
                placeholder="e.g. SN-12345678"
                value={form.serial_number}
                onChange={(e) => setField('serial_number', e.target.value)}
              />
            </div>

            <div>
              <label className="sst-label">Price (₹)</label>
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
              <label className="sst-label">Delivery Date</label>
              <input
                type="date"
                className="sst-input"
                value={form.delivery_date}
                onChange={(e) => setField('delivery_date', e.target.value)}
              />
            </div>

            <div>
              <label className="sst-label">Warranty Period</label>
              <select
                className="sst-input"
                value={form.warranty_period}
                onChange={(e) => setField('warranty_period', e.target.value)}
              >
                <option value="">Select Warranty Period</option>
                {WARRANTY_PERIODS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="sst-label">Delivery Address / Company Name</label>
              <input
                className="sst-input"
                placeholder="Company name or address"
                value={form.delivery_address}
                onChange={(e) => setField('delivery_address', e.target.value)}
              />
            </div>
          </div>

          {/* Live Warranty Preview */}
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-pink-100 bg-pink-50/50 px-4 py-3 text-xs">
            <span className="font-semibold text-gray-700">Warranty Calculation:</span>
            <span className="text-gray-600">
              Expiry Date:{' '}
              <strong className="text-gray-900">
                {liveWarranty.expiryDate ? formatDDMMYYYY(liveWarranty.expiryDate) : '—'}
              </strong>
            </span>
            <span
              className={`inline-flex rounded-full border px-2.5 py-0.5 font-semibold ${warrantyBadgeClass(
                liveWarranty.status
              )}`}
            >
              {liveWarranty.status}
            </span>
          </div>

          <div className="mt-5 flex justify-end gap-2.5">
            <button type="button" onClick={resetForm} className="sst-btn-secondary">
              Clear
            </button>
            <button type="submit" disabled={saving} className="sst-btn-primary">
              <Plus className="h-4 w-4" />
              <span>
                {saving ? 'Saving...' : editingId ? 'Update Item' : 'Save Item'}
              </span>
            </button>
          </div>
        </form>

        {/* Search & Filters */}
        <div className="sst-card flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-gray-400" />
            <input
              className="sst-input pl-10"
              placeholder="Search by product name, brand, model, serial number or item ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="sst-input w-full sm:w-40"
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
            className="sst-input w-full sm:w-40"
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
            className="sst-input w-full sm:w-44"
            value={warrantyFilter}
            onChange={(e) => setWarrantyFilter(e.target.value)}
          >
            <option value="">All Warranty Status</option>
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

        {/* Stock List Table */}
        <div className="sst-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-pink-100 bg-pink-50/70 text-[11px] font-semibold tracking-wide text-gray-600 uppercase">
                <tr>
                  <th className="px-4 py-3.5 whitespace-nowrap">Item ID</th>
                  <th className="px-3 py-3.5 whitespace-nowrap">Brand</th>
                  <th className="px-3 py-3.5 whitespace-nowrap">Product Name</th>
                  <th className="px-3 py-3.5 whitespace-nowrap">Model Name</th>
                  <th className="px-3 py-3.5 whitespace-nowrap">Category</th>
                  <th className="px-3 py-3.5 whitespace-nowrap">Condition</th>
                  <th className="px-3 py-3.5 whitespace-nowrap">Serial Number</th>
                  <th className="px-3 py-3.5 text-right whitespace-nowrap">Price</th>
                  <th className="px-3 py-3.5 whitespace-nowrap">Delivery Date</th>
                  <th className="px-3 py-3.5 whitespace-nowrap">Warranty Period</th>
                  <th className="px-3 py-3.5 whitespace-nowrap">Warranty Expiry</th>
                  <th className="px-3 py-3.5 whitespace-nowrap">Warranty Status</th>
                  <th className="px-4 py-3.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-pink-100/70">
                {loading ? (
                  <tr>
                    <td colSpan={13} className="px-4 py-12 text-center text-gray-500">
                      Loading inventory...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={13} className="px-4 py-12 text-center text-gray-500">
                      No inventory items found. Add your first item above.
                    </td>
                  </tr>
                ) : (
                  items.map((item) => (
                    <tr
                      key={item.id}
                      className="transition duration-150 hover:bg-pink-50/50"
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-gray-900 whitespace-nowrap">
                        {item.asset_id}
                      </td>
                      <td className="px-3 py-3 font-medium text-gray-800 whitespace-nowrap">
                        {item.brand_name}
                      </td>
                      <td className="px-3 py-3 font-medium text-gray-900 whitespace-nowrap">
                        {item.product_name || `${item.brand_name} ${item.model_name}`}
                      </td>
                      <td className="px-3 py-3 text-gray-700 whitespace-nowrap">
                        {item.model_name}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className="inline-flex rounded-full bg-pink-100/70 px-2.5 py-0.5 text-[11px] font-medium text-pink-800">
                          {item.category}
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${conditionBadgeClass(
                            item.condition
                          )}`}
                        >
                          {item.condition || 'New'}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono text-gray-600 whitespace-nowrap">
                        {item.serial_number || '—'}
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-gray-900 whitespace-nowrap">
                        {formatINR(item.purchase_price)}
                      </td>
                      <td className="px-3 py-3 text-gray-600 whitespace-nowrap">
                        {formatDDMMYYYY(item.delivery_date)}
                      </td>
                      <td className="px-3 py-3 text-gray-600 whitespace-nowrap">
                        {item.warranty_period || '—'}
                      </td>
                      <td className="px-3 py-3 text-gray-600 whitespace-nowrap">
                        {formatDDMMYYYY(item.warranty_end_date)}
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${warrantyBadgeClass(
                            item.warranty_status
                          )}`}
                        >
                          {item.warranty_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => setViewItem(item)}
                            title="View Item & QR"
                            className="rounded-xl p-1.5 text-gray-500 transition hover:bg-pink-100 hover:text-pink-700"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => startEdit(item)}
                            title="Edit Item"
                            className="rounded-xl p-1.5 text-gray-500 transition hover:bg-pink-100 hover:text-pink-700"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(item)}
                            title="Delete Item"
                            className="rounded-xl p-1.5 text-gray-500 transition hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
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

      {/* Generated QR Modal */}
      {qrModalItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/30 p-4 backdrop-blur-sm">
          <div className="print-area w-full max-w-sm rounded-3xl border border-white/80 bg-white/90 p-6 shadow-2xl backdrop-blur-xl">
            <div className="no-print mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-600">
                <CheckCircle2 className="h-4 w-4" />
                <span>Item Saved &amp; QR Ready</span>
              </div>
              <button
                onClick={() => setQrModalItem(null)}
                className="rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <QrLabel item={qrModalItem} />
            <div className="no-print mt-4 flex justify-center gap-2">
              {qrModalItem.category !== 'RAM' && (
                <button
                  onClick={() => downloadQrPng(qrModalItem.scan_url, qrModalItem.asset_id)}
                  className="sst-btn-secondary text-xs"
                >
                  <Download className="h-3.5 w-3.5" /> Download PNG
                </button>
              )}
              <button onClick={() => window.print()} className="sst-btn-primary text-xs">
                <Printer className="h-3.5 w-3.5" /> Print Label
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View Item Details Modal */}
      {viewItem && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-gray-900/30 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-white/80 bg-white/90 p-6 shadow-2xl backdrop-blur-xl">
            <div className="mb-4 flex items-center justify-between border-b border-pink-100 pb-3">
              <div>
                <h3 className="font-mono text-base font-bold text-gray-900">{viewItem.asset_id}</h3>
                <p className="text-xs text-gray-500">
                  {viewItem.product_name || `${viewItem.brand_name} ${viewItem.model_name}`}
                </p>
              </div>
              <button
                onClick={() => setViewItem(null)}
                className="rounded-full p-1 text-gray-400 hover:bg-pink-50 hover:text-gray-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between gap-2 border-b border-pink-50 pb-1.5">
                  <span className="text-gray-500">Brand</span>
                  <strong className="text-gray-900">{viewItem.brand_name}</strong>
                </div>
                <div className="flex justify-between gap-2 border-b border-pink-50 pb-1.5">
                  <span className="text-gray-500">Model</span>
                  <strong className="text-gray-900">{viewItem.model_name}</strong>
                </div>
                <div className="flex justify-between gap-2 border-b border-pink-50 pb-1.5">
                  <span className="text-gray-500">Category</span>
                  <strong className="text-gray-900">{viewItem.category}</strong>
                </div>
                <div className="flex justify-between gap-2 border-b border-pink-50 pb-1.5">
                  <span className="text-gray-500">Condition</span>
                  <strong className="text-gray-900">{viewItem.condition}</strong>
                </div>
                <div className="flex justify-between gap-2 border-b border-pink-50 pb-1.5">
                  <span className="text-gray-500">Model / Serial No</span>
                  <strong className="font-mono text-gray-900">{viewItem.serial_number || '—'}</strong>
                </div>
                <div className="flex justify-between gap-2 border-b border-pink-50 pb-1.5">
                  <span className="text-gray-500">Price</span>
                  <strong className="text-gray-900">{formatINR(viewItem.purchase_price)}</strong>
                </div>
                <div className="flex justify-between gap-2 border-b border-pink-50 pb-1.5">
                  <span className="text-gray-500">Delivery Date</span>
                  <strong className="text-gray-900">{formatDDMMYYYY(viewItem.delivery_date)}</strong>
                </div>
                <div className="flex justify-between gap-2 border-b border-pink-50 pb-1.5">
                  <span className="text-gray-500">Warranty Period</span>
                  <strong className="text-gray-900">{viewItem.warranty_period || '—'}</strong>
                </div>
                <div className="flex justify-between gap-2 border-b border-pink-50 pb-1.5">
                  <span className="text-gray-500">Warranty Expiry</span>
                  <strong className="text-gray-900">{formatDDMMYYYY(viewItem.warranty_end_date)}</strong>
                </div>
                <div className="flex justify-between gap-2 border-b border-pink-50 pb-1.5">
                  <span className="text-gray-500">Warranty Status</span>
                  <span
                    className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${warrantyBadgeClass(
                      viewItem.warranty_status
                    )}`}
                  >
                    {viewItem.warranty_status}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-gray-500">Address / Company</span>
                  <strong className="text-right text-gray-900">{viewItem.delivery_address || '—'}</strong>
                </div>
              </div>

              <div className="flex flex-col justify-between gap-3">
                <QrLabel item={viewItem} size="sm" />
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    {viewItem.category !== 'RAM' && (
                      <button
                        onClick={() => downloadQrPng(viewItem.scan_url, viewItem.asset_id)}
                        className="sst-btn-secondary !px-2.5 !py-2 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" /> PNG
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setViewItem(null);
                        setQrModalItem(viewItem);
                      }}
                      className={`sst-btn-secondary !px-2.5 !py-2 text-xs ${
                        viewItem.category === 'RAM' ? 'col-span-2' : ''
                      }`}
                    >
                      <Printer className="h-3.5 w-3.5" /> Print
                    </button>
                  </div>
                  <button
                    disabled={regenerating}
                    onClick={() => handleRegenerateQr(viewItem)}
                    className="sst-btn-danger w-full !py-2 text-xs"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>{regenerating ? 'Regenerating...' : 'Regenerate QR'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-gray-900/30 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl border border-white/80 bg-white/95 p-6 shadow-2xl backdrop-blur-xl">
            <h3 className="text-base font-bold text-gray-900">Delete Item?</h3>
            <p className="mt-2 text-xs leading-relaxed text-gray-600">
              Are you sure you want to delete <strong>{deleteTarget.asset_id}</strong> (
              {deleteTarget.brand_name} {deleteTarget.model_name})? This will remove it from
              inventory and revoke its QR code.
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
