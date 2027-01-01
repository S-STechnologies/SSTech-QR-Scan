import React, { useCallback, useEffect, useState } from 'react';
import { CheckSquare, Download, LayoutGrid, Printer, Sparkles, Square } from 'lucide-react';
import { apiRequest } from '../utils/api';
import { CATEGORIES, WARRANTY_STATUSES } from '../utils/format';
import { QrLabel, exportLabelsPdf } from '../components/QrLabel';

const ROW_OPTIONS = [1, 2, 3, 4, 5, 6];

export default function PrintQrPage() {
  const [items, setItems] = useState([]);
  const [brands, setBrands] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pdfLoading, setPdfLoading] = useState(false);

  const [perRow, setPerRow] = useState(4);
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
          ? 'SSTECHNOLOGIES-RAM-Barcodes.pdf'
          : 'SSTECHNOLOGIES-Barcodes.pdf';
      await exportLabelsPdf(selectedItems, filename, perRow);
    } finally {
      setPdfLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="no-print space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-gray-900">Print Barcodes</h1>
            <p className="text-sm text-gray-500">
              Select products to print <strong>{perRow}</strong> label{perRow === 1 ? '' : 's'} per
              row or download a matching PDF.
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

        {/* Main Layout: Left Customisation Panel + Right Barcode Grid */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
          {/* LEFT PANEL */}
          <aside className="sst-card w-full shrink-0 space-y-5 p-4 lg:sticky lg:top-24 lg:w-64">
            {/* Barcodes Per Row Customiser */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-gray-800 uppercase">
                  <LayoutGrid className="h-3.5 w-3.5 text-pink-500" />
                  <span>Barcodes / Row</span>
                </div>
                <span className="rounded-full bg-pink-100 px-2 py-0.5 text-[11px] font-bold text-pink-700">
                  {perRow}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {ROW_OPTIONS.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setPerRow(num)}
                    className={`rounded-xl border py-2 text-xs font-bold transition duration-150 ${
                      perRow === num
                        ? 'border-pink-500 bg-pink-500 text-white shadow-sm'
                        : 'border-pink-200/80 bg-white/75 text-gray-700 hover:border-pink-300 hover:bg-pink-50'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-gray-500">
                Applies to preview, Direct Print, and PDF download.
              </p>
            </div>

            <div className="border-t border-pink-100" />

            {/* Label Type / RAM Separation */}
            <div className="space-y-2">
              <div className="text-xs font-bold tracking-wide text-gray-800 uppercase">
                Label Type
              </div>
              <div className="flex flex-col gap-1.5">
                {[
                  { id: 'all', label: 'All Labels' },
                  { id: 'exclude', label: 'Standard (Excl. RAM)' },
                  { id: 'only', label: 'RAM Labels Only' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setRamMode(tab.id);
                      setSelectedIds([]);
                    }}
                    className={`rounded-xl px-3 py-2 text-left text-xs font-semibold transition duration-150 ${
                      ramMode === tab.id
                        ? 'bg-pink-500 text-white shadow-sm'
                        : 'bg-white/70 text-gray-700 hover:bg-pink-50 hover:text-pink-700'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-pink-100" />

            {/* Filters */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold tracking-wide text-gray-800 uppercase">
                Filters
              </div>
              <select
                className="sst-input !py-2 text-xs"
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
                className="sst-input !py-2 text-xs"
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
                className="sst-input !py-2 text-xs"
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
                className={`flex w-full items-center justify-center gap-1.5 rounded-2xl border px-3 py-2 text-xs font-semibold transition duration-150 ${
                  newlyAddedOnly
                    ? 'border-pink-400 bg-pink-100/90 text-pink-800'
                    : 'border-pink-200/80 bg-white/75 text-gray-700 hover:bg-pink-50'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Newly Added</span>
              </button>

              <button
                type="button"
                onClick={clearFilters}
                className="sst-btn-secondary w-full !py-2 text-xs"
              >
                Clear Filters
              </button>
            </div>

            <div className="border-t border-pink-100" />

            {/* Selection Controls */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-gray-700">
                <span>Selected</span>
                <span className="rounded-full bg-pink-100 px-2.5 py-0.5 text-pink-800">
                  {selectedItems.length} / {items.length}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={selectAllFiltered}
                  className="sst-btn-secondary !px-2 !py-1.5 text-[11px]"
                >
                  <CheckSquare className="h-3.5 w-3.5" /> All
                </button>
                <button
                  onClick={deselectAll}
                  className="sst-btn-secondary !px-2 !py-1.5 text-[11px]"
                >
                  <Square className="h-3.5 w-3.5" /> None
                </button>
              </div>
            </div>
          </aside>

          {/* RIGHT GRID */}
          <div className="min-w-0 flex-1">
            {loading ? (
              <p className="py-12 text-center text-sm text-gray-500">Loading barcodes...</p>
            ) : items.length === 0 ? (
              <div className="sst-card py-14 text-center text-sm text-gray-500">
                No items match your filters.
              </div>
            ) : (
              <div
                className="grid gap-3"
                style={{
                  gridTemplateColumns: `repeat(${perRow}, minmax(0, 1fr))`,
                }}
              >
                {items.map((item) => {
                  const checked = selectedIds.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      onClick={() => toggleId(item.id)}
                      className={`cursor-pointer rounded-3xl border p-2.5 transition duration-200 backdrop-blur-xl ${
                        checked
                          ? 'border-pink-400 bg-pink-50/80 ring-2 ring-pink-300/60 shadow-[0_8px_24px_rgba(236,72,153,0.14)]'
                          : 'border-white/80 bg-white/65 hover:border-pink-200 hover:bg-white/80'
                      }`}
                    >
                      <div className="mb-2 flex items-center justify-between gap-1.5">
                        <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-gray-700">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {}}
                            className="h-3.5 w-3.5 rounded accent-pink-500"
                          />
                          <span className="truncate font-mono text-[10.5px]">{item.asset_id}</span>
                        </label>
                        <span className="shrink-0 rounded-full bg-pink-100/70 px-1.5 py-0.5 text-[9.5px] font-medium text-pink-800">
                          {item.category}
                        </span>
                      </div>
                      <QrLabel item={item} size={perRow >= 5 ? 'print' : 'sm'} />
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Print-Only Sheet: matches selected perRow dynamically */}
      <div className="print-area hidden print:block">
        <div
          className="print-grid"
          style={{ '--print-cols': perRow }}
        >
          {selectedItems.map((item) => (
            <QrLabel key={item.id} item={item} size="print" />
          ))}
        </div>
      </div>
    </div>
  );
}
