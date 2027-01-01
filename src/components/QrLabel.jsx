import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';

export async function generateQrDataUrl(text, size = 360) {
  return QRCode.toDataURL(text, {
    width: size,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: { dark: '#000000', light: '#FFFFFF' },
  });
}

export function generateBarcodeDataUrl(code) {
  const canvas = document.createElement('canvas');
  JsBarcode(canvas, code, {
    format: 'CODE128',
    width: 2,
    height: 46,
    displayValue: false,
    margin: 4,
    background: '#FFFFFF',
    lineColor: '#000000',
  });
  return canvas.toDataURL('image/png');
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
 * Generates a high-quality A4 portrait PDF with EXACTLY 4 labels per row,
 * matching the direct-print layout for both standard QR and RAM barcode labels.
 */
export async function exportLabelsPdf(items, filename = 'SSTECHnologies-QR-Labels.pdf') {
  if (!items || items.length === 0) return;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 6;
  const marginY = 6;
  const gapX = 3;
  const gapY = 3;
  const cols = 4;

  const cellWidth = (pageWidth - marginX * 2 - gapX * (cols - 1)) / cols; // ~47.25mm
  const cellHeight = 50; // crisp, readable label height
  const ramCellHeight = 29; // compact RAM barcode label height

  const allRam = items.every((it) => it.category === 'RAM');
  const rowHeight = allRam ? ramCellHeight : cellHeight;

  let x = marginX;
  let y = marginY;
  let col = 0;

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const isRam = item.category === 'RAM';
    const currentHeight = isRam ? Math.min(rowHeight, ramCellHeight) : rowHeight;

    if (col === cols) {
      col = 0;
      x = marginX;
      y += rowHeight + gapY;
    }

    if (y + rowHeight > pageHeight - marginY) {
      doc.addPage();
      col = 0;
      x = marginX;
      y = marginY;
    }

    // Dashed border box
    doc.setDrawColor(156, 163, 175);
    doc.setLineWidth(0.2);
    doc.setLineDashPattern([1, 1], 0);
    doc.rect(x, y, cellWidth, isRam ? currentHeight : rowHeight);
    doc.setLineDashPattern([], 0);

    if (isRam) {
      // Compact RAM Barcode-Style Label
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(0, 0, 0);
      doc.text('SSTECHNOLOGIES', x + cellWidth / 2, y + 4.2, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.8);
      doc.text('RAM', x + cellWidth / 2, y + 7.2, { align: 'center' });

      const bcUrl = generateBarcodeDataUrl(item.asset_id);
      const bcW = cellWidth - 5;
      const bcH = 12;
      doc.addImage(bcUrl, 'PNG', x + 2.5, y + 8.8, bcW, bcH, undefined, 'FAST');

      doc.setFont('courier', 'bold');
      doc.setFontSize(6.2);
      doc.text(item.asset_id, x + cellWidth / 2, y + currentHeight - 2.6, { align: 'center' });
    } else {
      // Standard QR Label:
      // 1. SSTECHNOLOGIES
      // 2. QR Code
      // 3. Product Name
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(0, 0, 0);
      doc.text('SSTECHNOLOGIES', x + cellWidth / 2, y + 4.6, { align: 'center' });

      // Divider line
      doc.setDrawColor(229, 231, 235);
      doc.setLineWidth(0.15);
      doc.line(x + 2.5, y + 6, x + cellWidth - 2.5, y + 6);

      if (item.scan_url) {
        const qrUrl = await generateQrDataUrl(item.scan_url, 400);
        const qrSize = 30;
        const qrX = x + (cellWidth - qrSize) / 2;
        const qrY = y + 7.5;
        doc.addImage(qrUrl, 'PNG', qrX, qrY, qrSize, qrSize, undefined, 'FAST');
      }

      const productName = `${item.brand_name || ''} ${item.model_name || ''}`.trim() || item.asset_id;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(17, 24, 39);
      const wrapped = doc.splitTextToSize(productName, cellWidth - 4).slice(0, 2);
      doc.text(wrapped, x + cellWidth / 2, y + 41.5, { align: 'center' });
    }

    x += cellWidth + gapX;
    col += 1;
  }

  doc.save(filename);
}

/**
 * RAM Compact Barcode-Style Label:
 * - SSTECHnologies brand name
 * - RAM identification
 * - Barcode + unique product code
 */
export function RamBarcodeLabel({ item, compact = false }) {
  const [barcodeUrl, setBarcodeUrl] = useState('');

  useEffect(() => {
    if (!item?.asset_id) {
      setBarcodeUrl('');
      return;
    }
    try {
      setBarcodeUrl(generateBarcodeDataUrl(item.asset_id));
    } catch {
      setBarcodeUrl('');
    }
  }, [item?.asset_id]);

  return (
    <div
      className={`qr-sticker flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-white text-center text-gray-900 ${
        compact ? 'px-1.5 py-2' : 'px-3 py-2.5'
      }`}
    >
      <div className={`font-bold tracking-tight text-gray-900 ${compact ? 'text-[9px]' : 'text-[10px]'}`}>
        SSTECHNOLOGIES
      </div>
      <div className={`mt-0.5 rounded bg-gray-900 px-1.5 py-px font-bold tracking-widest text-white uppercase ${compact ? 'text-[7px]' : 'text-[8px]'}`}>
        RAM
      </div>
      <div className={`my-1.5 flex w-full items-center justify-center bg-white ${compact ? 'h-9' : 'h-12'}`}>
        {barcodeUrl ? (
          <img
            src={barcodeUrl}
            alt={`Barcode ${item.asset_id}`}
            className="h-full max-w-full object-contain"
          />
        ) : (
          <span className="text-[9px] text-gray-400">No Barcode</span>
        )}
      </div>
      <div className={`font-mono font-bold tracking-wide text-gray-900 ${compact ? 'text-[8px]' : 'text-[10px]'}`}>
        {item.asset_id}
      </div>
    </div>
  );
}

/**
 * Standard QR Label:
 * 1. SSTECHnologies
 * 2. QR Code (centre, sharp, white space)
 * 3. Product Name
 */
export function QrLabel({ item, size = 'md' }) {
  const [dataUrl, setDataUrl] = useState('');

  useEffect(() => {
    if (!item || item.category === 'RAM' || !item?.scan_url) {
      setDataUrl('');
      return;
    }
    let active = true;
    generateQrDataUrl(item.scan_url, 360).then((url) => {
      if (active) setDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [item]);

  if (item?.category === 'RAM') {
    return <RamBarcodeLabel item={item} compact={size === 'print'} />;
  }

  const imgClass = size === 'print' ? 'h-[92px] w-[92px]' : size === 'sm' ? 'h-[110px] w-[110px]' : 'h-36 w-36';
  const productName = `${item.brand_name || ''} ${item.model_name || ''}`.trim();

  return (
    <div
      className={`qr-sticker flex flex-col items-center rounded-xl border border-dashed border-gray-300 bg-white text-center text-gray-900 ${
        size === 'print' ? 'p-2' : 'p-3.5'
      }`}
    >
      <div
        className={`mb-1.5 w-full border-b border-gray-200 pb-1 font-bold tracking-wide text-gray-900 ${
          size === 'print' ? 'text-[9px]' : 'text-[11px]'
        }`}
      >
        SSTECHNOLOGIES
      </div>
      <div
        className={`mb-1.5 flex items-center justify-center bg-white p-1 ${imgClass}`}
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`QR ${item.asset_id}`}
            className="h-full w-full object-contain"
          />
        ) : (
          <span className="text-[10px] text-gray-400">No QR</span>
        )}
      </div>
      <div
        className={`w-full line-clamp-2 font-semibold leading-tight text-gray-900 ${
          size === 'print' ? 'text-[8.5px]' : 'text-[11px]'
        }`}
      >
        {productName || item.asset_id}
      </div>
    </div>
  );
}
