import React, { useEffect, useState } from 'react';
import { collection, doc, limit, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import {
  BarChart3,
  Bell,
  Boxes,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Package,
  Settings,
  ShoppingBag,
  Users,
  Wallet,
} from 'lucide-react';
import { BRAND_ASSETS, DEFAULT_STORE_SETTINGS } from '../lib/constants.ts';
import { db, handleFirestoreError, logOut, OperationType } from '../lib/firebase.ts';
import { ensureStoreDefaults } from '../lib/storeService.ts';
import { AdminInventoryFinanceReports } from './admin/AdminInventoryFinanceReports.tsx';
import { AdminOrdersAndSablon } from './admin/AdminOrdersAndSablon.tsx';
import { AdminOverview } from './admin/AdminOverview.tsx';
import { AdminProductsAndCustomers } from './admin/AdminProductsAndCustomers.tsx';
import { PWAInstallButton, SafeImage } from './CommonUI.tsx';
import { InvoiceModal } from './InvoiceModal.tsx';
import type {
  ActivityLog,
  AdminAccount,
  Banner,
  CashTransaction,
  CustomerRecord,
  InventoryMovement,
  NotificationItem,
  OrderRecord,
  PasswordResetRequest,
  PaymentRecord,
  ProductCategory,
  ProductCost,
  ProductItem,
  PurchaseRecord,
  StoreSettings,
  Supplier,
} from '../types.ts';

interface AdminDashboardProps {
  adminName: string;
  onLogout: () => void;
  onSwitchToStore: () => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

type AdminTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'customers'
  | 'inventory'
  | 'finance'
  | 'reports'
  | 'settings';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  adminName,
  onLogout,
  onSwitchToStore,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [invoiceOrder, setInvoiceOrder] = useState<OrderRecord | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);

  // Live Database State
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [productCosts, setProductCosts] = useState<ProductCost[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [resetRequests, setResetRequests] = useState<PasswordResetRequest[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);

  useEffect(() => {
    ensureStoreDefaults();

    const unsubs: Array<() => void> = [];

    const listenCol = <T,>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      maxRows = 150,
      orderField?: string
    ) => {
      const q = orderField
        ? query(collection(db, colName), orderBy(orderField, 'desc'), limit(maxRows))
        : query(collection(db, colName), limit(maxRows));
      const unsub = onSnapshot(
        q,
        (snap) => {
          setter(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, colName)
      );
      unsubs.push(unsub);
    };

    listenCol<OrderRecord>('orders', setOrders, 200, 'createdAt');
    listenCol<ProductItem>('products', setProducts, 150);
    listenCol<ProductCost>('product_costs', setProductCosts, 150);
    listenCol<ProductCategory>('product_categories', setCategories, 100);
    listenCol<CustomerRecord>('customers', setCustomers, 200);
    listenCol<PaymentRecord>('payments', setPayments, 200, 'createdAt');
    listenCol<Supplier>('suppliers', setSuppliers, 100);
    listenCol<PurchaseRecord>('purchases', setPurchases, 150, 'createdAt');
    listenCol<InventoryMovement>('inventory_movements', setMovements, 150, 'createdAt');
    listenCol<CashTransaction>('cash_transactions', setCashTransactions, 200, 'createdAt');
    listenCol<Banner>('banners', setBanners, 20);
    listenCol<AdminAccount>('admins', setAdmins, 20);
    listenCol<NotificationItem>('notifications', setNotifications, 50, 'createdAt');
    listenCol<PasswordResetRequest>('password_reset_requests', setResetRequests, 50, 'createdAt');
    listenCol<ActivityLog>('activity_logs', setActivityLogs, 100, 'createdAt');

    unsubs.push(
      onSnapshot(
        doc(db, 'store_settings', 'main'),
        (snap) => {
          if (snap.exists()) {
            setSettings({ ...DEFAULT_STORE_SETTINGS, ...(snap.data() as StoreSettings) });
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'store_settings/main')
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, []);

  const unreadAdminNotifs = notifications.filter((n) => n.targetRole === 'admin' && !n.read);

  const menuItems: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }>; color: string }> = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard, color: 'bg-rose-600' },
    { id: 'orders', label: 'Pesanan Sablon', icon: ClipboardList, color: 'bg-indigo-600' },
    { id: 'products', label: 'Produk & Jasa', icon: Package, color: 'bg-violet-600' },
    { id: 'customers', label: 'Pelanggan', icon: Users, color: 'bg-sky-600' },
    { id: 'inventory', label: 'Pembelian & Stok', icon: Boxes, color: 'bg-amber-600' },
    { id: 'finance', label: 'Keuangan & Kas', icon: Wallet, color: 'bg-emerald-600' },
    { id: 'reports', label: 'Laporan & Ekspor', icon: BarChart3, color: 'bg-teal-600' },
    { id: 'settings', label: 'Pengaturan Toko', icon: Settings, color: 'bg-zinc-600' },
  ];

  const handleLogoutClick = async () => {
    await logOut();
    onLogout();
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex w-64 shrink-0 flex-col justify-between bg-zinc-900/90 border-r border-zinc-800 p-4 sticky top-0 h-screen">
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-1">
            <SafeImage
              src={BRAND_ASSETS.adminLogo}
              alt="Logo Admin CONSPIRACY"
              className="w-10 h-10 rounded-xl object-cover border border-zinc-700 bg-black shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display font-extrabold text-sm text-white truncate">CONSPIRACY</p>
              <p className="text-[11px] text-rose-400 truncate">Admin: {adminName}</p>
            </div>
          </div>

          <nav className="space-y-1.5">
            {menuItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                    active
                      ? 'bg-zinc-800 text-white shadow-sm border border-zinc-700'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-800/50'
                  }`}
                >
                  <div className={`icon-3d w-7 h-7 rounded-lg ${item.color} flex items-center justify-center text-white shrink-0`}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2 pt-4 border-t border-zinc-800">
          <button
            type="button"
            onClick={onSwitchToStore}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-700/40 text-emerald-300 text-xs font-semibold"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>Lihat Toko Customer</span>
          </button>
          <button
            type="button"
            onClick={handleLogoutClick}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-semibold"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar Admin</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        <header className="no-print sticky top-0 z-30 bg-zinc-950/90 backdrop-blur border-b border-zinc-800 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <SafeImage
              src={BRAND_ASSETS.adminLogo}
              alt="Logo Admin"
              className="w-8 h-8 rounded-lg object-cover lg:hidden"
            />
            <h1 className="text-base sm:text-lg font-extrabold text-white truncate">
              {menuItems.find((m) => m.id === activeTab)?.label || 'Dashboard Admin'}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen(!notifOpen)}
                className="relative p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white"
              >
                <Bell className="w-4 h-4" />
                {unreadAdminNotifs.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-[10px] font-bold text-white flex items-center justify-center">
                    {unreadAdminNotifs.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-zinc-900 border border-zinc-800 rounded-2xl p-4 shadow-2xl z-40 space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-white">Notifikasi Admin</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-[11px] text-zinc-400"
                    >
                      Tutup
                    </button>
                  </div>
                  <div className="max-h-60 overflow-y-auto space-y-2 text-xs">
                    {notifications.filter((n) => n.targetRole === 'admin').length === 0 ? (
                      <p className="text-zinc-500">Belum ada notifikasi.</p>
                    ) : (
                      notifications
                        .filter((n) => n.targetRole === 'admin')
                        .slice(0, 10)
                        .map((n) => (
                          <div
                            key={n.id}
                            onClick={() => updateDoc(doc(db, 'notifications', n.id), { read: true })}
                            className={`p-2.5 rounded-xl border cursor-pointer ${
                              n.read ? 'bg-zinc-950 border-zinc-800 text-zinc-400' : 'bg-rose-950/30 border-rose-800 text-white'
                            }`}
                          >
                            <p className="font-bold">{n.title}</p>
                            <p className="text-[11px] mt-0.5">{n.message}</p>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleLogoutClick}
              className="lg:hidden p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-300"
              title="Keluar"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <AdminOverview
              orders={orders}
              products={products}
              productCosts={productCosts}
              payments={payments}
              cashTransactions={cashTransactions}
              onOpenOrder={(o) => {
                setInvoiceOrder(o);
              }}
              onNavigateTab={(t) => setActiveTab(t as AdminTab)}
            />
          )}

          {activeTab === 'orders' && (
            <AdminOrdersAndSablon
              orders={orders}
              products={products}
              customers={customers}
              payments={payments}
              settings={settings}
              actorName={adminName}
              onPreviewInvoice={(o) => setInvoiceOrder(o)}
              onToast={onToast}
            />
          )}

          {(activeTab === 'products' || activeTab === 'customers') && (
            <AdminProductsAndCustomers
              mode={activeTab}
              products={products}
              productCosts={productCosts}
              categories={categories}
              customers={customers}
              orders={orders}
              actorName={adminName}
              onToast={onToast}
            />
          )}

          {(activeTab === 'inventory' ||
            activeTab === 'finance' ||
            activeTab === 'reports' ||
            activeTab === 'settings') && (
            <AdminInventoryFinanceReports
              section={activeTab}
              products={products}
              productCosts={productCosts}
              suppliers={suppliers}
              purchases={purchases}
              movements={movements}
              cashTransactions={cashTransactions}
              orders={orders}
              payments={payments}
              customers={customers}
              banners={banners}
              admins={admins}
              resetRequests={resetRequests}
              activityLogs={activityLogs}
              settings={settings}
              actorName={adminName}
              onToast={onToast}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-zinc-900/95 backdrop-blur border-t border-zinc-800 flex items-center overflow-x-auto px-2 py-1.5 gap-1">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center min-w-[68px] py-1.5 px-2 rounded-xl text-[10px] font-semibold shrink-0 ${
                active ? 'bg-rose-600 text-white' : 'text-zinc-400'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="truncate max-w-[64px]">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      {invoiceOrder && (
        <InvoiceModal
          order={invoiceOrder}
          settings={settings}
          onClose={() => setInvoiceOrder(null)}
          onToast={onToast}
        />
      )}
    </div>
  );
};
