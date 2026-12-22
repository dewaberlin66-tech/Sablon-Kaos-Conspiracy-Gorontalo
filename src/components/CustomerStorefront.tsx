import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { updatePassword } from 'firebase/auth';
import {
  Bell,
  Heart,
  Home,
  LogIn,
  LogOut,
  MessageCircle,
  Minus,
  Package,
  Plus,
  Search,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import {
  BRAND_ASSETS,
  DEFAULT_STORE_SETTINGS,
  SIZE_OPTIONS,
  STORE_IDENTITY,
  buildWaUrl,
  computeVariantPrice,
  formatRp,
} from '../lib/constants.ts';
import { clearCartIndexedDB, loadCartFromIndexedDB, saveCartToIndexedDB } from '../lib/cartDb.ts';
import { auth, db, logOut } from '../lib/firebase.ts';
import {
  ensureStoreDefaults,
  saveOrderWithAccounting,
  todayIsoDate,
  uploadDesignFile,
  upsertCustomerFromProfile,
} from '../lib/storeService.ts';
import { PWAInstallButton, SafeImage } from './CommonUI.tsx';
import type {
  Banner,
  CartItem,
  FavoriteItem,
  NotificationItem,
  OrderRecord,
  OrderStatusHistory,
  ProductCategory,
  ProductItem,
  SizeCode,
  StoreSettings,
  UserProfile,
} from '../types.ts';

interface CustomerStorefrontProps {
  customerUid: string | null;
  onOpenAuth: () => void;
  onBackToPortal: () => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

type StoreView = 'home' | 'catalog' | 'orders' | 'favorites' | 'account';

export const CustomerStorefront: React.FC<CustomerStorefrontProps> = ({
  customerUid,
  onOpenAuth,
  onBackToPortal,
  onToast,
}) => {
  const [view, setView] = useState<StoreView>('home');
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [statusHistory, setStatusHistory] = useState<OrderStatusHistory[]>([]);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  // Search, filters & sort
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Semua');
  const [maxPrice, setMaxPrice] = useState<number>(0);
  const [sortBy, setSortBy] = useState<'terbaru' | 'terlaris' | 'termurah' | 'termahal'>('terbaru');

  // Product detail modal
  const [selectedProd, setSelectedProd] = useState<ProductItem | null>(null);
  const [selSize, setSelSize] = useState<SizeCode>('M');
  const [selSleeve, setSelSleeve] = useState('Pendek');
  const [selColor, setSelColor] = useState('Hitam');
  const [selQty, setSelQty] = useState(1);
  const [selCustomNotes, setSelCustomNotes] = useState('');

  // Cart & Checkout
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(`chk_${Date.now()}`);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [confirmedOrderNumber, setConfirmedOrderNumber] = useState<string | null>(null);

  // Checkout form
  const [chkName, setChkName] = useState('');
  const [chkPhone, setChkPhone] = useState('');
  const [chkEmail, setChkEmail] = useState('');
  const [chkAddress, setChkAddress] = useState('');
  const [chkProvince, setChkProvince] = useState('Gorontalo');
  const [chkRegency, setChkRegency] = useState('Kabupaten Boalemo');
  const [chkDistrict, setChkDistrict] = useState('');
  const [chkVillage, setChkVillage] = useState('');
  const [chkPostal, setChkPostal] = useState('');
  const [chkNotes, setChkNotes] = useState('');
  const [chkDesignUrl, setChkDesignUrl] = useState('');
  const [chkDesignName, setChkDesignName] = useState('');
  const [uploadingDesign, setUploadingDesign] = useState(false);

  // Profile edit
  const [newPassInput, setNewPassInput] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    ensureStoreDefaults();
    loadCartFromIndexedDB().then((items) => {
      if (items.length > 0) setCart(items);
    });

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        query(collection(db, 'products'), where('published', '==', true), limit(120)),
        (snap) => {
          const list = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }) as ProductItem)
            .filter((p) => p.active);
          setProducts(list);
        }
      )
    );

    unsubs.push(
      onSnapshot(query(collection(db, 'product_categories'), limit(80)), (snap) => {
        setCategories(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ProductCategory));
      })
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'banners'), where('active', '==', true), limit(10)),
        (snap) => {
          setBanners(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Banner));
        }
      )
    );

    unsubs.push(
      onSnapshot(doc(db, 'store_settings', 'main'), (snap) => {
        if (snap.exists()) {
          setSettings({ ...DEFAULT_STORE_SETTINGS, ...(snap.data() as StoreSettings) });
        }
      })
    );

    return () => unsubs.forEach((u) => u());
  }, []);

  // User-scoped listeners
  useEffect(() => {
    if (!customerUid) {
      setProfile(null);
      setOrders([]);
      setFavorites([]);
      setNotifications([]);
      return;
    }

    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(doc(db, 'profiles', customerUid), (snap) => {
        if (snap.exists()) {
          const p = snap.data() as UserProfile;
          setProfile(p);
          setChkName((prev) => prev || p.fullName);
          setChkPhone((prev) => prev || p.phone);
          setChkEmail((prev) => prev || p.email || '');
          setChkAddress((prev) => prev || p.address || '');
          setChkProvince((prev) => p.province || prev);
          setChkRegency((prev) => p.regency || prev);
          setChkDistrict((prev) => prev || p.district || '');
          setChkVillage((prev) => prev || p.village || '');
          setChkPostal((prev) => prev || p.postalCode || '');
        }
      })
    );

    unsubs.push(
      onSnapshot(doc(db, 'carts', customerUid), (snap) => {
        if (snap.exists()) {
          const remoteItems = (snap.data().items || []) as CartItem[];
          if (remoteItems.length > 0) {
            setCart(remoteItems);
            saveCartToIndexedDB(remoteItems);
          }
        }
      })
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'orders'), where('customerUid', '==', customerUid), orderBy('createdAt', 'desc'), limit(50)),
        (snap) => {
          setOrders(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as OrderRecord));
        },
        () => {
          // Fallback query without composite index if needed
          onSnapshot(
            query(collection(db, 'orders'), where('customerUid', '==', customerUid), limit(50)),
            (s2) => setOrders(s2.docs.map((d) => ({ id: d.id, ...d.data() }) as OrderRecord))
          );
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'order_status_history'), where('customerUid', '==', customerUid), limit(100)),
        (snap) => {
          setStatusHistory(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as OrderStatusHistory));
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'favorites'), where('uid', '==', customerUid), limit(50)),
        (snap) => {
          setFavorites(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as FavoriteItem));
        }
      )
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'notifications'), where('uid', '==', customerUid), limit(30)),
        (snap) => {
          setNotifications(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as NotificationItem));
        }
      )
    );

    return () => unsubs.forEach((u) => u());
  }, [customerUid]);

  const persistCart = async (nextCart: CartItem[]) => {
    setCart(nextCart);
    await saveCartToIndexedDB(nextCart);
    if (customerUid) {
      try {
        await setDoc(doc(db, 'carts', customerUid), {
          uid: customerUid,
          items: nextCart,
          updatedAt: new Date().toISOString(),
        });
      } catch (err) {
        console.warn('Cart sync deferred:', err);
      }
    }
  };

  const openProductDetail = (p: ProductItem) => {
    setSelectedProd(p);
    setSelSize('M');
    setSelSleeve(p.sleeveTypes?.[0] || 'Pendek');
    setSelColor(p.colors?.[0] || 'Hitam');
    setSelQty(1);
    setSelCustomNotes('');
  };

  const addToCart = async (p: ProductItem, size: SizeCode, sleeve: string, color: string, qty: number, customNotes = '') => {
    const { finalUnitPrice } = computeVariantPrice(p, size, sleeve);
    const key = `${p.id}_${size}_${sleeve}_${color}`;
    const existing = cart.find((c) => c.cartItemId === key);
    let nextCart: CartItem[];
    if (existing) {
      nextCart = cart.map((c) =>
        c.cartItemId === key ? { ...c, quantity: c.quantity + qty, unitPrice: finalUnitPrice } : c
      );
    } else {
      nextCart = [
        ...cart,
        {
          cartItemId: key,
          productId: p.id,
          sku: p.sku,
          name: p.name,
          imageUrl: p.imageUrl,
          size,
          sleeveType: sleeve,
          color,
          quantity: qty,
          unitPrice: finalUnitPrice,
          discountPercent: p.discountPercent ?? 0,
          customNotes,
        },
      ];
    }
    await persistCart(nextCart);
    onToast('success', `${p.name} (${size}/${sleeve}) masuk ke keranjang.`);
  };

  const toggleFavorite = async (productId: string) => {
    if (!customerUid) {
      onToast('info', 'Silakan login terlebih dahulu untuk menyimpan produk favorit.');
      onOpenAuth();
      return;
    }
    const existing = favorites.find((f) => f.productId === productId);
    if (existing) {
      await deleteDoc(doc(db, 'favorites', existing.id));
    } else {
      const favId = `${customerUid}_${productId}`;
      await setDoc(doc(db, 'favorites', favId), {
        uid: customerUid,
        productId,
        createdAt: new Date().toISOString(),
      });
    }
  };

  const cartSubtotal = useMemo(
    () => cart.reduce((s, c) => s + c.unitPrice * c.quantity, 0),
    [cart]
  );
  const shippingEstimate = cart.length > 0 ? (chkProvince.toLowerCase().includes('gorontalo') ? 15000 : 30000) : 0;
  const cartTotal = cartSubtotal + shippingEstimate;

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = products.filter((p) => {
      const mCat = catFilter === 'Semua' || p.categoryName === catFilter;
      const mQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q);
      const minVarPrice = p.sizePrices?.S ?? p.basePrice;
      const mPrice = !maxPrice || minVarPrice <= maxPrice;
      return mCat && mQ && mPrice;
    });

    if (sortBy === 'terlaris') {
      return [...list].sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0));
    }
    if (sortBy === 'termurah') {
      return [...list].sort((a, b) => (a.sizePrices?.M ?? a.basePrice) - (b.sizePrices?.M ?? b.basePrice));
    }
    if (sortBy === 'termahal') {
      return [...list].sort((a, b) => (b.sizePrices?.M ?? b.basePrice) - (a.sizePrices?.M ?? a.basePrice));
    }
    return [...list].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [products, search, catFilter, maxPrice, sortBy]);

  const promoProducts = useMemo(
    () => products.filter((p) => (p.discountPercent ?? 0) > 0),
    [products]
  );
  const bestSellerProducts = useMemo(
    () => [...products].sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0)).slice(0, 3),
    [products]
  );

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerUid) {
      onToast('info', 'Untuk keamanan transaksi database, silakan masuk atau daftar cepat terlebih dahulu.');
      onOpenAuth();
      return;
    }
    if (cart.length === 0) return;
    if (!chkName.trim() || !chkPhone.trim() || !chkAddress.trim()) {
      onToast('error', 'Lengkapi Nama Lengkap, Nomor WhatsApp, dan Alamat lengkap.');
      return;
    }

    setSubmittingOrder(true);
    try {
      // Server-side validation of latest product prices, stock & idempotency
      const serverItems = cart.map((c) => {
        const freshProd = products.find((p) => p.id === c.productId);
        const unitPrice = freshProd
          ? computeVariantPrice(freshProd, c.size, c.sleeveType).finalUnitPrice
          : c.unitPrice;
        return {
          productId: c.productId,
          sku: c.sku,
          name: freshProd?.name || c.name,
          imageUrl: freshProd?.imageUrl || c.imageUrl,
          size: c.size,
          sleeveType: c.sleeveType,
          color: c.color,
          quantity: c.quantity,
          unitPrice,
          lineTotal: Math.round(unitPrice * c.quantity),
        };
      });

      const res = await fetch('/api/orders/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey,
          items: serverItems,
          shippingCost: shippingEstimate,
          discount: 0,
        }),
      });
      const validated = await res.json();
      if (!validated.valid) {
        throw new Error(validated.error || 'Validasi checkout server gagal.');
      }
      if (validated.duplicate) {
        onToast('info', `Pesanan ${validated.orderNumber} sudah tersimpan.`);
        setConfirmedOrderNumber(validated.orderNumber);
        setCheckoutOpen(false);
        return;
      }

      await saveOrderWithAccounting({
        order: {
          orderNumber: validated.orderNumber,
          source: 'customer',
          customerUid,
          customerName: chkName.trim(),
          customerPhone: chkPhone.trim(),
          customerEmail: chkEmail.trim(),
          shippingAddress: chkAddress.trim(),
          province: chkProvince.trim(),
          regency: chkRegency.trim(),
          district: chkDistrict.trim(),
          village: chkVillage.trim(),
          postalCode: chkPostal.trim(),
          orderDate: todayIsoDate(),
          items: serverItems,
          designFileUrl: chkDesignUrl,
          designFileName: chkDesignName,
          shippingCost: shippingEstimate,
          subtotal: validated.subtotal,
          totalAmount: validated.totalAmount,
          paidAmount: 0,
          remainingDebt: validated.totalAmount,
          paymentMethod: 'Transfer Bank / Konfirmasi Admin',
          paymentStatus: 'Belum Dibayar',
          status: 'Pesanan Baru',
          notes: chkNotes.trim(),
          idempotencyKey,
        },
        actorName: chkName.trim(),
        deductStock: false,
      });

      await clearCartIndexedDB();
      await persistCart([]);
      setConfirmedOrderNumber(validated.orderNumber);
      setIdempotencyKey(`chk_${Date.now()}`);
      setCheckoutOpen(false);
      setCartOpen(false);
      setView('orders');
      onToast('success', `Pesanan ${validated.orderNumber} berhasil disimpan!`);
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Gagal menyimpan pesanan.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const unreadCustNotifs = notifications.filter((n) => !n.read);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col pb-20 md:pb-0">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-zinc-950/90 backdrop-blur border-b border-zinc-800 px-4 sm:px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => setView('home')}
            className="flex items-center gap-3 shrink-0 text-left"
          >
            <SafeImage
              src={BRAND_ASSETS.customerLogo}
              alt="Logo Customer CONSPIRACY"
              className="w-9 h-9 rounded-xl object-cover border border-zinc-700 bg-black"
            />
            <span className="font-display font-extrabold text-base tracking-tight text-white whitespace-nowrap">
              CONSPIRACY STORE
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-300">
            <button onClick={() => setView('home')} className={`whitespace-nowrap hover:text-white ${view === 'home' ? 'text-white underline underline-offset-4' : ''}`}>
              Beranda
            </button>
            <button onClick={() => setView('catalog')} className={`whitespace-nowrap hover:text-white ${view === 'catalog' ? 'text-white underline underline-offset-4' : ''}`}>
              Katalog
            </button>
            <button onClick={() => setView('orders')} className={`whitespace-nowrap hover:text-white ${view === 'orders' ? 'text-white underline underline-offset-4' : ''}`}>
              Pesanan Saya
            </button>
            <button onClick={() => setView('favorites')} className={`whitespace-nowrap hover:text-white ${view === 'favorites' ? 'text-white underline underline-offset-4' : ''}`}>
              Favorit
            </button>
            <button onClick={() => setView('account')} className={`whitespace-nowrap hover:text-white ${view === 'account' ? 'text-white underline underline-offset-4' : ''}`}>
              Akun
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>

            {customerUid && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen(!notifOpen)}
                  className="relative p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCustNotifs.length > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-600 text-[10px] font-bold text-white flex items-center justify-center">
                      {unreadCustNotifs.length}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-72 bg-zinc-900 border border-zinc-800 rounded-2xl p-4 shadow-2xl z-40 space-y-2">
                    <div className="flex justify-between items-center text-xs font-bold text-white">
                      <span>Notifikasi</span>
                      <button type="button" onClick={() => setNotifOpen(false)} className="text-zinc-400">Tutup</button>
                    </div>
                    <div className="max-h-56 overflow-y-auto space-y-2 text-xs">
                      {notifications.length === 0 ? (
                        <p className="text-zinc-500">Belum ada notifikasi.</p>
                      ) : (
                        notifications.map((n) => (
                          <div key={n.id} className="p-2.5 rounded-xl bg-zinc-950 border border-zinc-800">
                            <p className="font-bold text-white">{n.title}</p>
                            <p className="text-zinc-400 mt-0.5">{n.message}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="btn-3d relative px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Keranjang ({cart.reduce((s, c) => s + c.quantity, 0)})</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Store Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-8">
        {confirmedOrderNumber && (
          <div className="bg-emerald-950/60 border border-emerald-700 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-emerald-200">
                Pesanan {confirmedOrderNumber} Berhasil Disimpan!
              </p>
              <p className="text-xs text-emerald-300/80">
                Pesanan Anda telah masuk ke sistem Admin Workshop. Anda dapat memantau progresnya di menu Pesanan Saya.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmedOrderNumber(null)}
              className="text-xs text-emerald-300 hover:underline"
            >
              Tutup
            </button>
          </div>
        )}

        {view === 'home' && (
          <div className="space-y-10">
            {/* Search Bar + Quick Category */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    if (e.target.value) setView('catalog');
                  }}
                  placeholder="Cari kaos polos, sablon DTF, plastisol, hoodie, tote bag..."
                  className="w-full pl-10 pr-4 py-3 rounded-2xl bg-zinc-900 border border-zinc-800 text-sm text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              {!customerUid && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-4 py-3 rounded-2xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-xs font-semibold text-zinc-200 inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4 text-emerald-400" />
                  <span>Masuk / Daftar</span>
                </button>
              )}
              <button
                type="button"
                onClick={onBackToPortal}
                className="px-4 py-3 rounded-2xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-xs font-semibold text-zinc-400 hover:text-white whitespace-nowrap"
              >
                Ganti Portal
              </button>
            </div>

            {/* Hero Promo Banner from Database */}
            {banners[0] && (
              <div className="relative rounded-3xl overflow-hidden border border-zinc-800 bg-zinc-900">
                <div className="aspect-[16/7] min-h-[260px] w-full">
                  <SafeImage
                    src={banners[0].imageUrl || BRAND_ASSETS.heroBanner}
                    alt={banners[0].title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent flex flex-col justify-end p-6 sm:p-10">
                  <div className="max-w-2xl space-y-3">
                    <p className="text-xs font-medium text-emerald-400">
                      SABLON KAOS CONSPIRACY · BOALEMO GORONTALO
                    </p>
                    <h1 className="text-2xl sm:text-4xl font-extrabold text-white leading-tight text-balance">
                      {banners[0].title}
                    </h1>
                    <p className="text-xs sm:text-sm text-zinc-300">
                      {banners[0].subtitle}
                    </p>
                    <div className="pt-2 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={() => setView('catalog')}
                        className="btn-3d px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-bold"
                      >
                        {banners[0].ctaText || 'Jelajahi Katalog'}
                      </button>
                      <a
                        href={buildWaUrl(settings.whatsapp, 'Halo Admin SABLON KAOS CONSPIRACY, saya ingin konsultasi pesanan sablon custom.')}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-5 py-2.5 rounded-xl bg-zinc-900/90 border border-zinc-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                      >
                        <MessageCircle className="w-4 h-4 text-emerald-400" />
                        <span>Konsultasi WhatsApp</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Category Quick Filter */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">Kategori Produk &amp; Jasa Sablon</h2>
                <button type="button" onClick={() => setView('catalog')} className="text-xs text-emerald-400 hover:underline">
                  Lihat Semua →
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCatFilter('Semua');
                    setView('catalog');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-emerald-500 text-xs font-semibold text-zinc-200"
                >
                  Semua
                </button>
                {categories.slice(0, 10).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCatFilter(c.name);
                      setView('catalog');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-emerald-500 text-xs font-medium text-zinc-300"
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Featured / Latest Products */}
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white">Produk &amp; Layanan Terbaru</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {products.slice(0, 6).map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    isFav={favorites.some((f) => f.productId === p.id)}
                    onToggleFav={() => toggleFavorite(p.id)}
                    onOpen={() => openProductDetail(p)}
                  />
                ))}
              </div>
            </div>

            {/* Promo & Bestseller Highlight */}
            {(promoProducts.length > 0 || bestSellerProducts.length > 0) && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2">
                {promoProducts.length > 0 && (
                  <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
                    <h3 className="text-sm font-bold text-white">Sedang Promo Diskon</h3>
                    <div className="space-y-2">
                      {promoProducts.slice(0, 3).map((p) => (
                        <div
                          key={p.id}
                          onClick={() => openProductDetail(p)}
                          className="cursor-pointer flex items-center justify-between p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800"
                        >
                          <div>
                            <p className="text-xs font-bold text-white">{p.name}</p>
                            <p className="text-[11px] text-emerald-400">Diskon {p.discountPercent}%</p>
                          </div>
                          <span className="text-xs font-mono font-bold text-white">
                            {formatRp(computeVariantPrice(p, 'M', p.sleeveTypes?.[0] || 'Pendek').finalUnitPrice)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-bold text-white">Informasi Workshop Resmi</h3>
                  <div className="text-xs text-zinc-400 space-y-1.5 leading-relaxed">
                    <p className="text-white font-semibold">{settings.storeName}</p>
                    <p>{settings.address}, Kode Pos {settings.postalCode}</p>
                    <p>WhatsApp Resmi: <strong className="text-emerald-400">{STORE_IDENTITY.phoneDisplay}</strong></p>
                    <p>Pemilik: {settings.ownerName}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {view === 'catalog' && (
          <div className="space-y-6">
            <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari produk atau jasa sablon..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                />
              </div>
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              >
                <option value="Semua">Semua Kategori</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
              <select
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
                className="px-3 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              >
                <option value={0}>Semua Rentang Harga</option>
                <option value={75000}>Maks Rp 75.000</option>
                <option value={125000}>Maks Rp 125.000</option>
                <option value={250000}>Maks Rp 250.000</option>
              </select>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="px-3 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
              >
                <option value="terbaru">Terbaru</option>
                <option value="terlaris">Terlaris</option>
                <option value="termurah">Harga Terendah</option>
                <option value="termahal">Harga Tertinggi</option>
              </select>
            </div>

            {filteredProducts.length === 0 ? (
              <div className="p-12 text-center text-sm text-zinc-500 bg-zinc-900 border border-zinc-800 rounded-2xl">
                Tidak ada produk yang cocok dengan filter pencarian.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredProducts.map((p) => (
                  <ProductCard
                    key={p.id}
                    product={p}
                    isFav={favorites.some((f) => f.productId === p.id)}
                    onToggleFav={() => toggleFavorite(p.id)}
                    onOpen={() => openProductDetail(p)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {view === 'orders' && (
          <div className="space-y-5">
            <h2 className="text-xl font-bold text-white">Riwayat &amp; Lacak Pesanan Saya</h2>
            {!customerUid ? (
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm text-zinc-300">Silakan masuk ke akun Customer Anda untuk melihat riwayat pesanan &amp; status produksi.</p>
                <button type="button" onClick={onOpenAuth} className="btn-3d px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">
                  Masuk / Daftar Sekarang
                </button>
              </div>
            ) : orders.length === 0 ? (
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center text-sm text-zinc-500">
                Belum ada pesanan. Mulai belanja dari Katalog CONSPIRACY!
              </div>
            ) : (
              <div className="space-y-4">
                {orders.map((o) => {
                  const history = statusHistory.filter((h) => h.orderId === o.id);
                  return (
                    <div key={o.id} className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-mono font-bold text-emerald-400">{o.orderNumber}</p>
                          <p className="text-sm font-bold text-white mt-0.5">{o.status}</p>
                          <p className="text-xs text-zinc-400">
                            Tanggal: {o.orderDate || o.createdAt?.slice(0, 10)} · Pembayaran: {o.paymentStatus}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-sm font-extrabold text-white tabular-nums">{formatRp(o.totalAmount)}</p>
                          <p className="text-xs text-zinc-400 tabular-nums">
                            Dibayar: {formatRp(o.paidAmount)} · Sisa: {formatRp(o.remainingDebt)}
                          </p>
                        </div>
                      </div>
                      <div className="text-xs text-zinc-300 border-t border-zinc-800 pt-2">
                        {o.items.map((it, idx) => (
                          <div key={idx} className="flex justify-between py-0.5">
                            <span>{it.name} ({it.size}/{it.sleeveType}/{it.color}) x{it.quantity}</span>
                            <span className="font-mono">{formatRp(it.lineTotal)}</span>
                          </div>
                        ))}
                      </div>
                      {history.length > 0 && (
                        <div className="pt-2 border-t border-zinc-800 text-[11px] text-zinc-400 space-y-1">
                          <p className="font-semibold text-zinc-300">Riwayat Status:</p>
                          {history.map((h) => (
                            <p key={h.id}>• {h.toStatus} ({h.createdAt?.slice(0, 16).replace('T', ' ')})</p>
                          ))}
                        </div>
                      )}
                      <div className="pt-1 flex justify-end">
                        <a
                          href={buildWaUrl(settings.whatsapp, `Halo Admin CONSPIRACY, saya ingin menanyakan pesanan ${o.orderNumber} a.n. ${o.customerName}.`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-2 rounded-xl bg-emerald-600/20 border border-emerald-700/50 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Hubungi Admin</span>
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {view === 'favorites' && (
          <div className="space-y-5">
            <h2 className="text-xl font-bold text-white">Daftar Produk Favorit</h2>
            {favorites.length === 0 ? (
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center text-sm text-zinc-500">
                Belum ada produk yang ditandai favorit.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {products
                  .filter((p) => favorites.some((f) => f.productId === p.id))
                  .map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      isFav
                      onToggleFav={() => toggleFavorite(p.id)}
                      onOpen={() => openProductDetail(p)}
                    />
                  ))}
              </div>
            )}
          </div>
        )}

        {view === 'account' && (
          <div className="max-w-2xl mx-auto space-y-5">
            <h2 className="text-xl font-bold text-white">Profil &amp; Alamat Customer</h2>
            {!customerUid ? (
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm text-zinc-300">Anda sedang menjelajah sebagai tamu.</p>
                <button type="button" onClick={onOpenAuth} className="btn-3d px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">
                  Login / Daftar Akun
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!profile) return;
                    const updated: UserProfile = {
                      ...profile,
                      fullName: chkName.trim() || profile.fullName,
                      phone: chkPhone.trim() || profile.phone,
                      email: chkEmail.trim(),
                      address: chkAddress.trim(),
                      province: chkProvince.trim(),
                      regency: chkRegency.trim(),
                      district: chkDistrict.trim(),
                      village: chkVillage.trim(),
                      postalCode: chkPostal.trim(),
                      updatedAt: new Date().toISOString(),
                    };
                    await setDoc(doc(db, 'profiles', customerUid), updated);
                    await upsertCustomerFromProfile(updated);
                    onToast('success', 'Profil & alamat berhasil diperbarui.');
                  }}
                  className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-zinc-400 mb-1">Nama Lengkap</label>
                      <input type="text" value={chkName} onChange={(e) => setChkName(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" required />
                    </div>
                    <div>
                      <label className="block text-zinc-400 mb-1">Nomor HP / WhatsApp</label>
                      <input type="tel" value={chkPhone} onChange={(e) => setChkPhone(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" required />
                    </div>
                  </div>
                  <div className="text-xs">
                    <label className="block text-zinc-400 mb-1">Alamat Lengkap</label>
                    <textarea rows={2} value={chkAddress} onChange={(e) => setChkAddress(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <input type="text" value={chkProvince} onChange={(e) => setChkProvince(e.target.value)} placeholder="Provinsi" className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
                    <input type="text" value={chkRegency} onChange={(e) => setChkRegency(e.target.value)} placeholder="Kabupaten" className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
                    <input type="text" value={chkDistrict} onChange={(e) => setChkDistrict(e.target.value)} placeholder="Kecamatan" className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
                    <input type="text" value={chkPostal} onChange={(e) => setChkPostal(e.target.value)} placeholder="Kode Pos" className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
                  </div>
                  <button type="submit" className="btn-3d px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">
                    Simpan Profil &amp; Alamat
                  </button>
                </form>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!auth.currentUser || newPassInput.length < 6) return;
                    try {
                      await updatePassword(auth.currentUser, newPassInput);
                      onToast('success', 'Password berhasil diubah.');
                      setNewPassInput('');
                    } catch (err) {
                      onToast('error', err instanceof Error ? err.message : 'Gagal mengubah password (login Google dikelola melalui Google).');
                    }
                  }}
                  className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 flex items-center gap-3"
                >
                  <input
                    type="password"
                    value={newPassInput}
                    onChange={(e) => setNewPassInput(e.target.value)}
                    placeholder="Password baru (min. 6 karakter)"
                    className="flex-1 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                  />
                  <button type="submit" className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white">
                    Ubah Password
                  </button>
                </form>

                <button
                  type="button"
                  onClick={async () => {
                    await logOut();
                    onToast('info', 'Anda telah keluar.');
                    onBackToPortal();
                  }}
                  className="w-full py-3 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-rose-600 text-rose-400 text-xs font-bold inline-flex items-center justify-center gap-2"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Logout dari Akun</span>
                </button>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-zinc-900/95 backdrop-blur border-t border-zinc-800 grid grid-cols-5 py-1.5">
        {[
          { id: 'home', label: 'Beranda', icon: Home },
          { id: 'catalog', label: 'Katalog', icon: ShoppingBag },
          { id: 'orders', label: 'Pesanan', icon: Package },
          { id: 'favorites', label: 'Favorit', icon: Heart },
          { id: 'account', label: 'Akun', icon: User },
        ].map((n) => {
          const Icon = n.icon;
          const active = view === n.id;
          return (
            <button
              key={n.id}
              type="button"
              onClick={() => setView(n.id as StoreView)}
              className={`flex flex-col items-center justify-center py-1 text-[10px] font-semibold ${
                active ? 'text-emerald-400' : 'text-zinc-400'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{n.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Product Detail Modal */}
      {selectedProd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 overflow-y-auto">
          <div className="w-full max-w-3xl bg-zinc-900 border border-zinc-800 rounded-3xl overflow-hidden grid grid-cols-1 md:grid-cols-2">
            <div className="aspect-[4/3] md:aspect-auto bg-zinc-950">
              <SafeImage src={selectedProd.imageUrl} alt={selectedProd.name} className="w-full h-full object-cover" />
            </div>
            <div className="p-6 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] text-emerald-400 font-medium">{selectedProd.categoryName} · SKU {selectedProd.sku}</p>
                    <h3 className="text-lg font-extrabold text-white mt-0.5">{selectedProd.name}</h3>
                  </div>
                  <button type="button" onClick={() => setSelectedProd(null)} className="p-1.5 rounded-lg text-zinc-400 hover:text-white">
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {(() => {
                  const { unitPrice, finalUnitPrice } = computeVariantPrice(selectedProd, selSize, selSleeve);
                  return (
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-2xl font-extrabold font-mono text-emerald-400">{formatRp(finalUnitPrice)}</span>
                      {finalUnitPrice < unitPrice && (
                        <span className="text-xs font-mono text-zinc-500 line-through">{formatRp(unitPrice)}</span>
                      )}
                    </div>
                  );
                })()}

                <p className="text-xs text-zinc-400 leading-relaxed">{selectedProd.description}</p>
                <p className="text-xs text-zinc-300">Stok tersedia: <strong className="font-mono">{selectedProd.stock} {selectedProd.unit || 'pcs'}</strong></p>

                {/* Size Selector */}
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">Pilih Ukuran (Harga Dinamis)</label>
                  <div className="flex flex-wrap gap-1.5">
                    {SIZE_OPTIONS.map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setSelSize(sz)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                          selSize === sz ? 'bg-emerald-600 border-emerald-500 text-white' : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sleeve Selector */}
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">Model Lengan</label>
                  <div className="flex flex-wrap gap-1.5">
                    {(selectedProd.sleeveTypes || ['Pendek', 'Panjang']).map((sl) => (
                      <button
                        key={sl}
                        type="button"
                        onClick={() => setSelSleeve(sl)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                          selSleeve === sl ? 'bg-emerald-600 border-emerald-500 text-white' : 'bg-zinc-950 border-zinc-800 text-zinc-300'
                        }`}
                      >
                        {sl}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Color + Qty */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Warna</label>
                    <select
                      value={selColor}
                      onChange={(e) => setSelColor(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-white"
                    >
                      {(selectedProd.colors || ['Hitam', 'Putih']).map((col) => (
                        <option key={col} value={col}>{col}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Jumlah</label>
                    <div className="flex items-center border border-zinc-800 rounded-xl bg-zinc-950">
                      <button type="button" onClick={() => setSelQty(Math.max(1, selQty - 1))} className="px-3 py-2 text-zinc-300"><Minus className="w-3.5 h-3.5" /></button>
                      <span className="flex-1 text-center text-xs font-mono font-bold text-white">{selQty}</span>
                      <button type="button" onClick={() => setSelQty(selQty + 1)} className="px-3 py-2 text-zinc-300"><Plus className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={selectedProd.stock <= 0}
                onClick={() => {
                  addToCart(selectedProd, selSize, selSleeve, selColor, selQty, selCustomNotes);
                  setSelectedProd(null);
                  setCartOpen(true);
                }}
                className="btn-3d mt-4 w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold disabled:opacity-50"
              >
                {selectedProd.stock <= 0 ? 'Stok Habis' : 'Tambah ke Keranjang'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cart Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/75">
          <div className="w-full max-w-md bg-zinc-900 border-l border-zinc-800 h-full flex flex-col">
            <div className="p-5 border-b border-zinc-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Keranjang Belanja ({cart.length})</h3>
              <button type="button" onClick={() => setCartOpen(false)} className="p-1.5 rounded-lg text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {cart.length === 0 ? (
                <p className="text-center text-sm text-zinc-500 py-10">Keranjang masih kosong.</p>
              ) : (
                cart.map((it) => (
                  <div key={it.cartItemId} className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3 flex gap-3">
                    <SafeImage src={it.imageUrl} alt={it.name} className="w-16 h-16 rounded-xl object-cover shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-white truncate">{it.name}</p>
                      <p className="text-[11px] text-zinc-400">{it.size} · {it.sleeveType} · {it.color}</p>
                      <p className="text-xs font-mono font-bold text-emerald-400 mt-1">{formatRp(it.unitPrice)}</p>
                      <div className="flex items-center justify-between mt-2">
                        <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1">
                          <button
                            type="button"
                            onClick={() => {
                              const next = it.quantity <= 1
                                ? cart.filter((c) => c.cartItemId !== it.cartItemId)
                                : cart.map((c) => (c.cartItemId === it.cartItemId ? { ...c, quantity: c.quantity - 1 } : c));
                              persistCart(next);
                            }}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="text-xs font-mono">{it.quantity}</span>
                          <button
                            type="button"
                            onClick={() =>
                              persistCart(
                                cart.map((c) => (c.cartItemId === it.cartItemId ? { ...c, quantity: c.quantity + 1 } : c))
                              )
                            }
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => persistCart(cart.filter((c) => c.cartItemId !== it.cartItemId))}
                          className="text-rose-400 hover:text-rose-300"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
            {cart.length > 0 && (
              <div className="p-5 border-t border-zinc-800 space-y-3 bg-zinc-950">
                <div className="flex justify-between text-xs text-zinc-400">
                  <span>Subtotal Produk</span>
                  <span className="font-mono text-white">{formatRp(cartSubtotal)}</span>
                </div>
                <div className="flex justify-between text-xs text-zinc-400">
                  <span>Estimasi Ongkos Kirim</span>
                  <span className="font-mono text-white">{formatRp(shippingEstimate)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-white pt-2 border-t border-zinc-800">
                  <span>Total Pembayaran</span>
                  <span className="font-mono text-emerald-400">{formatRp(cartTotal)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCartOpen(false);
                    setCheckoutOpen(true);
                  }}
                  className="btn-3d w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-bold"
                >
                  Lanjut ke Checkout
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Checkout Modal */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 overflow-y-auto">
          <form
            onSubmit={handleCheckoutSubmit}
            className="w-full max-w-3xl bg-zinc-900 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <h3 className="text-base font-bold text-white">Checkout &amp; Pengiriman Pesanan</h3>
              <button type="button" onClick={() => setCheckoutOpen(false)} className="text-xs text-zinc-400 hover:text-white">
                Tutup
              </button>
            </div>

            {!customerUid && (
              <div className="rounded-xl bg-amber-950/60 border border-amber-700 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
                <span>Login akun Customer diperlukan untuk menyimpan riwayat pesanan Anda ke database pusat.</span>
                <button type="button" onClick={onOpenAuth} className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-bold">
                  Login / Daftar Cepat
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block text-zinc-400 mb-1">Nama Lengkap *</label>
                <input type="text" value={chkName} onChange={(e) => setChkName(e.target.value)} required className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Nomor WhatsApp *</label>
                <input type="tel" value={chkPhone} onChange={(e) => setChkPhone(e.target.value)} required className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Email</label>
                <input type="email" value={chkEmail} onChange={(e) => setChkEmail(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
              </div>
            </div>

            <div className="text-xs">
              <label className="block text-zinc-400 mb-1">Alamat Lengkap *</label>
              <textarea rows={2} value={chkAddress} onChange={(e) => setChkAddress(e.target.value)} required className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
              <input type="text" value={chkProvince} onChange={(e) => setChkProvince(e.target.value)} placeholder="Provinsi" className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
              <input type="text" value={chkRegency} onChange={(e) => setChkRegency(e.target.value)} placeholder="Kabupaten" className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
              <input type="text" value={chkDistrict} onChange={(e) => setChkDistrict(e.target.value)} placeholder="Kecamatan" className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
              <input type="text" value={chkVillage} onChange={(e) => setChkVillage(e.target.value)} placeholder="Desa" className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
              <input type="text" value={chkPostal} onChange={(e) => setChkPostal(e.target.value)} placeholder="Kode Pos" className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-zinc-400 mb-1">Upload File Desain (Opsional, Maks {settings.maxDesignFileSizeMb || 10} MB)</label>
                <label className="cursor-pointer flex items-center gap-2 px-3 py-2.5 rounded-xl bg-zinc-950 border border-dashed border-zinc-700 text-zinc-300">
                  <Upload className="w-4 h-4 text-emerald-400" />
                  <span className="truncate">{uploadingDesign ? 'Mengunggah...' : chkDesignName || 'JPG / PNG / PDF / SVG'}</span>
                  <input
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf,.svg,.webp"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      setUploadingDesign(true);
                      try {
                        const res = await uploadDesignFile(f, `designs/customers/${customerUid || 'guest'}`, settings.maxDesignFileSizeMb || 10);
                        setChkDesignUrl(res.url);
                        setChkDesignName(res.fileName);
                        onToast('success', 'Desain terunggah.');
                      } catch (err) {
                        onToast('error', err instanceof Error ? err.message : 'Gagal upload file desain.');
                      } finally {
                        setUploadingDesign(false);
                      }
                    }}
                    className="hidden"
                  />
                </label>
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Catatan Pesanan</label>
                <input type="text" value={chkNotes} onChange={(e) => setChkNotes(e.target.value)} placeholder="Posisi sablon, ukuran desain, dll" className="w-full px-3 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 text-white" />
              </div>
            </div>

            {/* Summary */}
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-2 text-xs">
              <p className="font-bold text-white">Ringkasan Pesanan ({cart.length} item)</p>
              {cart.map((c) => (
                <div key={c.cartItemId} className="flex justify-between text-zinc-300">
                  <span>{c.name} ({c.size}/{c.sleeveType}/{c.color}) x{c.quantity}</span>
                  <span className="font-mono">{formatRp(c.unitPrice * c.quantity)}</span>
                </div>
              ))}
              <div className="flex justify-between pt-2 border-t border-zinc-800 text-zinc-400">
                <span>Ongkos Kirim</span>
                <span className="font-mono">{formatRp(shippingEstimate)}</span>
              </div>
              <div className="flex justify-between font-bold text-sm text-white">
                <span>Total Pembayaran</span>
                <span className="font-mono text-emerald-400">{formatRp(cartTotal)}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCheckoutOpen(false)} className="px-4 py-2.5 rounded-xl bg-zinc-800 text-xs font-semibold text-zinc-300">
                Batal
              </button>
              <button
                type="submit"
                disabled={submittingOrder}
                className="btn-3d px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white disabled:opacity-60"
              >
                {submittingOrder ? 'Memproses ke Server...' : 'Buat Pesanan Sekarang'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

const ProductCard: React.FC<{
  product: ProductItem;
  isFav: boolean;
  onToggleFav: () => void;
  onOpen: () => void;
}> = ({ product, isFav, onToggleFav, onOpen }) => {
  const minPrice = product.sizePrices?.S ?? product.basePrice;
  const maxPrice = (product.sizePrices?.XXL ?? product.basePrice) + (product.sleeveExtraPrices?.Panjang ?? 12000);

  return (
    <div className="group bg-zinc-900 border border-zinc-800 hover:border-zinc-700 rounded-2xl overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5">
      <div onClick={onOpen} className="cursor-pointer aspect-[4/3] bg-zinc-950 relative overflow-hidden">
        <SafeImage
          src={product.imageUrl}
          alt={product.name}
          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
          fallbackLabel={product.name}
        />
      </div>
      <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
        <div>
          <div className="flex items-center justify-between text-[11px] text-zinc-400">
            <span className="truncate">{product.categoryName}</span>
            <button
              type="button"
              onClick={onToggleFav}
              className={`p-1 rounded-lg ${isFav ? 'text-rose-500' : 'text-zinc-500 hover:text-zinc-300'}`}
              title="Favorit"
            >
              <Heart className="w-4 h-4" fill={isFav ? 'currentColor' : 'none'} />
            </button>
          </div>
          <h3 onClick={onOpen} className="cursor-pointer text-sm font-bold text-white mt-1 line-clamp-2 hover:text-emerald-400">
            {product.name}
          </h3>
        </div>
        <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
          <div>
            <p className="text-xs font-mono font-bold text-emerald-400">
              {minPrice === maxPrice ? formatRp(minPrice) : `${formatRp(minPrice)} – ${formatRp(maxPrice)}`}
            </p>
            <p className="text-[11px] text-zinc-500">Stok: {product.stock} {product.unit || 'pcs'}</p>
          </div>
          <button
            type="button"
            onClick={onOpen}
            className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-emerald-600 text-xs font-semibold text-white transition-colors"
          >
            Pilih Varian
          </button>
        </div>
      </div>
    </div>
  );
};
