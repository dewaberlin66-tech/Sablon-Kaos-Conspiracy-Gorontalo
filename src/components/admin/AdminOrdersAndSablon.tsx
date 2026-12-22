import React, { useMemo, useState } from 'react';
import {
  Download,
  FileText,
  MessageCircle,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Wallet,
} from 'lucide-react';
import {
  DEFAULT_WHATSAPP_TEMPLATES,
  ORDER_STATUS_LIST,
  SABLON_POSITIONS,
  SIZE_OPTIONS,
  applyWaTemplate,
  buildWaUrl,
  computeVariantPrice,
  formatRp,
  isSafeUrl,
} from '../../lib/constants.ts';
import {
  deleteDocSafe,
  recordOrderPayment,
  saveOrderWithAccounting,
  todayIsoDate,
  updateOrderStatus,
  uploadDesignFile,
} from '../../lib/storeService.ts';
import type {
  CustomerRecord,
  OrderItem,
  OrderRecord,
  OrderStatus,
  PaymentRecord,
  ProductItem,
  SizeCode,
  StoreSettings,
} from '../../types.ts';

interface AdminOrdersAndSablonProps {
  orders: OrderRecord[];
  products: ProductItem[];
  customers: CustomerRecord[];
  payments: PaymentRecord[];
  settings: StoreSettings;
  actorName: string;
  onPreviewInvoice: (order: OrderRecord) => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const AdminOrdersAndSablon: React.FC<AdminOrdersAndSablonProps> = ({
  orders,
  products,
  customers,
  payments,
  settings,
  actorName,
  onPreviewInvoice,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');
  const [showForm, setShowForm] = useState(false);
  const [editingOrder, setEditingOrder] = useState<OrderRecord | null>(null);
  const [paymentModalOrder, setPaymentModalOrder] = useState<OrderRecord | null>(null);

  // Order form states
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [orderDate, setOrderDate] = useState(todayIsoDate());
  const [dueDate, setDueDate] = useState('');

  // Product item builder
  const [selectedProdId, setSelectedProdId] = useState('');
  const [itemSize, setItemSize] = useState<SizeCode>('L');
  const [itemSleeve, setItemSleeve] = useState('Pendek');
  const [itemColor, setItemColor] = useState('Hitam');
  const [itemQty, setItemQty] = useState(1);
  const [itemUnitPrice, setItemUnitPrice] = useState(0);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);

  // Sablon details
  const [jenisBahan, setJenisBahan] = useState('Cotton Combed 24s');
  const [jenisSablon, setJenisSablon] = useState('Sablon DTF Premium');
  const [posisiSablon, setPosisiSablon] = useState<string[]>(['Depan']);
  const [ukuranDesain, setUkuranDesain] = useState('A3 (29x42 cm)');
  const [designFileUrl, setDesignFileUrl] = useState('');
  const [designFileName, setDesignFileName] = useState('');
  const [uploadingDesign, setUploadingDesign] = useState(false);
  const [aiAdvice, setAiAdvice] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);

  // Financial & status
  const [designCost, setDesignCost] = useState(0);
  const [extraCost, setExtraCost] = useState(0);
  const [shippingCost, setShippingCost] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [initialDp, setInitialDp] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('Tunai');
  const [orderStatus, setOrderStatus] = useState<OrderStatus>('Diproses');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Payment modal states
  const [payType, setPayType] = useState<PaymentRecord['type']>('Pelunasan');
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState('Transfer Bank');
  const [payNote, setPayNote] = useState('');

  // WhatsApp template selector
  const [waOrder, setWaOrder] = useState<OrderRecord | null>(null);
  const [waTemplateKey, setWaTemplateKey] = useState('konfirmasi_pesanan');

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      const matchStatus = statusFilter === 'Semua' || o.status === statusFilter;
      const matchQ =
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.includes(q);
      return matchStatus && matchQ;
    });
  }, [orders, search, statusFilter]);

  const subtotal = useMemo(
    () => orderItems.reduce((sum, it) => sum + it.lineTotal, 0),
    [orderItems]
  );
  const grandTotal = Math.max(0, subtotal + designCost + extraCost + shippingCost - discount);

  const resetForm = () => {
    setEditingOrder(null);
    setSelectedCustomerId('');
    setCustomerName('');
    setCustomerPhone('');
    setShippingAddress('');
    setOrderDate(todayIsoDate());
    setDueDate('');
    setOrderItems([]);
    setJenisBahan('Cotton Combed 24s');
    setJenisSablon('Sablon DTF Premium');
    setPosisiSablon(['Depan']);
    setUkuranDesain('A3 (29x42 cm)');
    setDesignFileUrl('');
    setDesignFileName('');
    setAiAdvice('');
    setDesignCost(0);
    setExtraCost(0);
    setShippingCost(0);
    setDiscount(0);
    setInitialDp(0);
    setPaymentMethod('Tunai');
    setOrderStatus('Diproses');
    setNotes('');
  };

  const openEditOrder = (order: OrderRecord) => {
    setEditingOrder(order);
    setSelectedCustomerId(order.customerId || '');
    setCustomerName(order.customerName);
    setCustomerPhone(order.customerPhone);
    setShippingAddress(order.shippingAddress || '');
    setOrderDate(order.orderDate || todayIsoDate());
    setDueDate(order.dueDate || '');
    setOrderItems(order.items);
    setJenisBahan(order.sablonDetails?.jenisBahan || 'Cotton Combed 24s');
    setJenisSablon(order.sablonDetails?.jenisSablon || 'Sablon DTF Premium');
    setPosisiSablon(order.sablonDetails?.posisiSablon || ['Depan']);
    setUkuranDesain(order.sablonDetails?.ukuranDesain || 'A3');
    setDesignFileUrl(order.designFileUrl || '');
    setDesignFileName(order.designFileName || '');
    setDesignCost(order.designCost || 0);
    setExtraCost(order.extraCost || 0);
    setShippingCost(order.shippingCost || 0);
    setDiscount(order.discount || 0);
    setInitialDp(order.paidAmount || 0);
    setPaymentMethod(order.paymentMethod || 'Tunai');
    setOrderStatus(order.status);
    setNotes(order.notes || '');
    setShowForm(true);
  };

  const handleSelectProduct = (prodId: string) => {
    setSelectedProdId(prodId);
    const p = products.find((x) => x.id === prodId);
    if (p) {
      const firstSleeve = p.sleeveTypes?.[0] || 'Pendek';
      const firstColor = p.colors?.[0] || 'Hitam';
      setItemSleeve(firstSleeve);
      setItemColor(firstColor);
      const { finalUnitPrice } = computeVariantPrice(p, itemSize, firstSleeve);
      setItemUnitPrice(finalUnitPrice);
    }
  };

  const handleVariantChange = (newSize: SizeCode, newSleeve: string) => {
    setItemSize(newSize);
    setItemSleeve(newSleeve);
    const p = products.find((x) => x.id === selectedProdId);
    if (p) {
      const { finalUnitPrice } = computeVariantPrice(p, newSize, newSleeve);
      setItemUnitPrice(finalUnitPrice);
    }
  };

  const handleAddItem = () => {
    const p = products.find((x) => x.id === selectedProdId);
    if (!p) {
      onToast('error', 'Pilih produk/jasa terlebih dahulu.');
      return;
    }
    if (itemQty < 1) return;
    const lineTotal = Math.round(itemQty * itemUnitPrice);
    setOrderItems((prev) => [
      ...prev,
      {
        productId: p.id,
        sku: p.sku,
        name: p.name,
        imageUrl: p.imageUrl,
        size: itemSize,
        sleeveType: itemSleeve,
        color: itemColor,
        quantity: itemQty,
        unitPrice: itemUnitPrice,
        lineTotal,
      },
    ]);
  };

  const handleUploadDesign = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDesign(true);
    try {
      const maxMb = settings.maxDesignFileSizeMb || 10;
      const res = await uploadDesignFile(file, 'designs/admin', maxMb);
      setDesignFileUrl(res.url);
      setDesignFileName(res.fileName);
      onToast('success', `File desain "${res.fileName}" berhasil diunggah.`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal upload desain ke Storage.');
    } finally {
      setUploadingDesign(false);
    }
  };

  const handleAskAiConsultant = async () => {
    setLoadingAi(true);
    try {
      const totalQty = orderItems.reduce((s, i) => s + i.quantity, 0) || itemQty;
      const res = await fetch('/api/ai/design-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: `${jenisSablon} - ${notes || 'Sablon kaos custom'} (${ukuranDesain})`,
          quantity: totalQty,
          fabricColor: itemColor,
        }),
      });
      const data = await res.json();
      if (data.available && data.summary) {
        setAiAdvice(data.summary);
      } else if (data.recommendation) {
        setAiAdvice(
          `Rekomendasi Teknis: ${data.recommendation.method}. Bahan: ${data.recommendation.fabricSuggestion}. Estimasi pengerjaan: ±${data.recommendation.estimatedLeadDays} hari. Tips: ${data.recommendation.tips}`
        );
      }
    } catch {
      onToast('error', 'Konsultan AI tidak tersedia saat ini.');
    } finally {
      setLoadingAi(false);
    }
  };

  const handleSaveOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName.trim() || !customerPhone.trim()) {
      onToast('error', 'Nama pelanggan dan nomor HP wajib diisi.');
      return;
    }
    if (orderItems.length === 0) {
      onToast('error', 'Tambahkan minimal 1 produk/jasa pesanan.');
      return;
    }

    setSaving(true);
    try {
      const validateRes = await fetch('/api/orders/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: editingOrder?.idempotencyKey || `adm_${Date.now()}`,
          items: orderItems,
          designCost,
          extraCost,
          shippingCost,
          discount,
        }),
      });
      const validated = await validateRes.json();
      if (!validated.valid) {
        throw new Error(validated.error || 'Validasi server gagal.');
      }

      const paid = editingOrder ? editingOrder.paidAmount : Math.min(validated.totalAmount, Math.max(0, initialDp));
      const remaining = Math.max(0, validated.totalAmount - paid);
      const payStatus =
        paid <= 0
          ? 'Belum Dibayar'
          : remaining === 0
            ? 'Lunas'
            : 'DP';

      await saveOrderWithAccounting({
        order: {
          id: editingOrder?.id,
          orderNumber: editingOrder?.orderNumber || validated.orderNumber,
          source: editingOrder?.source || 'admin',
          customerId: selectedCustomerId,
          customerUid: editingOrder?.customerUid || '',
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          customerEmail: editingOrder?.customerEmail || '',
          shippingAddress: shippingAddress.trim(),
          orderDate,
          dueDate,
          items: orderItems,
          sablonDetails: {
            jenisBahan,
            jenisSablon,
            posisiSablon,
            ukuranDesain,
            warnaKaos: itemColor,
          },
          designFileUrl,
          designFileName,
          designCost,
          extraCost,
          shippingCost,
          discount,
          subtotal: validated.subtotal,
          totalAmount: validated.totalAmount,
          paidAmount: paid,
          remainingDebt: remaining,
          paymentMethod,
          paymentStatus: editingOrder ? editingOrder.paymentStatus : payStatus,
          status: orderStatus,
          notes: notes.trim(),
          idempotencyKey: editingOrder?.idempotencyKey || `adm_${Date.now()}`,
          createdAt: editingOrder?.createdAt,
        },
        initialPaymentMethod: paymentMethod,
        actorName,
        deductStock: !editingOrder,
      });

      onToast('success', editingOrder ? 'Pesanan berhasil diperbarui.' : 'Pesanan baru berhasil disimpan.');
      setShowForm(false);
      resetForm();
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan pesanan.');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalOrder || payAmount <= 0) return;
    setSaving(true);
    try {
      await recordOrderPayment({
        order: paymentModalOrder,
        type: payType,
        amount: payAmount,
        method: payMethod,
        note: payNote,
        actorName,
      });
      onToast('success', `Pembayaran ${payType} berhasil dicatat ke kas.`);
      setPaymentModalOrder(null);
      setPayAmount(0);
      setPayNote('');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal mencatat pembayaran.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendWa = () => {
    if (!waOrder) return;
    const tpl =
      settings.whatsappTemplates?.[waTemplateKey] ||
      DEFAULT_WHATSAPP_TEMPLATES[waTemplateKey] ||
      DEFAULT_WHATSAPP_TEMPLATES.konfirmasi_pesanan;
    const msg = applyWaTemplate(tpl, {
      nama: waOrder.customerName,
      nomor_pesanan: waOrder.orderNumber,
      total: formatRp(waOrder.totalAmount),
      dibayar: formatRp(waOrder.paidAmount),
      sisa: formatRp(waOrder.remainingDebt),
      status_pembayaran: waOrder.paymentStatus,
      alamat: waOrder.shippingAddress || '-',
    });
    window.open(buildWaUrl(waOrder.customerPhone, msg), '_blank', 'noopener,noreferrer');
    setWaOrder(null);
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Pemesanan Sablon &amp; Transaksi Toko</h2>
          <p className="text-xs text-zinc-400">Terintegrasi otomatis dengan pesanan dari Toko Online Customer.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            resetForm();
            setShowForm(true);
          }}
          className="btn-3d px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Buat Pesanan Sablon Baru</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor pesanan, nama pelanggan, atau WA..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:outline-none focus:border-rose-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium text-zinc-200"
        >
          <option value="Semua">Semua Status</option>
          {ORDER_STATUS_LIST.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Orders List */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
        {filteredOrders.length === 0 ? (
          <div className="p-8 text-center text-sm text-zinc-500">
            Belum ada pesanan yang sesuai filter. Klik "Buat Pesanan Sablon Baru" atau tunggu pesanan dari Customer.
          </div>
        ) : (
          <div className="divide-y divide-zinc-800">
            {filteredOrders.map((o) => {
              const orderPayments = payments.filter((p) => p.orderId === o.id);
              return (
                <div key={o.id} className="p-4 sm:p-5 hover:bg-zinc-800/30 transition-colors space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-rose-400">{o.orderNumber}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-zinc-400">{o.source === 'customer' ? 'Toko Online' : 'Kasir Admin'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-zinc-400">{o.orderDate || o.createdAt?.slice(0, 10)}</span>
                        {o.dueDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-400">Target: {o.dueDate}</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-white">
                        {o.customerName} <span className="text-zinc-400 font-normal">({o.customerPhone})</span>
                      </h3>
                      <p className="text-xs text-zinc-400">
                        {o.items.map((it) => `${it.name} (${it.size}/${it.sleeveType} x${it.quantity})`).join(', ')}
                      </p>
                      {o.designFileUrl && isSafeUrl(o.designFileUrl) && (
                        <a
                          href={o.designFileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:underline pt-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download File Desain ({o.designFileName || 'Desain'})</span>
                        </a>
                      )}
                    </div>

                    <div className="text-right space-y-1">
                      <p className="text-sm font-extrabold text-white tabular-nums">{formatRp(o.totalAmount)}</p>
                      <p className="text-xs text-emerald-400 tabular-nums">
                        Dibayar: {formatRp(o.paidAmount)} ({o.paymentStatus})
                      </p>
                      {o.remainingDebt > 0 && (
                        <p className="text-xs text-rose-400 font-semibold tabular-nums">
                          Sisa Piutang: {formatRp(o.remainingDebt)}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800/80">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-zinc-400">Status:</span>
                      <select
                        value={o.status}
                        onChange={(e) => updateOrderStatus(o, e.target.value as OrderStatus, actorName)}
                        className="px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-700 text-xs font-semibold text-white"
                      >
                        {ORDER_STATUS_LIST.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                      {orderPayments.length > 0 && (
                        <span className="text-[11px] text-zinc-500">
                          ({orderPayments.length} riwayat bayar)
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentModalOrder(o);
                          setPayAmount(o.remainingDebt > 0 ? o.remainingDebt : 0);
                          setPayType(o.paidAmount === 0 ? 'DP' : 'Pelunasan');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-700/50 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        <span>Bayar / DP</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onPreviewInvoice(o)}
                        className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <FileText className="w-3.5 h-3.5 text-rose-400" />
                        <span>Nota / Invoice</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setWaOrder(o)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditOrder(o)}
                        className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteDocSafe('orders', o.id);
                          onToast('info', `Pesanan ${o.orderNumber} dihapus.`);
                        }}
                        className="p-1.5 rounded-lg bg-zinc-800 hover:bg-rose-900/60 text-zinc-400 hover:text-rose-300"
                        title="Hapus Pesanan"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Create/Edit Sablon Order Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 overflow-y-auto">
          <form
            onSubmit={handleSaveOrder}
            className="w-full max-w-4xl bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-5 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-base font-bold text-white">
                {editingOrder ? `Edit Pesanan ${editingOrder.orderNumber}` : 'Formulir Pemesanan Sablon Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="text-xs text-zinc-400 hover:text-white"
              >
                Tutup
              </button>
            </div>

            {/* Customer Info */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Pilih Pelanggan Terdaftar</label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => {
                    const cId = e.target.value;
                    setSelectedCustomerId(cId);
                    const found = customers.find((c) => c.id === cId);
                    if (found) {
                      setCustomerName(found.name);
                      setCustomerPhone(found.phone);
                      setShippingAddress(found.address || '');
                    }
                  }}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                >
                  <option value="">-- Pelanggan Baru / Manual --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Nama Pelanggan *</label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Nomor HP/WhatsApp *</label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-1">
                <label className="block text-xs text-zinc-400 mb-1">Tanggal Pemesanan</label>
                <input
                  type="date"
                  value={orderDate}
                  onChange={(e) => setOrderDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-xs text-zinc-400 mb-1">Target Selesai</label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
              </div>
              <div className="sm:col-span-1">
                <label className="block text-xs text-zinc-400 mb-1">Alamat Pengiriman</label>
                <input
                  type="text"
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="Alamat lengkap / Ambil di toko"
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
              </div>
            </div>

            {/* Item Builder */}
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
              <p className="text-xs font-bold text-white">Tambah Item Produk / Jasa Sablon</p>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                <div className="col-span-2">
                  <select
                    value={selectedProdId}
                    onChange={(e) => handleSelectProduct(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
                  >
                    <option value="">-- Pilih Produk / Jasa --</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (Stok: {p.stock})
                      </option>
                    ))}
                  </select>
                </div>
                <select
                  value={itemSize}
                  onChange={(e) => handleVariantChange(e.target.value as SizeCode, itemSleeve)}
                  className="px-2.5 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
                >
                  {SIZE_OPTIONS.map((s) => (
                    <option key={s} value={s}>Size {s}</option>
                  ))}
                </select>
                <select
                  value={itemSleeve}
                  onChange={(e) => handleVariantChange(itemSize, e.target.value)}
                  className="px-2.5 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
                >
                  <option value="Pendek">Lengan Pendek</option>
                  <option value="Panjang">Lengan Panjang</option>
                  <option value="Raglan">Raglan</option>
                </select>
                <input
                  type="text"
                  value={itemColor}
                  onChange={(e) => setItemColor(e.target.value)}
                  placeholder="Warna"
                  className="px-2.5 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white"
                />
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    value={itemQty}
                    onChange={(e) => setItemQty(Math.max(1, Number(e.target.value)))}
                    className="w-16 px-2 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white text-center"
                  />
                  <button
                    type="button"
                    onClick={handleAddItem}
                    className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
                  >
                    + Item
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-3 text-xs">
                <span className="text-zinc-400">Harga Satuan (Rp):</span>
                <input
                  type="number"
                  min={0}
                  value={itemUnitPrice}
                  onChange={(e) => setItemUnitPrice(Math.max(0, Number(e.target.value)))}
                  className="w-36 px-3 py-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-white font-mono"
                />
              </div>

              {orderItems.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-zinc-800">
                  {orderItems.map((it, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs bg-zinc-900 px-3 py-2 rounded-lg">
                      <span className="text-zinc-200">
                        {it.name} ({it.size}/{it.sleeveType}/{it.color}) — {it.quantity} x {formatRp(it.unitPrice)}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-white tabular-nums">{formatRp(it.lineTotal)}</span>
                        <button
                          type="button"
                          onClick={() => setOrderItems((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-rose-400 hover:text-rose-300"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sablon Details & File Upload */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Jenis Bahan</label>
                <input
                  type="text"
                  value={jenisBahan}
                  onChange={(e) => setJenisBahan(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Jenis Sablon</label>
                <input
                  type="text"
                  value={jenisSablon}
                  onChange={(e) => setJenisSablon(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1">Ukuran Desain</label>
                <input
                  type="text"
                  value={ukuranDesain}
                  onChange={(e) => setUkuranDesain(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Posisi Sablon</label>
              <div className="flex flex-wrap gap-2">
                {SABLON_POSITIONS.map((pos) => {
                  const active = posisiSablon.includes(pos);
                  return (
                    <button
                      key={pos}
                      type="button"
                      onClick={() =>
                        setPosisiSablon((prev) =>
                          prev.includes(pos) ? prev.filter((x) => x !== pos) : [...prev, pos]
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                        active
                          ? 'bg-rose-600 border-rose-500 text-white'
                          : 'bg-zinc-950 border-zinc-800 text-zinc-400'
                      }`}
                    >
                      {pos}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
              <div className="space-y-2">
                <label className="block text-xs text-zinc-400">
                  Upload File Desain (JPG, PNG, PDF, SVG — Maks {settings.maxDesignFileSizeMb || 10} MB)
                </label>
                <label className="cursor-pointer flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-950 border border-dashed border-zinc-700 hover:border-rose-500 text-xs text-zinc-300">
                  <Upload className="w-4 h-4 text-rose-400" />
                  <span>{uploadingDesign ? 'Mengunggah...' : designFileName || 'Pilih File Desain'}</span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf,.svg,.webp,.ai,.cdr,.psd"
                    onChange={handleUploadDesign}
                    className="hidden"
                  />
                </label>
                {designFileUrl && isSafeUrl(designFileUrl) && (
                  <p className="text-[11px] text-emerald-400 truncate">Terunggah: {designFileName}</p>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs text-zinc-400">Catatan Khusus Produksi</label>
                  <button
                    type="button"
                    disabled={loadingAi}
                    onClick={handleAskAiConsultant}
                    className="text-[11px] text-sky-400 hover:underline inline-flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{loadingAi ? 'Menganalisa...' : 'Saran Teknik Sablon'}</span>
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
                {aiAdvice && (
                  <p className="text-[11px] text-sky-200 bg-sky-950/50 border border-sky-800 rounded-lg p-2">
                    {aiAdvice}
                  </p>
                )}
              </div>
            </div>

            {/* Financials */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 pt-2 border-t border-zinc-800">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Biaya Desain</label>
                <input type="number" min={0} value={designCost} onChange={(e) => setDesignCost(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Biaya Tambahan</label>
                <input type="number" min={0} value={extraCost} onChange={(e) => setExtraCost(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Ongkos Kirim</label>
                <input type="number" min={0} value={shippingCost} onChange={(e) => setShippingCost(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Diskon</label>
                <input type="number" min={0} value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              </div>
              {!editingOrder && (
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">DP / Bayar Awal</label>
                  <input type="number" min={0} value={initialDp} onChange={(e) => setInitialDp(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
                </div>
              )}
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Status Awal</label>
                <select value={orderStatus} onChange={(e) => setOrderStatus(e.target.value as OrderStatus)} className="w-full px-2.5 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white">
                  {ORDER_STATUS_LIST.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-zinc-800">
              <div className="text-sm font-bold text-white">
                Total Tagihan: <span className="text-rose-400 font-mono">{formatRp(grandTotal)}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2.5 rounded-xl bg-zinc-800 text-xs font-semibold text-zinc-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-3d px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Pesanan'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Payment Modal */}
      {paymentModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <form
            onSubmit={handleRecordPaymentSubmit}
            className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-white">
              Catat Pembayaran — {paymentModalOrder.orderNumber}
            </h3>
            <div className="text-xs text-zinc-400 space-y-1 bg-zinc-950 p-3 rounded-xl border border-zinc-800">
              <p>Total Tagihan: <strong className="text-white">{formatRp(paymentModalOrder.totalAmount)}</strong></p>
              <p>Sudah Dibayar: <strong className="text-emerald-400">{formatRp(paymentModalOrder.paidAmount)}</strong></p>
              <p>Sisa Tagihan: <strong className="text-rose-400">{formatRp(paymentModalOrder.remainingDebt)}</strong></p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Jenis Pembayaran</label>
                <select
                  value={payType}
                  onChange={(e) => setPayType(e.target.value as PaymentRecord['type'])}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                >
                  <option value="DP">DP (Uang Muka)</option>
                  <option value="Cicilan">Cicilan</option>
                  <option value="Pelunasan">Pelunasan Sisa</option>
                  <option value="Refund">Pengembalian Dana (Refund)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Metode</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                >
                  <option value="Tunai">Tunai</option>
                  <option value="Transfer Bank">Transfer Bank</option>
                  <option value="QRIS">QRIS</option>
                  <option value="E-Wallet">E-Wallet</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Nominal (Rp)</label>
              <input
                type="number"
                min={1}
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
                required
                className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Keterangan</label>
              <input
                type="text"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
                placeholder="Mis. Transfer BRI a.n. pelanggan"
                className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              />
            </div>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPaymentModalOrder(null)}
                className="flex-1 py-2.5 rounded-xl bg-zinc-800 text-xs font-semibold text-zinc-300"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="btn-3d flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white"
              >
                Simpan Pembayaran
              </button>
            </div>
          </form>
        </div>
      )}

      {/* WhatsApp Template Modal */}
      {waOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-white">Kirim Pesan WhatsApp ke {waOrder.customerName}</h3>
            <p className="text-xs text-zinc-400">
              Pesan akan dibuka di WhatsApp (`wa.me`) ke nomor {waOrder.customerPhone}. Anda tetap perlu menekan tombol Kirim pada aplikasi WhatsApp.
            </p>
            <div>
              <label className="block text-xs text-zinc-300 mb-1">Pilih Template Pesan</label>
              <select
                value={waTemplateKey}
                onChange={(e) => setWaTemplateKey(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              >
                <option value="konfirmasi_pesanan">1. Konfirmasi Pesanan</option>
                <option value="pesanan_diterima">2. Informasi Pesanan Diterima</option>
                <option value="info_pembayaran">3. Informasi Pembayaran</option>
                <option value="pengingat_pembayaran">4. Pengingat Pembayaran</option>
                <option value="pesanan_diproses">5. Informasi Pesanan Diproses</option>
                <option value="pesanan_selesai">6. Informasi Pesanan Selesai</option>
                <option value="info_pengiriman">7. Informasi Pengiriman</option>
                <option value="kirim_invoice">8. Pengiriman Invoice &amp; Nota</option>
              </select>
            </div>
            <div className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-300 whitespace-pre-wrap">
              {applyWaTemplate(
                settings.whatsappTemplates?.[waTemplateKey] || DEFAULT_WHATSAPP_TEMPLATES[waTemplateKey],
                {
                  nama: waOrder.customerName,
                  nomor_pesanan: waOrder.orderNumber,
                  total: formatRp(waOrder.totalAmount),
                  dibayar: formatRp(waOrder.paidAmount),
                  sisa: formatRp(waOrder.remainingDebt),
                  status_pembayaran: waOrder.paymentStatus,
                  alamat: waOrder.shippingAddress || '-',
                }
              )}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setWaOrder(null)}
                className="flex-1 py-2.5 rounded-xl bg-zinc-800 text-xs font-semibold text-zinc-300"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSendWa}
                className="btn-3d flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Buka WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
