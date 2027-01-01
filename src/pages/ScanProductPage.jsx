import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { apiRequest } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { conditionBadgeClass, formatDDMMYYYY, formatINR, warrantyBadgeClass } from '../utils/format';
import { QrLabel } from '../components/QrLabel';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.QR_CODE,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
];

export default function ScanProductPage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();

  const scannerRef = useRef(null);
  const handledRef = useRef(false);

  const [scanning, setScanning] = useState(false);
  const [cameras, setCameras] = useState([]);
  const [cameraIndex, setCameraIndex] = useState(0);
  const [scanError, setScanError] = useState('');
  const [scanSuccess, setScanSuccess] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [uploadLoading, setUploadLoading] = useState(false);

  // Result state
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

  async function resolveCode(rawValue) {
    if (handledRef.current) return;
    handledRef.current = true;
    setScanError('');
    setScanSuccess('');
    try {
      const res = await apiRequest('/api/scan/resolve', {
        method: 'POST',
        body: { value: rawValue },
      });
      await stopScanner();
      setScanSuccess('Product identified! Loading details...');
      navigate(`/scan/${res.token}`);
    } catch (err) {
      setScanError(err.message || 'Product Not Found.');
      setTimeout(() => {
        handledRef.current = false;
      }, 1200);
    }
  }

  async function startScanner(overrideIndex = null) {
    setScanError('');
    setScanSuccess('');
    handledRef.current = false;
    try {
      if (!scannerRef.current) {
        scannerRef.current = new Html5Qrcode('sst-scanner-box', {
          formatsToSupport: SUPPORTED_FORMATS,
        });
      }

      let deviceList = cameras;
      if (deviceList.length === 0) {
        try {
          deviceList = await Html5Qrcode.getCameras();
          setCameras(deviceList || []);
        } catch {
          deviceList = [];
        }
      }

      const idx = overrideIndex !== null ? overrideIndex : cameraIndex;
      const cameraConfig =
        deviceList && deviceList.length > 0
          ? deviceList[idx % deviceList.length].id
          : { facingMode: 'environment' };

      await scannerRef.current.start(
        cameraConfig,
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => resolveCode(decodedText),
        () => {}
      );
      setScanning(true);
    } catch {
      setScanError(
        'Camera permission denied or camera unavailable. Please allow camera access or upload a file.'
      );
      setScanning(false);
    }
  }

  async function switchCamera() {
    if (cameras.length < 2) return;
    const nextIdx = (cameraIndex + 1) % cameras.length;
    setCameraIndex(nextIdx);
    if (scanning) {
      await stopScanner();
      await startScanner(nextIdx);
    }
  }

  async function scanPdfFile(file) {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const qrReader = new Html5Qrcode('sst-scanner-file', {
      formatsToSupport: SUPPORTED_FORMATS,
    });

    for (let pageNum = 1; pageNum <= Math.min(pdf.numPages, 5); pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d');
      await page.render({ canvasContext: ctx, viewport }).promise;

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) continue;
      const imgFile = new File([blob], `page-${pageNum}.png`, { type: 'image/png' });
      try {
        const result = await qrReader.scanFile(imgFile, false);
        if (result) return result;
      } catch {
        // try next page
      }
    }
    throw new Error('No QR code or barcode detected in PDF.');
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanError('');
    setScanSuccess('');
    setUploadLoading(true);
    handledRef.current = false;
    try {
      let decoded = '';
      if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        decoded = await scanPdfFile(file);
      } else {
        const qrReader = new Html5Qrcode('sst-scanner-file', {
          formatsToSupport: SUPPORTED_FORMATS,
        });
        decoded = await qrReader.scanFile(file, false);
      }
      await resolveCode(decoded);
    } catch {
      setScanError('Could not read a valid QR code or barcode from the uploaded file.');
    } finally {
      setUploadLoading(false);
      e.target.value = '';
    }
  }

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, []);

  // Load scanned product details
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
        setItemError(err.message || 'Product Not Found.');
      } finally {
        setLoadingItem(false);
      }
    }

    loadScanned();
  }, [token, isAdmin]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">Scan Product</h1>
        <p className="mt-1 text-sm text-gray-500">
          Scan with camera, upload a QR/barcode image or PDF, or paste a product ID or URL.
        </p>
      </div>

      {/* Product Information Display */}
      {token && (
        <div className="sst-card p-6">
          {loadingItem ? (
            <p className="py-8 text-center text-sm text-gray-500">Looking up product...</p>
          ) : itemError ? (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <AlertCircle className="h-10 w-10 text-red-500" />
              <div className="text-base font-bold text-red-700">Product Not Found</div>
              <p className="text-xs text-gray-500">{itemError}</p>
              <Link to="/scan" className="sst-btn-secondary mt-3 text-xs">
                Scan Another Product
              </Link>
            </div>
          ) : publicItem ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-pink-100 pb-4">
                <div>
                  <div className="text-[11px] font-semibold tracking-wider text-gray-500 uppercase">
                    Item ID
                  </div>
                  <div className="font-mono text-xl font-bold text-gray-900">
                    {publicItem.asset_id}
                  </div>
                </div>
                {adminItem ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                    <ShieldCheck className="h-3.5 w-3.5" /> Full Record
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-pink-200 bg-pink-50 px-3 py-1 text-xs font-semibold text-pink-700">
                    <Lock className="h-3.5 w-3.5" /> Public View
                  </span>
                )}
              </div>

              <div className="grid gap-5 md:grid-cols-3">
                <div className="grid gap-3 text-xs sm:grid-cols-2 md:col-span-2">
                  <div className="rounded-2xl border border-pink-100 bg-white/70 p-3">
                    <div className="text-gray-500">Brand Name</div>
                    <div className="mt-0.5 text-sm font-semibold text-gray-900">
                      {publicItem.brand_name}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-pink-100 bg-white/70 p-3">
                    <div className="text-gray-500">Product Name</div>
                    <div className="mt-0.5 text-sm font-semibold text-gray-900">
                      {publicItem.product_name || `${publicItem.brand_name} ${publicItem.model_name}`}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-pink-100 bg-white/70 p-3">
                    <div className="text-gray-500">Model Name</div>
                    <div className="mt-0.5 text-sm font-semibold text-gray-900">
                      {publicItem.model_name}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-pink-100 bg-white/70 p-3">
                    <div className="text-gray-500">Category</div>
                    <div className="mt-0.5 text-sm font-semibold text-gray-900">
                      {publicItem.category}
                    </div>
                  </div>

                  {adminItem && (
                    <>
                      <div className="rounded-2xl border border-pink-100 bg-white/70 p-3">
                        <div className="text-gray-500">Condition</div>
                        <span
                          className={`mt-1 inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${conditionBadgeClass(
                            adminItem.condition
                          )}`}
                        >
                          {adminItem.condition}
                        </span>
                      </div>
                      <div className="rounded-2xl border border-pink-100 bg-white/70 p-3">
                        <div className="text-gray-500">Model Number / Serial Number</div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-gray-900">
                          {adminItem.serial_number || '—'}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-pink-100 bg-white/70 p-3">
                        <div className="text-gray-500">Price</div>
                        <div className="mt-0.5 text-sm font-bold text-gray-900">
                          {formatINR(adminItem.purchase_price)}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-pink-100 bg-white/70 p-3">
                        <div className="text-gray-500">Delivery Date</div>
                        <div className="mt-0.5 text-sm font-semibold text-gray-900">
                          {formatDDMMYYYY(adminItem.delivery_date)}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-pink-100 bg-white/70 p-3">
                        <div className="text-gray-500">Warranty Period</div>
                        <div className="mt-0.5 text-sm font-semibold text-gray-900">
                          {adminItem.warranty_period || '—'}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-pink-100 bg-white/70 p-3">
                        <div className="text-gray-500">Warranty Expiry Date</div>
                        <div className="mt-0.5 text-sm font-semibold text-gray-900">
                          {formatDDMMYYYY(adminItem.warranty_end_date)}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-pink-100 bg-white/70 p-3">
                        <div className="text-gray-500">Warranty Status</div>
                        <span
                          className={`mt-1 inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${warrantyBadgeClass(
                            adminItem.warranty_status
                          )}`}
                        >
                          {adminItem.warranty_status}
                        </span>
                      </div>
                      <div className="rounded-2xl border border-pink-100 bg-white/70 p-3">
                        <div className="text-gray-500">Delivery Address / Company</div>
                        <div className="mt-0.5 text-sm font-semibold text-gray-900">
                          {adminItem.delivery_address || '—'}
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {/* Product QR Code */}
                <div className="flex flex-col items-center justify-center rounded-2xl border border-pink-100 bg-white/70 p-3">
                  <div className="mb-2 text-[11px] font-semibold text-gray-500 uppercase">
                    Product Code
                  </div>
                  <QrLabel item={adminItem || publicItem} size="sm" />
                </div>
              </div>

              {!adminItem && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-pink-100 bg-pink-50/70 px-4 py-3 text-xs text-gray-700">
                  <span>Sign in to view price, serial number, warranty &amp; delivery details.</span>
                  <Link
                    to="/login"
                    state={{ from: `/scan/${token}` }}
                    className="sst-btn-primary !px-3.5 !py-1.5 text-xs"
                  >
                    Sign In
                  </Link>
                </div>
              )}

              <div className="flex justify-end">
                <Link to="/scan" className="sst-btn-secondary text-xs">
                  Scan Another Product
                </Link>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Three Scanning Options Card */}
      <div className="sst-card space-y-5 p-6">
        {/* Option 1: Camera Scanner */}
        <div
          id="sst-scanner-box"
          className="mx-auto aspect-square w-full max-w-xs overflow-hidden rounded-3xl border border-pink-200/70 bg-gray-900 shadow-inner"
        />
        <div id="sst-scanner-file" className="hidden" />

        {scanSuccess && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{scanSuccess}</span>
          </div>
        )}

        {scanError && (
          <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50/90 px-4 py-2.5 text-xs font-medium text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{scanError}</span>
          </div>
        )}

        <div className="flex flex-wrap justify-center gap-2.5">
          {!scanning ? (
            <button onClick={() => startScanner()} className="sst-btn-primary text-xs">
              <Camera className="h-4 w-4" /> Start Camera
            </button>
          ) : (
            <button onClick={stopScanner} className="sst-btn-danger text-xs">
              Stop Camera
            </button>
          )}

          {cameras.length > 1 && (
            <button onClick={switchCamera} className="sst-btn-secondary text-xs">
              <RefreshCw className="h-4 w-4" /> Switch Camera
            </button>
          )}

          {/* Option 2: Upload File */}
          <label className="sst-btn-secondary cursor-pointer text-xs">
            <Upload className="h-4 w-4" />
            <span>{uploadLoading ? 'Reading File...' : 'Upload PDF / Image'}</span>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,image/*,application/pdf"
              className="hidden"
              disabled={uploadLoading}
              onChange={handleFileUpload}
            />
          </label>
        </div>

        {/* Option 3: Paste Code / URL */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (manualInput.trim()) resolveCode(manualInput.trim());
          }}
          className="flex flex-wrap gap-2 border-t border-pink-100 pt-5 sm:flex-nowrap"
        >
          <input
            className="sst-input font-mono text-xs"
            placeholder="Paste Product ID (e.g. SST-000001), QR content, or URL..."
            value={manualInput}
            onChange={(e) => setManualInput(e.target.value)}
          />
          <button type="submit" className="sst-btn-primary shrink-0 text-xs">
            <Search className="h-4 w-4" />
            <span>Search / Read</span>
          </button>
        </form>
      </div>
    </div>
  );
}
