import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  DollarSign,
  Package,
  ShoppingBag,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatRp } from '../../lib/constants.ts';
import type { CashTransaction, OrderRecord, PaymentRecord, ProductCost, ProductItem } from '../../types.ts';

interface AdminOverviewProps {
  orders: OrderRecord[];
  products: ProductItem[];
  productCosts: ProductCost[];
  payments: PaymentRecord[];
  cashTransactions: CashTransaction[];
  onOpenOrder: (order: OrderRecord) => void;
  onNavigateTab: (tab: string) => void;
}

export const AdminOverview: React.FC<AdminOverviewProps> = ({
  orders,
  products,
  productCosts,
  payments,
  cashTransactions,
  onOpenOrder,
  onNavigateTab,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);
  const [dateFrom, setDateFrom] = useState(`${today.slice(0, 4)}-01-01`);
  const [dateTo, setDateTo] = useState(today);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);

  const costMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of productCosts) map.set(c.productId, c.costPrice);
    return map;
  }, [productCosts]);

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== 'Dibatalkan'),
    [orders]
  );

  const filteredOrders = useMemo(
    () =>
      activeOrders.filter((o) => {
        const d = o.orderDate || (o.createdAt ? o.createdAt.slice(0, 10) : today);
        return (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo);
      }),
    [activeOrders, dateFrom, dateTo, today]
  );

  const filteredCash = useMemo(
    () =>
      cashTransactions.filter((t) => {
        const d = t.date || (t.createdAt ? t.createdAt.slice(0, 10) : today);
        return (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo);
      }),
    [cashTransactions, dateFrom, dateTo, today]
  );

  const kpis = useMemo(() => {
    const salesToday = activeOrders
      .filter((o) => (o.orderDate || o.createdAt?.slice(0, 10)) === today)
      .reduce((acc, o) => acc + o.totalAmount, 0);

    const salesMonth = activeOrders
      .filter((o) => (o.orderDate || o.createdAt?.slice(0, 10) || '').startsWith(selectedMonth))
      .reduce((acc, o) => acc + o.totalAmount, 0);

    const totalOrdersCount = filteredOrders.length;
    const processingCount = filteredOrders.filter((o) =>
      ['Pesanan Baru', 'Menunggu Konfirmasi', 'Menunggu Pembayaran', 'Pembayaran Diterima', 'Diproses'].includes(o.status)
    ).length;
    const readyCount = filteredOrders.filter((o) =>
      ['Sedang Dikemas', 'Dikirim'].includes(o.status)
    ).length;
    const completedCount = filteredOrders.filter((o) => o.status === 'Selesai').length;

    const totalReceivables = activeOrders.reduce((acc, o) => acc + Math.max(0, o.remainingDebt), 0);

    const totalIncomingCash = filteredCash
      .filter((t) => t.type === 'masuk')
      .reduce((acc, t) => acc + t.amount, 0);

    const totalExpenses = filteredCash
      .filter((t) => t.type === 'keluar')
      .reduce((acc, t) => acc + t.amount, 0);

    let estimatedCogs = 0;
    for (const o of filteredOrders) {
      for (const it of o.items) {
        estimatedCogs += (costMap.get(it.productId) || 0) * it.quantity;
      }
    }
    const operationalExpenses = filteredCash
      .filter((t) => t.type === 'keluar' && t.category !== 'Pembelian Bahan')
      .reduce((acc, t) => acc + t.amount, 0);
    const recognizedRevenue = filteredOrders.reduce((acc, o) => acc + o.totalAmount, 0);
    const netProfit = recognizedRevenue - estimatedCogs - operationalExpenses;

    const dpTotal = payments
      .filter((p) => p.type === 'DP')
      .reduce((acc, p) => acc + p.amount, 0);
    const settlementTotal = payments
      .filter((p) => p.type === 'Pelunasan' || p.type === 'Cicilan')
      .reduce((acc, p) => acc + p.amount, 0);

    return {
      salesToday,
      salesMonth,
      totalOrdersCount,
      processingCount,
      readyCount,
      completedCount,
      totalReceivables,
      totalIncomingCash,
      totalExpenses,
      netProfit,
      dpTotal,
      settlementTotal,
    };
  }, [activeOrders, filteredOrders, filteredCash, payments, today, selectedMonth, costMap]);

  const dailyChartData = useMemo(() => {
    const map = new Map<string, { date: string; penjualan: number; pemasukan: number; pengeluaran: number }>();
    for (const o of filteredOrders) {
      const d = o.orderDate || (o.createdAt ? o.createdAt.slice(0, 10) : today);
      const cur = map.get(d) || { date: d, penjualan: 0, pemasukan: 0, pengeluaran: 0 };
      cur.penjualan += o.totalAmount;
      map.set(d, cur);
    }
    for (const c of filteredCash) {
      const d = c.date || (c.createdAt ? c.createdAt.slice(0, 10) : today);
      const cur = map.get(d) || { date: d, penjualan: 0, pemasukan: 0, pengeluaran: 0 };
      if (c.type === 'masuk') cur.pemasukan += c.amount;
      else cur.pengeluaran += c.amount;
      map.set(d, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14)
      .map((r) => ({ ...r, label: r.date.slice(5) }));
  }, [filteredOrders, filteredCash, today]);

  const monthlyChartData = useMemo(() => {
    const map = new Map<string, { month: string; omzet: number; keuntungan: number }>();
    for (const o of activeOrders) {
      const m = (o.orderDate || o.createdAt || today).slice(0, 7);
      const cur = map.get(m) || { month: m, omzet: 0, keuntungan: 0 };
      cur.omzet += o.totalAmount;
      let orderCost = 0;
      for (const it of o.items) orderCost += (costMap.get(it.productId) || 0) * it.quantity;
      cur.keuntungan += o.totalAmount - orderCost;
      map.set(m, cur);
    }
    for (const c of cashTransactions) {
      if (c.type === 'keluar' && c.category !== 'Pembelian Bahan') {
        const m = (c.date || c.createdAt || today).slice(0, 7);
        const cur = map.get(m) || { month: m, omzet: 0, keuntungan: 0 };
        cur.keuntungan -= c.amount;
        map.set(m, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.month.localeCompare(b.month));
  }, [activeOrders, cashTransactions, costMap, today]);

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.kind === 'produk' && p.stock <= (p.minStock ?? 10)),
    [products]
  );

  const dueSoonOrders = useMemo(() => {
    const plusTwoDays = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    return activeOrders.filter(
      (o) => o.status !== 'Selesai' && o.dueDate && o.dueDate <= plusTwoDays
    );
  }, [activeOrders]);

  const unfinishedOrders = useMemo(
    () => activeOrders.filter((o) => o.status !== 'Selesai').slice(0, 6),
    [activeOrders]
  );

  const kpiCards = [
    { label: 'Penjualan Hari Ini', value: formatRp(kpis.salesToday), icon: ShoppingBag, color: 'bg-rose-600' },
    { label: 'Penjualan Bulan Ini', value: formatRp(kpis.salesMonth), icon: Calendar, color: 'bg-indigo-600' },
    { label: 'Total Pesanan Masuk', value: String(kpis.totalOrdersCount), icon: Package, color: 'bg-sky-600' },
    { label: 'Sedang Diproses', value: String(kpis.processingCount), icon: Clock, color: 'bg-amber-600' },
    { label: 'Siap Diambil / Kirim', value: String(kpis.readyCount), icon: TruckIconFallback, color: 'bg-violet-600' },
    { label: 'Sudah Selesai', value: String(kpis.completedCount), icon: CheckCircle2, color: 'bg-emerald-600' },
    { label: 'Piutang Pelanggan', value: formatRp(kpis.totalReceivables), icon: AlertCircle, color: 'bg-orange-600' },
    { label: 'Pembayaran Masuk', value: formatRp(kpis.totalIncomingCash), icon: ArrowUpRight, color: 'bg-teal-600' },
    { label: 'Total Pengeluaran', value: formatRp(kpis.totalExpenses), icon: ArrowDownRight, color: 'bg-red-600' },
    { label: 'Estimasi Laba Bersih', value: formatRp(kpis.netProfit), icon: TrendingUp, color: 'bg-lime-600' },
  ];

  return (
    <div className="space-y-6">
      {/* Date Filters */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white">Ringkasan Operasional &amp; Keuangan</h2>
          <p className="text-xs text-zinc-400">Seluruh metrik dihitung langsung dari transaksi database pusat.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div>
            <label className="block text-zinc-400 mb-1">Dari Tanggal</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-zinc-400 mb-1">Sampai Tanggal</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100"
            />
          </div>
          <div>
            <label className="block text-zinc-400 mb-1">Filter Bulan</label>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-100"
            />
          </div>
        </div>
      </div>

      {/* 10 KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-400 leading-tight">{c.label}</span>
                <div className={`icon-3d w-8 h-8 rounded-xl ${c.color} flex items-center justify-center text-white shrink-0`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="text-lg sm:text-xl font-extrabold text-white tabular-nums truncate">
                {c.value}
              </p>
            </div>
          );
        })}
      </div>

      {/* Alerts: Due Soon + Low Stock + DP/Pelunasan */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Ringkasan DP &amp; Pelunasan</h3>
            <Wallet className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-zinc-800">
              <span className="text-zinc-400">Total Uang Muka (DP)</span>
              <span className="font-bold text-amber-400 tabular-nums">{formatRp(kpis.dpTotal)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-zinc-800">
              <span className="text-zinc-400">Total Pelunasan &amp; Cicilan</span>
              <span className="font-bold text-emerald-400 tabular-nums">{formatRp(kpis.settlementTotal)}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-zinc-400">Piutang Belum Lunas</span>
              <span className="font-bold text-rose-400 tabular-nums">{formatRp(kpis.totalReceivables)}</span>
            </div>
          </div>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Notifikasi Jatuh Tempo ({dueSoonOrders.length})</h3>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          {dueSoonOrders.length === 0 ? (
            <p className="text-xs text-zinc-500">Tidak ada pesanan mendekati batas tanggal selesai.</p>
          ) : (
            <div className="space-y-2 max-h-36 overflow-y-auto">
              {dueSoonOrders.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onOpenOrder(o)}
                  className="w-full text-left flex items-center justify-between text-xs p-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800"
                >
                  <span className="font-medium text-zinc-200 truncate">{o.orderNumber} · {o.customerName}</span>
                  <span className="font-mono text-amber-400 shrink-0">{o.dueDate}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Stok Menipis ({lowStockProducts.length})</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('inventory')}
              className="text-xs text-rose-400 hover:underline"
            >
              Kelola Stok →
            </button>
          </div>
          {lowStockProducts.length === 0 ? (
            <p className="text-xs text-zinc-500">Semua stok produk dalam batas aman.</p>
          ) : (
            <div className="space-y-2 max-h-36 overflow-y-auto">
              {lowStockProducts.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between text-xs p-2 rounded-xl bg-zinc-950 border border-zinc-800"
                >
                  <span className="text-zinc-200 truncate">{p.name}</span>
                  <span className="font-mono font-bold text-rose-400 shrink-0">Sisa {p.stock}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-white">Grafik Penjualan &amp; Arus Kas Harian</h3>
            <p className="text-xs text-zinc-400">14 hari transaksi terakhir</p>
          </div>
          <div className="h-64">
            {dailyChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-zinc-500">
                Belum ada transaksi pada rentang tanggal ini.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                  <XAxis dataKey="label" stroke="#a1a1aa" fontSize={11} />
                  <YAxis stroke="#a1a1aa" fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', fontSize: 12 }}
                    formatter={(val: unknown) => formatRp(Number(val || 0))}
                  />
                  <Bar dataKey="penjualan" name="Penjualan" fill="#e11d48" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="pemasukan" name="Kas Masuk" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-white">Grafik Omzet &amp; Keuntungan Bulanan</h3>
            <p className="text-xs text-zinc-400">Akumulasi omzet vs estimasi laba bersih per bulan</p>
          </div>
          <div className="h-64">
            {monthlyChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-zinc-500">
                Belum ada data penjualan bulanan.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                  <XAxis dataKey="month" stroke="#a1a1aa" fontSize={11} />
                  <YAxis stroke="#a1a1aa" fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#18181b', borderColor: '#27272a', fontSize: 12 }}
                    formatter={(val: unknown) => formatRp(Number(val || 0))}
                  />
                  <Area type="monotone" dataKey="omzet" name="Omzet" stroke="#38bdf8" fill="#0284c7" fillOpacity={0.25} />
                  <Area type="monotone" dataKey="keuntungan" name="Keuntungan" stroke="#22c55e" fill="#16a34a" fillOpacity={0.25} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Latest Transactions & Unfinished Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Daftar Pesanan Belum Selesai</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="text-xs text-rose-400 hover:underline"
            >
              Semua Pesanan →
            </button>
          </div>
          {unfinishedOrders.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4">Belum ada pesanan aktif.</p>
          ) : (
            <div className="space-y-2">
              {unfinishedOrders.map((o) => (
                <div
                  key={o.id}
                  onClick={() => onOpenOrder(o)}
                  className="cursor-pointer flex items-center justify-between gap-3 p-3 rounded-xl bg-zinc-950 hover:bg-zinc-800/80 border border-zinc-800"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      {o.orderNumber} · {o.customerName}
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      {o.status} · {o.paymentStatus}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-bold text-zinc-100 tabular-nums">{formatRp(o.totalAmount)}</p>
                    {o.remainingDebt > 0 && (
                      <p className="text-[11px] text-rose-400 tabular-nums">Sisa {formatRp(o.remainingDebt)}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Transaksi Kas Terbaru</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('finance')}
              className="text-xs text-emerald-400 hover:underline"
            >
              Buka Kas &amp; Keuangan →
            </button>
          </div>
          {cashTransactions.length === 0 ? (
            <p className="text-xs text-zinc-500 py-4">Belum ada catatan transaksi kas.</p>
          ) : (
            <div className="space-y-2">
              {cashTransactions.slice(0, 6).map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-zinc-950 border border-zinc-800"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{t.description}</p>
                    <p className="text-[11px] text-zinc-400 mt-0.5">
                      {t.date} · {t.category}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-bold tabular-nums shrink-0 ${
                      t.type === 'masuk' ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {t.type === 'masuk' ? '+' : '-'} {formatRp(t.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const TruckIconFallback: React.FC<{ className?: string }> = ({ className }) => (
  <DollarSign className={className} />
);
