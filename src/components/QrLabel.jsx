import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export async function generateQrDataUrl(text, size = 320) {
  return QRCode.toDataURL(text, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: { dark: '#000000', light: '#FFFFFF' },
  });
}

export async function downloadQrPng(scanUrl, assetId) {
  const dataUrl = await generateQrDataUrl(scanUrl, 512);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${assetId}-QR.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Exact compact QR label format:
 * S.S. TECHNOLOGIES
 * [QR CODE]
 * Asset ID: SST-000001
 * Brand: ASUS
 * Model: VivoBook 15
 */
export function QrLabel({ item, size = 'md' }) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    if (!item?.scan_url) {
      setDataUrl('');
      return;
    }
    let active = true;
    generateQrDataUrl(item.scan_url, 320).then((url) => {
      if (active) setDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [item?.scan_url]);

  const imgClass = size === 'sm' ? 'h-24 w-24' : 'h-32 w-32';

  return (
    <div className="qr-sticker flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-white p-3.5 text-center text-slate-900">
      <div className="mb-2 w-full border-b border-slate-200 pb-1.5 text-[11px] font-bold tracking-wider uppercase">
        S.S. TECHNOLOGIES
      </div>
      <div className={`mb-2 flex items-center justify-center rounded border border-slate-100 bg-white ${imgClass}`}>
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`QR ${item.asset_id}`}
            className="h-full w-full object-contain"
          />
        ) : (
          <span className="text-[10px] text-slate-400">No QR</span>
        )}
      </div>
      <div className="w-full space-y-0.5 text-[11px] leading-tight">
        <div className="font-mono font-bold text-slate-900">Asset ID: {item.asset_id}</div>
        <div className="truncate text-slate-700">Brand: {item.brand_name}</div>
        <div className="truncate text-slate-700">Model: {item.model_name}</div>
      </div>
    </div>
  );
}

