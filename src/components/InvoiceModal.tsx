import React, { useState } from 'react';
import { Download, MessageCircle, Printer, X } from 'lucide-react';
import { BRAND_ASSETS, DEFAULT_WHATSAPP_TEMPLATES, STORE_IDENTITY, applyWaTemplate, buildWaUrl, formatRp } from '../lib/constants.ts';
import { generateA4InvoicePdf, generateThermalReceiptPdf } from '../lib/pdfAndExport.ts';
import type { OrderRecord, StoreSettings } from '../types.ts';

interface InvoiceModalProps {
  order: OrderRecord;
  settings: StoreSettings;
  onClose: () => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  order,
  settings,
  onClose,
  onToast,
}) => {
  const [formatMode, setFormatMode] = useState<'a4' | '58mm' | '80mm'>('a4');
  const [downloading, setDownloading] = useState(false);

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      if (formatMode === 'a4') {
        await generateA4InvoicePdf(order, settings, 'download');
      } else {
        await generateThermalReceiptPdf(order, formatMode === '58mm' ? 58 : 80, settings, 'download');
      }
      onToast('success', `PDF ${formatMode.toUpperCase()} berhasil diunduh.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal membuat PDF.');
    } finally {
      setDownloading(false);
    }
  };

  const handlePrintBrowser = () => {
    window.print();
  };

  const handleShareWhatsApp = () => {
    const tpl =
      settings.whatsappTemplates?.kirim_invoice || DEFAULT_WHATSAPP_TEMPLATES.kirim_invoice;
    const msg = applyWaTemplate(tpl, {
      nama: order.customerName,
      nomor_pesanan: order.orderNumber,
      total: formatRp(order.totalAmount),
      dibayar: formatRp(order.paidAmount),
      sisa: formatRp(order.remainingDebt),
      status_pembayaran: order.paymentStatus,
      alamat: order.shippingAddress || '-',
    });
    const url = buildWaUrl(order.customerPhone, msg);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-4xl bg-zinc-900 border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Toolbar */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-zinc-800 bg-zinc-950">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-white">Preview Nota &amp; Invoice</span>
            <span className="text-xs font-mono text-zinc-400">· {order.orderNumber}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-zinc-900 rounded-xl border border-zinc-800">
              {(['a4', '80mm', '58mm'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setFormatMode(m)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    formatMode === m ? 'bg-rose-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {m === 'a4' ? 'Invoice A4' : `Thermal ${m}`}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handlePrintBrowser}
              className="btn-3d px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak</span>
            </button>

            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPdf}
              className="btn-3d px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'Memproses...' : 'Download PDF'}</span>
            </button>

            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="btn-3d px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Kirim WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-zinc-400 hover:text-white hover:bg-zinc-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Document Preview Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-zinc-950/70 flex justify-center">
          <div
            className={`bg-white text-zinc-900 shadow-2xl border border-zinc-200 ${
              formatMode === 'a4'
                ? 'w-full max-w-[760px] p-6 sm:p-10 rounded-lg'
                : formatMode === '80mm'
                  ? 'w-[320px] p-4 font-mono text-xs rounded'
                  : 'w-[240px] p-3 font-mono text-[11px] rounded'
            }`}
          >
            {/* Header */}
            <div
              className={
                formatMode === 'a4'
                  ? 'flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b-2 border-zinc-900'
                  : 'text-center pb-3 border-b border-dashed border-zinc-400 space-y-1'
              }
            >
              <div className={formatMode === 'a4' ? 'flex items-center gap-4' : 'flex flex-col items-center'}>
                <img
                  src={BRAND_ASSETS.adminLogo}
                  alt="Logo CONSPIRACY"
                  className={formatMode === 'a4' ? 'w-16 h-16 rounded-lg object-cover bg-black' : 'w-12 h-12 rounded object-cover bg-black mb-1'}
                />
                <div>
                  <h2 className={formatMode === 'a4' ? 'text-xl font-extrabold tracking-tight text-zinc-950' : 'text-sm font-bold text-zinc-950'}>
                    {settings.storeName || STORE_IDENTITY.name}
                  </h2>
                  <p className="text-[11px] text-zinc-600 leading-snug">
                    {settings.address || STORE_IDENTITY.address}
                  </p>
                  <p className="text-[11px] text-zinc-600">
                    Kode Pos: {settings.postalCode || STORE_IDENTITY.postalCode} · WA: {STORE_IDENTITY.phoneDisplay}
                  </p>
                </div>
              </div>

              <div className={formatMode === 'a4' ? 'sm:text-right' : 'pt-2 text-left text-[11px]'}>
                <p className="text-base font-extrabold text-rose-600 tracking-wide">
                  {formatMode === 'a4' ? 'INVOICE RESMI' : 'NOTA TRANSAKSI'}
                </p>
                <p className="font-mono font-bold text-zinc-900">{order.orderNumber}</p>
                <p className="text-xs text-zinc-600">
                  Tanggal: {order.orderDate || (order.createdAt ? order.createdAt.slice(0, 10) : '-')}
                </p>
              </div>
            </div>

            {/* Customer */}
            <div className="py-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs border-b border-zinc-200">
              <div>
                <p className="font-bold text-zinc-500 uppercase tracking-wider text-[10px]">Pelanggan</p>
                <p className="font-bold text-zinc-900 text-sm">{order.customerName}</p>
                <p className="text-zinc-600">WA: {order.customerPhone}</p>
                {order.shippingAddress && <p className="text-zinc-600 mt-0.5">{order.shippingAddress}</p>}
              </div>
              <div className={formatMode === 'a4' ? 'sm:text-right' : ''}>
                <p className="font-bold text-zinc-500 uppercase tracking-wider text-[10px]">Status</p>
                <p className="font-semibold text-zinc-900">Produksi: {order.status}</p>
                <p className="font-semibold text-zinc-900">Pembayaran: {order.paymentStatus}</p>
                {order.dueDate && <p className="text-zinc-600">Target Selesai: {order.dueDate}</p>}
              </div>
            </div>

            {/* Items */}
            <div className="py-4">
              {formatMode === 'a4' ? (
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-zinc-900 text-white">
                      <th className="p-2.5 text-left">Produk / Jasa</th>
                      <th className="p-2.5 text-center">Qty</th>
                      <th className="p-2.5 text-right">Harga</th>
                      <th className="p-2.5 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((it, idx) => (
                      <tr key={idx} className="border-b border-zinc-200">
                        <td className="p-2.5">
                          <p className="font-semibold text-zinc-900">{it.name}</p>
                          <p className="text-[11px] text-zinc-500">
                            Ukuran: {it.size} · Lengan: {it.sleeveType} · Warna: {it.color}
                          </p>
                        </td>
                        <td className="p-2.5 text-center tabular-nums">{it.quantity}</td>
                        <td className="p-2.5 text-right tabular-nums">{formatRp(it.unitPrice)}</td>
                        <td className="p-2.5 text-right font-semibold tabular-nums">{formatRp(it.lineTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="space-y-2 border-b border-dashed border-zinc-400 pb-3">
                  {order.items.map((it, idx) => (
                    <div key={idx}>
                      <p className="font-bold text-zinc-900">
                        {it.name} ({it.size}/{it.sleeveType}/{it.color})
                      </p>
                      <div className="flex justify-between text-zinc-700">
                        <span>
                          {it.quantity} x {formatRp(it.unitPrice)}
                        </span>
                        <span className="font-semibold">{formatRp(it.lineTotal)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Totals */}
            <div className="flex flex-col items-end gap-1.5 text-xs pt-2 border-t border-zinc-200">
              {(order.designCost ?? 0) > 0 && (
                <div className="flex justify-between w-full max-w-xs">
                  <span className="text-zinc-600">Biaya Desain</span>
                  <span className="tabular-nums">{formatRp(order.designCost || 0)}</span>
                </div>
              )}
              {(order.extraCost ?? 0) > 0 && (
                <div className="flex justify-between w-full max-w-xs">
                  <span className="text-zinc-600">Biaya Tambahan</span>
                  <span className="tabular-nums">{formatRp(order.extraCost || 0)}</span>
                </div>
              )}
              {(order.shippingCost ?? 0) > 0 && (
                <div className="flex justify-between w-full max-w-xs">
                  <span className="text-zinc-600">Ongkos Kirim</span>
                  <span className="tabular-nums">{formatRp(order.shippingCost || 0)}</span>
                </div>
              )}
              {(order.discount ?? 0) > 0 && (
                <div className="flex justify-between w-full max-w-xs text-rose-600">
                  <span>Diskon</span>
                  <span className="tabular-nums">- {formatRp(order.discount || 0)}</span>
                </div>
              )}
              <div className="flex justify-between w-full max-w-xs font-bold text-sm pt-1 border-t border-zinc-300">
                <span>Total Tagihan</span>
                <span className="tabular-nums">{formatRp(order.totalAmount)}</span>
              </div>
              <div className="flex justify-between w-full max-w-xs text-emerald-700 font-semibold">
                <span>DP / Dibayar</span>
                <span className="tabular-nums">{formatRp(order.paidAmount)}</span>
              </div>
              <div className="flex justify-between w-full max-w-xs font-bold text-rose-600">
                <span>Sisa Pembayaran</span>
                <span className="tabular-nums">{formatRp(order.remainingDebt)}</span>
              </div>
            </div>

            {/* Official Signature & Store Stamp */}
            <div className="mt-8 pt-4 border-t border-zinc-200 flex justify-end">
              <div className="text-center w-52">
                <p className="text-xs text-zinc-600 mb-1">Pengesahan Resmi,</p>
                <div className="relative h-20 flex items-center justify-center">
                  <img
                    src={BRAND_ASSETS.stamp}
                    alt="Cap Resmi SABLON KAOS CONSPIRACY"
                    className="w-20 h-20 object-contain opacity-90 -ml-10"
                  />
                  <img
                    src={BRAND_ASSETS.signature}
                    alt="Tanda Tangan Dewa Berlin"
                    className="w-28 h-16 object-contain -ml-6"
                  />
                </div>
                <p className="text-xs font-bold text-zinc-950 border-t border-zinc-300 pt-1">
                  {settings.ownerName || STORE_IDENTITY.owner}
                </p>
                <p className="text-[10px] text-zinc-500">Pemilik {STORE_IDENTITY.name}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
