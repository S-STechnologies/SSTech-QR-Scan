import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { AlertCircle, Camera, Lock, ShieldCheck, Upload } from 'lucide-react';
import { apiRequest } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { conditionBadgeClass, formatDDMMYYYY, formatINR, warrantyBadgeClass } from '../utils/format';

export default function ScanProductPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();

  const scannerRef = useRef(null);
  const handledRef = useRef(false);

  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [manualInput, setManualInput] = useState('');

  // Result state when token is present in URL
  const [loadingItem, setLoadingItem] = useState(false);
  const [itemError, setItemError] = useState('');
  const [publicItem, setPublicItem] = useState(null);
  const [adminItem, setAdminItem] = useState(null);

  async function stopScanner() {
    try {
      if (scannerRef.current?.isScanning) {
        await scannerRef.current.stop();
      }
    } catch {
      // ignore stop errors
    }
    setScanning(false);
  }

  async function resolveToken(rawValue) {
    if (handledRef.current) return;
    handledRef.current = true;
    setScanError('');
    try {
      const res = await apiRequest('/api/scan/resolve', {
        method: 'POST',
        body: { value: rawValue },
      });
      await stopScanner();
      navigate(`/scan/${res.token}`);
    } catch (err) {
      setScanError(err.message || 'Invalid QR code.');
      setTimeout(() => {
        handledRef.current = false;
      }, 1500);
    }
  }

  async function startScanner() {
    setScanError('');
    handledRef.current = false;
    try {
      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode('sst-scanner-box');
      }
      await scannerRef.current.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => resolveToken(decodedText),
        () => {}
      );
      setScanning(true);
    } catch {
      setScanError(
        'Camera permission denied or camera unavailable. Please allow camera access or upload a QR image.'
      );
      setScanning(false);
    }
  }

  async function handleImageUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError('');
    try {
      const qr = scannerRef.current || new Html5Qrcode('sst-scanner-file');
      const result = await qr.scanFile(file, true);
      await resolveToken(result);
    } catch {
      setScanError('Could not read a valid QR code from the uploaded image.');
    } finally {
      e.target.value = '';
    }
  }

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  // Fetch scanned product details when URL has /:token
  useEffect(() => {
    if (!token) {
      setPublicItem(null);
      setAdminItem(null);
      setItemError('');
      return;
    }

    async function loadScanned() {
      setLoadingItem(true);
      setItemError('');
      setPublicItem(null);
      setAdminItem(null);
      try {
        const pubRes = await apiRequest(`/api/scan/${token}/public`);
        setPublicItem(pubRes.item);

        if (isAdmin) {
          try {
            const privRes = await apiRequest(`/api/scan/${token}/details`);
            setAdminItem(privRes.item);
          } catch {
            // keep public view if admin session expired
          }
        }
      } catch (err) {
        setItemError(err.message || 'Item not found.');
      } finally {
        setLoadingItem(false);
      }
    }

    loadScanned();
  }, [token, isAdmin]);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="text-center">
        <h1 className="text-xl font-semibold tracking-tight">Scan Product</h1>
        <p className="mt-1 text-sm text-slate-500">
          Scan a device QR sticker using your camera or upload a QR image.
        </p>
      </div>

      {/* Scanner Result View */}
      {token && (
        <div className="sst-card p-6">
          {loadingItem ? (
            <p className="py-6 text-center text-sm text-slate-500">Verifying QR code...</p>
          ) : itemError ? (
            <div className="flex flex-col items-center gap-2 py-4 text-center">
              <AlertCircle className="h-8 w-8 text-red-500" />
              <div className="text-sm font-semibold text-red-700 dark:text-red-300">
                {itemError}
              </div>
              <Link to="/scan" className="sst-btn-secondary mt-2 text-xs">
                Scan Another QR
              </Link>
            </div>
          ) : publicItem ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
                <div>
                  <div className="text-[11px] font-medium text-slate-500 uppercase">Asset ID</div>
                  <div className="font-mono text-lg font-bold">{publicItem.asset_id}</div>
                </div>
                {adminItem ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5" /> Admin View
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <Lock className="h-3 w-3" /> Public View
                  </span>
                )}
              </div>

              <div className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <div className="text-xs text-slate-500">Brand Name</div>
                  <div className="font-medium">{publicItem.brand_name}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Model Name</div>
                  <div className="font-medium">{publicItem.model_name}</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Category</div>
                  <div className="font-medium">{publicItem.category}</div>
                </div>

                {adminItem && (
                  <>
                    <div>
                      <div className="text-xs text-slate-500">Condition</div>
                      <span
                        className={`mt-0.5 inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${conditionBadgeClass(
                          adminItem.condition
                        )}`}
                      >
                        {adminItem.condition || 'New'}
                      </span>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Model Number</div>
                      <div className="font-medium">{adminItem.model_number || '—'}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Serial Number</div>
                      <div className="font-mono font-medium">{adminItem.serial_number || '—'}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Warranty Status</div>
                      <span
                        className={`mt-0.5 inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${warrantyBadgeClass(
                          adminItem.warranty_status
                        )}`}
                      >
                        {adminItem.warranty_status}
                      </span>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Purchase Price</div>
                      <div className="font-semibold">{formatINR(adminItem.purchase_price)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Purchase Date</div>
                      <div className="font-medium">{formatDDMMYYYY(adminItem.purchase_date)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Delivery Date</div>
                      <div className="font-medium">{formatDDMMYYYY(adminItem.delivery_date)}</div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Warranty Start Date</div>
                      <div className="font-medium">
                        {formatDDMMYYYY(adminItem.warranty_start_date)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Warranty End Date</div>
                      <div className="font-medium">
                        {formatDDMMYYYY(adminItem.warranty_end_date)}
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <div className="text-xs text-slate-500">Delivery Address</div>
                      <div className="font-medium">{adminItem.delivery_address || '—'}</div>
                    </div>
                  </>
                )}
              </div>

              {!adminItem && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-400">
                  <span>Sign in as admin to view price, serial number, warranty &amp; delivery details.</span>
                  <Link
                    to="/login"
                    state={{ from: `/scan/${token}` }}
                    className="sst-btn-primary !px-3 !py-1.5 text-xs"
                  >
                    Admin Login
                  </Link>
                </div>
              )}

              <div className="flex justify-end">
                <Link to="/scan" className="sst-btn-secondary text-xs">
                  Scan Another Device
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Camera Scanner Card */}
      <div className="sst-card p-6">
        <div
          id="sst-scanner-box"
          className="mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-2xl bg-slate-900"
        />
        <div id="sst-scanner-file" className="hidden" />

        {scanError && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{scanError}</span>
          </div>
        )}

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {!scanning ? (
            <button onClick={startScanner} className="sst-btn-primary text-xs">
              <Camera className="h-4 w-4" /> Start Camera
            </button>
          ) : (
            <button onClick={stopScanner} className="sst-btn-danger text-xs">
              Stop Camera
            </button>
          )}
          <label className="sst-btn-secondary cursor-pointer text-xs">
            <Upload className="h-4 w-4" /> Upload QR Image
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleImageUpload}
            />
          </label>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualInput.trim()) resolveToken(manualInput.trim());
          }}
          className="mt-5 flex gap-2 border-t border-slate-100 pt-4 dark:border-slate-800"
        >
          <input
            className="sst-input font-mono text-xs"
            placeholder="Or paste QR URL / token..."
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
          />
          <button type="submit" className="sst-btn-secondary shrink-0 text-xs">
            Lookup
          </button>
        </form>
      </div>
    </div>
  );
}

