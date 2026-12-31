import React, { useCallback, useEffect, useState } from 'react';
import { CheckSquare, Download, Printer, Search, Square } from 'lucide-react';
import { apiRequest } from '../utils/api';
import { CATEGORIES, WARRANTY_STATUSES } from '../utils/format';
import { QrLabel, downloadQrPng } from '../components/QrLabel';

export default function PrintQrPage() {
  const [items, setItems] = useState([]);
  const [brands, setBrands] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [warrantyFilter, setWarrantyFilter] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (brandFilter) qs.set('brand', brandFilter);
      if (categoryFilter) qs.set('category', categoryFilter);
      if (warrantyFilter) qs.set('warranty_status', warrantyFilter);
      const res = await apiRequest(`/api/items?${qs.toString()}`);
      setItems(res.items);
      setBrands(res.brands || []);
    } finally {
      setLoading(false);
    }
  }, [search, brandFilter, categoryFilter, warrantyFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleId = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllFiltered = () => setSelectedIds(items.map((i) => i.id));
  const deselectAll = () => setSelectedIds([]);

  const selectedItems = items.filter((i) => selectedIds.includes(i.id));

  return (
    <div className="space-y-6">
      <div className="no-print space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">QR Code Print Management</h1>
            <p className="text-sm text-slate-500">
              Select one or multiple items to download PNG or print compact labels on an A4 sheet.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selectedItems.length === 1 && (
              <button
                onClick={() =>
                  downloadQrPng(selectedItems[0].scan_url, selectedItems[0].asset_id)
                }
                className="sst-btn-secondary text-xs"
              >
                <Download className="h-3.5 w-3.5" /> Download PNG
              </button>
            )}
            <button
              disabled={selectedItems.length === 0}
              onClick={() => window.print()}
              className="sst-btn-primary text-xs"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Selected ({selectedItems.length})</span>
            </button>
          </div>
        </div>

        {/* Filters & Selection */}
        <div className="sst-card flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              className="sst-input pl-9"
              placeholder="Search items..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="sst-input w-40"
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
          >
            <option value="">All Brands</option>
            {brands.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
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
          <button onClick={selectAllFiltered} className="sst-btn-secondary text-xs">
            <CheckSquare className="h-3.5 w-3.5" /> Select All
          </button>
          <button onClick={deselectAll} className="sst-btn-secondary text-xs">
            <Square className="h-3.5 w-3.5" /> Deselect All
          </button>
        </div>

        {/* Selectable Grid */}
        {loading ? (
          <p className="py-10 text-center text-sm text-slate-500">Loading QR codes...</p>
        ) : items.length === 0 ? (
          <div className="sst-card py-12 text-center text-sm text-slate-500">
            No items match your filters.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {items.map((item) => {
              const checked = selectedIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  onClick={() => toggleId(item.id)}
                  className={`cursor-pointer rounded-2xl border p-3 transition ${
                    checked
                      ? 'border-slate-900 bg-slate-900/5 ring-2 ring-slate-900/10 dark:border-white dark:bg-white/5'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#131720]'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs font-medium">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {}}
                        className="h-4 w-4 rounded"
                      />
                      <span>Select</span>
                    </label>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        downloadQrPng(item.scan_url, item.asset_id);
                      }}
                      className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Download PNG"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <QrLabel item={item} size="sm" />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Print-Only A4 Sheet (only selected items print!) */}
      <div className="print-area hidden print:block">
        <div className="print-grid">
          {selectedItems.map((item) => (
            <QrLabel key={item.id} item={item} size="sm" />
          ))}
        </div>
      </div>
    </div>
  );
}

