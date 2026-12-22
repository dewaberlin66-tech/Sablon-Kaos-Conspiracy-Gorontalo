import React, { useMemo, useState } from 'react';
import { doc, setDoc } from 'firebase/firestore';
import { Edit3, MessageCircle, Plus, Search, Trash2, Upload } from 'lucide-react';
import {
  BRAND_ASSETS,
  PRODUCT_CATEGORIES_DEFAULT,
  SIZE_OPTIONS,
  buildWaUrl,
  formatRp,
} from '../../lib/constants.ts';
import { db } from '../../lib/firebase.ts';
import {
  deleteDocSafe,
  deleteProduct,
  makeId,
  saveProduct,
  uploadDesignFile,
} from '../../lib/storeService.ts';
import { SafeImage } from '../CommonUI.tsx';
import type {
  CustomerRecord,
  OrderRecord,
  ProductCategory,
  ProductCost,
  ProductItem,
  SizeCode,
} from '../../types.ts';

interface AdminProductsAndCustomersProps {
  mode: 'products' | 'customers';
  products: ProductItem[];
  productCosts: ProductCost[];
  categories: ProductCategory[];
  customers: CustomerRecord[];
  orders: OrderRecord[];
  actorName: string;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const AdminProductsAndCustomers: React.FC<AdminProductsAndCustomersProps> = ({
  mode,
  products,
  productCosts,
  categories,
  customers,
  orders,
  actorName,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Semua');

  // Product modal state
  const [prodModal, setProdModal] = useState(false);
  const [editingProd, setEditingProd] = useState<ProductItem | null>(null);
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodCat, setProdCat] = useState('Kaos polos');
  const [prodKind, setProdKind] = useState<'produk' | 'jasa'>('produk');
  const [prodImage, setProdImage] = useState<string>(BRAND_ASSETS.kaosPolosImg);
  const [prodDesc, setProdDesc] = useState('');
  const [prodCost, setProdCost] = useState(35000);
  const [prodBasePrice, setProdBasePrice] = useState(65000);
  const [prodDiscount, setProdDiscount] = useState(0);
  const [prodStock, setProdStock] = useState(50);
  const [prodMinStock, setProdMinStock] = useState(10);
  const [prodUnit, setProdUnit] = useState('pcs');
  const [prodColors, setProdColors] = useState('Hitam, Putih, Charcoal');
  const [prodSleeves, setProdSleeves] = useState<string[]>(['Pendek', 'Panjang']);
  const [sizePrices, setSizePrices] = useState<Record<SizeCode, number>>({
    S: 60000,
    M: 65000,
    L: 68000,
    XL: 73000,
    XXL: 80000,
  });
  const [sleevePendekExtra, setSleevePendekExtra] = useState(0);
  const [sleevePanjangExtra, setSleevePanjangExtra] = useState(12000);
  const [prodNotes, setProdNotes] = useState('');
  const [prodActive, setProdActive] = useState(true);
  const [prodPublished, setProdPublished] = useState(true);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [saving, setSaving] = useState(false);

  // Customer modal state
  const [custModal, setCustModal] = useState(false);
  const [editingCust, setEditingCust] = useState<CustomerRecord | null>(null);
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custStatus, setCustStatus] = useState<'Aktif' | 'VIP' | 'Nonaktif'>('Aktif');
  const [historyCust, setHistoryCust] = useState<CustomerRecord | null>(null);

  const costMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of productCosts) map.set(c.productId, c.costPrice);
    return map;
  }, [productCosts]);

  const allCategoryNames = useMemo(() => {
    const names = new Set<string>(PRODUCT_CATEGORIES_DEFAULT.map((c) => c.name));
    categories.forEach((c) => names.add(c.name));
    return Array.from(names);
  }, [categories]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const mCat = catFilter === 'Semua' || p.categoryName === catFilter;
      const mQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q);
      return mCat && mQ;
    });
  }, [products, search, catFilter]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.email || '').toLowerCase().includes(q)
    );
  }, [customers, search]);

  const openNewProduct = () => {
    setEditingProd(null);
    setProdName('');
    setProdSku(`CSP-${Math.random().toString(36).slice(2, 6).toUpperCase()}`);
    setProdCat('Kaos polos');
    setProdKind('produk');
    setProdImage(BRAND_ASSETS.kaosPolosImg);
    setProdDesc('');
    setProdCost(35000);
    setProdBasePrice(65000);
    setProdDiscount(0);
    setProdStock(50);
    setProdMinStock(10);
    setProdUnit('pcs');
    setProdColors('Hitam, Putih, Charcoal');
    setProdSleeves(['Pendek', 'Panjang']);
    setSizePrices({ S: 60000, M: 65000, L: 68000, XL: 73000, XXL: 80000 });
    setSleevePendekExtra(0);
    setSleevePanjangExtra(12000);
    setProdNotes('');
    setProdActive(true);
    setProdPublished(true);
    setProdModal(true);
  };

  const openEditProduct = (p: ProductItem) => {
    setEditingProd(p);
    setProdName(p.name);
    setProdSku(p.sku);
    setProdCat(p.categoryName);
    setProdKind(p.kind);
    setProdImage(p.imageUrl || BRAND_ASSETS.kaosPolosImg);
    setProdDesc(p.description || '');
    setProdCost(costMap.get(p.id) ?? 0);
    setProdBasePrice(p.basePrice);
    setProdDiscount(p.discountPercent ?? 0);
    setProdStock(p.stock);
    setProdMinStock(p.minStock ?? 10);
    setProdUnit(p.unit || 'pcs');
    setProdColors((p.colors || []).join(', '));
    setProdSleeves(p.sleeveTypes || ['Pendek', 'Panjang']);
    setSizePrices({
      S: p.sizePrices?.S ?? p.basePrice,
      M: p.sizePrices?.M ?? p.basePrice,
      L: p.sizePrices?.L ?? p.basePrice,
      XL: p.sizePrices?.XL ?? p.basePrice,
      XXL: p.sizePrices?.XXL ?? p.basePrice,
    });
    setSleevePendekExtra(p.sleeveExtraPrices?.Pendek ?? 0);
    setSleevePanjangExtra(p.sleeveExtraPrices?.Panjang ?? 12000);
    setProdNotes(p.notes || '');
    setProdActive(p.active);
    setProdPublished(p.published);
    setProdModal(true);
  };

  const handleUploadProductPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    try {
      const res = await uploadDesignFile(file, 'products', 5);
      setProdImage(res.url);
      onToast('success', 'Foto produk berhasil diunggah.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal upload foto produk.');
    } finally {
      setUploadingImg(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim() || !prodSku.trim()) return;
    setSaving(true);
    try {
      await saveProduct(
        {
          id: editingProd?.id,
          sku: prodSku.trim(),
          name: prodName.trim(),
          categoryName: prodCat,
          kind: prodKind,
          description: prodDesc.trim(),
          imageUrl: prodImage.trim() || BRAND_ASSETS.kaosPolosImg,
          basePrice: prodBasePrice,
          discountPercent: prodDiscount,
          stock: prodStock,
          minStock: prodMinStock,
          unit: prodUnit,
          colors: prodColors
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          sleeveTypes: prodSleeves.length ? prodSleeves : ['Pendek'],
          sizePrices,
          sleeveExtraPrices: {
            Pendek: sleevePendekExtra,
            Panjang: sleevePanjangExtra,
            Raglan: sleevePendekExtra + 8000,
          },
          notes: prodNotes.trim(),
          active: prodActive,
          published: prodPublished,
          soldCount: editingProd?.soldCount ?? 0,
          createdAt: editingProd?.createdAt,
        },
        prodCost,
        actorName
      );
      onToast('success', 'Produk/jasa berhasil disimpan & tersinkron ke Toko Online.');
      setProdModal(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan produk.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = custPhone.trim();
    if (!custName.trim() || !cleanPhone) return;
    const dup = customers.find(
      (c) => c.phone.replace(/\D/g, '') === cleanPhone.replace(/\D/g, '') && c.id !== editingCust?.id
    );
    if (dup) {
      onToast('error', `Nomor HP sudah terdaftar atas nama ${dup.name}.`);
      return;
    }

    setSaving(true);
    try {
      const id = editingCust?.id || makeId('cust');
      const now = new Date().toISOString();
      await setDoc(doc(db, 'customers', id), {
        uid: editingCust?.uid || '',
        username: editingCust?.username || '',
        name: custName.trim(),
        phone: cleanPhone,
        email: custEmail.trim(),
        address: custAddress.trim(),
        totalSpent: editingCust?.totalSpent ?? 0,
        totalDebt: editingCust?.totalDebt ?? 0,
        status: custStatus,
        registeredAt: editingCust?.registeredAt || now,
        updatedAt: now,
      });
      onToast('success', 'Data pelanggan berhasil disimpan.');
      setCustModal(false);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan pelanggan.');
    } finally {
      setSaving(false);
    }
  };

  if (mode === 'customers') {
    return (
      <div className="space-y-5">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white">Data Pelanggan Terintegrasi</h2>
            <p className="text-xs text-zinc-400">
              Pelanggan yang mendaftar di Toko Online otomatis tercatat di sini tanpa duplikasi.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingCust(null);
              setCustName('');
              setCustPhone('');
              setCustEmail('');
              setCustAddress('');
              setCustStatus('Aktif');
              setCustModal(true);
            }}
            className="btn-3d px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Pelanggan</span>
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama pelanggan, nomor HP/WA, atau email..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white"
          />
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-950 border-b border-zinc-800 text-zinc-400">
              <tr>
                <th className="p-3.5">Pelanggan</th>
                <th className="p-3.5">WhatsApp</th>
                <th className="p-3.5">Alamat</th>
                <th className="p-3.5 text-right">Total Belanja</th>
                <th className="p-3.5 text-right">Piutang</th>
                <th className="p-3.5">Status</th>
                <th className="p-3.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800">
              {filteredCustomers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-zinc-500">
                    Belum ada data pelanggan.
                  </td>
                </tr>
              ) : (
                filteredCustomers.map((c) => {
                  const custOrders = orders.filter(
                    (o) =>
                      (c.uid && o.customerUid === c.uid) ||
                      o.customerPhone.replace(/\D/g, '') === c.phone.replace(/\D/g, '')
                  );
                  const realSpent = custOrders
                    .filter((o) => o.status !== 'Dibatalkan')
                    .reduce((s, o) => s + o.totalAmount, 0);
                  const realDebt = custOrders
                    .filter((o) => o.status !== 'Dibatalkan')
                    .reduce((s, o) => s + Math.max(0, o.remainingDebt), 0);
                  return (
                    <tr key={c.id} className="hover:bg-zinc-800/30">
                      <td className="p-3.5">
                        <p className="font-bold text-white">{c.name}</p>
                        <p className="text-[11px] text-zinc-400">
                          {c.email || c.username || '-'} · Daftar {c.registeredAt?.slice(0, 10) || '-'}
                        </p>
                      </td>
                      <td className="p-3.5 font-mono text-zinc-200">{c.phone}</td>
                      <td className="p-3.5 text-zinc-400 max-w-[200px] truncate">{c.address || '-'}</td>
                      <td className="p-3.5 text-right font-semibold text-emerald-400 tabular-nums">
                        {formatRp(realSpent)}
                      </td>
                      <td className="p-3.5 text-right font-semibold text-rose-400 tabular-nums">
                        {formatRp(realDebt)}
                      </td>
                      <td className="p-3.5 text-zinc-300">{c.status}</td>
                      <td className="p-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <a
                            href={buildWaUrl(c.phone, `Halo Kak ${c.name}, kami dari SABLON KAOS CONSPIRACY.`)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30"
                            title="Hubungi WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => setHistoryCust(c)}
                            className="px-2 py-1 rounded-lg bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                          >
                            Riwayat ({custOrders.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCust(c);
                              setCustName(c.name);
                              setCustPhone(c.phone);
                              setCustEmail(c.email || '');
                              setCustAddress(c.address || '');
                              setCustStatus(c.status);
                              setCustModal(true);
                            }}
                            className="p-1.5 rounded-lg bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteDocSafe('customers', c.id);
                              onToast('info', `Pelanggan ${c.name} dihapus.`);
                            }}
                            className="p-1.5 rounded-lg bg-zinc-800 text-rose-400 hover:bg-rose-900/50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Customer Form Modal */}
        {custModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <form
              onSubmit={handleSaveCustomer}
              className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-3.5"
            >
              <h3 className="text-base font-bold text-white">
                {editingCust ? 'Edit Data Pelanggan' : 'Tambah Pelanggan Baru'}
              </h3>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Nama Pelanggan *</label>
                <input type="text" value={custName} onChange={(e) => setCustName(e.target.value)} required className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Nomor HP/WhatsApp *</label>
                <input type="tel" value={custPhone} onChange={(e) => setCustPhone(e.target.value)} required className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Email</label>
                <input type="email" value={custEmail} onChange={(e) => setCustEmail(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Alamat</label>
                <textarea rows={2} value={custAddress} onChange={(e) => setCustAddress(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Status Pelanggan</label>
                <select value={custStatus} onChange={(e) => setCustStatus(e.target.value as 'Aktif' | 'VIP' | 'Nonaktif')} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white">
                  <option value="Aktif">Aktif</option>
                  <option value="VIP">VIP</option>
                  <option value="Nonaktif">Nonaktif</option>
                </select>
              </div>
              <div className="flex items-center gap-2 pt-2">
                <button type="button" onClick={() => setCustModal(false)} className="flex-1 py-2.5 rounded-xl bg-zinc-800 text-xs font-semibold text-zinc-300">Batal</button>
                <button type="submit" disabled={saving} className="btn-3d flex-1 py-2.5 rounded-xl bg-sky-600 text-xs font-bold text-white">Simpan</button>
              </div>
            </form>
          </div>
        )}

        {/* Customer History Modal */}
        {historyCust && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-lg bg-zinc-900 border border-zinc-800 rounded-2xl p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white">Riwayat Transaksi: {historyCust.name}</h3>
                <button type="button" onClick={() => setHistoryCust(null)} className="text-xs text-zinc-400 hover:text-white">Tutup</button>
              </div>
              <div className="space-y-2">
                {orders
                  .filter(
                    (o) =>
                      (historyCust.uid && o.customerUid === historyCust.uid) ||
                      o.customerPhone.replace(/\D/g, '') === historyCust.phone.replace(/\D/g, '')
                  )
                  .map((o) => (
                    <div key={o.id} className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex justify-between text-xs">
                      <div>
                        <p className="font-bold text-white">{o.orderNumber} · {o.status}</p>
                        <p className="text-zinc-400">{o.orderDate || o.createdAt?.slice(0, 10)}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-emerald-400 tabular-nums">{formatRp(o.totalAmount)}</p>
                        <p className="text-zinc-400">{o.paymentStatus}</p>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // PRODUCTS & SERVICES MODE
  return (
    <div className="space-y-5">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Produk &amp; Jasa Sablon</h2>
          <p className="text-xs text-zinc-400">
            Harga ukuran (S–XXL) &amp; model lengan diatur terpisah. Harga modal terisolasi khusus Admin.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewProduct}
          className="btn-3d px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Produk / Jasa</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama produk, SKU, atau kategori..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-white"
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-zinc-200"
        >
          <option value="Semua">Semua Kategori</option>
          {allCategoryNames.map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filteredProducts.map((p) => (
          <div key={p.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden flex flex-col">
            <div className="aspect-[4/3] bg-zinc-950 relative overflow-hidden">
              <SafeImage
                src={p.imageUrl}
                alt={p.name}
                className="w-full h-full object-cover"
                fallbackLabel={p.name}
              />
            </div>
            <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
              <div>
                <div className="flex items-center justify-between text-[11px] text-zinc-400">
                  <span>{p.categoryName}</span>
                  <span className="font-mono">{p.sku}</span>
                </div>
                <h3 className="text-sm font-bold text-white mt-1 line-clamp-2">{p.name}</h3>
                <div className="mt-2 grid grid-cols-2 gap-1 text-xs">
                  <div>
                    <span className="text-zinc-500">Modal:</span>{' '}
                    <span className="font-mono text-zinc-300">{formatRp(costMap.get(p.id) ?? 0)}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500">Jual (M):</span>{' '}
                    <span className="font-mono font-bold text-emerald-400">
                      {formatRp(p.sizePrices?.M ?? p.basePrice)}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500">Stok:</span>{' '}
                    <span className={`font-mono font-bold ${p.stock <= (p.minStock ?? 10) ? 'text-rose-400' : 'text-white'}`}>
                      {p.stock} {p.unit || 'pcs'}
                    </span>
                  </div>
                  <div>
                    <span className="text-zinc-500">Toko Online:</span>{' '}
                    <span className={p.published ? 'text-emerald-400' : 'text-zinc-500'}>
                      {p.published ? 'Dipublikasi' : 'Draft'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => openEditProduct(p)}
                  className="flex-1 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white"
                >
                  Edit Harga &amp; Detail
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await deleteProduct(p.id, actorName);
                    onToast('info', `${p.name} dihapus.`);
                  }}
                  className="p-2 rounded-xl bg-zinc-800 hover:bg-rose-900/60 text-rose-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Product Modal */}
      {prodModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 overflow-y-auto">
          <form
            onSubmit={handleSaveProduct}
            className="w-full max-w-3xl bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-base font-bold text-white">
                {editingProd ? 'Edit Produk / Jasa Sablon' : 'Tambah Produk / Jasa Baru'}
              </h3>
              <button type="button" onClick={() => setProdModal(false)} className="text-xs text-zinc-400 hover:text-white">
                Tutup
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-300 mb-1">Nama Produk / Jasa *</label>
                <input type="text" value={prodName} onChange={(e) => setProdName(e.target.value)} required className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">SKU Otomatis *</label>
                <input type="text" value={prodSku} onChange={(e) => setProdSku(e.target.value)} required className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white font-mono" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Jenis</label>
                <select value={prodKind} onChange={(e) => setProdKind(e.target.value as 'produk' | 'jasa')} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white">
                  <option value="produk">Produk Fisik</option>
                  <option value="jasa">Jasa Sablon / Desain / Konveksi</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs text-zinc-300 mb-1">Kategori</label>
                <select value={prodCat} onChange={(e) => setProdCat(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white">
                  {allCategoryNames.map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Pricing per size */}
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
              <p className="text-xs font-bold text-white">Pengaturan Harga per Ukuran &amp; Model Lengan</p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {SIZE_OPTIONS.map((sz) => (
                  <div key={sz}>
                    <label className="block text-[11px] text-zinc-400 mb-1">Harga Size {sz}</label>
                    <input
                      type="number"
                      min={0}
                      value={sizePrices[sz]}
                      onChange={(e) => setSizePrices((prev) => ({ ...prev, [sz]: Number(e.target.value) }))}
                      className="w-full px-2.5 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white font-mono"
                    />
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Tambahan Lengan Pendek</label>
                  <input type="number" min={0} value={sleevePendekExtra} onChange={(e) => setSleevePendekExtra(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white font-mono" />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Tambahan Lengan Panjang</label>
                  <input type="number" min={0} value={sleevePanjangExtra} onChange={(e) => setSleevePanjangExtra(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white font-mono" />
                </div>
                <div>
                  <label className="block text-[11px] text-rose-400 mb-1">Harga Modal (Admin Only)</label>
                  <input type="number" min={0} value={prodCost} onChange={(e) => setProdCost(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white font-mono" />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Diskon (%)</label>
                  <input type="number" min={0} max={100} value={prodDiscount} onChange={(e) => setProdDiscount(Number(e.target.value))} className="w-full px-2.5 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white font-mono" />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Harga Dasar</label>
                <input type="number" min={0} value={prodBasePrice} onChange={(e) => setProdBasePrice(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white font-mono" />
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Stok Tersedia</label>
                <input type="number" min={0} value={prodStock} onChange={(e) => setProdStock(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white font-mono" />
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Batas Min. Stok</label>
                <input type="number" min={0} value={prodMinStock} onChange={(e) => setProdMinStock(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white font-mono" />
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Satuan</label>
                <input type="text" value={prodUnit} onChange={(e) => setProdUnit(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Pilihan Warna (pisahkan koma)</label>
                <input type="text" value={prodColors} onChange={(e) => setProdColors(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
              </div>
              <div>
                <label className="block text-xs text-zinc-300 mb-1">Foto Produk (URL atau Upload)</label>
                <div className="flex gap-2">
                  <input type="text" value={prodImage} onChange={(e) => setProdImage(e.target.value)} className="flex-1 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
                  <label className="cursor-pointer px-3 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs text-white inline-flex items-center gap-1 shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImg ? '...' : 'Upload'}</span>
                    <input type="file" accept="image/*" onChange={handleUploadProductPhoto} className="hidden" />
                  </label>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs text-zinc-300 mb-1">Deskripsi Produk / Jasa</label>
              <textarea rows={2} value={prodDesc} onChange={(e) => setProdDesc(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white" />
            </div>

            <div className="flex flex-wrap items-center gap-6 text-xs">
              <label className="inline-flex items-center gap-2 text-zinc-200 cursor-pointer">
                <input type="checkbox" checked={prodActive} onChange={(e) => setProdActive(e.target.checked)} className="accent-rose-600" />
                <span>Status Produk Aktif</span>
              </label>
              <label className="inline-flex items-center gap-2 text-zinc-200 cursor-pointer">
                <input type="checkbox" checked={prodPublished} onChange={(e) => setProdPublished(e.target.checked)} className="accent-emerald-600" />
                <span>Publikasikan di Toko Online Customer</span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-800">
              <button type="button" onClick={() => setProdModal(false)} className="px-4 py-2 rounded-xl bg-zinc-800 text-xs font-semibold text-zinc-300">
                Batal
              </button>
              <button type="submit" disabled={saving} className="btn-3d px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-bold text-white">
                {saving ? 'Menyimpan...' : 'Simpan Produk'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
