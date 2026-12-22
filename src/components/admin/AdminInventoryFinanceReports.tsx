import React, { useMemo, useState } from 'react';
import { doc, updateDoc } from 'firebase/firestore';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import {
  Download,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  BRAND_ASSETS,
  DEFAULT_WHATSAPP_TEMPLATES,
  formatRp,
} from '../../lib/constants.ts';
import { auth, db } from '../../lib/firebase.ts';
import { exportRowsToExcel, exportTableToPdf } from '../../lib/pdfAndExport.ts';
import {
  adjustProductStock,
  deleteDocSafe,
  recordSupplierPurchase,
  saveAdminAccount,
  saveBanner,
  saveCashTransaction,
  saveStoreSettings,
  saveSupplier,
  todayIsoDate,
} from '../../lib/storeService.ts';
import type {
  ActivityLog,
  AdminAccount,
  Banner,
  CashTransaction,
  CustomerRecord,
  InventoryMovement,
  OrderRecord,
  PasswordResetRequest,
  PaymentRecord,
  ProductCost,
  ProductItem,
  PurchaseRecord,
  StoreSettings,
  Supplier,
} from '../../types.ts';

interface AdminInventoryFinanceReportsProps {
  section: 'inventory' | 'finance' | 'reports' | 'settings';
  products: ProductItem[];
  productCosts: ProductCost[];
  suppliers: Supplier[];
  purchases: PurchaseRecord[];
  movements: InventoryMovement[];
  cashTransactions: CashTransaction[];
  orders: OrderRecord[];
  payments: PaymentRecord[];
  customers: CustomerRecord[];
  banners: Banner[];
  admins: AdminAccount[];
  resetRequests: PasswordResetRequest[];
  activityLogs: ActivityLog[];
  settings: StoreSettings;
  actorName: string;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const AdminInventoryFinanceReports: React.FC<AdminInventoryFinanceReportsProps> = ({
  section,
  products,
  productCosts,
  suppliers,
  purchases,
  movements,
  cashTransactions,
  orders,
  payments,
  customers,
  banners,
  admins,
  resetRequests,
  activityLogs,
  settings,
  actorName,
  onToast,
}) => {
  // Inventory & Supplier states
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supAddr, setSupAddr] = useState('');
  const [supCat, setSupCat] = useState('Kaos Polos & Kain');

  const [purSupplierId, setPurSupplierId] = useState('');
  const [purProductId, setPurProductId] = useState('');
  const [purItemName, setPurItemName] = useState('');
  const [purQty, setPurQty] = useState(10);
  const [purUnitCost, setPurUnitCost] = useState(35000);
  const [purPayStatus, setPurPayStatus] = useState<'Lunas' | 'Hutang'>('Lunas');

  const [adjProdId, setAdjProdId] = useState('');
  const [adjNewStock, setAdjNewStock] = useState(0);
  const [adjReason, setAdjReason] = useState('');

  // Cash Transaction states
  const [cashDate, setCashDate] = useState(todayIsoDate());
  const [cashType, setCashType] = useState<'masuk' | 'keluar'>('keluar');
  const [cashCat, setCashCat] = useState('Listrik');
  const [cashAmount, setCashAmount] = useState(0);
  const [cashDesc, setCashDesc] = useState('');
  const [cashMethod, setCashMethod] = useState('Tunai');

  // Report filters
  const [repFrom, setRepFrom] = useState(`${todayIsoDate().slice(0, 7)}-01`);
  const [repTo, setRepTo] = useState(todayIsoDate());

  // Settings states
  const [editSettings, setEditSettings] = useState<StoreSettings>(settings);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerSub, setBannerSub] = useState('');
  const [bannerImg, setBannerImg] = useState<string>(BRAND_ASSETS.heroBanner);
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminName, setNewAdminName] = useState('Ayu Ari');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPhone, setNewAdminPhone] = useState('');
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');

  const costMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of productCosts) map.set(c.productId, c.costPrice);
    return map;
  }, [productCosts]);

  const financeSummary = useMemo(() => {
    const totalIn = cashTransactions.filter((t) => t.type === 'masuk').reduce((s, t) => s + t.amount, 0);
    const totalOut = cashTransactions.filter((t) => t.type === 'keluar').reduce((s, t) => s + t.amount, 0);
    const cashBalance = totalIn - totalOut;
    const validOrders = orders.filter((o) => o.status !== 'Dibatalkan');
    const omzet = validOrders.reduce((s, o) => s + o.totalAmount, 0);
    const piutang = validOrders.reduce((s, o) => s + Math.max(0, o.remainingDebt), 0);

    let cogs = 0;
    for (const o of validOrders) {
      for (const it of o.items) {
        cogs += (costMap.get(it.productId) || 0) * it.quantity;
      }
    }
    const opEx = cashTransactions
      .filter((t) => t.type === 'keluar' && t.category !== 'Pembelian Bahan')
      .reduce((s, t) => s + t.amount, 0);
    const grossProfit = omzet - cogs;
    const netProfit = grossProfit - opEx;

    return { totalIn, totalOut, cashBalance, omzet, piutang, cogs, opEx, grossProfit, netProfit };
  }, [cashTransactions, orders, costMap]);

  if (section === 'inventory') {
    const lowStock = products.filter((p) => p.kind === 'produk' && p.stock <= (p.minStock ?? 10));

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Purchase from Supplier */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const sup = suppliers.find((s) => s.id === purSupplierId);
              const prod = products.find((p) => p.id === purProductId);
              const itemName = prod?.name || purItemName.trim();
              if (!itemName || purQty <= 0) {
                onToast('error', 'Lengkapi nama barang dan jumlah pembelian.');
                return;
              }
              try {
                await recordSupplierPurchase(
                  {
                    purchaseNumber: `PO-${Date.now().toString().slice(-6)}`,
                    supplierId: sup?.id || '',
                    supplierName: sup?.name || 'Supplier Umum',
                    productId: prod?.id || '',
                    itemName,
                    category: prod?.categoryName || 'Bahan Baku',
                    quantity: purQty,
                    unitCost: purUnitCost,
                    totalCost: purQty * purUnitCost,
                    purchaseDate: todayIsoDate(),
                    paymentMethod: 'Tunai/Transfer',
                    paymentStatus: purPayStatus,
                  },
                  actorName
                );
                onToast('success', 'Pembelian tersimpan & stok otomatis bertambah!');
                setPurItemName('');
              } catch (err) {
                onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan pembelian.');
              }
            }}
            className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
          >
            <h3 className="text-sm font-bold text-white">Catat Pembelian Barang dari Supplier</h3>
            <p className="text-xs text-zinc-400">
              Stok produk otomatis bertambah secara transaksional tanpa risiko ganda.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={purSupplierId}
                onChange={(e) => setPurSupplierId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              >
                <option value="">-- Pilih Supplier --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <select
                value={purProductId}
                onChange={(e) => {
                  setPurProductId(e.target.value);
                  const found = products.find((p) => p.id === e.target.value);
                  if (found) setPurItemName(found.name);
                }}
                className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              >
                <option value="">-- Hubungkan Produk (Opsional) --</option>
                {products.filter((p) => p.kind === 'produk').map((p) => (
                  <option key={p.id} value={p.id}>{p.name} (Stok: {p.stock})</option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={purItemName}
              onChange={(e) => setPurItemName(e.target.value)}
              placeholder="Nama barang / tinta / kain yang dibeli"
              className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              required
            />
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Jumlah</label>
                <input type="number" min={1} value={purQty} onChange={(e) => setPurQty(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Harga Modal/Unit</label>
                <input type="number" min={0} value={purUnitCost} onChange={(e) => setPurUnitCost(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              </div>
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">Status Bayar</label>
                <select value={purPayStatus} onChange={(e) => setPurPayStatus(e.target.value as 'Lunas' | 'Hutang')} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white">
                  <option value="Lunas">Lunas</option>
                  <option value="Hutang">Hutang Supplier</option>
                </select>
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-zinc-400">
                Total: <strong className="text-white font-mono">{formatRp(purQty * purUnitCost)}</strong>
              </span>
              <button type="submit" className="btn-3d px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white">
                Simpan Pembelian
              </button>
            </div>
          </form>

          {/* Add Supplier & Stock Adjustment */}
          <div className="space-y-4">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!supName.trim() || !supPhone.trim()) return;
                await saveSupplier({ name: supName.trim(), phone: supPhone.trim(), address: supAddr.trim(), category: supCat });
                onToast('success', 'Supplier ditambahkan.');
                setSupName('');
                setSupPhone('');
                setSupAddr('');
              }}
              className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-white">Tambah Supplier Baru</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <input type="text" value={supName} onChange={(e) => setSupName(e.target.value)} placeholder="Nama Supplier *" required className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
                <input type="tel" value={supPhone} onChange={(e) => setSupPhone(e.target.value)} placeholder="No HP/WA *" required className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              </div>
              <div className="flex gap-2">
                <input type="text" value={supAddr} onChange={(e) => setSupAddr(e.target.value)} placeholder="Alamat & Kategori" className="flex-1 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
                <button type="submit" className="btn-3d px-4 py-2 rounded-xl bg-sky-600 text-xs font-bold text-white">Simpan</button>
              </div>
            </form>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const prod = products.find((p) => p.id === adjProdId);
                if (!prod || !adjReason.trim()) return;
                await adjustProductStock(prod, adjNewStock, adjReason.trim(), actorName);
                onToast('success', 'Penyesuaian stok tercatat.');
                setAdjReason('');
              }}
              className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
            >
              <h3 className="text-sm font-bold text-white">Penyesuaian Stok Manual</h3>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={adjProdId}
                  onChange={(e) => {
                    setAdjProdId(e.target.value);
                    const p = products.find((x) => x.id === e.target.value);
                    if (p) setAdjNewStock(p.stock);
                  }}
                  className="col-span-2 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                  required
                >
                  <option value="">-- Pilih Produk --</option>
                  {products.filter((p) => p.kind === 'produk').map((p) => (
                    <option key={p.id} value={p.id}>{p.name} (Saat ini: {p.stock})</option>
                  ))}
                </select>
                <input type="number" min={0} value={adjNewStock} onChange={(e) => setAdjNewStock(Number(e.target.value))} className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" required />
              </div>
              <div className="flex gap-2">
                <input type="text" value={adjReason} onChange={(e) => setAdjReason(e.target.value)} placeholder="Alasan penyesuaian (mis. Stok opname / barang rusak) *" required className="flex-1 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
                <button type="submit" className="btn-3d px-4 py-2 rounded-xl bg-zinc-700 text-xs font-bold text-white">Sesuaikan</button>
              </div>
            </form>
          </div>
        </div>

        {/* Low Stock Alert + Movements + Suppliers */}
        {lowStock.length > 0 && (
          <div className="bg-rose-950/30 border border-rose-800/60 rounded-2xl p-4">
            <p className="text-xs font-bold text-rose-300 mb-2">Peringatan Stok Menipis ({lowStock.length} produk):</p>
            <div className="flex flex-wrap gap-3 text-xs text-rose-100">
              {lowStock.map((p) => (
                <span key={p.id}>{p.name}: Sisa {p.stock} {p.unit}</span>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-white">Riwayat Pergerakan Stok ({movements.length})</h3>
            <div className="max-h-72 overflow-y-auto divide-y divide-zinc-800 text-xs">
              {movements.map((m) => (
                <div key={m.id} className="py-2.5 flex justify-between gap-2">
                  <div>
                    <p className="font-semibold text-white">{m.productName}</p>
                    <p className="text-zinc-400">{m.reason} · {m.createdAt?.slice(0, 10)}</p>
                  </div>
                  <div className="text-right font-mono">
                    <span className={m.quantityChange >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange}
                    </span>
                    <p className="text-[11px] text-zinc-500">Akhir: {m.newStock}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
            <h3 className="text-sm font-bold text-white">Daftar Supplier &amp; Riwayat Pembelian</h3>
            <div className="space-y-2 max-h-32 overflow-y-auto text-xs">
              {suppliers.map((s) => (
                <div key={s.id} className="flex items-center justify-between p-2 rounded-lg bg-zinc-950 border border-zinc-800">
                  <span>{s.name} ({s.phone})</span>
                  <button type="button" onClick={() => deleteDocSafe('suppliers', s.id)} className="text-rose-400 hover:text-rose-300">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="border-t border-zinc-800 pt-2 max-h-40 overflow-y-auto divide-y divide-zinc-800 text-xs">
              {purchases.map((p) => (
                <div key={p.id} className="py-2 flex justify-between">
                  <div>
                    <p className="font-semibold text-white">{p.itemName} ({p.quantity}x)</p>
                    <p className="text-zinc-400">{p.purchaseNumber} · {p.supplierName}</p>
                  </div>
                  <span className="font-mono font-bold text-amber-400">{formatRp(p.totalCost)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'finance') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Saldo Kas Riil', val: formatRp(financeSummary.cashBalance), cls: 'text-white' },
            { label: 'Total Kas Masuk', val: formatRp(financeSummary.totalIn), cls: 'text-emerald-400' },
            { label: 'Total Kas Keluar', val: formatRp(financeSummary.totalOut), cls: 'text-rose-400' },
            { label: 'Total Piutang', val: formatRp(financeSummary.piutang), cls: 'text-amber-400' },
            { label: 'Laba Kotor', val: formatRp(financeSummary.grossProfit), cls: 'text-sky-400' },
            { label: 'Laba Bersih', val: formatRp(financeSummary.netProfit), cls: 'text-lime-400' },
          ].map((k) => (
            <div key={k.label} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4">
              <p className="text-xs text-zinc-400">{k.label}</p>
              <p className={`text-base sm:text-lg font-extrabold font-mono mt-1 ${k.cls}`}>{k.val}</p>
            </div>
          ))}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (cashAmount <= 0 || !cashDesc.trim()) return;
            await saveCashTransaction(
              {
                date: cashDate,
                type: cashType,
                category: cashCat,
                amount: cashAmount,
                description: cashDesc.trim(),
                paymentMethod: cashMethod,
              },
              actorName
            );
            onToast('success', 'Transaksi kas berhasil dicatat.');
            setCashAmount(0);
            setCashDesc('');
          }}
          className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
        >
          <h3 className="text-sm font-bold text-white">Catat Kas Masuk / Pengeluaran Operasional</h3>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <input type="date" value={cashDate} onChange={(e) => setCashDate(e.target.value)} className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
            <select value={cashType} onChange={(e) => setCashType(e.target.value as 'masuk' | 'keluar')} className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white">
              <option value="keluar">Kas Keluar (Biaya)</option>
              <option value="masuk">Kas Masuk (Lainnya)</option>
            </select>
            <select value={cashCat} onChange={(e) => setCashCat(e.target.value)} className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white">
              <option value="Listrik">Biaya Listrik</option>
              <option value="Internet">Biaya Internet</option>
              <option value="Transportasi">Biaya Transportasi</option>
              <option value="Pembelian Bahan">Pembelian Bahan</option>
              <option value="Operasional Lainnya">Operasional Lainnya</option>
              <option value="Pemasukan Tambahan">Pemasukan Tambahan</option>
            </select>
            <input type="number" min={1} value={cashAmount} onChange={(e) => setCashAmount(Number(e.target.value))} placeholder="Nominal Rp" required className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white font-mono" />
            <select value={cashMethod} onChange={(e) => setCashMethod(e.target.value)} className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white">
              <option value="Tunai">Tunai</option>
              <option value="Transfer Bank">Transfer Bank</option>
              <option value="QRIS">QRIS</option>
            </select>
          </div>
          <div className="flex gap-2">
            <input type="text" value={cashDesc} onChange={(e) => setCashDesc(e.target.value)} placeholder="Keterangan transaksi..." required className="flex-1 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
            <button type="submit" className="btn-3d px-4 py-2 rounded-xl bg-emerald-600 text-xs font-bold text-white inline-flex items-center gap-1.5">
              <Plus className="w-4 h-4" />
              <span>Simpan</span>
            </button>
          </div>
        </form>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-950 border-b border-zinc-800 text-zinc-400">
              <tr>
                <th className="p-3.5">Tanggal</th>
                <th className="p-3.5">Jenis</th>
                <th className="p-3.5">Kategori</th>
                <th className="p-3.5">Keterangan</th>
                <th className="p-3.5 text-right">Nominal</th>
                <th className="p-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {cashTransactions.map((t) => (
                <tr key={t.id}>
                  <td className="p-3.5 font-mono text-zinc-300">{t.date}</td>
                  <td className="p-3.5">{t.type === 'masuk' ? 'Kas Masuk' : 'Kas Keluar'}</td>
                  <td className="p-3.5 text-zinc-300">{t.category}</td>
                  <td className="p-3.5 text-white">{t.description}</td>
                  <td className={`p-3.5 text-right font-mono font-bold ${t.type === 'masuk' ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {t.type === 'masuk' ? '+' : '-'} {formatRp(t.amount)}
                  </td>
                  <td className="p-3.5 text-right">
                    <button type="button" onClick={() => deleteDocSafe('cash_transactions', t.id)} className="text-zinc-500 hover:text-rose-400">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (section === 'reports') {
    const filteredOrders = orders.filter((o) => {
      const d = o.orderDate || o.createdAt?.slice(0, 10) || todayIsoDate();
      return d >= repFrom && d <= repTo;
    });

    const filteredCash = cashTransactions.filter((t) => t.date >= repFrom && t.date <= repTo);

    const exportReport = (
      key: 'penjualan' | 'keuangan' | 'piutang' | 'pembayaran' | 'pembelian' | 'stok' | 'pelanggan' | 'terlaris',
      format: 'excel' | 'pdf'
    ) => {
      let title = '';
      let headers: string[] = [];
      let rows: string[][] = [];
      let excelRows: Array<Record<string, string | number>> = [];

      if (key === 'penjualan') {
        title = 'Laporan Penjualan & Pesanan';
        headers = ['Nomor', 'Tanggal', 'Pelanggan', 'Status', 'Total', 'Dibayar', 'Sisa'];
        rows = filteredOrders.map((o) => [
          o.orderNumber,
          o.orderDate || '-',
          o.customerName,
          o.status,
          formatRp(o.totalAmount),
          formatRp(o.paidAmount),
          formatRp(o.remainingDebt),
        ]);
        excelRows = filteredOrders.map((o) => ({
          NomorPesanan: o.orderNumber,
          Tanggal: o.orderDate || '-',
          Pelanggan: o.customerName,
          Status: o.status,
          Total: o.totalAmount,
          Dibayar: o.paidAmount,
          SisaPiutang: o.remainingDebt,
        }));
      } else if (key === 'keuangan') {
        title = 'Laporan Kas & Pengeluaran';
        headers = ['Tanggal', 'Jenis', 'Kategori', 'Keterangan', 'Nominal'];
        rows = filteredCash.map((c) => [c.date, c.type, c.category, c.description, formatRp(c.amount)]);
        excelRows = filteredCash.map((c) => ({
          Tanggal: c.date,
          Jenis: c.type,
          Kategori: c.category,
          Keterangan: c.description,
          Nominal: c.amount,
        }));
      } else if (key === 'piutang') {
        title = 'Laporan Piutang Pelanggan';
        const unpaid = orders.filter((o) => o.remainingDebt > 0 && o.status !== 'Dibatalkan');
        headers = ['Nomor', 'Pelanggan', 'WA', 'Total', 'Dibayar', 'Sisa Piutang'];
        rows = unpaid.map((o) => [o.orderNumber, o.customerName, o.customerPhone, formatRp(o.totalAmount), formatRp(o.paidAmount), formatRp(o.remainingDebt)]);
        excelRows = unpaid.map((o) => ({ Nomor: o.orderNumber, Pelanggan: o.customerName, WA: o.customerPhone, Total: o.totalAmount, Dibayar: o.paidAmount, Sisa: o.remainingDebt }));
      } else if (key === 'pembayaran') {
        title = 'Laporan Riwayat Pembayaran';
        headers = ['Tanggal', 'Nomor', 'Pelanggan', 'Jenis', 'Metode', 'Nominal'];
        rows = payments.map((p) => [p.createdAt?.slice(0, 10) || '-', p.orderNumber || '-', p.customerName, p.type, p.method, formatRp(p.amount)]);
        excelRows = payments.map((p) => ({ Tanggal: p.createdAt?.slice(0, 10) || '-', Nomor: p.orderNumber || '-', Pelanggan: p.customerName, Jenis: p.type, Metode: p.method, Nominal: p.amount }));
      } else if (key === 'pembelian') {
        title = 'Laporan Pembelian Supplier';
        headers = ['No PO', 'Tanggal', 'Supplier', 'Barang', 'Qty', 'Total'];
        rows = purchases.map((p) => [p.purchaseNumber, p.purchaseDate || '-', p.supplierName || '-', p.itemName, String(p.quantity), formatRp(p.totalCost)]);
        excelRows = purchases.map((p) => ({ NoPO: p.purchaseNumber, Tanggal: p.purchaseDate || '-', Supplier: p.supplierName || '-', Barang: p.itemName, Qty: p.quantity, Total: p.totalCost }));
      } else if (key === 'stok') {
        title = 'Laporan Stok Produk';
        headers = ['SKU', 'Produk', 'Kategori', 'Stok', 'Min Stok', 'Harga Dasar'];
        rows = products.map((p) => [p.sku, p.name, p.categoryName, String(p.stock), String(p.minStock ?? 0), formatRp(p.basePrice)]);
        excelRows = products.map((p) => ({ SKU: p.sku, Produk: p.name, Kategori: p.categoryName, Stok: p.stock, MinStok: p.minStock ?? 0, HargaDasar: p.basePrice }));
      } else if (key === 'pelanggan') {
        title = 'Laporan Data Pelanggan';
        headers = ['Nama', 'WhatsApp', 'Email', 'Alamat', 'Status'];
        rows = customers.map((c) => [c.name, c.phone, c.email || '-', c.address || '-', c.status]);
        excelRows = customers.map((c) => ({ Nama: c.name, WA: c.phone, Email: c.email || '-', Alamat: c.address || '-', Status: c.status }));
      } else {
        title = 'Laporan Produk Terlaris';
        const sorted = [...products].sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0));
        headers = ['SKU', 'Produk', 'Terjual', 'Stok Sisa', 'Harga Dasar'];
        rows = sorted.map((p) => [p.sku, p.name, String(p.soldCount || 0), String(p.stock), formatRp(p.basePrice)]);
        excelRows = sorted.map((p) => ({ SKU: p.sku, Produk: p.name, Terjual: p.soldCount || 0, Stok: p.stock, HargaDasar: p.basePrice }));
      }

      if (format === 'excel') {
        exportRowsToExcel(`conspiracy-${key}-${repFrom}`, title, excelRows);
      } else {
        exportTableToPdf(title, `Periode: ${repFrom} s/d ${repTo}`, headers, rows, `conspiracy-${key}-${repFrom}`);
      }
      onToast('success', `${title} (${format.toUpperCase()}) berhasil diunduh.`);
    };

    const reportList = [
      { key: 'penjualan', label: 'Laporan Penjualan & Pesanan' },
      { key: 'keuangan', label: 'Laporan Keuangan, Kas & Pengeluaran' },
      { key: 'piutang', label: 'Laporan Piutang Pelanggan' },
      { key: 'pembayaran', label: 'Laporan Pembayaran DP & Pelunasan' },
      { key: 'pembelian', label: 'Laporan Pembelian Supplier' },
      { key: 'stok', label: 'Laporan Stok Barang' },
      { key: 'pelanggan', label: 'Laporan Data Pelanggan' },
      { key: 'terlaris', label: 'Laporan Produk Terlaris' },
    ] as const;

    return (
      <div className="space-y-5">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">Pusat Laporan &amp; Ekspor PDF / Excel</h2>
            <p className="text-xs text-zinc-400">Filter rentang tanggal untuk mengunduh laporan resmi toko.</p>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <input type="date" value={repFrom} onChange={(e) => setRepFrom(e.target.value)} className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
            <span className="text-zinc-500">s/d</span>
            <input type="date" value={repTo} onChange={(e) => setRepTo(e.target.value)} className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {reportList.map((r) => (
            <div key={r.key} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-col justify-between gap-4">
              <p className="text-sm font-bold text-white">{r.label}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => exportReport(r.key, 'pdf')}
                  className="flex-1 py-2 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-700/50 text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-1"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportReport(r.key, 'excel')}
                  className="flex-1 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-700/50 text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-1"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Riwayat Aktivitas Sistem ({activityLogs.length})</h3>
            <button
              type="button"
              onClick={() => {
                const backup = JSON.stringify(
                  { exportedAt: new Date().toISOString(), products, customers, orders, payments, cashTransactions, suppliers, purchases },
                  null,
                  2
                );
                const blob = new Blob([backup], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `backup-conspiracy-${todayIsoDate()}.json`;
                a.click();
                URL.revokeObjectURL(url);
                onToast('success', 'Backup JSON lengkap berhasil diunduh.');
              }}
              className="btn-3d px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Backup Database (JSON)</span>
            </button>
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-zinc-800 text-xs">
            {activityLogs.slice(0, 20).map((log) => (
              <div key={log.id} className="py-2 flex justify-between gap-2">
                <span className="text-zinc-200">
                  <strong>{log.actorName}</strong> — {log.action} ({log.details || log.targetType})
                </span>
                <span className="text-zinc-500 font-mono shrink-0">{log.createdAt?.slice(0, 16).replace('T', ' ')}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // SETTINGS, ADMINS, WHATSAPP TEMPLATES, BANNERS
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Store Identity & WhatsApp Templates */}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await saveStoreSettings(editSettings, actorName);
            onToast('success', 'Pengaturan toko & template WhatsApp disimpan.');
          }}
          className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
        >
          <h3 className="text-sm font-bold text-white">Identitas Toko &amp; Batas File Desain</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Nama Toko</label>
              <input type="text" value={editSettings.storeName} onChange={(e) => setEditSettings({ ...editSettings, storeName: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Pemilik (Admin 1)</label>
              <input type="text" value={editSettings.ownerName} onChange={(e) => setEditSettings({ ...editSettings, ownerName: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Nomor WA Admin 1</label>
              <input type="text" value={editSettings.whatsapp} onChange={(e) => setEditSettings({ ...editSettings, whatsapp: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Nomor WA Admin 2 (Ayu Ari)</label>
              <input type="text" value={editSettings.secondAdminWhatsapp || ''} onChange={(e) => setEditSettings({ ...editSettings, secondAdminWhatsapp: e.target.value })} placeholder="628..." className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
            </div>
          </div>
          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">Maksimal Ukuran Upload Desain (MB)</label>
            <input type="number" min={1} max={50} value={editSettings.maxDesignFileSizeMb || 10} onChange={(e) => setEditSettings({ ...editSettings, maxDesignFileSizeMb: Number(e.target.value) })} className="w-32 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
          </div>

          <div className="pt-2 border-t border-zinc-800 space-y-2 max-h-60 overflow-y-auto pr-1">
            <p className="text-xs font-bold text-zinc-200">Edit Template Pesan WhatsApp</p>
            {Object.entries(DEFAULT_WHATSAPP_TEMPLATES).map(([k, defVal]) => (
              <div key={k}>
                <label className="block text-[11px] text-zinc-400 mb-1 capitalize">{k.replace(/_/g, ' ')}</label>
                <textarea
                  rows={2}
                  value={editSettings.whatsappTemplates?.[k] ?? defVal}
                  onChange={(e) =>
                    setEditSettings({
                      ...editSettings,
                      whatsappTemplates: {
                        ...(editSettings.whatsappTemplates || DEFAULT_WHATSAPP_TEMPLATES),
                        [k]: e.target.value,
                      },
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
              </div>
            ))}
          </div>
          <button type="submit" className="btn-3d px-4 py-2 rounded-xl bg-rose-600 text-xs font-bold text-white">
            Simpan Pengaturan
          </button>
        </form>

        {/* Admin Access, Change Password & Reset Tickets */}
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newAdminUid.trim() || !newAdminName.trim()) return;
              await saveAdminAccount(
                {
                  uid: newAdminUid.trim(),
                  username: newAdminName.toLowerCase().replace(/\s+/g, '.'),
                  displayName: newAdminName.trim(),
                  email: newAdminEmail.trim(),
                  phone: newAdminPhone.trim(),
                  role: 'admin',
                  active: true,
                },
                actorName
              );
              onToast('success', `Hak akses Admin untuk ${newAdminName} disimpan.`);
              setNewAdminUid('');
            }}
            className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
          >
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-rose-400" />
              <h3 className="text-sm font-bold text-white">Hak Akses Admin (Dewa Berlin &amp; Ayu Ari)</h3>
            </div>
            <div className="space-y-1.5 text-xs">
              {admins.map((a) => (
                <div key={a.uid} className="flex justify-between p-2 rounded-lg bg-zinc-950 border border-zinc-800">
                  <span>{a.displayName} ({a.email || a.username})</span>
                  <span className="text-emerald-400 font-mono">{a.active ? 'Aktif' : 'Nonaktif'}</span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="text" value={newAdminUid} onChange={(e) => setNewAdminUid(e.target.value)} placeholder="UID Firebase Ayu Ari *" required className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              <select value={newAdminName} onChange={(e) => setNewAdminName(e.target.value)} className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white">
                <option value="Ayu Ari">Ayu Ari</option>
                <option value="Dewa Berlin">Dewa Berlin</option>
              </select>
              <input type="email" value={newAdminEmail} onChange={(e) => setNewAdminEmail(e.target.value)} placeholder="Email Google / Akun" className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              <input type="tel" value={newAdminPhone} onChange={(e) => setNewAdminPhone(e.target.value)} placeholder="No HP/WhatsApp Admin" className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
            </div>
            <button type="submit" className="btn-3d px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white">
              Aktifkan / Perbarui Admin
            </button>
          </form>

          {/* Change Password */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const user = auth.currentUser;
              if (!user || !user.email) return;
              try {
                const cred = EmailAuthProvider.credential(user.email, curPass);
                await reauthenticateWithCredential(user, cred);
                await updatePassword(user, newPass);
                onToast('success', 'Password akun berhasil diubah.');
                setCurPass('');
                setNewPass('');
              } catch (err) {
                onToast('error', err instanceof Error ? err.message : 'Gagal mengubah password (login Google dikelola oleh akun Google Anda).');
              }
            }}
            className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-2.5"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-bold text-white">Ganti Password Akun</h3>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="password" value={curPass} onChange={(e) => setCurPass(e.target.value)} placeholder="Password lama" required className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              <input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="Password baru (min. 6)" required className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-amber-600 text-xs font-bold text-white">Simpan Password Baru</button>
          </form>

          {/* Banner Management + Reset Tickets */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-white">Banner Toko Online &amp; Tiket Lupa Password</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!bannerTitle.trim()) return;
                await saveBanner({ title: bannerTitle.trim(), subtitle: bannerSub.trim(), imageUrl: bannerImg, active: true });
                onToast('success', 'Banner promosi ditambahkan.');
                setBannerTitle('');
                setBannerSub('');
              }}
              className="space-y-2"
            >
              <input type="text" value={bannerTitle} onChange={(e) => setBannerTitle(e.target.value)} placeholder="Judul Banner Promosi" required className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              <div className="flex gap-2">
                <input type="text" value={bannerSub} onChange={(e) => setBannerSub(e.target.value)} placeholder="Subjudul singkat" className="flex-1 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
                <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-xs font-bold text-white">Tambah Banner</button>
              </div>
            </form>
            <div className="space-y-1.5 text-xs">
              {banners.map((b) => (
                <div key={b.id} className="flex justify-between p-2 rounded-lg bg-zinc-950 border border-zinc-800">
                  <span className="truncate">{b.title}</span>
                  <button type="button" onClick={() => deleteDocSafe('banners', b.id)} className="text-rose-400">Hapus</button>
                </div>
              ))}
            </div>
            {resetRequests.length > 0 && (
              <div className="pt-2 border-t border-zinc-800 space-y-1.5 text-xs">
                <p className="font-bold text-amber-400">Permintaan Lupa Password ({resetRequests.length})</p>
                {resetRequests.map((r) => (
                  <div key={r.id} className="flex items-center justify-between p-2 rounded-lg bg-zinc-950 border border-zinc-800">
                    <span>{r.accountType}: {r.username} ({r.phone})</span>
                    {r.status === 'Menunggu' ? (
                      <button
                        type="button"
                        onClick={() => updateDoc(doc(db, 'password_reset_requests', r.id), { status: 'Selesai' })}
                        className="px-2 py-1 rounded bg-emerald-600 text-white"
                      >
                        Selesaikan
                      </button>
                    ) : (
                      <span className="text-emerald-400">Selesai</span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
