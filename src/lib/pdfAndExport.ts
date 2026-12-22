import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { BRAND_ASSETS, STORE_IDENTITY, formatRp } from './constants.ts';
import type { OrderRecord, StoreSettings } from '../types.ts';

async function loadImageDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function generateThermalReceiptPdf(
  order: OrderRecord,
  widthMm: 58 | 80,
  settings: StoreSettings,
  mode: 'download' | 'bloburl' = 'download'
): Promise<string | void> {
  const estimatedHeight = Math.max(155, 115 + order.items.length * 14);
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [widthMm, estimatedHeight],
  });

  const margin = widthMm === 58 ? 3 : 4;
  const contentWidth = widthMm - margin * 2;
  let y = 5;

  const [logoData, ttdData, capData] = await Promise.all([
    loadImageDataUrl(BRAND_ASSETS.adminLogo),
    loadImageDataUrl(BRAND_ASSETS.signature),
    loadImageDataUrl(BRAND_ASSETS.stamp),
  ]);

  if (logoData) {
    const logoSize = widthMm === 58 ? 14 : 16;
    doc.addImage(logoData, 'JPEG', (widthMm - logoSize) / 2, y, logoSize, logoSize);
    y += logoSize + 2;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(widthMm === 58 ? 9 : 10);
  doc.text(settings.storeName || STORE_IDENTITY.name, widthMm / 2, y, { align: 'center' });
  y += 3.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(widthMm === 58 ? 6.2 : 7);
  const addrLines = doc.splitTextToSize(
    `${settings.address || STORE_IDENTITY.address}, ${settings.postalCode || STORE_IDENTITY.postalCode}`,
    contentWidth
  );
  doc.text(addrLines, widthMm / 2, y, { align: 'center' });
  y += addrLines.length * 2.8;
  doc.text(`HP/WA: ${STORE_IDENTITY.phoneDisplay}`, widthMm / 2, y, { align: 'center' });
  y += 3.5;

  doc.setLineDashPattern([1, 1], 0);
  doc.line(margin, y, widthMm - margin, y);
  y += 3.5;

  doc.setFontSize(widthMm === 58 ? 6.8 : 7.5);
  doc.text(`Nota    : ${order.orderNumber}`, margin, y);
  y += 3.2;
  doc.text(`Tanggal : ${order.orderDate || (order.createdAt ? order.createdAt.slice(0, 10) : '-')}`, margin, y);
  y += 3.2;
  doc.text(`Plg     : ${order.customerName}`, margin, y);
  y += 3.2;
  doc.text(`WA      : ${order.customerPhone}`, margin, y);
  y += 3.2;

  doc.line(margin, y, widthMm - margin, y);
  y += 3.5;

  for (const item of order.items) {
    doc.setFont('helvetica', 'bold');
    const nameLines = doc.splitTextToSize(
      `${item.name} (${item.size}/${item.sleeveType}/${item.color})`,
      contentWidth
    );
    doc.text(nameLines, margin, y);
    y += nameLines.length * 3;
    doc.setFont('helvetica', 'normal');
    doc.text(`${item.quantity} x ${formatRp(item.unitPrice)}`, margin, y);
    doc.text(formatRp(item.lineTotal), widthMm - margin, y, { align: 'right' });
    y += 3.6;
  }

  doc.line(margin, y, widthMm - margin, y);
  y += 3.5;

  const printRow = (label: string, val: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.text(label, margin, y);
    doc.text(val, widthMm - margin, y, { align: 'right' });
    y += 3.4;
  };

  if ((order.designCost ?? 0) > 0) printRow('Biaya Desain', formatRp(order.designCost || 0));
  if ((order.extraCost ?? 0) > 0) printRow('Biaya Tambahan', formatRp(order.extraCost || 0));
  if ((order.shippingCost ?? 0) > 0) printRow('Ongkos Kirim', formatRp(order.shippingCost || 0));
  if ((order.discount ?? 0) > 0) printRow('Diskon', `- ${formatRp(order.discount || 0)}`);
  printRow('TOTAL', formatRp(order.totalAmount), true);
  printRow('DP / Dibayar', formatRp(order.paidAmount));
  printRow('Sisa Tagihan', formatRp(order.remainingDebt), true);
  printRow('Status Bayar', order.paymentStatus);

  y += 2;
  doc.setFontSize(widthMm === 58 ? 6.5 : 7);
  doc.text('Hormat kami,', widthMm / 2, y, { align: 'center' });
  y += 2;

  const signY = y;
  if (capData) {
    doc.addImage(capData, 'PNG', widthMm / 2 - 14, signY, 13, 13);
  }
  if (ttdData) {
    doc.addImage(ttdData, 'PNG', widthMm / 2 - 4, signY, 18, 12);
  }
  y += 14;
  doc.setFont('helvetica', 'bold');
  doc.text(settings.ownerName || STORE_IDENTITY.owner, widthMm / 2, y, { align: 'center' });
  y += 3.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6);
  doc.text('Terima kasih atas kepercayaan Anda!', widthMm / 2, y, { align: 'center' });

  doc.setLineDashPattern([], 0);

  if (mode === 'bloburl') {
    return doc.output('bloburl').toString();
  }
  doc.save(`Nota-${widthMm}mm-${order.orderNumber}.pdf`);
}

export async function generateA4InvoicePdf(
  order: OrderRecord,
  settings: StoreSettings,
  mode: 'download' | 'bloburl' = 'download'
): Promise<string | void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const [logoData, ttdData, capData] = await Promise.all([
    loadImageDataUrl(BRAND_ASSETS.adminLogo),
    loadImageDataUrl(BRAND_ASSETS.signature),
    loadImageDataUrl(BRAND_ASSETS.stamp),
  ]);

  // Header band
  doc.setFillColor(15, 15, 18);
  doc.rect(0, 0, 210, 38, 'F');

  if (logoData) {
    doc.addImage(logoData, 'JPEG', 14, 6, 26, 26);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(settings.storeName || STORE_IDENTITY.name, 45, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(212, 212, 216);
  doc.text(settings.address || STORE_IDENTITY.address, 45, 20);
  doc.text(`Kode Pos: ${settings.postalCode || STORE_IDENTITY.postalCode}  |  HP/WhatsApp: ${STORE_IDENTITY.phoneDisplay}`, 45, 25.5);
  doc.text(`Pemilik: ${settings.ownerName || STORE_IDENTITY.owner}`, 45, 31);

  doc.setTextColor(244, 63, 94);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('INVOICE', 196, 16, { align: 'right' });
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9.5);
  doc.text(order.orderNumber, 196, 23, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Tanggal: ${order.orderDate || (order.createdAt ? order.createdAt.slice(0, 10) : '-')}`, 196, 29, { align: 'right' });

  // Customer & Order metadata
  doc.setTextColor(24, 24, 27);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Ditagihkan Kepada:', 14, 48);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(order.customerName, 14, 54);
  doc.text(`WhatsApp: ${order.customerPhone}`, 14, 59.5);
  const fullAddr = [order.shippingAddress, order.village, order.district, order.regency, order.province, order.postalCode]
    .filter(Boolean)
    .join(', ');
  if (fullAddr) {
    const addrSplit = doc.splitTextToSize(fullAddr, 95);
    doc.text(addrSplit, 14, 65);
  }

  doc.setFont('helvetica', 'bold');
  doc.text('Detail Produksi & Pembayaran:', 125, 48);
  doc.setFont('helvetica', 'normal');
  doc.text(`Status Pesanan : ${order.status}`, 125, 54);
  doc.text(`Status Bayar   : ${order.paymentStatus}`, 125, 59.5);
  doc.text(`Metode Bayar   : ${order.paymentMethod || 'Transfer / Tunai'}`, 125, 65);
  if (order.dueDate) {
    doc.text(`Target Selesai : ${order.dueDate}`, 125, 70.5);
  }

  const bodyRows = order.items.map((item, idx) => [
    String(idx + 1),
    `${item.name}\nUkuran: ${item.size} · Lengan: ${item.sleeveType} · Warna: ${item.color}`,
    String(item.quantity),
    formatRp(item.unitPrice),
    formatRp(item.lineTotal),
  ]);

  autoTable(doc, {
    startY: 80,
    head: [['No', 'Deskripsi Produk / Jasa Sablon', 'Qty', 'Harga Satuan', 'Subtotal']],
    body: bodyRows,
    theme: 'grid',
    headStyles: { fillColor: [24, 24, 27], textColor: [255, 255, 255], fontSize: 9 },
    bodyStyles: { fontSize: 8.8, textColor: [24, 24, 27] },
    columnStyles: {
      0: { cellWidth: 12, halign: 'center' },
      1: { cellWidth: 96 },
      2: { cellWidth: 16, halign: 'center' },
      3: { cellWidth: 30, halign: 'right' },
      4: { cellWidth: 30, halign: 'right' },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 140;
  let summaryY = finalY + 10;

  if (order.sablonDetails?.jenisSablon || order.notes) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text('Catatan Sablon & Produksi:', 14, summaryY);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const sablonText = [
      order.sablonDetails?.jenisBahan ? `Bahan: ${order.sablonDetails.jenisBahan}` : '',
      order.sablonDetails?.jenisSablon ? `Sablon: ${order.sablonDetails.jenisSablon}` : '',
      order.sablonDetails?.posisiSablon?.length ? `Posisi: ${order.sablonDetails.posisiSablon.join(', ')}` : '',
      order.sablonDetails?.ukuranDesain ? `Ukuran Desain: ${order.sablonDetails.ukuranDesain}` : '',
      order.notes ? `Catatan: ${order.notes}` : '',
    ]
      .filter(Boolean)
      .join(' | ');
    const noteLines = doc.splitTextToSize(sablonText, 100);
    doc.text(noteLines, 14, summaryY + 5);
  }

  const drawSummaryRow = (label: string, val: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 10 : 9);
    doc.text(label, 130, summaryY);
    doc.text(val, 196, summaryY, { align: 'right' });
    summaryY += 6;
  };

  drawSummaryRow('Subtotal Produk', formatRp(order.subtotal ?? order.totalAmount));
  if ((order.designCost ?? 0) > 0) drawSummaryRow('Biaya Desain', formatRp(order.designCost || 0));
  if ((order.extraCost ?? 0) > 0) drawSummaryRow('Biaya Tambahan', formatRp(order.extraCost || 0));
  if ((order.shippingCost ?? 0) > 0) drawSummaryRow('Ongkos Kirim', formatRp(order.shippingCost || 0));
  if ((order.discount ?? 0) > 0) drawSummaryRow('Diskon', `- ${formatRp(order.discount || 0)}`);
  drawSummaryRow('TOTAL TAGIHAN', formatRp(order.totalAmount), true);
  drawSummaryRow('DP / Pembayaran Masuk', formatRp(order.paidAmount));
  drawSummaryRow('SISA PEMBAYARAN', formatRp(order.remainingDebt), true);

  // Signature + Stamp block
  const sigBlockY = Math.max(summaryY + 12, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('Pengesahan Resmi,', 152, sigBlockY, { align: 'center' });

  if (capData) {
    doc.addImage(capData, 'PNG', 124, sigBlockY + 2, 28, 28);
  }
  if (ttdData) {
    doc.addImage(ttdData, 'PNG', 140, sigBlockY + 3, 36, 24);
  }

  doc.setFont('helvetica', 'bold');
  doc.text(settings.ownerName || STORE_IDENTITY.owner, 152, sigBlockY + 33, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text('Pemilik — SABLON KAOS CONSPIRACY', 152, sigBlockY + 37.5, { align: 'center' });

  if (mode === 'bloburl') {
    return doc.output('bloburl').toString();
  }
  doc.save(`Invoice-A4-${order.orderNumber}.pdf`);
}

export function exportRowsToExcel(
  filename: string,
  sheetName: string,
  rows: Array<Record<string, string | number>>
) {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, `${filename}.xlsx`);
}

export function exportTableToPdf(
  title: string,
  subtitle: string,
  headers: string[],
  rows: string[][],
  filename: string
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`SABLON KAOS CONSPIRACY — ${title}`, 14, 15);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(subtitle, 14, 21);

  autoTable(doc, {
    startY: 26,
    head: [headers],
    body: rows,
    theme: 'striped',
    headStyles: { fillColor: [24, 24, 27], textColor: [255, 255, 255], fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
  });

  doc.save(`${filename}.pdf`);
}
