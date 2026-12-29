import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpRight,
  Banknote,
  BellRing,
  Calendar,
  ChevronRight,
  Clock,
  Flame,
  Layers,
  Lock,
  Moon,
  Package,
  QrCode,
  ShoppingCart,
  Trash2,
  TrendingUp,
  Unlock,
  Wallet,
  X,
} from 'lucide-react';
import { formatRupiah, getLocalDateString, cn } from '../../../lib/utils';
import ProviderLogo from './OperatorLogo';
import { sortPaketDataProducts } from '../storage';
import type {
  PaketDataActiveShift,
  PaketDataAfterClosingSale,
  PaketDataClosingRecord,
  PaketDataPendingAbsen,
  PaketDataProduct,
  PaketDataQrisSale,
} from '../types';

interface PaketDataBerandaTabProps {
  isPc?: boolean;
  isWideLayout?: boolean;
  products: PaketDataProduct[];
  closings: PaketDataClosingRecord[];
  qrisSales: PaketDataQrisSale[];
  afterClosingSales: PaketDataAfterClosingSale[];
  activeShift?: PaketDataActiveShift | null;
  isCashierMode?: boolean;
  actorName?: string;
  loginShiftName?: string;
  kasirList?: Record<string, { name?: string; role?: string }>;
  selectedCashier?: string;
  onSelectCashier?: (name: string) => void;
  onCancelQrisSale?: (sale: PaketDataQrisSale) => void;
  onCancelAfterClosingSale?: (sale: PaketDataAfterClosingSale) => void;
  pendingAbsen?: PaketDataPendingAbsen | null;
  pendingShift2QrisCount?: number;
  pendingShift2QrisAmount?: number;
  onOpenQuickQris?: () => void;
  onOpenQuickQrisShift2?: () => void;
  onOpenQuickSusulan?: () => void;
  onNavigateTab: (
    tab: 'produk' | 'stok' | 'riwayat' | 'laporan' | 'notifikasi',
    stokModal?: 'awal' | 'buka' | 'tambah' | 'akhir'
  ) => void;
}

interface SoldSummaryItem {
  productId: string;
  productName: string;
  operator: PaketDataProduct['operator'];
  qtyTotal: number;
  qtyCash: number;
  qtyQris: number;
  omset: number;
  hpp: number;
  profit: number;
}

const formatTimeShort = (iso: string) => {
  try {
    return new Date(iso).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '--:--';
  }
};

export const PaketDataBerandaTab: React.FC<PaketDataBerandaTabProps> = ({
  isPc = false,
  isWideLayout = false,
  products,
  closings,
  qrisSales,
  afterClosingSales,
  activeShift = null,
  isCashierMode = false,
  actorName = '',
  loginShiftName = '',
  kasirList = {},
  selectedCashier: propSelectedCashier,
  onSelectCashier,
  onCancelQrisSale,
  onCancelAfterClosingSale,
  pendingAbsen = null,
  pendingShift2QrisCount = 0,
  pendingShift2QrisAmount = 0,
  onOpenQuickQris,
  onOpenQuickQrisShift2,
  onOpenQuickSusulan,
  onNavigateTab,
}) => {
  const todayStr = getLocalDateString();
  const yesterdayStr = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }, []);
  const [trendingDate, setTrendingDate] = useState<string>(todayStr);
  const useWideModal = Boolean(isPc || isWideLayout);
  const isShiftOpen = Boolean(activeShift && activeShift.status === 'OPEN');
  const isShiftClosed = Boolean(activeShift && activeShift.status === 'CLOSED');
  const isShift1Active = isShiftOpen && activeShift?.shiftNumber === 1;
  const allowPascaClosing = isShiftClosed && !pendingAbsen;

  const [internalCashier, setInternalCashier] = useState<string>('Semua');
  const selectedCashier = propSelectedCashier ?? internalCashier;
  const setSelectedCashier = (val: string) => {
    setInternalCashier(val);
    onSelectCashier?.(val);
  };
  const [showSoldDetailModal, setShowSoldDetailModal] = useState(false);
  const [showAssetDetailModal, setShowAssetDetailModal] = useState(false);
  const [showLowStockDetailModal, setShowLowStockDetailModal] = useState(false);
  const [showQrisSummaryModal, setShowQrisSummaryModal] = useState(false);

  const cashierNames = useMemo(() => {
    const names = new Set<string>();
    Object.entries(kasirList || {}).forEach(([id, acc]) => {
      if (id.toLowerCase() !== 'owner' && (acc?.role || '').toLowerCase() !== 'owner' && acc?.name) {
        names.add(acc.name);
      }
    });
    closings.filter(c => c.date === todayStr).forEach(c => {
      if (c.cashierFromName) names.add(c.cashierFromName);
    });
    qrisSales.filter(q => q.date === todayStr).forEach(q => {
      if (q.cashierName) names.add(q.cashierName);
    });
    afterClosingSales.filter(s => s.date === todayStr).forEach(s => {
      if (s.cashierName) names.add(s.cashierName);
    });
    return ['Semua', ...Array.from(names)];
  }, [kasirList, closings, qrisSales, afterClosingSales, todayStr]);

  const activeProducts = useMemo(
    () => sortPaketDataProducts(products.filter(p => !p.isHidden)),
    [products]
  );

  const assetStats = useMemo(() => {
    let totalAssetRupiah = 0;
    let totalPhysicalPcs = 0;
    activeProducts.forEach(p => {
      const stk = Math.max(0, Number(p.currentStock) || 0);
      const modal = Math.max(0, Number(p.costPrice) || 0);
      totalPhysicalPcs += stk;
      totalAssetRupiah += stk * modal;
    });
    return {
      totalAssetRupiah,
      totalPhysicalPcs,
      productCount: activeProducts.length,
      hiddenCount: products.length - activeProducts.length,
    };
  }, [activeProducts, products.length]);

  const lowStockProducts = useMemo(() => {
    return activeProducts
      .filter(p => p.currentStock <= p.minStockLevel)
      .sort((a, b) => a.currentStock - b.currentStock);
  }, [activeProducts]);

  // QRIS pada shift AKTIF berjalan (belum di-closing) -> dipakai untuk Notif Live & cegah dobel hitung
  const liveActiveQris = useMemo(() => {
    if (!isShiftOpen || !activeShift) return [];
    return qrisSales.filter(
      q =>
        q.shiftId === activeShift.id &&
        (selectedCashier === 'Semua' || q.cashierName === selectedCashier)
    );
  }, [qrisSales, isShiftOpen, activeShift, selectedCashier]);

  const liveQrisStats = useMemo(() => {
    const qty = liveActiveQris.reduce((a, q) => a + q.qty, 0);
    const amount = liveActiveQris.reduce((a, q) => a + q.totalAmount, 0);
    return { count: liveActiveQris.length, qty, amount };
  }, [liveActiveQris]);

  // Daftar seluruh transaksi QRIS hari ini (untuk modal Ringkasan QRIS Saja)
  const todayQrisDetail = useMemo(() => {
    const shiftQris = qrisSales
      .filter(
        q =>
          q.date === todayStr &&
          (selectedCashier === 'Semua' || q.cashierName === selectedCashier)
      )
      .map(q => ({
        id: q.id,
        productName: q.productName,
        operator: q.operator,
        qty: q.qty,
        totalAmount: q.totalAmount,
        cashierName: q.cashierName,
        timestamp: q.timestamp,
        isLiveShift: Boolean(isShiftOpen && activeShift && q.shiftId === activeShift.id),
        statusLabel:
          isShiftOpen && activeShift && q.shiftId === activeShift.id
            ? 'Shift Aktif (Belum Closing)'
            : 'Sudah Closing',
        rawQris: q,
        rawSusulan: undefined as PaketDataAfterClosingSale | undefined,
        isSusulan: false,
      }));

    const susulanQris = afterClosingSales
      .filter(
        s =>
          s.date === todayStr &&
          s.paymentMethod === 'QRIS' &&
          (selectedCashier === 'Semua' || s.cashierName === selectedCashier)
      )
      .map(s => ({
        id: s.id,
        productName: s.productName,
        operator: s.operator,
        qty: s.qty,
        totalAmount: s.totalAmount,
        cashierName: s.cashierName,
        timestamp: s.timestamp,
        isLiveShift: false,
        statusLabel: 'Jual Pasca Closing',
        rawQris: undefined as PaketDataQrisSale | undefined,
        rawSusulan: s,
        isSusulan: true,
      }));

    const combined = [...shiftQris, ...susulanQris].sort((a, b) =>
      (b.timestamp || '').localeCompare(a.timestamp || '')
    );

    const totalQty = combined.reduce((a, r) => a + r.qty, 0);
    const totalAmount = combined.reduce((a, r) => a + r.totalAmount, 0);

    return { rows: combined, totalQty, totalAmount };
  }, [qrisSales, afterClosingSales, todayStr, selectedCashier, isShiftOpen, activeShift]);

  // Gabungkan penjualan Paket Data hari ini (Closing Shift + QRIS Shift Aktif Belum Closing + Jual Susulan)
  const todayStats = useMemo(() => {
    const todayClosings = closings.filter(
      c => c.date === todayStr && (selectedCashier === 'Semua' || c.cashierFromName === selectedCashier)
    );
    const todaySusulan = afterClosingSales.filter(
      s => s.date === todayStr && (selectedCashier === 'Semua' || s.cashierName === selectedCashier)
    );
    const liveQrisToday = liveActiveQris.filter(q => q.date === todayStr);

    const byProduct = new Map<string, SoldSummaryItem>();
    let totalCashPcs = 0;
    let totalQrisPcs = 0;
    let totalCashOmset = 0;
    let totalQrisOmset = 0;

    const addRow = (row: {
      productId: string;
      productName: string;
      operator: PaketDataProduct['operator'];
      qtyCash: number;
      qtyQris: number;
      cashOmset: number;
      qrisOmset: number;
      omset: number;
      hpp: number;
    }) => {
      totalCashPcs += row.qtyCash;
      totalQrisPcs += row.qtyQris;
      totalCashOmset += row.cashOmset;
      totalQrisOmset += row.qrisOmset;

      const existing = byProduct.get(row.productId) || {
        productId: row.productId,
        productName: row.productName,
        operator: row.operator,
        qtyTotal: 0,
        qtyCash: 0,
        qtyQris: 0,
        omset: 0,
        hpp: 0,
        profit: 0,
      };
      existing.qtyCash += row.qtyCash;
      existing.qtyQris += row.qtyQris;
      existing.qtyTotal += row.qtyCash + row.qtyQris;
      existing.omset += row.omset;
      existing.hpp += row.hpp;
      existing.profit = existing.omset - existing.hpp;
      byProduct.set(row.productId, existing);
    };

    todayClosings.forEach(c => {
      c.items.forEach(item => {
        if (item.soldPcs <= 0) return;
        addRow({
          productId: item.productId,
          productName: item.productName,
          operator: item.operator,
          qtyCash: item.cashPcs,
          qtyQris: item.qrisPcs,
          cashOmset: item.cashAmount,
          qrisOmset: item.qrisAmount,
          omset: item.totalOmset,
          hpp: item.totalCost,
        });
      });
    });

    liveQrisToday.forEach(q => {
      addRow({
        productId: q.productId,
        productName: q.productName,
        operator: q.operator,
        qtyCash: 0,
        qtyQris: q.qty,
        cashOmset: 0,
        qrisOmset: q.totalAmount,
        omset: q.totalAmount,
        hpp: q.totalCost,
      });
    });

    todaySusulan.forEach(s => {
      const isQris = s.paymentMethod === 'QRIS';
      addRow({
        productId: s.productId,
        productName: s.productName,
        operator: s.operator,
        qtyCash: isQris ? 0 : s.qty,
        qtyQris: isQris ? s.qty : 0,
        cashOmset: isQris ? 0 : s.totalAmount,
        qrisOmset: isQris ? s.totalAmount : 0,
        omset: s.totalAmount,
        hpp: s.totalCost,
      });
    });

    const soldItems = Array.from(byProduct.values()).sort((a, b) => b.qtyTotal - a.qtyTotal);
    const totalOmset = soldItems.reduce((s, i) => s + i.omset, 0);
    const totalHpp = soldItems.reduce((s, i) => s + i.hpp, 0);
    const totalSoldPcs = soldItems.reduce((s, i) => s + i.qtyTotal, 0);
    const totalLaba = totalOmset - totalHpp;
    const marginPct = totalOmset > 0 ? Math.round((totalLaba / totalOmset) * 100) : 0;

    return {
      soldItems,
      totalOmset,
      totalHpp,
      totalSoldPcs,
      totalLaba,
      marginPct,
      totalCashPcs,
      totalQrisPcs,
      totalCashOmset,
      totalQrisOmset,
    };
  }, [closings, liveActiveQris, afterClosingSales, todayStr, selectedCashier]);

  // Produk Terlaris per Tanggal Pilihan (bisa cek hari ini, kemarin, atau tanggal lain)
  const trendingStats = useMemo(() => {
    const targetDate = trendingDate || todayStr;
    const dateClosings = closings.filter(
      c => c.date === targetDate && (selectedCashier === 'Semua' || c.cashierFromName === selectedCashier)
    );
    const dateSusulan = afterClosingSales.filter(
      s => s.date === targetDate && (selectedCashier === 'Semua' || s.cashierName === selectedCashier)
    );
    const dateLiveQris = targetDate === todayStr ? liveActiveQris : [];

    const map = new Map<string, SoldSummaryItem>();
    const add = (row: {
      productId: string;
      productName: string;
      operator: PaketDataProduct['operator'];
      qtyCash: number;
      qtyQris: number;
      omset: number;
      hpp: number;
    }) => {
      const existing = map.get(row.productId) || {
        productId: row.productId,
        productName: row.productName,
        operator: row.operator,
        qtyTotal: 0,
        qtyCash: 0,
        qtyQris: 0,
        omset: 0,
        hpp: 0,
        profit: 0,
      };
      existing.qtyCash += row.qtyCash;
      existing.qtyQris += row.qtyQris;
      existing.qtyTotal += row.qtyCash + row.qtyQris;
      existing.omset += row.omset;
      existing.hpp += row.hpp;
      existing.profit = existing.omset - existing.hpp;
      map.set(row.productId, existing);
    };

    dateClosings.forEach(c => {
      c.items.forEach(item => {
        if (item.soldPcs <= 0) return;
        add({
          productId: item.productId,
          productName: item.productName,
          operator: item.operator,
          qtyCash: item.cashPcs,
          qtyQris: item.qrisPcs,
          omset: item.totalOmset,
          hpp: item.totalCost,
        });
      });
    });

    dateLiveQris.forEach(q => {
      add({
        productId: q.productId,
        productName: q.productName,
        operator: q.operator,
        qtyCash: 0,
        qtyQris: q.qty,
        omset: q.totalAmount,
        hpp: q.totalCost,
      });
    });

    dateSusulan.forEach(s => {
      const isQris = s.paymentMethod === 'QRIS';
      add({
        productId: s.productId,
        productName: s.productName,
        operator: s.operator,
        qtyCash: isQris ? 0 : s.qty,
        qtyQris: isQris ? s.qty : 0,
        omset: s.totalAmount,
        hpp: s.totalCost,
      });
    });

    return Array.from(map.values()).sort((a, b) => b.qtyTotal - a.qtyTotal);
  }, [closings, liveActiveQris, afterClosingSales, trendingDate, todayStr, selectedCashier]);

  // Transaksi Pasca Closing hari ini (untuk ringkasan + tombol Batal langsung di Beranda)
  const todaySusulanList = useMemo(
    () =>
      afterClosingSales.filter(
        s => s.date === todayStr && (selectedCashier === 'Semua' || s.cashierName === selectedCashier)
      ),
    [afterClosingSales, todayStr, selectedCashier]
  );

  const filledEndStockCount = useMemo(() => {
    if (!isShiftOpen || !activeShift) return 0;
    return activeProducts.filter(p => {
      const val = activeShift.finalInputs[p.id];
      return val !== undefined && val !== '';
    }).length;
  }, [isShiftOpen, activeShift, activeProducts]);

  const hasSalesToday = todayStats.totalSoldPcs > 0 || todayStats.totalOmset > 0;
  const showDashboardDetails = isShiftOpen || hasSalesToday;

  return (
    <div className="space-y-3 pb-6">
      {/* BAR ATAS PINTAR: MODE BUKA TOKO (SAAT BELUM BUKA) VS MODE OPERASIONAL (SAAT SHIFT AKTIF) */}
      {!isShiftOpen ? (
        <div className="bg-gradient-to-br from-emerald-600 via-emerald-600 to-teal-700 rounded-2xl p-3.5 text-white shadow-sm space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
                <Unlock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="inline-block px-2 py-0.5 rounded-full bg-white/20 text-[9px] font-black uppercase tracking-wider mb-1">
                  {pendingAbsen
                    ? `Absen ${loginShiftName || pendingAbsen.shiftName}`
                    : isCashierMode && loginShiftName
                      ? `${loginShiftName} • ${actorName || 'Kasir'}`
                      : isShiftClosed
                        ? 'Shift Sebelumnya Tutup'
                        : 'Siap Operasional'}
                </span>
                <h3 className="text-sm sm:text-base font-black text-white leading-tight">
                  {pendingAbsen
                    ? `Halo ${isCashierMode && actorName ? actorName : pendingAbsen.cashierName}, Wajib Buka Toko Dulu`
                    : isCashierMode && actorName
                      ? `Halo ${actorName}, Buka Toko Sekarang`
                      : isShiftClosed
                        ? 'Toko Sudah Closing • Buka Shift Baru'
                        : 'Toko Belum Dibuka'}
                </h3>
                <p className="text-[10.5px] font-medium text-emerald-50/90 mt-0.5 tabular-nums">
                  {activeProducts.length} produk aktif • {assetStats.totalPhysicalPcs} pcs stok siap dicek
                </p>
              </div>
            </div>
          </div>

          <div className={cn('grid gap-2', allowPascaClosing ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1')}>
            <button
              type="button"
              onClick={() => onNavigateTab('stok', 'buka')}
              className="py-2.5 px-3.5 rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer active:scale-[0.99] transition-all"
            >
              <Unlock className="w-4 h-4 shrink-0" />
              <span>Buka Toko &amp; Atur Stok Awal</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
            </button>

            {allowPascaClosing && (
              <button
                type="button"
                onClick={() => onOpenQuickSusulan?.()}
                className="py-2.5 px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-900 text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer active:scale-[0.99] transition-all"
              >
                <Moon className="w-4 h-4 shrink-0" />
                <span>Jual Pasca Closing</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-2.5 shadow-xs space-y-2.5">
          {/* Header Shift Aktif Ringkas 1 Baris */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
              <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                {isCashierMode && loginShiftName ? loginShiftName : activeShift?.shiftName}
              </p>
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-black shrink-0">
                {isCashierMode && actorName ? actorName : activeShift?.openedBy}
              </span>
            </div>
            {selectedCashier !== 'Semua' && (
              <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[9.5px] font-black shrink-0">
                Filter: {selectedCashier}
              </span>
            )}
          </div>

          {/* 3 Tombol Aksi Cepat Gaya Kolom Ikon Beranda Owner (Jual Cepat, Tambah Stok, TUTUP TOKO) */}
          <div className="grid grid-cols-3 gap-2 text-center pt-1 pb-0.5">
            <button
              type="button"
              onClick={() => onOpenQuickQris?.()}
              className="group flex flex-col items-center justify-start cursor-pointer min-w-0 focus:outline-none"
            >
              <div className="w-[46px] h-[46px] sm:w-[52px] sm:h-[52px] rounded-[16px] sm:rounded-[18px] bg-gradient-to-br from-sky-500 to-blue-600 text-white shadow-lg shadow-sky-500/30 flex items-center justify-center group-active:scale-90 transition-transform mb-1.5">
                <ShoppingCart className="w-5 h-5" />
              </div>
              <p className="text-[10px] sm:text-[11px] font-bold text-slate-800 dark:text-slate-100 tracking-tight leading-tight text-center">
                Jual Cepat
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('stok', 'tambah')}
              className="group flex flex-col items-center justify-start cursor-pointer min-w-0 focus:outline-none"
            >
              <div className="w-[46px] h-[46px] sm:w-[52px] sm:h-[52px] rounded-[16px] sm:rounded-[18px] bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/30 flex items-center justify-center group-active:scale-90 transition-transform mb-1.5">
                <ArrowDownToLine className="w-5 h-5" />
              </div>
              <p className="text-[10px] sm:text-[11px] font-bold text-slate-800 dark:text-slate-100 tracking-tight leading-tight text-center">
                Tambah Stok
              </p>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('stok', 'akhir')}
              className="group flex flex-col items-center justify-start cursor-pointer min-w-0 focus:outline-none"
            >
              <div className="relative w-[46px] h-[46px] sm:w-[52px] sm:h-[52px] rounded-[16px] sm:rounded-[18px] bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30 flex items-center justify-center group-active:scale-90 transition-transform mb-1.5">
                <Lock className="w-5 h-5" />
                <span className="absolute -top-1.5 -right-2 px-1.5 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-700 text-[8.5px] font-black text-indigo-700 dark:text-indigo-300 shadow-xs tabular-nums leading-none">
                  {filledEndStockCount}/{activeProducts.length}
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] font-black text-slate-800 dark:text-slate-100 tracking-tight leading-tight text-center uppercase">
                TUTUP TOKO
              </p>
            </button>
          </div>
        </div>
      )}

      {/* Pintasan Cepat Saat Belum Ada Produk Sama Sekali */}
      {products.length === 0 && (
        <div className="bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 rounded-2xl p-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-black text-blue-900 dark:text-blue-200">Belum Ada Produk Paket Data</p>
            <p className="text-[9.5px] font-medium text-blue-700/80 dark:text-blue-300/80 mt-0.5">
              Tambahkan produk manual, massal (Teks/AI), atau impor cepat dari Voucher lama.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('produk')}
            className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black shrink-0 cursor-pointer active:scale-95 transition-all"
          >
            Kelola Produk
          </button>
        </div>
      )}

      {/* NOTIFIKASI LIVE QRIS SHIFT AKTIF (RINGKAS TANPA NAMA PRODUK, KLIK RINCIAN UNTUK DETAIL) */}
      {isShiftOpen && liveQrisStats.count > 0 && (
        <button
          type="button"
          onClick={() => setShowQrisSummaryModal(true)}
          className="w-full text-left bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800 hover:border-sky-400 rounded-2xl px-3 py-2.5 shadow-2xs transition cursor-pointer active:scale-[0.99]"
        >
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <BellRing className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="px-1.5 py-0.5 rounded-md bg-sky-600 text-white text-[8.5px] font-black uppercase tracking-wide">
                    LIVE QRIS
                  </span>
                  <span className="px-1.5 py-0.5 rounded-md bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-700 text-[9px] font-bold text-sky-700 dark:text-sky-300 truncate">
                    {selectedCashier}
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs font-black text-sky-950 dark:text-sky-100 tabular-nums mt-1 leading-tight truncate">
                  {liveQrisStats.count} Transaksi • {liveQrisStats.qty} Pcs • {formatRupiah(liveQrisStats.amount).replace(',00', '')}
                </p>
              </div>
            </div>

            <span className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-sky-200 dark:border-sky-700 text-[10px] font-black text-sky-700 dark:text-sky-300 inline-flex items-center gap-1 shrink-0 shadow-2xs">
              <span>Rincian</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>
      )}

      {/* DAFTAR TRANSAKSI PASCA CLOSING HARI INI (+ TOMBOL BATAL) */}
      {todaySusulanList.length > 0 && (
        <div className="bg-amber-50/80 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/70 rounded-2xl p-2.5 shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Moon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span className="text-[10.5px] font-black text-amber-900 dark:text-amber-100 uppercase">
                Pasca Closing Hari Ini ({todaySusulanList.length} item)
              </span>
            </div>
            <span className="text-[9.5px] font-bold text-amber-700 dark:text-amber-300 tabular-nums">
              {formatRupiah(todaySusulanList.reduce((a, b) => a + b.totalAmount, 0)).replace(',00', '')}
            </span>
          </div>
          <div className="space-y-1 max-h-32 overflow-y-auto pr-0.5">
            {todaySusulanList.map(s => (
              <div
                key={s.id}
                className="bg-white dark:bg-slate-800 border border-amber-200/70 dark:border-slate-700 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10px]"
              >
                <div className="min-w-0">
                  <p className="font-black text-slate-900 dark:text-white truncate">
                    {s.qty}x {s.productName}
                  </p>
                  <p className="text-[9px] text-slate-500">
                    {formatTimeShort(s.timestamp)} • {s.cashierName} •{' '}
                    <strong className={s.paymentMethod === 'QRIS' ? 'text-sky-600' : 'text-emerald-600'}>
                      {s.paymentMethod === 'QRIS'
                        ? 'QRIS'
                        : s.cashDestination === 'TITIP_LACI'
                          ? 'Cash (Titip Laci)'
                          : 'Cash (Setor Owner)'}
                    </strong>
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="font-black text-slate-800 dark:text-white tabular-nums">
                    {formatRupiah(s.totalAmount).replace(',00', '')}
                  </span>
                  {onCancelAfterClosingSale && (
                    <button
                      type="button"
                      onClick={() => onCancelAfterClosingSale(s)}
                      className="px-2 py-1 rounded-lg bg-rose-50 dark:bg-rose-900/40 hover:bg-rose-100 text-rose-600 dark:text-rose-300 text-[9px] font-black inline-flex items-center gap-1 cursor-pointer"
                      title="Batalkan transaksi pasca closing ini & kembalikan stok"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Batal</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LAYOUT SPLIT RESPONSIVE: HANYA TAMPIL PENUH SETELAH TOKO DIBUKA (ATAU SUDAH ADA PENJUALAN HARI INI) */}
      {showDashboardDetails ? (
        <div className={cn('grid gap-3 items-start', isPc ? 'grid-cols-12' : 'grid-cols-1')}>
          {/* Panel Kiri: Nilai Aset Global + Omset & Rincian Cash vs QRIS */}
          <div className={cn('space-y-2.5', isPc && 'col-span-5')}>
            {/* 2 Kartu KPI Sejejer Rapat */}
            <div className="grid grid-cols-2 gap-2">
              {/* Nilai Aset Global */}
              <button
                type="button"
                onClick={() => setShowAssetDetailModal(true)}
                className="text-left bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 rounded-2xl p-3 shadow-xs transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Nilai Aset Global</span>
                    <div className="w-6 h-6 rounded-lg bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
                      <Layers className="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <p className="text-[15px] sm:text-base font-black text-slate-900 dark:text-white tabular-nums mt-1 leading-tight">
                    {formatRupiah(assetStats.totalAssetRupiah).replace(',00', '')}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-slate-100 dark:border-slate-700/70">
                  <span className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                    {assetStats.totalPhysicalPcs} pcs ({assetStats.productCount} item)
                  </span>
                  <ChevronRight className="w-3 h-3 text-blue-500 shrink-0" />
                </div>
              </button>

              {/* Omset & Laba Hari Ini (Klik untuk Rincian VC Terjual) */}
              <button
                type="button"
                onClick={() => setShowSoldDetailModal(true)}
                className="text-left bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 hover:border-emerald-400 dark:hover:border-emerald-500 rounded-2xl p-3 shadow-xs transition-all active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Omset Hari Ini</span>
                    <div className="w-6 h-6 rounded-lg bg-emerald-50 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
                      <Wallet className="w-3.5 h-3.5" />
                    </div>
                  </div>
                  <p className="text-[15px] sm:text-base font-black text-slate-900 dark:text-white tabular-nums mt-1 leading-tight">
                    {formatRupiah(todayStats.totalOmset).replace(',00', '')}
                  </p>
                </div>
                <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-slate-100 dark:border-slate-700/70">
                  <span className="text-[9.5px] font-bold text-emerald-600 dark:text-emerald-400 truncate tabular-nums">
                    {todayStats.totalSoldPcs} VC • Laba {formatRupiah(todayStats.totalLaba).replace(',00', '')} ({todayStats.marginPct}%)
                  </span>
                  <ChevronRight className="w-3 h-3 text-emerald-500 shrink-0" />
                </div>
              </button>
            </div>

            {/* KARTU RINCIAN PENJUALAN + PEMISAHAN CASH VS QRIS */}
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl p-3 text-white shadow-sm space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-blue-100" />
                  <span className="text-[10.5px] font-black tracking-wide uppercase">
                    Rincian Penjualan ({selectedCashier})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSoldDetailModal(true)}
                  className="text-[9.5px] font-bold bg-white/15 hover:bg-white/25 px-2 py-0.5 rounded-full inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span>Detail VC</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center bg-white/10 rounded-xl p-2">
                <div>
                  <p className="text-[8.5px] text-blue-100/85 font-semibold uppercase">Modal (HPP)</p>
                  <p className="text-[11.5px] font-black tabular-nums mt-0.5">{formatRupiah(todayStats.totalHpp).replace(',00', '')}</p>
                </div>
                <div className="border-x border-white/15">
                  <p className="text-[8.5px] text-blue-100/85 font-semibold uppercase">Terjual</p>
                  <p className="text-[11.5px] font-black tabular-nums mt-0.5">{todayStats.totalSoldPcs} Pcs</p>
                </div>
                <div>
                  <p className="text-[8.5px] text-emerald-200 font-semibold uppercase">Laba &amp; Margin</p>
                  <p className="text-[11.5px] font-black text-emerald-200 tabular-nums mt-0.5">
                    {formatRupiah(todayStats.totalLaba).replace(',00', '')} ({todayStats.marginPct}%)
                  </p>
                </div>
              </div>

              {/* Rincian Cash vs QRIS (Klik QRIS untuk Ringkasan QRIS Saja) */}
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-white/10 rounded-xl px-2.5 py-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[9px] font-bold text-blue-100 uppercase flex items-center gap-1">
                      <Banknote className="w-3 h-3" /> Tunai (Cash)
                    </span>
                    <span className="text-[9px] font-black text-blue-100 tabular-nums">{todayStats.totalCashPcs} pcs</span>
                  </div>
                  <p className="text-xs sm:text-sm font-black text-white tabular-nums mt-0.5">
                    {formatRupiah(todayStats.totalCashOmset).replace(',00', '')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowQrisSummaryModal(true)}
                  className="text-left bg-white/15 hover:bg-white/25 rounded-xl px-2.5 py-2 transition cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[9px] font-bold text-sky-100 uppercase flex items-center gap-1">
                      <QrCode className="w-3 h-3" /> QRIS Saja
                    </span>
                    <span className="text-[9px] font-black text-sky-100 tabular-nums inline-flex items-center gap-0.5">
                      {todayStats.totalQrisPcs} pcs <ChevronRight className="w-2.5 h-2.5" />
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-black text-white tabular-nums mt-0.5">
                    {formatRupiah(todayStats.totalQrisOmset).replace(',00', '')}
                  </p>
                </button>
              </div>
            </div>

            {/* Pintasan Cepat Saat Belum Ada Produk */}
            {products.length === 0 && (
              <div className="bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60 rounded-2xl p-3 flex items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-black text-blue-900 dark:text-blue-200">Belum Ada Produk Paket Data</p>
                  <p className="text-[9.5px] font-medium text-blue-700/80 dark:text-blue-300/80 mt-0.5">
                    Tambahkan produk manual, massal (Teks/AI), atau impor cepat dari Voucher lama.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('produk')}
                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black shrink-0 cursor-pointer active:scale-95 transition-all"
                >
                  Kelola Produk
                </button>
              </div>
            )}
          </div>

          {/* Panel Kanan: Widget Produk Mau Habis & Produk Terlaris */}
          <div className={cn('grid gap-2.5', isPc ? 'col-span-7 grid-cols-2' : 'grid-cols-1')}>
            {/* Produk Mau Habis */}
            <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-xs">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5">
                  <div className="w-6 h-6 rounded-lg bg-amber-50 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300 flex items-center justify-center">
                    <AlertTriangle className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h4 className="text-[11px] font-black text-slate-800 dark:text-white leading-none">Produk Mau Habis</h4>
                    <p className="text-[9px] text-slate-400 font-semibold mt-0.5">{lowStockProducts.length} produk perlu restok</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLowStockDetailModal(true)}
                  className="px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-900/40 hover:bg-amber-100 text-amber-700 dark:text-amber-300 text-[9.5px] font-black inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                >
                  <span>Rincian</span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>

              {lowStockProducts.length === 0 ? (
                <div className="py-5 text-center bg-slate-50/70 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                  <Package className="w-5 h-5 text-emerald-500 mx-auto mb-1 opacity-75" />
                  <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400">Semua stok aman di atas batas alert</p>
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-0.5">
                  {lowStockProducts.slice(0, 8).map(p => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ProviderLogo operator={p.operator} productName={p.name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-[10.5px] font-bold text-slate-800 dark:text-slate-100 truncate">{p.name}</p>
                          <p className="text-[8.5px] font-semibold text-slate-400">{p.operator} • Min {p.minStockLevel} pcs</p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          'text-[9.5px] font-black px-2 py-0.5 rounded-full shrink-0 tabular-nums',
                          p.currentStock <= 0
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                        )}
                      >
                        {p.currentStock} pcs
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Produk Terlaris per Tanggal */}
            <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <div className="w-6 h-6 rounded-lg bg-rose-50 dark:bg-rose-900/40 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
                    <Flame className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-[11px] font-black text-slate-800 dark:text-white leading-none">Produk Terlaris</h4>
                    <p className="text-[9px] text-slate-400 font-semibold mt-0.5 truncate">
                      {trendingDate === todayStr ? 'Hari Ini' : trendingDate === yesterdayStr ? 'Kemarin' : trendingDate} ({selectedCashier})
                    </p>
                  </div>
                </div>
                {todayStats.soldItems.length > 0 && trendingDate === todayStr && (
                  <button
                    type="button"
                    onClick={() => setShowSoldDetailModal(true)}
                    className="text-[9.5px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer shrink-0"
                  >
                    Rincian
                  </button>
                )}
              </div>

              {/* Pemilih Tanggal Terlaris: Hari Ini / Kemarin / Pilih Tanggal */}
              <div className="flex items-center gap-1 flex-wrap">
                <button
                  type="button"
                  onClick={() => setTrendingDate(todayStr)}
                  className={cn(
                    'px-2 py-1 rounded-lg text-[9.5px] font-black border cursor-pointer transition-all',
                    trendingDate === todayStr
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  )}
                >
                  Hari Ini
                </button>
                <button
                  type="button"
                  onClick={() => setTrendingDate(yesterdayStr)}
                  className={cn(
                    'px-2 py-1 rounded-lg text-[9.5px] font-black border cursor-pointer transition-all',
                    trendingDate === yesterdayStr
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  )}
                >
                  Kemarin
                </button>
                <label className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[9.5px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <Calendar className="w-3 h-3 text-slate-400 shrink-0" />
                  <input
                    type="date"
                    value={trendingDate}
                    max={todayStr}
                    onChange={(e) => setTrendingDate(e.target.value || todayStr)}
                    aria-label="Pilih tanggal produk terlaris"
                    className="bg-transparent outline-none cursor-pointer text-[9.5px] font-black tabular-nums w-[96px]"
                  />
                </label>
              </div>

              {trendingStats.length === 0 ? (
                <div className="py-5 text-center bg-slate-50/70 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                  <Flame className="w-5 h-5 text-slate-300 mx-auto mb-1" />
                  <p className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    Belum ada penjualan pada {trendingDate === todayStr ? 'hari ini' : trendingDate === yesterdayStr ? 'kemarin' : trendingDate}
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-0.5">
                  {trendingStats.slice(0, 8).map((item, idx) => (
                    <div
                      key={item.productId}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-4 h-4 rounded-md bg-blue-600 text-white text-[8.5px] font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="text-[10.5px] font-bold text-slate-800 dark:text-slate-100 truncate">{item.productName}</p>
                          <p className="text-[8.5px] font-semibold text-slate-400 tabular-nums">
                            {formatRupiah(item.omset).replace(',00', '')} • Laba {formatRupiah(item.profit).replace(',00', '')}
                          </p>
                        </div>
                      </div>
                      <span className="text-[9.5px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 shrink-0 tabular-nums">
                        {item.qtyTotal} pcs
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-slate-400 uppercase">Nilai Aset Tersimpan</p>
              <p className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                {formatRupiah(assetStats.totalAssetRupiah).replace(',00', '')}
                <span className="ml-1.5 text-[10px] font-semibold text-slate-500">
                  ({assetStats.totalPhysicalPcs} pcs • {assetStats.productCount} item)
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAssetDetailModal(true)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-[10px] font-black text-slate-700 dark:text-slate-200 shrink-0 cursor-pointer"
          >
            Rincian
          </button>
        </div>
      )}

      {/* MODAL RINGKASAN PENJUALAN QRIS SAJA (+ FILTER KASIR) */}
      {showQrisSummaryModal && (
        <div
          className="fixed inset-0 z-[125] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setShowQrisSummaryModal(false)}
        >
          <div
            className="w-full max-w-md h-[90vh] max-h-[90vh] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-sky-600 to-indigo-700 px-4 py-3.5 flex items-center justify-between gap-2 text-white shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                  <QrCode className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-black uppercase tracking-wider truncate">
                    Ringkasan Penjualan QRIS Saja
                  </h3>
                  <p className="text-[10px] font-bold text-sky-100 mt-0.5 truncate">
                    Kasir: {selectedCashier} • {todayQrisDetail.totalQty} pcs • {formatRupiah(todayQrisDetail.totalAmount).replace(',00', '')}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowQrisSummaryModal(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold text-slate-500">Filter Kasir:</span>
              <select
                value={selectedCashier}
                onChange={(e) => setSelectedCashier(e.target.value)}
                className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-[10.5px] font-bold text-slate-800 dark:text-white outline-none cursor-pointer"
              >
                {cashierNames.map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {todayQrisDetail.rows.length === 0 ? (
                <div className="py-8 text-center">
                  <QrCode className="w-7 h-7 text-slate-300 mx-auto mb-1.5" />
                  <p className="text-xs font-bold text-slate-500">Belum ada penjualan QRIS hari ini</p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    Pakai tombol &ldquo;Jual Cepat QRIS&rdquo; di Beranda untuk mencatat transaksi QRIS.
                  </p>
                </div>
              ) : (
                todayQrisDetail.rows.map(row => (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ProviderLogo operator={row.operator} productName={row.productName} size="xs" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-black text-slate-900 dark:text-white truncate">{row.productName}</p>
                        <div className="flex items-center gap-1.5 flex-wrap text-[9px] text-slate-500 mt-0.5">
                          <span className="inline-flex items-center gap-0.5">
                            <Clock className="w-2.5 h-2.5" /> {formatTimeShort(row.timestamp)}
                          </span>
                          <span>• {row.cashierName}</span>
                          <span
                            className={cn(
                              'px-1.5 py-0.2 rounded font-black text-[8px]',
                              row.isLiveShift
                                ? 'bg-sky-100 text-sky-700 dark:bg-sky-900/50 dark:text-sky-300'
                                : row.isSusulan
                                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-300'
                                  : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                            )}
                          >
                            {row.statusLabel}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <p className="text-[11px] font-black text-sky-700 dark:text-sky-300 tabular-nums">
                          {formatRupiah(row.totalAmount).replace(',00', '')}
                        </p>
                        <p className="text-[9px] font-bold text-slate-400">{row.qty} pcs</p>
                      </div>
                      {row.isLiveShift && row.rawQris && onCancelQrisSale && (
                        <button
                          type="button"
                          onClick={() => onCancelQrisSale(row.rawQris!)}
                          className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-900/40 text-rose-600 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
                          title="Batalkan QRIS ini"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                      {row.isSusulan && row.rawSusulan && onCancelAfterClosingSale && (
                        <button
                          type="button"
                          onClick={() => onCancelAfterClosingSale(row.rawSusulan!)}
                          className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-900/40 text-rose-600 dark:text-rose-300 hover:bg-rose-100 cursor-pointer"
                          title="Batalkan Pasca Closing QRIS ini"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Rincian Aset & Stok Fisik */}
      {showAssetDetailModal && (
        <div
          className="fixed inset-0 z-[120] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setShowAssetDetailModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl w-full max-w-md h-[90vh] max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="bg-gradient-to-r from-blue-600 to-indigo-700 px-4 py-3.5 flex items-center justify-between gap-2 text-white shrink-0">
              <div className="min-w-0">
                <h3 className="text-xs font-black uppercase tracking-wider truncate">Rincian Aset &amp; Stok Fisik</h3>
                <p className="text-[10px] font-bold text-blue-100 mt-0.5 truncate">
                  Total {assetStats.totalPhysicalPcs} pcs • Valuasi {formatRupiah(assetStats.totalAssetRupiah).replace(',00', '')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAssetDetailModal(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {activeProducts.length === 0 ? (
                <p className="text-center py-8 text-xs font-bold text-slate-400">Belum ada produk aktif</p>
              ) : (
                activeProducts.map(p => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ProviderLogo operator={p.operator} productName={p.name} size="sm" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">{p.name}</p>
                        <p className="text-[9px] font-medium text-slate-400 tabular-nums">
                          Modal {formatRupiah(p.costPrice).replace(',00', '')} × {p.currentStock} pcs
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] font-black text-blue-600 dark:text-blue-400 tabular-nums">
                        {formatRupiah(p.currentStock * p.costPrice).replace(',00', '')}
                      </p>
                      <p className="text-[9px] font-bold text-slate-500 tabular-nums">{p.currentStock} pcs</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Rincian Voucher Terjual Hari Ini */}
      {showSoldDetailModal && (
        <div
          className="fixed inset-0 z-[120] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setShowSoldDetailModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl w-full max-w-md h-[90vh] max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="bg-gradient-to-r from-emerald-600 to-teal-700 px-4 py-3.5 flex items-center justify-between gap-2 text-white shrink-0">
              <div className="min-w-0">
                <h3 className="text-xs font-black uppercase tracking-wider truncate">Rincian Terjual Hari Ini</h3>
                <p className="text-[10px] font-bold text-emerald-100 mt-0.5 truncate">
                  Kasir: {selectedCashier} • {todayStats.totalSoldPcs} pcs • Omset {formatRupiah(todayStats.totalOmset).replace(',00', '')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSoldDetailModal(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {todayStats.soldItems.length === 0 ? (
                <p className="text-center py-8 text-xs font-bold text-slate-400">Belum ada penjualan Paket Data pada filter ini</p>
              ) : (
                todayStats.soldItems.map(item => (
                  <div
                    key={item.productId}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">{item.productName}</p>
                      <p className="text-[9px] font-medium text-slate-500 tabular-nums">
                        {item.qtyTotal} pcs (Cash {item.qtyCash} • QRIS {item.qtyQris}) • HPP {formatRupiah(item.hpp).replace(',00', '')}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] font-black text-slate-900 dark:text-white tabular-nums">
                        {formatRupiah(item.omset).replace(',00', '')}
                      </p>
                      <p className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        +{formatRupiah(item.profit).replace(',00', '')}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Rincian Produk Mau Habis */}
      {showLowStockDetailModal && (
        <div
          className="fixed inset-0 z-[125] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setShowLowStockDetailModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl w-full max-w-md h-[90vh] max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-3.5 flex items-center justify-between gap-2 text-white shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-black uppercase tracking-wider truncate">
                    Rincian Produk Mau Habis
                  </h3>
                  <p className="text-[10px] font-bold text-amber-100 mt-0.5 truncate">
                    {lowStockProducts.length} produk perlu segera direstok
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLowStockDetailModal(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Tutup Rincian Produk Mau Habis"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {lowStockProducts.length === 0 ? (
                <div className="py-10 text-center">
                  <Package className="w-7 h-7 text-emerald-500 mx-auto mb-1.5 opacity-80" />
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    Semua stok aman di atas batas alert
                  </p>
                </div>
              ) : (
                lowStockProducts.map(p => {
                  const isEmpty = p.currentStock <= 0;
                  return (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ProviderLogo operator={p.operator} productName={p.name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-black text-slate-900 dark:text-white leading-tight break-words">
                            {p.name}
                          </p>
                          <p className="text-[9.5px] font-semibold text-slate-500 tabular-nums mt-0.5">
                            {p.operator} • Min {p.minStockLevel} pcs • Modal {formatRupiah(p.costPrice).replace(',00', '')}
                          </p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          'text-[10px] font-black px-2.5 py-1 rounded-full shrink-0 tabular-nums',
                          isEmpty
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                        )}
                      >
                        {isEmpty ? 'Habis (0 pcs)' : `${p.currentStock} pcs`}
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowLowStockDetailModal(false)}
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
              {lowStockProducts.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowLowStockDetailModal(false);
                    onNavigateTab('stok', 'tambah');
                  }}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                  <span>Tambah Stok Sekarang</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PaketDataBerandaTab;
