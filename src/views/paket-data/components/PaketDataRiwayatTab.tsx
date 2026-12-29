import React, { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  Banknote,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock,
  Eye,
  History,
  Lock,
  Package,
  QrCode,
  Search,
  Sparkles,
  TrendingUp,
  Unlock,
  X,
} from 'lucide-react';
import { cn, formatRupiah, getLocalDateString } from '../../../lib/utils';
import ProviderLogo from './OperatorLogo';
import PaketDataDateRangeFilter, {
  matchPaketDataDateRange,
  type PaketDataDateRangeValue,
} from './PaketDataDateRangeFilter';
import type {
  PaketDataActiveShift,
  PaketDataAfterClosingSale,
  PaketDataClosingRecord,
  PaketDataQrisSale,
  PaketDataStockEntry,
} from '../types';

interface PaketDataRiwayatTabProps {
  isPc?: boolean;
  closings: PaketDataClosingRecord[];
  stockEntries: PaketDataStockEntry[];
  qrisSales: PaketDataQrisSale[];
  afterClosingSales: PaketDataAfterClosingSale[];
  activeShift: PaketDataActiveShift | null;
  selectedCashier?: string;
}

type SubTab = 'penjualan' | 'stok' | 'arsip';

const MONTH_NAMES_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const formatArchiveMonthLabel = (monthKey: string) => {
  const [y, m] = monthKey.split('-');
  const idx = (parseInt(m, 10) || 1) - 1;
  return `${MONTH_NAMES_ID[idx] || m} ${y}`;
};

const formatArchiveDateLabel = (dateStr: string) => {
  try {
    const [y, m, d] = dateStr.split('-').map(n => parseInt(n, 10));
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return dateStr;
  }
};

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

export const PaketDataRiwayatTab: React.FC<PaketDataRiwayatTabProps> = ({
  isPc = false,
  closings,
  stockEntries,
  qrisSales,
  afterClosingSales,
  activeShift,
  selectedCashier = 'Semua',
}) => {
  const todayStr = getLocalDateString();
  const [subTab, setSubTab] = useState<SubTab>('penjualan');
  const [dateRange, setDateRange] = useState<PaketDataDateRangeValue>({
    mode: 'today',
    startDate: todayStr,
    endDate: todayStr,
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [detailClosing, setDetailClosing] = useState<PaketDataClosingRecord | null>(null);

  const matchDate = (dateStr: string) => matchPaketDataDateRange(dateStr, dateRange, todayStr);

  const matchKasir = (name?: string) => {
    if (!selectedCashier || selectedCashier === 'Semua') return true;
    return (name || '').toLowerCase() === selectedCashier.toLowerCase();
  };

  const filteredClosings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return closings.filter(c => {
      if (!matchDate(c.date) || !matchKasir(c.cashierFromName)) return false;
      if (!q) return true;
      return (
        c.shiftName.toLowerCase().includes(q) ||
        c.cashierFromName.toLowerCase().includes(q) ||
        c.cashierToName.toLowerCase().includes(q) ||
        (c.note || '').toLowerCase().includes(q) ||
        c.items.some(it => it.productName.toLowerCase().includes(q))
      );
    });
  }, [closings, dateRange, selectedCashier, searchQuery, todayStr]);

  const filteredSusulan = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return afterClosingSales.filter(s => {
      if (!matchDate(s.date) || !matchKasir(s.cashierName)) return false;
      if (!q) return true;
      return (
        s.productName.toLowerCase().includes(q) ||
        s.operator.toLowerCase().includes(q) ||
        s.cashierName.toLowerCase().includes(q)
      );
    });
  }, [afterClosingSales, dateRange, selectedCashier, searchQuery, todayStr]);

  // Hanya QRIS pada shift yang MASIH BUKA agar tidak dobel hitung dengan closing yang sudah tutup
  const filteredLiveQris = useMemo(() => {
    if (!activeShift || activeShift.status !== 'OPEN') return [];
    const q = searchQuery.trim().toLowerCase();
    return qrisSales.filter(item => {
      if (item.shiftId !== activeShift.id) return false;
      if (!matchDate(item.date) || !matchKasir(item.cashierName)) return false;
      if (!q) return true;
      return (
        item.productName.toLowerCase().includes(q) ||
        item.operator.toLowerCase().includes(q) ||
        item.cashierName.toLowerCase().includes(q)
      );
    });
  }, [qrisSales, activeShift, dateRange, selectedCashier, searchQuery, todayStr]);

  const filteredStockEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stockEntries.filter(e => {
      if (!matchDate(e.date) || !matchKasir(e.cashierName)) return false;
      if (!q) return true;
      return (
        e.productName.toLowerCase().includes(q) ||
        e.operator.toLowerCase().includes(q) ||
        e.cashierName.toLowerCase().includes(q) ||
        (e.note || '').toLowerCase().includes(q)
      );
    });
  }, [stockEntries, dateRange, selectedCashier, searchQuery, todayStr]);

  // 4 KPI RINGKAS DI ATAS
  const kpi = useMemo(() => {
    let totalSoldPcs = 0;
    let totalCashPcs = 0;
    let totalQrisPcs = 0;
    let totalOmset = 0;
    let totalHpp = 0;
    let totalCashExpected = 0;
    let totalCashPhysical = 0;
    let totalCashDifference = 0;
    let totalQrisAmount = 0;

    filteredClosings.forEach(c => {
      totalSoldPcs += c.totalSoldPcs;
      totalCashPcs += c.totalCashPcs;
      totalQrisPcs += c.totalQrisPcs;
      totalOmset += c.totalOmset;
      totalHpp += c.totalModalHpp;
      totalCashExpected += c.cashExpected;
      totalCashPhysical += c.cashPhysical;
      totalCashDifference += c.cashDifference;
      totalQrisAmount += c.qrisAmount;
    });

    filteredSusulan.forEach(s => {
      totalSoldPcs += s.qty;
      totalOmset += s.totalAmount;
      totalHpp += s.totalCost;
      if (s.paymentMethod === 'QRIS') {
        totalQrisPcs += s.qty;
        totalQrisAmount += s.totalAmount;
      } else {
        totalCashPcs += s.qty;
        totalCashExpected += s.totalAmount;
      }
    });

    filteredLiveQris.forEach(q => {
      totalSoldPcs += q.qty;
      totalQrisPcs += q.qty;
      totalOmset += q.totalAmount;
      totalHpp += q.totalCost;
      totalQrisAmount += q.totalAmount;
    });

    const totalLaba = totalOmset - totalHpp;
    const marginPct = totalOmset > 0 ? Math.round((totalLaba / totalOmset) * 100) : 0;

    const totalRestokPcs = filteredStockEntries.reduce((acc, e) => acc + e.qty, 0);
    const totalRestokCost = filteredStockEntries.reduce((acc, e) => acc + e.totalCost, 0);

    return {
      totalSoldPcs,
      totalCashPcs,
      totalQrisPcs,
      totalOmset,
      totalHpp,
      totalLaba,
      marginPct,
      totalCashExpected,
      totalCashPhysical,
      totalCashDifference,
      totalQrisAmount,
      totalRestokPcs,
      totalRestokCost,
    };
  }, [filteredClosings, filteredSusulan, filteredLiveQris, filteredStockEntries]);

  // Arsip Kalender Closing: dikelompokkan per Bulan -> Tanggal (berurutan terbaru ke lama)
  const closingCalendarArchive = useMemo(() => {
    const dayMap = new Map<string, {
      date: string;
      shiftCount: number;
      soldPcs: number;
      omset: number;
      laba: number;
      cashExpected: number;
      qrisAmount: number;
      cashDiff: number;
    }>();

    closings.forEach(c => {
      if (!matchKasir(c.cashierFromName)) return;
      const prev = dayMap.get(c.date) || {
        date: c.date,
        shiftCount: 0,
        soldPcs: 0,
        omset: 0,
        laba: 0,
        cashExpected: 0,
        qrisAmount: 0,
        cashDiff: 0,
      };
      prev.shiftCount += 1;
      prev.soldPcs += c.totalSoldPcs;
      prev.omset += c.totalOmset;
      prev.laba += c.totalLabaBersih;
      prev.cashExpected += c.cashExpected;
      prev.qrisAmount += c.qrisAmount;
      prev.cashDiff += c.cashDifference;
      dayMap.set(c.date, prev);
    });

    const sortedDays = Array.from(dayMap.values()).sort((a, b) => b.date.localeCompare(a.date));
    const monthBuckets = new Map<string, typeof sortedDays>();
    sortedDays.forEach(day => {
      const mKey = day.date.slice(0, 7);
      const arr = monthBuckets.get(mKey) || [];
      arr.push(day);
      monthBuckets.set(mKey, arr);
    });

    return Array.from(monthBuckets.entries()).map(([monthKey, days]) => ({
      monthKey,
      monthLabel: formatArchiveMonthLabel(monthKey),
      days,
      totalOmset: days.reduce((s, d) => s + d.omset, 0),
      totalLaba: days.reduce((s, d) => s + d.laba, 0),
      totalSoldPcs: days.reduce((s, d) => s + d.soldPcs, 0),
    }));
  }, [closings, selectedCashier]);

  return (
    <div className="space-y-3 pb-10">
      {/* FILTER HARI INI / FILTER TANGGAL POPUP + CARI (SELALU 1 BARIS HP & TABLET) */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-2 shadow-xs">
        <div className="flex items-center gap-1.5 flex-nowrap">
          <PaketDataDateRangeFilter value={dateRange} onChange={setDateRange} />

          <div className="relative flex-1 min-w-0">
            <Search className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Cari shift / produk..."
              className="w-full min-w-0 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-6 sm:pl-7 pr-2 py-1 sm:py-1.5 text-[10px] sm:text-[10.5px] font-bold text-slate-800 dark:text-white outline-none focus:border-blue-500"
            />
          </div>
        </div>
      </div>

      {/* 4 KARTU KPI RINGKAS (2x2 Tablet/HP, 4x1 PC) */}
      <div className={cn('grid gap-2', isPc ? 'grid-cols-4' : 'grid-cols-2')}>
        {/* 1. Total VC Terjual */}
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-2.5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] font-black uppercase text-slate-500">Total VC Terjual</span>
            <Package className="w-3.5 h-3.5 text-blue-600" />
          </div>
          <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
            {kpi.totalSoldPcs} <span className="text-[11px] font-bold text-slate-400">pcs</span>
          </p>
          <p className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
            Cash {kpi.totalCashPcs} • QRIS {kpi.totalQrisPcs}
          </p>
        </div>

        {/* 2. Total Omset + Modal & Laba Owner */}
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-2.5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] font-black uppercase text-slate-500">Total Omset</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
            {formatRupiah(kpi.totalOmset).replace(',00', '')}
          </p>
          <p className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5 truncate">
            Modal {formatRupiah(kpi.totalHpp).replace(',00', '')} • Laba {formatRupiah(kpi.totalLaba).replace(',00', '')} (+{kpi.marginPct}%)
          </p>
        </div>

        {/* 3. Cash Laci & Status */}
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-2.5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] font-black uppercase text-slate-500">Cash Laci &amp; Status</span>
            <Banknote className="w-3.5 h-3.5 text-amber-600" />
          </div>
          <p className="text-base sm:text-lg font-black text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
            {formatRupiah(kpi.totalCashExpected).replace(',00', '')}
          </p>
          <p
            className={cn(
              'text-[9.5px] font-black tabular-nums mt-0.5',
              filteredClosings.length === 0
                ? 'text-slate-400'
                : kpi.totalCashDifference === 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : kpi.totalCashDifference > 0
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-rose-600 dark:text-rose-400'
            )}
          >
            {filteredClosings.length === 0
              ? 'Belum ada closing di periode ini'
              : kpi.totalCashDifference === 0
                ? 'Klop (Selisih Rp 0)'
                : `Selisih ${kpi.totalCashDifference > 0 ? '+' : ''}${formatRupiah(kpi.totalCashDifference).replace(',00', '')}`}
          </p>
        </div>

        {/* 4. Non-Tunai & Restok */}
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-2.5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[9.5px] font-black uppercase text-slate-500">Non-Tunai &amp; Restok</span>
            <QrCode className="w-3.5 h-3.5 text-sky-600" />
          </div>
          <p className="text-base sm:text-lg font-black text-sky-700 dark:text-sky-300 tabular-nums mt-0.5 truncate">
            QRIS {formatRupiah(kpi.totalQrisAmount).replace(',00', '')}
          </p>
          <p className="text-[9px] font-bold text-slate-500 dark:text-slate-400 tabular-nums mt-0.5 truncate">
            Restok {kpi.totalRestokPcs} pcs • {formatRupiah(kpi.totalRestokCost).replace(',00', '')}
          </p>
        </div>
      </div>

      {/* 3 SUB-TAB RIWAYAT */}
      <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-0.5">
        <button
          type="button"
          onClick={() => setSubTab('penjualan')}
          className={cn(
            'px-3 py-2 rounded-xl text-[10.5px] sm:text-[11px] font-black inline-flex items-center gap-1.5 border transition cursor-pointer whitespace-nowrap shrink-0',
            subTab === 'penjualan'
              ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          )}
        >
          <History className="w-3.5 h-3.5" />
          <span>Riwayat Penjualan ({filteredClosings.length + filteredSusulan.length + filteredLiveQris.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('stok')}
          className={cn(
            'px-3 py-2 rounded-xl text-[10.5px] sm:text-[11px] font-black inline-flex items-center gap-1.5 border transition cursor-pointer whitespace-nowrap shrink-0',
            subTab === 'stok'
              ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          )}
        >
          <ArrowDownToLine className="w-3.5 h-3.5" />
          <span>Tambah Stok ({filteredStockEntries.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('arsip')}
          className={cn(
            'px-3 py-2 rounded-xl text-[10.5px] sm:text-[11px] font-black inline-flex items-center gap-1.5 border transition cursor-pointer whitespace-nowrap shrink-0',
            subTab === 'arsip'
              ? 'bg-indigo-600 border-indigo-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          )}
        >
          <CalendarDays className="w-3.5 h-3.5" />
          <span>Arsip Kalender ({closingCalendarArchive.reduce((s, m) => s + m.days.length, 0)})</span>
        </button>
      </div>

      {/* ISI SUB-TAB 1: RIWAYAT PENJUALAN */}
      {subTab === 'penjualan' && (
        <div className="space-y-2.5">
          {/* QRIS Shift Berjalan (Belum Closing) */}
          {filteredLiveQris.length > 0 && (
            <div className="bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800 rounded-2xl p-3 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <QrCode className="w-3.5 h-3.5 text-sky-600" />
                  <h4 className="text-[10.5px] font-black uppercase text-sky-800 dark:text-sky-200">
                    Jual Cepat QRIS — Shift Masih Berjalan ({filteredLiveQris.length})
                  </h4>
                </div>
                <span className="text-[9px] font-bold text-sky-600 dark:text-sky-300">Belum closing</span>
              </div>
              <div className={cn('grid gap-1.5', isPc ? 'grid-cols-2 xl:grid-cols-3' : 'grid-cols-1')}>
                {filteredLiveQris.map(q => (
                  <div
                    key={q.id}
                    className="bg-white dark:bg-slate-800 border border-sky-200/80 dark:border-slate-700 rounded-xl px-2.5 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ProviderLogo operator={q.operator} productName={q.productName} size="xs" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-black text-slate-900 dark:text-white truncate">{q.productName}</p>
                        <p className="text-[9px] font-semibold text-slate-400">
                          {q.date} {formatTimeShort(q.timestamp)} • {q.cashierName}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] font-black text-sky-700 dark:text-sky-300 tabular-nums">
                        {formatRupiah(q.totalAmount).replace(',00', '')}
                      </p>
                      <p className="text-[9px] font-bold text-slate-400">{q.qty} pcs</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Jual Susulan Pasca Closing */}
          {filteredSusulan.length > 0 && (
            <div className="bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-2xl p-3 space-y-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                <h4 className="text-[10.5px] font-black uppercase text-amber-900 dark:text-amber-200">
                  Jual Susulan Pasca Closing ({filteredSusulan.length})
                </h4>
              </div>
              <div className={cn('grid gap-1.5', isPc ? 'grid-cols-2 xl:grid-cols-3' : 'grid-cols-1')}>
                {filteredSusulan.map(s => (
                  <div
                    key={s.id}
                    className="bg-white dark:bg-slate-800 border border-amber-200/80 dark:border-slate-700 rounded-xl px-2.5 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ProviderLogo operator={s.operator} productName={s.productName} size="xs" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-black text-slate-900 dark:text-white truncate">{s.productName}</p>
                        <p className="text-[9px] font-semibold text-slate-500">
                          {s.date} {formatTimeShort(s.timestamp)} • {s.cashierName} •{' '}
                          <span className="font-black text-amber-700 dark:text-amber-300">
                            {s.paymentMethod === 'QRIS'
                              ? 'QRIS'
                              : s.cashDestination === 'TITIP_LACI'
                                ? 'Titip Laci'
                                : 'Setor Owner'}
                          </span>
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] font-black text-slate-900 dark:text-white tabular-nums">
                        {formatRupiah(s.totalAmount).replace(',00', '')}
                      </p>
                      <p className="text-[9px] font-bold text-slate-400">{s.qty} pcs</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Daftar Rekap Closing Shift */}
          {filteredClosings.length === 0 && filteredSusulan.length === 0 && filteredLiveQris.length === 0 ? (
            <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-8 text-center">
              <Calendar className="w-7 h-7 text-slate-300 mx-auto mb-1.5" />
              <p className="text-xs font-black text-slate-700 dark:text-slate-200">
                Belum ada riwayat penjualan di periode ini
              </p>
              <p className="text-[10.5px] font-medium text-slate-400 mt-0.5">
                Lakukan Buka Shift → Opname Sisa Fisik → Closing Shift di tab Stok, atau ubah filter tanggal.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {filteredClosings.map(c => (
                <div
                  key={c.id}
                  onClick={() => setDetailClosing(c)}
                  className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 hover:border-blue-400 rounded-2xl p-3 shadow-xs transition cursor-pointer"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 text-[10px] font-black">
                          {c.shiftName}
                        </span>
                        <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {c.date} • {formatTimeShort(c.timestamp)}
                        </span>
                        {c.isLocked ? (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[9px] font-black inline-flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" /> Terkunci
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[9px] font-black inline-flex items-center gap-0.5">
                            <Unlock className="w-2.5 h-2.5" /> Dibuka Owner
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100 mt-1">
                        Serah: <span className="font-black">{c.cashierFromName}</span> → Terima:{' '}
                        <span className="font-black">{c.cashierToName}</span>
                      </p>
                      {c.note && (
                        <p className="text-[10px] font-medium text-slate-500 italic mt-0.5">
                          Catatan: {c.note}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tabular-nums">
                          {formatRupiah(c.totalOmset).replace(',00', '')}
                        </p>
                        <p className="text-[9.5px] font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          Laba {formatRupiah(c.totalLabaBersih).replace(',00', '')} • {c.totalSoldPcs} pcs
                        </p>
                      </div>
                      <Eye className="w-4 h-4 text-slate-400" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-700/70 text-[10px]">
                    <div className="bg-slate-50 dark:bg-slate-900/60 rounded-lg px-2 py-1">
                      <span className="text-slate-400 font-bold">Cash Sistem:</span>{' '}
                      <strong className="text-slate-800 dark:text-white tabular-nums">
                        {formatRupiah(c.cashExpected).replace(',00', '')}
                      </strong>
                    </div>
                    <div className="bg-slate-50 dark:bg-slate-900/60 rounded-lg px-2 py-1">
                      <span className="text-slate-400 font-bold">Cash Fisik:</span>{' '}
                      <strong className="text-slate-800 dark:text-white tabular-nums">
                        {formatRupiah(c.cashPhysical).replace(',00', '')}
                      </strong>
                    </div>
                    <div className="bg-sky-50 dark:bg-sky-900/20 rounded-lg px-2 py-1">
                      <span className="text-sky-600 dark:text-sky-400 font-bold">QRIS ({c.totalQrisPcs}):</span>{' '}
                      <strong className="text-sky-700 dark:text-sky-300 tabular-nums">
                        {formatRupiah(c.qrisAmount).replace(',00', '')}
                      </strong>
                    </div>
                    <div
                      className={cn(
                        'rounded-lg px-2 py-1',
                        c.cashDifference === 0
                          ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-300'
                      )}
                    >
                      <span className="font-bold">Selisih:</span>{' '}
                      <strong className="tabular-nums">
                        {c.cashDifference === 0
                          ? 'Klop (0)'
                          : `${c.cashDifference > 0 ? '+' : ''}${formatRupiah(c.cashDifference).replace(',00', '')}`}
                      </strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ISI SUB-TAB 3: ARSIP KALENDER CLOSING */}
      {subTab === 'arsip' && (
        <div className="space-y-3">
          {closingCalendarArchive.length === 0 ? (
            <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl py-10 text-center shadow-xs">
              <CalendarDays className="w-8 h-8 text-slate-300 mx-auto mb-1.5" />
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Belum ada arsip closing tersimpan</p>
            </div>
          ) : (
            closingCalendarArchive.map(month => (
              <div
                key={month.monthKey}
                className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-xs"
              >
                <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase">
                      {month.monthLabel}
                    </h4>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[9.5px] font-black">
                      {month.days.length} hari
                    </span>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="text-[11px] font-black text-slate-900 dark:text-white">
                      {formatRupiah(month.totalOmset).replace(',00', '')}
                    </p>
                    <p className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                      {month.totalSoldPcs} pcs • Laba {formatRupiah(month.totalLaba).replace(',00', '')}
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
                  {month.days.map(day => (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => {
                        setDateRange({
                          mode: 'range',
                          startDate: day.date,
                          endDate: day.date,
                        });
                        setSubTab('penjualan');
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-indigo-50/40 dark:hover:bg-slate-700/30 flex items-center justify-between gap-2.5 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-black text-slate-900 dark:text-white">
                            {formatArchiveDateLabel(day.date)}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[9px] font-black">
                            {day.shiftCount} Shift
                          </span>
                          {day.cashDiff !== 0 && (
                            <span className="px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 text-[9px] font-black tabular-nums">
                              Selisih {day.cashDiff > 0 ? `+${formatRupiah(day.cashDiff).replace(',00', '')}` : formatRupiah(day.cashDiff).replace(',00', '')}
                            </span>
                          )}
                        </div>
                        <p className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {day.soldPcs} pcs • Cash {formatRupiah(day.cashExpected).replace(',00', '')} • QRIS {formatRupiah(day.qrisAmount).replace(',00', '')}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right tabular-nums">
                          <p className="text-xs font-black text-slate-900 dark:text-white">
                            {formatRupiah(day.omset).replace(',00', '')}
                          </p>
                          <p className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                            Laba {formatRupiah(day.laba).replace(',00', '')}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ISI SUB-TAB 2: RIWAYAT TAMBAH STOK */}
      {subTab === 'stok' && (
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-xs">
          {filteredStockEntries.length === 0 ? (
            <div className="p-8 text-center">
              <ArrowDownToLine className="w-7 h-7 text-slate-300 mx-auto mb-1.5" />
              <p className="text-xs font-black text-slate-700 dark:text-slate-200">
                Belum ada riwayat tambah stok di periode ini
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-700 text-[9px] font-black text-slate-500 uppercase">
                    <th className="px-3 py-2">Waktu</th>
                    <th className="px-3 py-2">Produk</th>
                    <th className="px-3 py-2 text-center">Masuk</th>
                    <th className="px-3 py-2 text-center">Stok</th>
                    <th className="px-3 py-2 text-right">Modal Satuan</th>
                    <th className="px-3 py-2 text-right">Total Belanja</th>
                    <th className="px-3 py-2">Kasir &amp; Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60 text-[10.5px]">
                  {filteredStockEntries.map(e => (
                    <tr key={e.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-700/20">
                      <td className="px-3 py-2 whitespace-nowrap text-slate-500 dark:text-slate-400 font-semibold">
                        <p>{e.date}</p>
                        <p className="text-[9px]">{formatTimeShort(e.timestamp)}</p>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1.5">
                          <ProviderLogo operator={e.operator} productName={e.productName} size="xs" />
                          <div>
                            <p className="font-black text-slate-900 dark:text-white">{e.productName}</p>
                            <p className="text-[9px] font-bold text-slate-400">{e.operator}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-black tabular-nums">
                          +{e.qty}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-center font-bold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {e.previousStock} → {e.newStock}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {formatRupiah(e.costPrice).replace(',00', '')}
                      </td>
                      <td className="px-3 py-2 text-right font-black text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                        {formatRupiah(e.totalCost).replace(',00', '')}
                      </td>
                      <td className="px-3 py-2">
                        <p className="font-bold text-slate-700 dark:text-slate-200">{e.cashierName}</p>
                        {e.note && <p className="text-[9.5px] text-slate-400 italic">{e.note}</p>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ISI SUB-TAB 3: ARSIP KALENDER CLOSING */}
      {subTab === 'arsip' && (
        <div className="space-y-3">
          {closingCalendarArchive.length === 0 ? (
            <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl py-10 text-center shadow-xs">
              <CalendarDays className="w-8 h-8 text-slate-300 mx-auto mb-1.5" />
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Belum ada arsip closing tersimpan</p>
            </div>
          ) : (
            closingCalendarArchive.map(month => (
              <div
                key={month.monthKey}
                className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-xs"
              >
                <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                    <h4 className="text-xs font-black text-slate-900 dark:text-white uppercase">
                      {month.monthLabel}
                    </h4>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[9.5px] font-black">
                      {month.days.length} hari
                    </span>
                  </div>
                  <div className="text-right tabular-nums">
                    <p className="text-[11px] font-black text-slate-900 dark:text-white">
                      {formatRupiah(month.totalOmset).replace(',00', '')}
                    </p>
                    <p className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                      {month.totalSoldPcs} pcs • Laba {formatRupiah(month.totalLaba).replace(',00', '')}
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
                  {month.days.map(day => (
                    <button
                      key={day.date}
                      type="button"
                      onClick={() => {
                        setDateRange({
                          mode: 'range',
                          startDate: day.date,
                          endDate: day.date,
                        });
                        setSubTab('penjualan');
                      }}
                      className="w-full text-left px-3.5 py-2.5 hover:bg-indigo-50/40 dark:hover:bg-slate-700/30 flex items-center justify-between gap-2.5 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-black text-slate-900 dark:text-white">
                            {formatArchiveDateLabel(day.date)}
                          </span>
                          <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[9px] font-black">
                            {day.shiftCount} Shift
                          </span>
                          {day.cashDiff !== 0 && (
                            <span className="px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-300 text-[9px] font-black tabular-nums">
                              Selisih {day.cashDiff > 0 ? `+${formatRupiah(day.cashDiff).replace(',00', '')}` : formatRupiah(day.cashDiff).replace(',00', '')}
                            </span>
                          )}
                        </div>
                        <p className="text-[9.5px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                          {day.soldPcs} pcs • Cash {formatRupiah(day.cashExpected).replace(',00', '')} • QRIS {formatRupiah(day.qrisAmount).replace(',00', '')}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="text-right tabular-nums">
                          <p className="text-xs font-black text-slate-900 dark:text-white">
                            {formatRupiah(day.omset).replace(',00', '')}
                          </p>
                          <p className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                            Laba {formatRupiah(day.laba).replace(',00', '')}
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* MODAL DETAIL CLOSING SHIFT (SERAGAM MAX-W-MD & KOMPAK) */}
      {detailClosing && (
        <div
          className="fixed inset-0 z-[130] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setDetailClosing(null)}
        >
          <div
            className="w-full max-w-md h-[92vh] max-h-[92vh] flex flex-col bg-white dark:bg-slate-800 rounded-3xl border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-emerald-600 to-teal-700 px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs font-black uppercase tracking-wider truncate">
                    Detail {detailClosing.shiftName} • {detailClosing.date}
                  </h4>
                  <p className="text-[10px] font-bold text-emerald-100 mt-0.5 truncate">
                    {detailClosing.cashierFromName} → {detailClosing.cashierToName} • {formatTimeShort(detailClosing.timestamp)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailClosing(null)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 overflow-y-auto space-y-2.5 flex-1">
              <div className="grid grid-cols-2 gap-1.5 text-center">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-2 border border-slate-200/70 dark:border-slate-700">
                  <p className="text-[8.5px] font-bold uppercase text-slate-400">Omset Total</p>
                  <p className="text-xs font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {formatRupiah(detailClosing.totalOmset).replace(',00', '')}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 p-2 border border-emerald-200/70 dark:border-emerald-800/40">
                  <p className="text-[8.5px] font-bold uppercase text-emerald-600">Laba Bersih</p>
                  <p className="text-xs font-black text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                    {formatRupiah(detailClosing.totalLabaBersih).replace(',00', '')}
                  </p>
                </div>
                <div className="rounded-xl bg-sky-50 dark:bg-sky-950/30 p-2 border border-sky-200/70 dark:border-sky-800/40">
                  <p className="text-[8.5px] font-bold uppercase text-sky-600">QRIS ({detailClosing.totalQrisPcs} pcs)</p>
                  <p className="text-xs font-black text-sky-700 dark:text-sky-300 tabular-nums mt-0.5">
                    {formatRupiah(detailClosing.qrisAmount).replace(',00', '')}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 p-2 border border-amber-200/70 dark:border-amber-800/40">
                  <p className="text-[8.5px] font-bold uppercase text-amber-600">Cash Fisik Disetor</p>
                  <p className="text-xs font-black text-amber-700 dark:text-amber-300 tabular-nums mt-0.5">
                    {formatRupiah(detailClosing.cashPhysical).replace(',00', '')}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[9.5px] font-black text-slate-500 uppercase tracking-wider px-0.5">
                  Rincian Produk ({detailClosing.items.length} item)
                </p>
                <div className="divide-y divide-slate-100 dark:divide-slate-700/60 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden bg-white dark:bg-slate-800">
                  {detailClosing.items.map(item => (
                    <div key={item.productId} className="p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[11px] font-black text-slate-900 dark:text-white truncate">{item.productName}</p>
                          <p className="text-[9px] font-semibold text-slate-400">{item.operator}</p>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <p className="text-[11px] font-black text-slate-900 dark:text-white">
                            {formatRupiah(item.totalOmset).replace(',00', '')}
                          </p>
                          <p className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                            Laba +{formatRupiah(item.profit).replace(',00', '')}
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-5 gap-1 text-center bg-slate-50 dark:bg-slate-900/60 rounded-xl p-1 text-[9px] tabular-nums">
                        <div>
                          <span className="text-[7.5px] font-bold text-slate-400 block uppercase">Awal</span>
                          <span className="font-black text-slate-700 dark:text-slate-200">{item.initialStock}</span>
                        </div>
                        <div>
                          <span className="text-[7.5px] font-bold text-slate-400 block uppercase">Masuk</span>
                          <span className="font-black text-emerald-600">{item.incomingStock > 0 ? `+${item.incomingStock}` : '0'}</span>
                        </div>
                        <div>
                          <span className="text-[7.5px] font-bold text-slate-400 block uppercase">Sisa</span>
                          <span className="font-black text-slate-700 dark:text-slate-200">{item.finalStock}</span>
                        </div>
                        <div>
                          <span className="text-[7.5px] font-bold text-emerald-600 block uppercase">Cash</span>
                          <span className="font-black text-emerald-700 dark:text-emerald-300">{item.cashPcs}</span>
                        </div>
                        <div>
                          <span className="text-[7.5px] font-bold text-sky-600 block uppercase">QRIS</span>
                          <span className="font-black text-sky-700 dark:text-sky-300">{item.qrisPcs}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PaketDataRiwayatTab;

