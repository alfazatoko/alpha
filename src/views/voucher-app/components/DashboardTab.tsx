/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  TrendingUp,
  Layers,
  AlertTriangle,
  ArrowRightLeft,
  Search,
  Plus,
  FileText,
  QrCode,
  Bell,
  User,
  Clock,
  ChevronRight,
  ChevronDown,
  Sparkles,
  ArrowUpRight,
  ArrowDownLeft,
  RefreshCw,
  X,
  CheckCircle,
  HelpCircle,
  TrendingDown,
  Package,
  SlidersHorizontal,
  PlusCircle,
  MinusCircle,
  Check,
  History,
  ShoppingCart,
  DollarSign,
  BarChart3,
  ScanLine,
  Flame,
  Zap,
  Tag,
  ShieldCheck,
  Send,
  DownloadCloud,
  Activity,
  Database,
  Settings,
  ArrowRight
} from 'lucide-react';
import type { VoucherProduct, Transaction, LiveNotification, Cashier, UserRole, DetailedHandoverRecord } from '../types';
import { OPERATOR_STYLES } from '../data';
import ProviderLogo from './ProviderLogo';

interface DashboardTabProps {
  products: VoucherProduct[];
  transactions: Transaction[];
  notifications: LiveNotification[];
  activeCashier: Cashier;
  nextCashier: Cashier;
  userRole: UserRole;
  detailedHandovers?: DetailedHandoverRecord[];
  theme?: 'dark' | 'light';
  hasActiveAuditSession?: false | 'buka' | 'tutup' | 'aktif';
  kasirList?: Record<string, { name?: string; role?: string; pin?: string }>;
  onNavigate: (tab: 'beranda' | 'produk' | 'pencarian' | 'laporan' | 'profil' | 'stok' | 'riwayat' | 'notif') => void;
  onResumeAudit?: () => void;
  onOpenQuickSale: () => void;
  onOpenQuickRestock: () => void;
  onOpenHandoverModal: () => void;
  onSearchQueryChange: (query: string) => void;
  onQuickAdjustStock: (productId: string, delta: number) => void;
  onSelectProduct: (p: VoucherProduct) => void;
  onMarkNotificationsRead?: () => void;
}

export default function DashboardTab({
  products,
  transactions,
  notifications,
  activeCashier,
  nextCashier,
  userRole,
  detailedHandovers = [],
  theme = 'dark',
  kasirList,
  hasActiveAuditSession = false,
  onNavigate,
  onResumeAudit,
  onOpenQuickSale,
  onOpenQuickRestock,
  onOpenHandoverModal,
  onSearchQueryChange,
  onQuickAdjustStock,
  onSelectProduct,
  onMarkNotificationsRead
}: DashboardTabProps) {
  const isLight = theme === 'light';
  const [showScanner, setShowScanner] = useState(false);
  const [scannedCode, setScannedCode] = useState('');
  const [scanResult, setScanResult] = useState<VoucherProduct | null>(null);
  const [showAturStokModal, setShowAturStokModal] = useState(false);
  const [showNotificationModal, setShowNotificationModal] = useState(false);
  const [showLowStockModal, setShowLowStockModal] = useState(false);
  const [showFullRecapModal, setShowFullRecapModal] = useState(false);
  const [showAssetDetail, setShowAssetDetail] = useState(false);
  const [showSalesDetail, setShowSalesDetail] = useState(false);
  const [showTrendingDetail, setShowTrendingDetail] = useState(false);
  const [showAuditRecapDetail, setShowAuditRecapDetail] = useState(false);

  // --- OWNER DASHBOARD CALCULATIONS ---

  const [ownerFilterCashier, setOwnerFilterCashier] = useState<string>('Semua Kasir');
  const [trendingDate, setTrendingDate] = useState<string>(() => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return new Date(yesterday.getTime() - yesterday.getTimezoneOffset() * 60000).toISOString().split('T')[0];
  });

  const ownerStats = React.useMemo(() => {
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
    const todayTxs = transactions.filter(t => t.timestamp.startsWith(today) && ['PENJUALAN', 'RESTOCK', 'TAMBAH_STOK', 'EDIT_STOK'].includes(t.type));

    // Total global asset value (selling price) and total capital value (cost price)
    const totalAssetValue = products.reduce((sum, p) => sum + (p.currentStock * p.sellingPrice), 0);
    const totalCostValue = products.reduce((sum, p) => sum + (p.currentStock * p.costPrice), 0);
    const totalGlobalStock = products.reduce((sum, p) => sum + p.currentStock, 0);
    const lowStockCount = products.filter(p => p.currentStock <= p.minStockLevel).length;

    // To compute Stok Awal & Stok Akhir accurately based on historical tracking
    const sortedTxs = [...todayTxs].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    let tempGlobalStock = products.reduce((acc, p) => acc + p.currentStock, 0);

    const timeline = [];
    for (const tx of sortedTxs) {
      const stockAfter = tempGlobalStock;
      let delta = 0;
      if (tx.type === 'PENJUALAN') {
        delta = -tx.quantity;
      } else if (['RESTOCK', 'TAMBAH_STOK', 'EDIT_STOK'].includes(tx.type)) {
        delta = tx.quantity; // Assuming positive means increase
      }
      const stockBefore = tempGlobalStock - delta;

      timeline.push({ ...tx, stockAfter, stockBefore });
      tempGlobalStock = stockBefore;
    }

    // Filter transactions for the selected scope
    let scopeTxs = timeline;
    if (ownerFilterCashier !== 'Semua Kasir') {
      scopeTxs = timeline.filter(t => t.cashierName === ownerFilterCashier);
    }

    let stokAwal = 0;
    let stokAkhir = 0;
    let totalRevenue = 0;
    let totalProfit = 0;
    let totalItemsSold = 0;

    if (scopeTxs.length > 0) {
      // Timeline is newest first. So oldest is at the end of the array.
      const oldestTx = scopeTxs[scopeTxs.length - 1];
      const newestTx = scopeTxs[0];

      stokAwal = oldestTx.stockBefore;
      stokAkhir = newestTx.stockAfter;

      for (const tx of scopeTxs) {
        if (tx.type === 'PENJUALAN') {
          totalItemsSold += tx.quantity;
          const product = products.find(p => p.id === tx.productId || p.name === tx.productName);
          const sellPrice = (product?.sellingPrice || 0);
          const costPrice = (product?.costPrice || 0);

          totalRevenue += tx.quantity * sellPrice;
          totalProfit += tx.quantity * (sellPrice - costPrice);
        }
      }
    } else {
      // No transactions for this cashier today. Awal = Akhir = Current Stock (if Semua Kasir or no tx)
      stokAwal = products.reduce((acc, p) => acc + p.currentStock, 0);
      stokAkhir = stokAwal;
    }

    return {
      totalAssetValue,
      totalCostValue,
      totalGlobalStock,
      totalRevenue,
      totalProfit,
      totalItemsSold,
      stokAwal,
      stokAkhir,
      lowStockCount
    };
  }, [products, transactions, ownerFilterCashier]);

  const uniqueCashiersToday = React.useMemo(() => {
    if (kasirList && Object.keys(kasirList).length > 0) {
      return Object.values(kasirList)
        .filter(k => k && k.role !== 'owner' && k.name && k.name.toLowerCase() !== 'owner')
        .map(k => k.name)
        .filter(Boolean) as string[];
    }
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
    const todayTxs = transactions.filter(t => t.timestamp.startsWith(today));
    return Array.from(new Set(todayTxs.map(t => t.cashierName))).filter(Boolean);
  }, [transactions, kasirList]);

  const trendingProducts = React.useMemo(() => {
    // Filter sales transactions for the selected date
    const dateTxs = transactions.filter(t =>
      t.timestamp.startsWith(trendingDate) &&
      t.type === 'PENJUALAN'
    );

    // Aggregate sales by product
    const salesMap = new Map<string, { product: VoucherProduct | undefined, totalQty: number, totalRevenue: number }>();

    dateTxs.forEach(tx => {
      const pid = tx.productId || '';
      if (!pid) return;

      if (!salesMap.has(pid)) {
        salesMap.set(pid, {
          product: products.find(p => p.id === pid),
          totalQty: 0,
          totalRevenue: 0
        });
      }

      const entry = salesMap.get(pid)!;
      entry.totalQty += tx.quantity;
      entry.totalRevenue += tx.quantity * ((entry.product?.sellingPrice) || 0);
    });

    // Convert map to array, sort by quantity descending, take top 5
    const sortedList = Array.from(salesMap.values())
      .filter(item => item.product !== undefined) // ensure product exists
      .sort((a, b) => b.totalQty - a.totalQty)
      .slice(0, 5);

    return sortedList;
  }, [transactions, products, trendingDate]);


  const stockMovement = React.useMemo(() => {
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
    return products.map(p => {
      const pLogs = notifications.filter(n => n.metadata?.productId === p.id && n.timestamp.startsWith(today));

      // restockQty: Official restocks + Audit increases
      const restockQty = pLogs.filter(n =>
        n.metadata?.reason === 'restock' ||
        (n.metadata?.reason === 'audit' && (n.metadata?.delta || 0) > 0)
      ).reduce((sum, n) => sum + (n.metadata?.delta || 0), 0);

      // soldOnlyQty: Real sales for revenue
      const soldOnlyQty = Math.abs(pLogs.filter(n =>
        (n.metadata?.reason === 'sale' || (n.metadata?.reason === 'audit' && n.metadata?.subReason === 'penjualan')) &&
        (n.metadata?.delta || 0) < 0
      ).reduce((sum, n) => sum + (n.metadata?.delta || 0), 0));

      // lossOnlyQty: Audit losses (Hilang)
      const lossOnlyQty = Math.abs(pLogs.filter(n =>
        (n.metadata?.reason === 'audit' && n.metadata?.subReason === 'audit') &&
        (n.metadata?.delta || 0) < 0
      ).reduce((sum, n) => sum + (n.metadata?.delta || 0), 0));

      const totalOut = soldOnlyQty + lossOnlyQty;

      return {
        ...p,
        restock: restockQty,
        sold: totalOut,
        revenue: soldOnlyQty * p.sellingPrice
      };
    }).filter(item => item.sold > 0 || item.restock > 0 || item.currentStock < 5);
  }, [products, notifications]);

  // Statistics calculations
  const totalStock = products.reduce((acc, p) => acc + p.currentStock, 0);
  const totalValue = products.reduce((acc, p) => acc + (p.currentStock * p.costPrice), 0);

  // Filter low stock products
  const lowStockProducts = products.filter(p => p.currentStock <= p.minStockLevel);
  const unreadNotificationsCount = notifications.filter(n => !n.isRead).length;

  // Analytics for today
  const todayDateString = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];

  // 1. Dapatkan semua handover yang ditutup HARI INI
  const closedHandoversToday = detailedHandovers.filter(h => {
    const hDate = new Date(new Date(h.timestamp).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
    return hDate === todayDateString;
  });

  // 2. Dapatkan transaksi HARI INI yang BELUM DITUTUP (Active Shift)
  const lastHandoverTime = closedHandoversToday.length > 0
    ? Math.max(...closedHandoversToday.map(h => new Date(h.timestamp).getTime()))
    : 0;

  const todayTransactions = transactions.filter(t => t.timestamp.startsWith(todayDateString));
  const activeTransactionsToday = todayTransactions.filter(t => new Date(t.timestamp).getTime() > lastHandoverTime);

  // Total omset:
  // Tunai: (closedHandovers.totalSalesAmount - closedHandovers.qrisAmount) + active.tunai
  // Qris: closedHandovers.qrisAmount + active.qris
  // SalesCount: closedHandovers.totalSoldPcs + active.quantity

  let totalTunaiToday = 0;
  let totalQrisToday = 0;
  let todaySalesCount = 0;

  // Dari shift yang sudah ditutup
  closedHandoversToday.forEach(h => {
    const tunai = h.totalSalesAmount - h.qrisAmount;
    totalTunaiToday += tunai;
    totalQrisToday += h.qrisAmount;
    todaySalesCount += h.totalSoldPcs;
  });

  // Dari transaksi shift aktif (sedang berjalan)
  activeTransactionsToday.forEach(t => {
    if (t.type === 'PENJUALAN') {
      todaySalesCount += t.quantity;
      const notes = t.notes || '';
      const isNonTunai = notes.includes('[NON_TUNAI]') || notes.includes('[QRIS]') || notes.includes('[TRANSFER]') || notes.includes('[NON TUNAI]') || t.paymentMethod === 'NON_TUNAI' || t.paymentMethod === 'QRIS' || t.paymentMethod === 'TRANSFER';

      if (isNonTunai) {
        totalQrisToday += t.amount;
      } else {
        totalTunaiToday += t.amount;
      }
    }
  });

  // Top selling voucher today
  const salesByProductMap: Record<string, { name: string; qty: number }> = {};
  todayTransactions.filter(t => t.type === 'PENJUALAN').forEach(t => {
    if (t.productId && t.productName) {
      if (!salesByProductMap[t.productId]) {
        salesByProductMap[t.productId] = { name: t.productName, qty: 0 };
      }
      salesByProductMap[t.productId].qty += t.quantity;
    }
  });

  const topSoldVoucher = Object.values(salesByProductMap).sort((a, b) => b.qty - a.qty)[0];

  const formatIDRCompact = (num: number) => {
    if (num >= 1000000) {
      return `Rp ${(num / 1000000).toFixed(1).replace('.', ',')}jt`;
    }
    return `Rp ${num.toLocaleString('id-ID')}`;
  };

  const handleMockScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = products.find(p => p.barcode === scannedCode || p.sku.toLowerCase() === scannedCode.toLowerCase());
    if (found) {
      setScanResult(found);
    } else {
      setScanResult(null);
      const partialFound = products.find(p => p.name.toLowerCase().includes(scannedCode.toLowerCase()));
      if (partialFound) {
        setScanResult(partialFound);
      }
    }
  };

  const selectRandomBarcode = () => {
    const randomProduct = products[Math.floor(Math.random() * products.length)];
    if (randomProduct) {
      setScannedCode(randomProduct.barcode);
      setScanResult(randomProduct);
    }
  };

  if (userRole === 'owner') {
    const totalModalTerjual = ownerStats.totalRevenue - ownerStats.totalProfit;
    const marginPercent = ownerStats.totalRevenue > 0
      ? Math.round((ownerStats.totalProfit / ownerStats.totalRevenue) * 100)
      : 0;
    const ownerQuickActions = [
      { label: 'Produk', icon: Package, color: 'bg-violet-500 shadow-violet-500/25', onClick: () => onNavigate('produk') },
      { label: 'Atur Stok', icon: SlidersHorizontal, color: 'bg-sky-500 shadow-sky-500/25', onClick: () => onNavigate('stok') },
      { label: 'Laporan', icon: BarChart3, color: 'bg-blue-500 shadow-blue-500/25', onClick: () => onNavigate('laporan') },
      { label: 'Riwayat', icon: History, color: 'bg-amber-500 shadow-amber-500/25', onClick: () => onNavigate('riwayat') },
      { label: 'Jual Cepat', icon: ShoppingCart, color: 'bg-orange-500 shadow-orange-500/25', onClick: onOpenQuickSale },
      { label: 'Pencarian', icon: Search, color: 'bg-fuchsia-500 shadow-fuchsia-500/25', onClick: () => onNavigate('pencarian') },
      { label: 'Notifikasi', icon: Bell, color: 'bg-indigo-500 shadow-indigo-500/25', onClick: () => onNavigate('notif') },
      { label: 'Sistem', icon: ShieldCheck, color: 'bg-slate-600 shadow-slate-600/25', onClick: () => onNavigate('profil') }
    ];

    return (
      <div className="max-w-3xl mx-auto space-y-2 pb-24" id="owner-dashboard-container">
        {/* Owner Executive Header */}
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 flex items-center justify-center border border-amber-500/25 shrink-0">
              <ShieldCheck className="w-4 h-4 text-amber-500" />
            </div>
            <div>
              <h2 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-none">Owner Dashboard</h2>
              <p className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-none mt-1">Ringkasan &amp; Audit Toko</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[9.5px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">Live Monitor</span>
          </div>
        </div>

        {/* 8-Button Quick Menu */}
        <div
          className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-2.5 shadow-xs"
          id="owner-actions-bar"
        >
          <div className="grid grid-cols-4 gap-y-2 gap-x-1.5 sm:gap-x-2.5">
            {ownerQuickActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.label}
                  type="button"
                  onClick={action.onClick}
                  className="group flex flex-col items-center justify-center py-0.5 rounded-xl transition-transform duration-150 active:scale-95 cursor-pointer"
                >
                  <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl ${action.color} shadow-sm flex items-center justify-center text-white group-hover:scale-105 transition-transform`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className={`text-[9.5px] sm:text-[10.5px] font-bold mt-1 leading-none text-center tracking-tight ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                    {action.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Blok 1 & 2: Nilai Aset (Global) & Total Penjualan (Omset) - 1 Jejer 2 Kolom */}
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {/* Kolom 1: Nilai Aset (Global) */}
            <button
              type="button"
              onClick={() => {
                setShowAssetDetail(prev => !prev);
                setShowSalesDetail(false);
              }}
              className={`bg-white dark:bg-slate-800/90 rounded-2xl p-2.5 shadow-xs text-left transition-all cursor-pointer flex flex-col justify-between border ${showAssetDetail
                ? 'border-indigo-400 dark:border-indigo-500 ring-2 ring-indigo-500/15'
                : 'border-slate-200/90 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
            >
              <div className="flex items-center justify-between gap-1.5 w-full">
                <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                  <Database className="w-3.5 h-3.5" />
                </div>
                <div className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-700/60 flex items-center justify-center text-slate-400 shrink-0">
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${showAssetDetail ? 'rotate-180 text-indigo-600 dark:text-indigo-400' : ''}`} />
                </div>
              </div>

              <div className="mt-1.5 min-w-0">
                <p className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 leading-none truncate">
                  Nilai Aset (Global)
                </p>
                <p className="text-[15px] sm:text-lg font-black tracking-tight tabular-nums text-slate-900 dark:text-white leading-none mt-1 truncate">
                  Rp {ownerStats.totalAssetValue.toLocaleString('id-ID')}
                </p>
              </div>

              <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-700/70 flex items-center justify-between gap-1 w-full leading-none">
                <span className="text-[9.5px] font-bold text-indigo-600 dark:text-indigo-400 tabular-nums truncate">
                  {ownerStats.totalGlobalStock.toLocaleString('id-ID')} Voucher
                </span>
                <span className="text-[9.5px] font-semibold text-slate-400 dark:text-slate-500 shrink-0">
                  Rincian
                </span>
              </div>
            </button>

            {/* Kolom 2: Total Penjualan (Omset) */}
            <button
              type="button"
              onClick={() => {
                setShowSalesDetail(prev => !prev);
                setShowAssetDetail(false);
              }}
              className={`bg-white dark:bg-slate-800/90 rounded-2xl p-2.5 shadow-xs text-left transition-all cursor-pointer flex flex-col justify-between border ${showSalesDetail
                ? 'border-emerald-400 dark:border-emerald-500 ring-2 ring-emerald-500/15'
                : 'border-slate-200/90 dark:border-slate-700/80 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
            >
              <div className="flex items-center justify-between gap-1.5 w-full">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 dark:border-emerald-800/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                  <TrendingUp className="w-3.5 h-3.5" />
                </div>
                <div className="w-5 h-5 rounded-md bg-slate-100 dark:bg-slate-700/60 flex items-center justify-center text-slate-400 shrink-0">
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${showSalesDetail ? 'rotate-180 text-emerald-600 dark:text-emerald-400' : ''}`} />
                </div>
              </div>

              <div className="mt-1.5 min-w-0">
                <p className="text-[9.5px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400 leading-none truncate">
                  Total Omset
                </p>
                <p className="text-[15px] sm:text-lg font-black tracking-tight tabular-nums text-slate-900 dark:text-white leading-none mt-1 truncate">
                  Rp {ownerStats.totalRevenue.toLocaleString('id-ID')}
                </p>
              </div>

              <div className="mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-700/70 flex items-center justify-between gap-1 w-full leading-none">
                <span className="text-[9.5px] font-bold text-slate-600 dark:text-slate-300 truncate">
                  {ownerFilterCashier === 'Semua Kasir' ? 'Hari Ini' : ownerFilterCashier}
                </span>
                <span className="text-[9.5px] font-semibold text-slate-400 dark:text-slate-500 shrink-0">
                  Rincian
                </span>
              </div>
            </button>
          </div>

          {/* Panel Rincian Nilai Aset & Pergerakan Stok Fisik */}
          {showAssetDetail && (
            <div className="bg-white dark:bg-slate-800/90 border border-indigo-200/90 dark:border-indigo-500/40 rounded-2xl p-3 shadow-xs space-y-2 animate-in fade-in slide-in-from-top-1 duration-150">
              <div className="flex items-center justify-between leading-none">
                <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                  Rincian Aset &amp; Stok Fisik
                </span>
                <button
                  type="button"
                  onClick={() => setShowAssetDetail(false)}
                  className="text-[10px] font-bold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  Tutup
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60 rounded-xl px-2.5 py-2">
                <div className="leading-tight">
                  <p className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">Total Modal Stok (HPP)</p>
                  <p className="text-[9.5px] text-slate-400 dark:text-slate-500">Nilai aset utama dihitung dari harga jual</p>
                </div>
                <p className="text-xs font-extrabold tabular-nums text-slate-800 dark:text-slate-100 shrink-0">
                  Rp {ownerStats.totalCostValue.toLocaleString('id-ID')}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1 px-0.5 leading-none">
                  <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Pergerakan Stok Fisik (Hari Ini)
                  </span>
                  <span className="text-[9.5px] font-medium text-slate-400 dark:text-slate-500">Satuan pcs</span>
                </div>
                <div className="grid grid-cols-3 items-center text-center bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60 rounded-xl py-2 px-1.5">
                  <div>
                    <p className="text-[9.5px] font-bold uppercase text-slate-400 dark:text-slate-500 leading-none">Stok Awal</p>
                    <p className="text-sm sm:text-base font-black tabular-nums text-slate-800 dark:text-slate-100 leading-none mt-1">
                      {ownerStats.stokAwal.toLocaleString('id-ID')}
                    </p>
                  </div>
                  <div className="border-x border-slate-200/70 dark:border-slate-700/60 px-1">
                    <p className="text-[9.5px] font-bold uppercase text-slate-400 dark:text-slate-500 leading-none">Terjual</p>
                    <p className="text-sm sm:text-base font-black tabular-nums text-blue-600 dark:text-blue-400 leading-none mt-1">
                      {ownerStats.totalItemsSold.toLocaleString('id-ID')}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9.5px] font-bold uppercase text-slate-400 dark:text-slate-500 leading-none">Stok Akhir</p>
                    <p className="text-sm sm:text-base font-black tabular-nums text-slate-900 dark:text-white leading-none mt-1">
                      {ownerStats.stokAkhir.toLocaleString('id-ID')}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Panel Rincian Penjualan (Omset) */}
          {showSalesDetail && (
            <div className="bg-white dark:bg-slate-800/90 border border-emerald-200/90 dark:border-emerald-500/40 rounded-2xl p-3 shadow-xs space-y-2 animate-in fade-in slide-in-from-top-1 duration-150">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Rincian Penjualan (Omset)
                </span>
                <div className="relative">
                  <select
                    value={ownerFilterCashier}
                    onChange={(e) => setOwnerFilterCashier(e.target.value)}
                    className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10.5px] font-bold text-slate-800 dark:text-slate-100 rounded-lg pl-2.5 pr-6 py-1 outline-none focus:border-emerald-500 appearance-none cursor-pointer"
                  >
                    <option value="Semua Kasir" className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">Semua Kasir</option>
                    {uniqueCashiersToday.map(c => (
                      <option key={c} value={c} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white">{c}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-3 h-3 text-slate-400 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60 rounded-xl p-2.5">
                <div className="leading-tight">
                  <p className="text-[9.5px] font-semibold text-slate-400 dark:text-slate-500">Modal Terjual</p>
                  <p className="text-xs font-extrabold tabular-nums text-slate-700 dark:text-slate-200 mt-0.5">
                    Rp {totalModalTerjual.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="border-l border-slate-200/70 dark:border-slate-700/60 pl-2 leading-tight">
                  <p className="text-[9.5px] font-semibold text-emerald-600 dark:text-emerald-400">Laba ({marginPercent}%)</p>
                  <p className="text-xs font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
                    Rp {ownerStats.totalProfit.toLocaleString('id-ID')}
                  </p>
                </div>
                <div className="border-l border-slate-200/70 dark:border-slate-700/60 pl-2 leading-tight">
                  <p className="text-[9.5px] font-semibold text-slate-400 dark:text-slate-500">Terjual</p>
                  <p className="text-xs font-extrabold tabular-nums text-blue-600 dark:text-blue-400 mt-0.5">
                    {ownerStats.totalItemsSold.toLocaleString('id-ID')} Voucher
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Peringatan Stok Menipis / Habis */}
        {ownerStats.lowStockCount > 0 && (
          <div
            onClick={() => setShowLowStockModal(true)}
            className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30 px-3 py-2 rounded-2xl flex items-center justify-between gap-2.5 cursor-pointer hover:bg-rose-100/70 dark:hover:bg-rose-950/50 transition-colors shadow-2xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div className="min-w-0 leading-tight">
                <p className="text-[10.5px] font-extrabold text-rose-700 dark:text-rose-400 uppercase tracking-wider">
                  Peringatan Stok Menipis
                </p>
                <p className="text-[10.5px] font-medium text-rose-600 dark:text-rose-300 mt-0.5 truncate">
                  Ada {ownerStats.lowStockCount} produk perlu segera direstock
                </p>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-rose-500 shrink-0" />
          </div>
        )}

        {/* Trending Voucher Section (Collapsible) */}
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl shadow-xs overflow-hidden">
          <button
            type="button"
            onClick={() => setShowTrendingDetail(prev => !prev)}
            className="w-full px-3 py-2.5 flex items-center justify-between gap-2.5 text-left hover:bg-slate-50/70 dark:hover:bg-slate-700/20 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-orange-50 dark:bg-orange-950/50 border border-orange-200/70 dark:border-orange-800/50 flex items-center justify-center text-orange-500 shrink-0">
                <Flame className="w-4 h-4" />
              </div>
              <div className="min-w-0 leading-tight">
                <h3 className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider">
                  Produk Terlaris
                </h3>
                <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {trendingProducts.length > 0
                    ? `#1 ${trendingProducts[0].product?.name} (${trendingProducts[0].totalQty} pcs)`
                    : 'Belum ada transaksi di tanggal terpilih'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 text-slate-400 dark:text-slate-400">
              <span className="text-[9.5px] font-bold uppercase tracking-wider hidden sm:inline">Rincian</span>
              <div className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-700/60 flex items-center justify-center">
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${showTrendingDetail ? 'rotate-180 text-orange-500' : ''}`} />
              </div>
            </div>
          </button>

          {showTrendingDetail && (
            <div className="px-3 pb-3 pt-2 border-t border-slate-100 dark:border-slate-700/70 space-y-2 animate-in fade-in slide-in-from-top-1 duration-150">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Top 5 Penjualan
                </span>
                <input
                  type="date"
                  value={trendingDate}
                  onChange={(e) => setTrendingDate(e.target.value)}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10.5px] font-bold text-slate-800 dark:text-slate-100 rounded-lg px-2 py-1 outline-none focus:border-orange-500/60"
                  max={new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0]}
                />
              </div>

              {trendingProducts.length > 0 ? (
                <div className="space-y-1.5">
                  {trendingProducts.map((item, index) => (
                    <div
                      key={item.product?.id}
                      onClick={() => item.product && onSelectProduct(item.product)}
                      className="flex items-center justify-between gap-2.5 bg-slate-50/80 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60 hover:border-slate-300 dark:hover:border-slate-600 p-2 rounded-xl cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={`w-6 h-6 rounded-lg flex items-center justify-center text-[10px] font-black shrink-0 ${index === 0 ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30' :
                          index === 1 ? 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-300/60 dark:border-slate-600' :
                            index === 2 ? 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/30' :
                              'bg-white dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                          }`}>
                          #{index + 1}
                        </div>
                        <div className="min-w-0 leading-tight">
                          <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{item.product?.name}</p>
                          <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">{item.product?.operator}</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0 leading-tight">
                        <p className="text-xs font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                          {item.totalQty} <span className="text-[10px] font-bold opacity-75">pcs</span>
                        </p>
                        <p className="text-[10px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                          Rp {item.totalRevenue.toLocaleString('id-ID')}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-4 text-center border border-dashed border-slate-200 dark:border-slate-700 rounded-xl bg-slate-50/60 dark:bg-slate-900/40">
                  <Search className="w-4 h-4 text-slate-400 mx-auto mb-1 opacity-60" />
                  <p className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">Belum ada transaksi pada tanggal ini</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Stock Recap (Collapsible) */}
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl shadow-xs overflow-hidden">
          <button
            type="button"
            onClick={() => setShowAuditRecapDetail(prev => !prev)}
            className="w-full px-3 py-2.5 flex items-center justify-between gap-2.5 text-left hover:bg-slate-50/70 dark:hover:bg-slate-700/20 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200/70 dark:border-blue-800/50 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div className="min-w-0 leading-tight">
                <h3 className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider">
                  Recap Audit Selisih
                </h3>
                <p className="text-[10.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {stockMovement.length > 0
                    ? `${stockMovement.length} item memiliki pergerakan stok harian`
                    : 'Belum ada aktivitas stok hari ini'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 text-slate-400 dark:text-slate-400">
              <span className="text-[9.5px] font-bold uppercase tracking-wider hidden sm:inline">Rincian</span>
              <div className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-700/60 flex items-center justify-center">
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${showAuditRecapDetail ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''}`} />
              </div>
            </div>
          </button>

          {showAuditRecapDetail && (
            <div className="border-t border-slate-100 dark:border-slate-700/70 animate-in fade-in slide-in-from-top-1 duration-150">
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead>
                    <tr className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider bg-slate-50/80 dark:bg-slate-900/50 border-b border-slate-100 dark:border-slate-700/70">
                      <th className="pl-4 py-2.5 w-[28%]">Voucher</th>
                      <th className="px-2 py-2.5 text-center">Awal</th>
                      <th className="px-2 py-2.5 text-center">Masuk</th>
                      <th className="px-2 py-2.5 text-center">Akhir</th>
                      <th className="px-2 py-2.5 text-center">Keluar</th>
                      <th className="pr-4 py-2.5 text-right">Omzet</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                    {stockMovement.slice(0, 3).map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-700/30 transition-colors">
                        <td className="pl-4 py-2.5">
                          <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate max-w-[105px] uppercase leading-tight">{item.name}</p>
                        </td>
                        <td className="px-2 py-2.5 text-center text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                          {item.currentStock + item.sold - item.restock}
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          <span className={`text-[11px] font-bold tabular-nums ${item.restock > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`}>
                            {item.restock > 0 ? `+${item.restock}` : '0'}
                          </span>
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          <span className="text-[11px] font-extrabold tabular-nums text-slate-900 dark:text-white">{item.currentStock}</span>
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          <span className={`text-[11px] font-bold tabular-nums ${item.sold > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-400 dark:text-slate-500'}`}>
                            {item.sold > 0 ? `-${item.sold}` : '0'}
                          </span>
                        </td>
                        <td className="pr-4 py-2.5 text-right">
                          <p className="text-[11px] font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
                            Rp {item.revenue.toLocaleString('id-ID')}
                          </p>
                        </td>
                      </tr>
                    ))}
                    {stockMovement.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-6 text-center">
                          <p className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Tidak ada aktivitas</p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {stockMovement.length > 3 && (
                <div className="p-3 border-t border-slate-100 dark:border-slate-700/70">
                  <button
                    type="button"
                    onClick={() => setShowFullRecapModal(true)}
                    className="w-full py-2.5 bg-slate-50 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-700/60 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 rounded-xl uppercase tracking-wider transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    Lihat Semua Rincian ({stockMovement.length} Item)
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Full Recap Owner */}
        <AnimatePresence>
          {showFullRecapModal && (
            <div className="fixed inset-0 bg-slate-900/60 dark:bg-slate-950/90 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
              <motion.div
                initial={{ scale: 0.95, opacity: 0, y: 20 }}
                animate={{ scale: 1, opacity: 1, y: 0 }}
                exit={{ scale: 0.95, opacity: 0, y: 20 }}
                className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-white/15 w-full max-w-sm rounded-3xl shadow-2xl relative overflow-hidden flex flex-col max-h-[85vh]"
              >
                <div className="p-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between bg-white dark:bg-slate-800 shrink-0">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 text-indigo-600 dark:text-indigo-400">
                      <Database className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-[11px] font-black text-slate-900 dark:text-white uppercase tracking-wider">Rincian Audit Selisih</h3>
                      <p className="text-[9px] text-slate-600 dark:text-slate-400 mt-0.5">Pergerakan stok harian ({stockMovement.length} item)</p>
                    </div>
                  </div>
                  <button
                    onClick={() => setShowFullRecapModal(false)}
                    className="text-slate-500 hover:text-rose-500 dark:text-slate-400 dark:hover:text-rose-400 p-1.5 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <div className="overflow-x-auto flex-1 bg-white dark:bg-slate-800 p-0">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="text-[7px] font-black text-slate-600 dark:text-slate-400 uppercase tracking-widest border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900/50">
                        <th className="pl-3 py-3 w-[25%] sticky left-0 bg-slate-50 dark:bg-slate-900/50 z-10 shadow-[1px_0_0_rgba(0,0,0,0.05)] dark:shadow-[1px_0_0_rgba(255,255,255,0.05)]">VOUCHER</th>
                        <th className="px-1.5 py-3 text-center">AWAL</th>
                        <th className="px-1.5 py-3 text-center">MASUK</th>
                        <th className="px-1.5 py-3 text-center">AKHIR</th>
                        <th className="px-1.5 py-3 text-center">KELUAR</th>
                        <th className="pr-3 py-3 text-right">OMZET</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                      {stockMovement.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                          <td className="pl-3 py-3 sticky left-0 bg-white dark:bg-slate-800 z-10 shadow-[1px_0_0_rgba(0,0,0,0.05)] dark:shadow-[1px_0_0_rgba(255,255,255,0.05)]">
                            <p className="text-[8px] font-black text-slate-900 dark:text-white uppercase leading-tight line-clamp-2">{item.name}</p>
                          </td>
                          <td className="px-1.5 py-3 text-center text-[9px] font-bold text-slate-600 dark:text-slate-400">
                            {item.currentStock + item.sold - item.restock}
                          </td>
                          <td className="px-1.5 py-3 text-center">
                            <span className={`text-[9px] font-black ${item.restock > 0 ? 'text-emerald-500 dark:text-emerald-400' : 'text-slate-400 dark:text-slate-500'}`}>
                              {item.restock > 0 ? `+${item.restock}` : '0'}
                            </span>
                          </td>
                          <td className="px-1.5 py-3 text-center">
                            <span className="text-[9px] font-black text-slate-900 dark:text-white">{item.currentStock}</span>
                          </td>
                          <td className="px-1.5 py-3 text-center">
                            <span className={`text-[9px] font-black ${item.sold > 0 ? 'text-rose-500 dark:text-rose-400' : 'text-slate-400 dark:text-slate-500'}`}>
                              {item.sold > 0 ? `-${item.sold}` : '0'}
                            </span>
                          </td>
                          <td className="pr-3 py-3 text-right">
                            <p className="text-[9px] font-black text-amber-500 dark:text-amber-400">Rp {item.revenue.toLocaleString('id-ID')}</p>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Modal Low Stock Owner */}
        <AnimatePresence>
          {showLowStockModal && (
            <div className="fixed inset-0 bg-slate-900/40 dark:bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/15 w-full max-w-sm rounded-3xl p-5 shadow-2xl relative overflow-hidden flex flex-col max-h-[80vh]"
              >
                <button
                  onClick={() => setShowLowStockModal(false)}
                  className="absolute top-4 right-4 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-900 dark:hover:text-white p-1 rounded-lg hover:bg-white border border-slate-200 shadow-sm dark:bg-white/5 dark:border-transparent transition cursor-pointer z-10"
                >
                  <X className="h-5 w-5" />
                </button>

                <div className="flex items-center gap-2 mb-4 shrink-0">
                  <div className="w-8 h-8 rounded-xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-rose-500 font-black dark:text-rose-400">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">Stok Menipis</h3>
                    <p className="text-[10px] text-slate-600 dark:text-slate-400">{lowStockProducts.length} produk perlu segera diisi ulang</p>
                  </div>
                </div>

                <div className="space-y-2.5 overflow-y-auto pr-1 flex-1">
                  {lowStockProducts.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-8 text-slate-600 dark:text-slate-400 text-center bg-slate-50 dark:bg-slate-950/20 rounded-xl border border-slate-200 dark:border-white/5">
                      <CheckCircle className="h-8 w-8 text-emerald-500 mb-2 opacity-80" />
                      <p className="text-xs font-bold">Semua Stok Aman!</p>
                    </div>
                  ) : (
                    lowStockProducts.map((p) => {
                      const isEmpty = p.currentStock === 0;
                      return (
                        <div
                          key={p.id}
                          onClick={() => {
                            setShowLowStockModal(false);
                            onSelectProduct(p);
                          }}
                          className={`border rounded-xl p-2.5 flex items-center justify-between transition cursor-pointer ${isEmpty
                            ? 'bg-rose-500/15 border-rose-500/30'
                            : 'bg-slate-50 border-slate-200 shadow-sm dark:bg-slate-950/40 border-slate-200 dark:border-white/5 hover:bg-white border border-slate-200 shadow-sm dark:bg-white/5 dark:border-transparent'
                            }`}
                        >
                          <div className="flex items-center gap-4 min-w-0">
                            <ProviderLogo operator={p.operator} category={p.category} size="sm" />
                            <div className="min-w-0">
                              <h5 className={`text-xs font-bold truncate ${isEmpty ? 'text-rose-300' : 'text-slate-900 dark:text-white'}`}>{p.name}</h5>
                              <p className="text-[9px] text-slate-600 dark:text-slate-400 truncate">
                                {isEmpty ? 'Stok habis — segera isi ulang' : `Modal: Rp ${p.costPrice.toLocaleString('id-ID')}`}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${isEmpty
                              ? 'bg-rose-600/30 text-rose-500 font-black dark:text-rose-400 border-rose-500/40 animate-pulse'
                              : 'bg-red-500/10 text-red-500 font-black dark:text-red-400 border-red-500/15'
                              }`}>
                              {p.currentStock} STOK
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  const kasirQuickActions = [
    { id: 'btn-quick-produk', label: 'Produk', icon: Package, color: 'bg-violet-500 shadow-violet-500/25', onClick: () => onNavigate('produk') },
    { id: 'btn-quick-atur-stok', label: 'Atur Stok', icon: SlidersHorizontal, color: 'bg-sky-500 shadow-sky-500/25', onClick: () => onNavigate('stok') },
    { id: 'btn-quick-laporan-main', label: 'Laporan', icon: BarChart3, color: 'bg-blue-500 shadow-blue-500/25', onClick: () => onNavigate('laporan') },
    { id: 'btn-quick-riwayat', label: 'Riwayat', icon: History, color: 'bg-amber-500 shadow-amber-500/25', onClick: () => onNavigate('riwayat') },
    { id: 'btn-quick-jual', label: 'Jual Cepat', icon: ShoppingCart, color: 'bg-orange-500 shadow-orange-500/25', onClick: onOpenQuickSale },
    { id: 'btn-quick-pencarian', label: 'Pencarian', icon: Search, color: 'bg-fuchsia-500 shadow-fuchsia-500/25', onClick: () => onNavigate('pencarian') },
    { id: 'btn-quick-notifikasi', label: 'Notifikasi', icon: Bell, color: 'bg-indigo-500 shadow-indigo-500/25', onClick: () => onNavigate('notif') },
    { id: 'btn-quick-profil', label: 'Sistem', icon: ShieldCheck, color: 'bg-slate-600 shadow-slate-600/25', onClick: () => onNavigate('profil') }
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-2.5 pb-32" id="dashboard-tab-container">
      {/* Quick Action Buttons Section */}
      <div className="space-y-2" id="dashboard-quick-actions-panel">

        {/* BANNER: Sesi Audit Aktif */}
        {hasActiveAuditSession && (
          <button
            type="button"
            onClick={() => onResumeAudit ? onResumeAudit() : onNavigate('stok')}
            className="w-full flex items-center gap-2.5 p-3 rounded-2xl border border-amber-300 dark:border-amber-500/40 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100/70 dark:hover:bg-amber-950/50 cursor-pointer transition-colors shadow-2xs"
          >
            <div className="w-8 h-8 rounded-xl bg-amber-500 flex items-center justify-center shrink-0 shadow-sm text-white">
              <RefreshCw className="w-4 h-4" />
            </div>
            <div className="flex-1 text-left min-w-0 leading-tight">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300 truncate">
                {hasActiveAuditSession === 'tutup' ? 'Sesi Tutup Toko Belum Selesai' :
                  hasActiveAuditSession === 'buka' ? 'Sesi Buka Toko Belum Selesai' :
                    'Shift Toko Sedang Aktif'}
              </p>
              <p className="text-[10.5px] font-medium mt-0.5 text-amber-700 dark:text-amber-400 truncate">
                {hasActiveAuditSession === 'tutup' ? 'Ketuk untuk melanjutkan rekap akhir shift' :
                  hasActiveAuditSession === 'buka' ? 'Ketuk untuk melanjutkan rekap awal shift' :
                    'Ketuk untuk cek stok atau menutup shift'}
              </p>
            </div>
            <ChevronRight className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
          </button>
        )}

        {/* 8-Button Quick Menu */}
        <div
          className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-2.5 shadow-xs"
          id="dashboard-actions-bar"
        >
          <div className="grid grid-cols-4 gap-y-2 gap-x-1.5 sm:gap-x-2.5">
            {kasirQuickActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.id}
                  id={action.id}
                  type="button"
                  onClick={action.onClick}
                  className="group flex flex-col items-center justify-center py-0.5 rounded-xl transition-transform duration-150 active:scale-95 cursor-pointer"
                >
                  <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl ${action.color} shadow-sm flex items-center justify-center text-white group-hover:scale-105 transition-transform`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className={`text-[9.5px] sm:text-[10.5px] font-bold mt-1 leading-none text-center tracking-tight ${isLight ? 'text-slate-700' : 'text-slate-200'}`}>
                    {action.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Ringkasan Penjualan Shift Berjalan */}
      <div className="space-y-2" id="dashboard-analytics-cards">
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-3 shadow-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/70 dark:border-indigo-800/50 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
            <div className="min-w-0 leading-tight">
              <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100 truncate">Penjualan Shift Berjalan</h4>
              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">Total omset transaksi saat ini</p>
            </div>
          </div>
          <div className="text-right shrink-0 leading-tight">
            <div className="text-base sm:text-lg font-black tabular-nums text-slate-900 dark:text-white">
              Rp {(totalTunaiToday + totalQrisToday).toLocaleString('id-ID')}
            </div>
            <div className="text-[9.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Total Omset</div>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {/* Card 1: Tunai di Laci */}
          <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-2.5 shadow-xs">
            <div className="flex items-center gap-1.5 mb-1">
              <div className="p-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                <DollarSign className="w-3.5 h-3.5" />
              </div>
              <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Tunai di Laci</span>
            </div>
            <div className="text-[15px] font-black tabular-nums text-slate-900 dark:text-white leading-tight">
              Rp {totalTunaiToday.toLocaleString('id-ID')}
            </div>
            <p className="text-[9.5px] font-medium text-slate-400 dark:text-slate-500 mt-0.5 leading-tight">Estimasi uang tunai fisik</p>
          </div>

          {/* Card 2: Non-Tunai (QRIS / TF) */}
          <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-2.5 shadow-xs">
            <div className="flex items-center gap-1.5 mb-1">
              <div className="p-1 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                <ScanLine className="w-3.5 h-3.5" />
              </div>
              <span className="text-[9.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Non-Tunai (QRIS)</span>
            </div>
            <div className="text-[15px] font-black tabular-nums text-slate-900 dark:text-white leading-tight">
              Rp {totalQrisToday.toLocaleString('id-ID')}
            </div>
            <p className="text-[9.5px] font-medium text-slate-400 dark:text-slate-500 mt-0.5 leading-tight">Masuk via QRIS / transfer</p>
          </div>
        </div>

        {/* Produk Terlaris Hari Ini */}
        {topSoldVoucher && (
          <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-2.5 flex items-center justify-between gap-2.5 shadow-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-500 border border-amber-200/70 dark:border-amber-800/50 flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4" />
              </div>
              <div className="min-w-0 leading-tight">
                <div className="text-[9.5px] font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider">Terlaris Hari Ini</div>
                <h5 className="text-xs font-extrabold text-slate-900 dark:text-white truncate mt-0.5">{topSoldVoucher.name}</h5>
              </div>
            </div>
            <div className="shrink-0 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-1 rounded-xl border border-amber-200/70 dark:border-amber-800/50 text-center leading-tight">
              <div className="text-xs font-black tabular-nums text-amber-600 dark:text-amber-400">{topSoldVoucher.qty} <span className="text-[9.5px] font-bold">pcs</span></div>
            </div>
          </div>
        )}
      </div>

      {/* 2 Stats Grid (Kasir View) */}
      <div className="grid grid-cols-2 gap-2" id="dashboard-stats-grid">
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-2.5 text-center shadow-xs leading-tight" id="stat-total-stock">
          <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Stok Fisik</span>
          <div className="text-lg font-black tabular-nums text-slate-900 dark:text-white mt-0.5">{totalStock.toLocaleString('id-ID')}</div>
          <span className="text-[9.5px] text-slate-400 dark:text-slate-500 font-medium">Voucher tersedia</span>
        </div>

        <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-2.5 text-center shadow-xs leading-tight" id="stat-sales-today">
          <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Terjual Hari Ini</span>
          <div className="text-lg font-black tabular-nums text-indigo-600 dark:text-indigo-400 mt-0.5">{todaySalesCount} Pcs</div>
          <span className="text-[9.5px] text-slate-400 dark:text-slate-500 font-medium">Total keluar</span>
        </div>
      </div>

      {/* Stok Menipis Panel */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-3 space-y-2 shadow-xs" id="dashboard-low-stock-panel">
        <div className="flex justify-between items-center">
          <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            Stok Menipis
          </h4>
          <button
            type="button"
            onClick={() => onNavigate('produk')}
            className="text-[10.5px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 flex items-center gap-0.5 font-bold cursor-pointer"
          >
            Lihat Semua <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {lowStockProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-3 text-slate-500 dark:text-slate-400 text-center bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-700/60">
            <CheckCircle className="h-5 w-5 text-emerald-500 mb-1" />
            <p className="text-[10.5px] font-bold">Semua Stok Aman</p>
          </div>
        ) : (
          <div className="space-y-1.5" id="low-stock-list">
            {lowStockProducts.slice(0, 3).map((p) => {
              const isEmpty = p.currentStock === 0;

              return (
                <div
                  key={p.id}
                  onClick={() => onSelectProduct(p)}
                  className={`border rounded-xl p-2 flex items-center justify-between gap-2.5 transition cursor-pointer ${isEmpty
                    ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-500/30'
                    : 'bg-slate-50/80 dark:bg-slate-900/50 border-slate-100 dark:border-slate-700/60 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ProviderLogo operator={p.operator} category={p.category} size="sm" />
                    <div className="min-w-0 leading-tight">
                      <h5 className={`text-xs font-bold truncate ${isEmpty ? 'text-rose-700 dark:text-rose-300' : 'text-slate-900 dark:text-white'}`}>{p.name}</h5>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {isEmpty ? 'Stok habis — segera isi ulang' : `Rp ${p.sellingPrice.toLocaleString('id-ID')}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border tabular-nums ${isEmpty
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/25'
                      }`}>
                      {p.currentStock} pcs
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Aktivitas Terbaru */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-3 space-y-2 shadow-xs" id="recent-activities-panel">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-800 dark:text-slate-100">
            Aktivitas Terbaru
          </h4>
          <button
            type="button"
            onClick={() => onNavigate('riwayat')}
            className="text-[10.5px] font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 flex items-center gap-0.5 cursor-pointer transition-colors"
          >
            Lihat Semua <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-1.5 max-h-48 overflow-y-auto" id="activity-log-list">
          {transactions.length === 0 ? (
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 py-3 text-center">Belum ada transaksi hari ini.</p>
          ) : (
            transactions.slice(0, 3).map((trx) => (
              <div
                key={trx.id}
                className="p-2 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60 flex items-center gap-2.5 justify-between"
              >
                <div className="min-w-0 leading-tight">
                  <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{trx.productName}</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-medium">Kasir: {trx.cashierName}</p>
                </div>
                <div className="text-right shrink-0 leading-tight">
                  <p className={`text-[11px] font-extrabold tabular-nums ${trx.type === 'PENJUALAN' ? 'text-rose-600 dark:text-rose-400' :
                    (trx.type === 'RESTOCK' || trx.type === 'TAMBAH_STOK') ? 'text-emerald-600 dark:text-emerald-400' :
                      trx.type === 'EDIT_STOK' ? (trx.notes?.includes('bertambah') ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400') :
                        'text-indigo-600 dark:text-indigo-400'
                    }`}>
                    {trx.type === 'PENJUALAN' ? '-' :
                      (trx.type === 'RESTOCK' || trx.type === 'TAMBAH_STOK') ? '+' :
                        trx.type === 'EDIT_STOK' ? (trx.notes?.includes('bertambah') ? '+' : '-') : ''}{trx.quantity} pcs
                  </p>
                  <p className="text-[7px] text-slate-600 dark:text-slate-400 font-bold uppercase tracking-tighter mt-0.5">
                    {trx.notes}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Barcode Scanner simulator modal */}
      <AnimatePresence>
        {showScanner && (
          <div className="fixed inset-0 bg-slate-900/40 dark:bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4" id="modal-barcode-checker">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white border-slate-200 shadow-sm dark:bg-slate-900 border border-slate-200 dark:border-white/10 w-full max-w-xs rounded-2xl p-5 shadow-2xl relative overflow-hidden"
            >
              <button
                onClick={() => {
                  setShowScanner(false);
                  setScannedCode('');
                  setScanResult(null);
                }}
                className="absolute top-4 right-4 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-900 dark:hover:text-white p-1 rounded-lg hover:bg-white border border-slate-200 shadow-sm dark:bg-white/5 dark:border-transparent transition"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="flex items-center gap-3 mb-3">
                <QrCode className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-xs font-black text-slate-900 dark:text-white">Scan & Cek Voucher</h3>
              </div>

              <form onSubmit={handleMockScanSubmit} className="space-y-3.5">
                <div>
                  <input
                    type="text"
                    value={scannedCode}
                    onChange={(e) => setScannedCode(e.target.value)}
                    placeholder="Barcode atau Nama..."
                    className="w-full bg-white border-slate-200 dark:bg-slate-950 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600 transition"
                    autoFocus
                  />
                </div>

                <div className="flex justify-between items-center bg-white/2 p-2 rounded-lg border border-slate-200 dark:border-white/5">
                  <span className="text-[9px] text-slate-600 dark:text-slate-400">Simulasi acak voucher:</span>
                  <button
                    type="button"
                    onClick={selectRandomBarcode}
                    className="text-[9px] text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:text-indigo-300 font-bold cursor-pointer"
                  >
                    Acak Kode
                  </button>
                </div>
              </form>

              {/* Scan result display */}
              <div className="mt-4 pt-4 border-t border-slate-200 dark:border-white/5">
                {scanResult ? (
                  <div className="space-y-3 bg-slate-50 border-slate-200 shadow-sm dark:bg-slate-950/40 border border-slate-200 dark:border-white/5 rounded-xl p-3">
                    <div>
                      <span className="text-[8px] bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">
                        {scanResult.operator}
                      </span>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white mt-1.5">{scanResult.name}</h4>
                    </div>

                    <div className="flex justify-between items-center text-[10px] pt-1.5 border-t border-slate-200 dark:border-white/5">
                      <span className="text-slate-600 dark:text-slate-400">Stok Saat Ini:</span>
                      <span className="font-extrabold text-slate-900 dark:text-white">{scanResult.currentStock} Pcs</span>
                    </div>

                    <div className="flex gap-3 pt-1">
                      <button
                        onClick={() => {
                          onQuickAdjustStock(scanResult.id, 1);
                          const updated = products.find(p => p.id === scanResult.id);
                          if (updated) setScanResult({ ...updated, currentStock: updated.currentStock + 1 });
                        }}
                        className="flex-1 py-1 bg-emerald-600/15 hover:bg-emerald-600/30 text-emerald-500 font-black dark:text-emerald-400 text-[10px] font-bold rounded-lg transition border border-emerald-500/20 cursor-pointer"
                      >
                        +1 Stok
                      </button>
                      <button
                        onClick={() => {
                          if (scanResult.currentStock > 0) {
                            onQuickAdjustStock(scanResult.id, -1);
                            const updated = products.find(p => p.id === scanResult.id);
                            if (updated) setScanResult({ ...updated, currentStock: updated.currentStock - 1 });
                          }
                        }}
                        disabled={scanResult.currentStock <= 0}
                        className="flex-1 py-1 bg-red-600/15 hover:bg-red-600/30 text-red-500 font-black dark:text-red-400 text-[10px] font-bold rounded-lg transition border border-red-500/20 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        -1 Stok
                      </button>
                    </div>
                  </div>
                ) : scannedCode ? (
                  <p className="text-center text-[10px] text-slate-600 dark:text-slate-400 py-3">⚠️ Kode "{scannedCode}" tidak ditemukan.</p>
                ) : (
                  <p className="text-center text-[9px] text-slate-600 dark:text-slate-400 py-3 leading-relaxed">Masukkan kode barcode atau klik acak di atas untuk pengecekan.</p>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal ATUR STOK Menu */}
      <AnimatePresence>
        {showAturStokModal && (
          <div className="fixed inset-0 bg-slate-900/40 dark:bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4" id="modal-atur-stok">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/15 w-full max-w-sm rounded-3xl p-5 shadow-2xl relative overflow-hidden"
            >
              <button
                onClick={() => setShowAturStokModal(false)}
                className="absolute top-4 right-4 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-900 dark:hover:text-white p-1 rounded-lg hover:bg-white border border-slate-200 shadow-sm dark:bg-white/5 dark:border-transparent transition cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>

              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-500 font-black dark:text-emerald-400">
                  <SlidersHorizontal className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white uppercase tracking-wider">Menu Atur Stok</h3>
                  <p className="text-[10px] text-slate-600 dark:text-slate-400">Pilih opsi kelola stok voucher</p>
                </div>
              </div>

              <div className="space-y-2.5">
                {/* Opsi 1: Tambah Stok Masuk (Restock) */}
                <button
                  onClick={() => {
                    setShowAturStokModal(false);
                    onOpenQuickRestock();
                  }}
                  className="w-full p-3 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-between text-left transition group cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-500 font-black dark:text-emerald-400 flex items-center justify-center">
                      <PlusCircle className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-emerald-300 transition">Tambah Stok Masuk (Restock)</h4>
                      <p className="text-[10px] text-slate-600 dark:text-slate-400">Input stok voucher baru masuk</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-emerald-500 font-black dark:text-emerald-400 group-hover:translate-x-0.5 transition" />
                </button>

                {/* Opsi 2: Catat Penjualan / Pengeluaran */}
                <button
                  onClick={() => {
                    setShowAturStokModal(false);
                    onOpenQuickSale();
                  }}
                  className="w-full p-3 rounded-2xl bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/25 flex items-center justify-between text-left transition group cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-rose-500/20 text-rose-500 font-black dark:text-rose-400 flex items-center justify-center">
                      <MinusCircle className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-rose-300 transition">Catat Penjualan / Keluar</h4>
                      <p className="text-[10px] text-slate-600 dark:text-slate-400">Kurangi stok saat transaksi terjual</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-rose-500 font-black dark:text-rose-400 group-hover:translate-x-0.5 transition" />
                </button>

                {/* Opsi 3: Kelola di Halaman Produk */}
                <button
                  onClick={() => {
                    setShowAturStokModal(false);
                    onNavigate('produk');
                  }}
                  className="w-full p-3 rounded-2xl bg-indigo-500/10 hover:bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-between text-left transition group cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                      <Package className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white group-hover:text-indigo-700 dark:text-indigo-300 transition">Daftar & Edit Stok Produk</h4>
                      <p className="text-[10px] text-slate-600 dark:text-slate-400">Lihat semua stok & ubah batas min. alert</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition" />
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Modal Notifikasi Lengkap */}
      <AnimatePresence>
        {showNotificationModal && (
          <div className="fixed inset-0 bg-slate-900/40 dark:bg-slate-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4" id="modal-notifikasi-dashboard">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className={`w-full max-w-md rounded-3xl p-5 shadow-2xl relative overflow-hidden border ${isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-white/15 text-slate-900 dark:text-white'
                }`}
            >
              <button
                onClick={() => setShowNotificationModal(false)}
                className={`absolute top-4 right-4 p-1.5 rounded-xl transition cursor-pointer ${isLight ? 'text-slate-600 dark:text-slate-400 hover:text-slate-700 hover:bg-slate-100' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-900 dark:hover:text-white hover:bg-white border border-slate-200 shadow-sm dark:bg-white/5 dark:border-transparent'
                  }`}
              >
                <X className="h-5 w-5" />
              </button>

              <div className={`flex items-center justify-between pb-3 border-b mb-4 ${isLight ? 'border-slate-100' : 'border-slate-200 dark:border-white/10'}`}>
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-500">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className={`text-base font-black ${isLight ? 'text-slate-900' : 'text-slate-900 dark:text-white'}`}>Pusat Notifikasi</h3>
                    <p className={`text-xs font-bold ${isLight ? 'text-slate-600 dark:text-slate-400' : 'text-slate-600 dark:text-slate-400'}`}>{notifications.length} pemberitahuan log aktivitas</p>
                  </div>
                </div>

                {unreadNotificationsCount > 0 && onMarkNotificationsRead && (
                  <button
                    onClick={onMarkNotificationsRead}
                    className={`text-xs font-bold px-3 py-1.5 rounded-xl transition cursor-pointer ${isLight ? 'text-indigo-600 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100' : 'text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:text-indigo-300 bg-indigo-500/10 border border-indigo-500/20'
                      }`}
                  >
                    Tandai Dibaca
                  </button>
                )}
              </div>

              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {notifications.length === 0 ? (
                  <div className="text-center py-10 text-slate-600 dark:text-slate-400">
                    <CheckCircle className="w-10 h-10 mx-auto text-emerald-500/70 mb-2" />
                    <p className="text-sm font-bold">Semua notifikasi aman & kosong.</p>
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`p-3.5 rounded-2xl border transition ${isLight
                        ? n.type === 'warning'
                          ? 'bg-red-50 border-red-200 text-red-950 shadow-xs'
                          : n.type === 'transfer'
                            ? 'bg-indigo-50 border-indigo-200 text-indigo-950 shadow-xs'
                            : 'bg-slate-50 border-slate-200 text-slate-900 shadow-xs'
                        : n.type === 'warning'
                          ? 'bg-red-500/15 border-red-500/30 text-red-100'
                          : n.type === 'transfer'
                            ? 'bg-indigo-500/15 border-indigo-500/30 text-indigo-100'
                            : 'bg-slate-50 dark:bg-slate-900/80 border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-300'
                        }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className={`text-xs font-black flex items-center gap-3 ${isLight ? 'text-slate-900' : 'text-slate-900 dark:text-white'}`}>
                          {n.type === 'warning' ? '🚨' : n.type === 'transfer' ? '🔄' : '🔔'}
                          {n.title}
                        </span>
                        <span className={`text-[10px] font-mono shrink-0 px-2 py-0.5 rounded-md ${isLight ? 'bg-white text-slate-600 border border-slate-200' : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300'}`}>
                          {new Date(n.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className={`text-xs mt-1.5 leading-relaxed ${isLight ? 'text-slate-700' : 'text-slate-600 dark:text-slate-300'}`}>{n.message}</p>
                    </div>
                  ))
                )}
              </div>

              <div className={`mt-4 pt-3 border-t flex items-center justify-between gap-2 ${isLight ? 'border-slate-100' : 'border-slate-200 dark:border-white/10'}`}>
                <button
                  type="button"
                  onClick={() => {
                    setShowNotificationModal(false);
                    onNavigate('notif');
                  }}
                  className={`w-full py-2.5 px-4 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition cursor-pointer ${isLight ? 'bg-indigo-600 hover:bg-indigo-700 text-slate-900 dark:text-white keep-white shadow-xs' : 'bg-indigo-600 hover:bg-indigo-500 text-white keep-white'
                    }`}
                >
                  <Bell className="w-4 h-4" />
                  Buka Halaman Notifikasi & Audit
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
