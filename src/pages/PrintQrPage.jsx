import React, { useCallback, useEffect, useState } from 'react';
import { CheckSquare, Download, Printer, Sparkles, Square } from 'lucide-react';
import { apiRequest } from '../utils/api';
import { CATEGORIES, WARRANTY_STATUSES } from '../utils/format';
import { QrLabel, exportLabelsPdf } from '../components/QrLabel';

export default function PrintQrPage() {
  const [items, setItems] = useState([]);
  const [brands, setBrands] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pdfLoading, setPdfLoading] = useState(false);

  const [brandFilter, setBrandFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [warrantyFilter, setWarrantyFilter] = useState('');
  const [newlyAddedOnly, setNewlyAddedOnly] = useState(false);
  const [ramMode, setRamMode] = useState('all'); // 'all' | 'exclude' | 'only'

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (brandFilter) qs.set('brand', brandFilter);
      if (categoryFilter) qs.set('category', categoryFilter);
      if (warrantyFilter) qs.set('warranty_status', warrantyFilter);
      if (newlyAddedOnly) qs.set('newly_added', '1');
      if (ramMode !== 'all') qs.set('ram_mode', ramMode);
      const res = await apiRequest(`/api/items?${qs.toString()}`);
      setItems(res.items);
      setBrands(res.brands || []);
    } finally {
      setLoading(false);
    }
  }, [brandFilter, categoryFilter, warrantyFilter, newlyAddedOnly, ramMode]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleId = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllFiltered = () => setSelectedIds(items.map((i) => i.id));
  const deselectAll = () => setSelectedIds([]);

  const clearFilters = () => {
    setBrandFilter('');
    setCategoryFilter('');
    setWarrantyFilter('');
    setNewlyAddedOnly(false);
    setRamMode('all');
  };

  const selectedItems = items.filter((i) => selectedIds.includes(i.id));

  async function handleDownloadPdf() {
    if (selectedItems.length === 0) return;
    setPdfLoading(true);
    try {
      const filename =
        ramMode === 'only'
          ? 'SSTECHnologies-RAM-Barcodes.pdf'
          : 'SSTECHnologies-QR-Labels.pdf';
      await exportLabelsPdf(selectedItems, filename);
    } finally {
      setPdfLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="no-print space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">Print QR</h1>
            <p className="text-sm text-gray-500">
              Select products to print 5 labels per row or download a matching PDF.
            </p>
          </div>

          {/* ONLY TWO PRINTING OPTIONS */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              disabled={selectedItems.length === 0}
              onClick={() => window.print()}
              className="sst-btn-primary text-xs"
            >
              <Printer className="h-4 w-4" />
              <span>Direct Print ({selectedItems.length})</span>
            </button>
            <button
              disabled={selectedItems.length === 0 || pdfLoading}
              onClick={handleDownloadPdf}
              className="sst-btn-secondary text-xs"
            >
              <Download className="h-4 w-4" />
              <span>{pdfLoading ? 'Generating PDF...' : 'Download PDF'}</span>
            </button>
          </div>
        </div>

        {/* RAM Separation Tabs */}
        <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-white/80 bg-white/60 p-1.5 backdrop-blur-xl">
          {[
            { id: 'all', label: 'All Labels' },
            { id: 'exclude', label: 'Standard Labels (Excl. RAM)' },
            { id: 'only', label: 'RAM Labels Only' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setRamMode(tab.id);
                setSelectedIds([]);
              }}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition duration-200 ${
                ramMode === tab.id
                  ? 'bg-pink-500 text-white shadow-sm'
                  : 'text-gray-600 hover:bg-pink-50 hover:text-pink-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filters & Selection */}
        <div className="sst-card space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              className="sst-input w-full sm:w-44"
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
              className="sst-input w-full sm:w-44"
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
              className="sst-input w-full sm:w-48"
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

            <button
              type="button"
              onClick={() => setNewlyAddedOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-2xl border px-3.5 py-2.5 text-xs font-semibold transition duration-200 ${
                newlyAddedOnly
                  ? 'border-pink-400 bg-pink-100/90 text-pink-800'
                  : 'border-pink-200/80 bg-white/75 text-gray-700 hover:bg-pink-50'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Newly Added Products</span>
            </button>

            <button type="button" onClick={clearFilters} className="sst-btn-secondary text-xs">
              Clear Filters
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-pink-100/80 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button onClick={selectAllFiltered} className="sst-btn-secondary !py-1.5 text-xs">
                <CheckSquare className="h-3.5 w-3.5" /> Select All
              </button>
              <button onClick={deselectAll} className="sst-btn-secondary !py-1.5 text-xs">
                <Square className="h-3.5 w-3.5" /> Deselect All
              </button>
            </div>
            <div className="rounded-full bg-pink-100/80 px-3 py-1 text-xs font-semibold text-pink-800">
              Selected: {selectedItems.length} / {items.length}
            </div>
          </div>
        </div>

        {/* Selectable Grid */}
        {loading ? (
          <p className="py-12 text-center text-sm text-gray-500">Loading QR codes...</p>
        ) : items.length === 0 ? (
          <div className="sst-card py-14 text-center text-sm text-gray-500">
            No items match your filters.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            {items.map((item) => {
              const checked = selectedIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  onClick={() => toggleId(item.id)}
                  className={`cursor-pointer rounded-3xl border p-3 transition duration-200 backdrop-blur-xl ${
                    checked
                      ? 'border-pink-400 bg-pink-50/80 ring-2 ring-pink-300/60 shadow-[0_8px_24px_rgba(236,72,153,0.14)]'
                      : 'border-white/80 bg-white/65 hover:border-pink-200 hover:bg-white/80'
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-gray-700">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {}}
                        className="h-4 w-4 rounded accent-pink-500"
                      />
                      <span className="font-mono text-[11px]">{item.asset_id}</span>
                    </label>
                    <span className="rounded-full bg-pink-100/70 px-2 py-0.5 text-[10px] font-medium text-pink-800">
                      {item.category}
                    </span>
                  </div>
                  <QrLabel item={item} size="sm" />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Print-Only Sheet: EXACTLY 5 labels per row */}
      <div className="print-area hidden print:block">
        <div className="print-grid">
          {selectedItems.map((item) => (
            <QrLabel key={item.id} item={item} size="print" />
          ))}
        </div>
      </div>
    </div>
  );
}
