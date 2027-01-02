import React, { useEffect, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';

export function generateBarcodeDataUrl(code, height = 56) {
  const canvas = document.createElement('canvas');
  JsBarcode(canvas, String(code || 'SST-000000'), {
    format: 'CODE128',
    width: 2,
    height,
    displayValue: false,
    margin: 6,
    background: '#FFFFFF',
    lineColor: '#000000',
  });
  return canvas.toDataURL('image/png');
}

function getProductName(item) {
  return String(item?.product_name || `${item?.brand_name || ''} ${item?.model_name || ''}`).trim();
}

export async function downloadQrPng(_scanUrl, item) {
  const dataUrl = generateBarcodeDataUrl(getProductName(item), 80);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${item.asset_id}-BARCODE.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/**
 * Generates a high-quality A4 portrait PDF with the selected number of barcode
 * labels per row, matching the direct-print layout for both standard and RAM labels.
 */
export async function exportLabelsPdf(
  items,
  filename = 'SSTECHNOLOGIES-Barcodes.pdf',
  labelsPerRow = 4
) {
  if (!items || items.length === 0) return;

  const cols = Math.max(1, Math.min(6, Number(labelsPerRow) || 4));

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 6;
  const marginY = 6;
  const gapX = cols >= 5 ? 2.5 : 3;
  const gapY = 3;

  const cellWidth = (pageWidth - marginX * 2 - gapX * (cols - 1)) / cols;
  const cellHeight = cols <= 2 ? 40 : cols === 3 ? 36 : cols === 4 ? 32 : 28;
  const ramCellHeight = cols <= 2 ? 36 : cols === 3 ? 32 : 29;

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

    const bcUrl = generateBarcodeDataUrl(getProductName(item), isRam ? 48 : 60);

    if (isRam) {
      // Compact RAM Barcode Label
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(0, 0, 0);
      doc.text('S S TECHNOLOGIES', x + cellWidth / 2, y + 4.4, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.8);
      doc.text('RAM', x + cellWidth / 2, y + 7.4, { align: 'center' });

      doc.addImage(bcUrl, 'PNG', x + 2.5, y + 8.8, cellWidth - 5, 12.5, undefined, 'FAST');

      doc.setFont('courier', 'bold');
      doc.setFontSize(6.6);
      doc.text(item.asset_id, x + cellWidth / 2, y + currentHeight - 2.6, { align: 'center' });
    } else {
      // Standard Barcode Label:
      // 1. SSTECHNOLOGIES
      // 2. CODE128 Barcode
      // 3. Item ID + Product Name
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(0, 0, 0);
      doc.text('S S TECHNOLOGIES', x + cellWidth / 2, y + 4.8, { align: 'center' });

      doc.setDrawColor(229, 231, 235);
      doc.setLineWidth(0.15);
      doc.line(x + 2.5, y + 6.2, x + cellWidth - 2.5, y + 6.2);

      doc.addImage(bcUrl, 'PNG', x + 2.5, y + 7.4, cellWidth - 5, 14, undefined, 'FAST');

      doc.setFont('courier', 'bold');
      doc.setFontSize(6.4);
      doc.setTextColor(0, 0, 0);
      doc.text(item.asset_id, x + cellWidth / 2, y + 24.4, { align: 'center' });

      const productName = `${item.brand_name || ''} ${item.model_name || ''}`.trim();
      if (productName) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.8);
        doc.setTextColor(31, 41, 55);
        const wrapped = doc.splitTextToSize(productName, cellWidth - 4).slice(0, 1);
        doc.text(wrapped, x + cellWidth / 2, y + 28.4, { align: 'center' });
      }
    }

    x += cellWidth + gapX;
    col += 1;
  }

  doc.save(filename);
}

/**
 * RAM Compact Barcode Label
 */
export function RamBarcodeLabel({ item, compact = false }) {
  const [barcodeUrl, setBarcodeUrl] = useState('');

  useEffect(() => {
    if (!item?.asset_id || !getProductName(item)) {
      setBarcodeUrl('');
      return;
    }
    try {
      setBarcodeUrl(generateBarcodeDataUrl(getProductName(item), 52));
    } catch {
      setBarcodeUrl('');
    }
  }, [item?.asset_id, item?.product_name, item?.brand_name, item?.model_name]);

  return (
    <div
      className={`qr-sticker flex flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-white text-center text-gray-900 ${
        compact ? 'px-1.5 py-2' : 'px-3 py-2.5'
      }`}
    >
      <div className={`font-bold tracking-wide text-gray-900 ${compact ? 'text-[9px]' : 'text-[10px]'}`}>
        SSTECHNOLOGIES
      </div>
      <div
        className={`mt-0.5 rounded bg-gray-900 px-1.5 py-px font-bold tracking-widest text-white uppercase ${
          compact ? 'text-[7px]' : 'text-[8px]'
        }`}
      >
        RAM
      </div>
      <div className={`my-1.5 flex w-full items-center justify-center bg-white ${compact ? 'h-10' : 'h-14'}`}>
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
      <div className={`font-mono font-bold tracking-wide text-gray-900 ${compact ? 'text-[9px]' : 'text-[10px]'}`}>
        {item.asset_id}
      </div>
    </div>
  );
}

/**
 * Standard Barcode Label (used for every non-RAM product):
 * 1. SSTECHNOLOGIES
 * 2. Crisp CODE128 Barcode
 * 3. Item ID + Product Name
 */
export function QrLabel({ item, size = 'md' }) {
  const [barcodeUrl, setBarcodeUrl] = useState('');

  useEffect(() => {
    if (!item || item.category === 'RAM' || !item?.asset_id || !getProductName(item)) {
      setBarcodeUrl('');
      return;
    }
    try {
      setBarcodeUrl(generateBarcodeDataUrl(getProductName(item), 64));
    } catch {
      setBarcodeUrl('');
    }
  }, [item]);

  if (item?.category === 'RAM') {
    return <RamBarcodeLabel item={item} compact={size === 'print'} />;
  }

  const heightClass = size === 'print' ? 'h-12' : size === 'sm' ? 'h-14' : 'h-16';
  const productName = `${item.brand_name || ''} ${item.model_name || ''}`.trim();

  return (
    <div
      className={`qr-sticker flex flex-col items-center rounded-xl border border-dashed border-gray-300 bg-white text-center text-gray-900 ${
        size === 'print' ? 'p-2' : 'p-3.5'
      }`}
    >
      <div
        className={`mb-1.5 w-full border-b border-gray-200 pb-1 font-bold tracking-wide text-gray-900 ${
          size === 'print' ? 'text-[9.5px]' : 'text-[11px]'
        }`}
      >
        SSTECHNOLOGIES
      </div>
      <div className={`my-1 flex w-full items-center justify-center bg-white ${heightClass}`}>
        {barcodeUrl ? (
          <img
            src={barcodeUrl}
            alt={`Barcode ${item.asset_id}`}
            className="h-full max-w-full object-contain"
          />
        ) : (
          <span className="text-[10px] text-gray-400">No Barcode</span>
        )}
      </div>
      <div
        className={`mt-1 font-mono font-bold tracking-wide text-gray-900 ${
          size === 'print' ? 'text-[9px]' : 'text-[11px]'
        }`}
      >
        {item.asset_id}
      </div>
      {productName && (
        <div
          className={`mt-0.5 w-full line-clamp-1 font-semibold leading-tight text-gray-700 ${
            size === 'print' ? 'text-[8px]' : 'text-[10.5px]'
          }`}
        >
          {productName}
        </div>
      )}
    </div>
  );
}
