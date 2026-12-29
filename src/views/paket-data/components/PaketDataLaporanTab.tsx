import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  Banknote,
  BarChart3,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Flame,
  Layers,
  QrCode,
  Share2,
  Snowflake,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import { cn, formatRupiah, getLocalDateString } from '../../../lib/utils';
import ProviderLogo from './OperatorLogo';
import PaketDataDateRangeFilter, {
  formatPaketDataDateRangeLabel,
  matchPaketDataDateRange,
  shiftPaketDataDaysAgo,
  type PaketDataDateRangeValue,
} from './PaketDataDateRangeFilter';
import { PAKET_DATA_OPERATOR_ORDER } from '../storage';
import type {
  PaketDataActiveShift,
  PaketDataAfterClosingSale,
  PaketDataClosingRecord,
  PaketDataOperator,
  PaketDataProduct,
  PaketDataQrisSale,
  PaketDataStockEntry,
} from '../types';

interface PaketDataLaporanTabProps {
  isPc?: boolean;
  storeName?: string;
  products: PaketDataProduct[];
  closings: PaketDataClosingRecord[];
  stockEntries: PaketDataStockEntry[];
  qrisSales: PaketDataQrisSale[];
  afterClosingSales: PaketDataAfterClosingSale[];
  activeShift: PaketDataActiveShift | null;
  selectedCashier?: string;
  showToast?: (msg: string) => void;
}

const MONTH_NAMES_FULL = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const formatMonthTitleId = (monthKey: string) => {
  const [year, month] = monthKey.split('-');
  const idx = (parseInt(month, 10) || 1) - 1;
  return `${MONTH_NAMES_FULL[idx] || month} ${year}`;
};

const formatDateShortId = (dateStr: string) => {
  try {
    const [y, m, d] = dateStr.split('-').map(n => parseInt(n, 10));
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  } catch {
    return dateStr;
  }
};

const formatDateFullId = (dateStr: string) => {
  try {
    const [y, m, d] = dateStr.split('-').map(n => parseInt(n, 10));
    const dt = new Date(y, (m || 1) - 1, d || 1);
    return dt.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  } catch {
    return dateStr;
  }
};

const getPrevMonthKey = (monthKey: string) => {
  const [yStr, mStr] = monthKey.split('-');
  const y = parseInt(yStr, 10) || 2026;
  const m = parseInt(mStr, 10) || 1;
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, '0')}`;
};

interface DaySoldProduct {
  productId: string;
  productName: string;
  operator: PaketDataOperator;
  qty: number;
  cashPcs: number;
  qrisPcs: number;
  omset: number;
  hpp: number;
  laba: number;
}

interface DayPerformanceSummary {
  date: string;
  omset: number;
  hpp: number;
  laba: number;
  tunai: number;
  qris: number;
  qty: number;
  cashPcs: number;
  qrisPcs: number;
  closings: PaketDataClosingRecord[];
  products: DaySoldProduct[];
}

export const PaketDataLaporanTab: React.FC<PaketDataLaporanTabProps> = ({
  isPc = false,
  storeName = 'Toko',
  products,
  closings,
  stockEntries,
  qrisSales,
  afterClosingSales,
  activeShift,
  selectedCashier = 'Semua',
  showToast,
}) => {
  const todayStr = getLocalDateString();
  const currentMonthKey = todayStr.slice(0, 7);
  const currentYear = todayStr.slice(0, 4);

  const [subTab, setSubTab] = useState<'periode' | 'bulanan'>('periode');
  const [dateRange, setDateRange] = useState<PaketDataDateRangeValue>({
    mode: 'today',
    startDate: todayStr,
    endDate: todayStr,
  });
  const [deadStockWindowDays, setDeadStockWindowDays] = useState<14 | 30>(14);
  const [copiedWa, setCopiedWa] = useState(false);

  // State khusus Sub-Tab Bulanan & Tahunan
  const [selectedYear, setSelectedYear] = useState<string>(currentYear);
  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>({});
  const [selectedDayDetail, setSelectedDayDetail] = useState<DayPerformanceSummary | null>(null);
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [shiftPopupFilter, setShiftPopupFilter] = useState<
    'all' | 'shift1' | 'shift2' | 'shift3' | 'susulan' | 'liveQris'
  >('all');

  const matchDate = (dateStr: string) => matchPaketDataDateRange(dateStr, dateRange, todayStr);

  const matchKasir = (name?: string) => {
    if (!selectedCashier || selectedCashier === 'Semua') return true;
    return (name || '').toLowerCase() === selectedCashier.toLowerCase();
  };

  const periodLabel = useMemo(
    () => formatPaketDataDateRangeLabel(dateRange, todayStr),
    [dateRange, todayStr]
  );

  const filteredClosings = useMemo(
    () => closings.filter(c => matchDate(c.date) && matchKasir(c.cashierFromName)),
    [closings, dateRange, selectedCashier, todayStr]
  );

  const filteredSusulan = useMemo(
    () => afterClosingSales.filter(s => matchDate(s.date) && matchKasir(s.cashierName)),
    [afterClosingSales, dateRange, selectedCashier, todayStr]
  );

  const filteredLiveQris = useMemo(() => {
    if (!activeShift || activeShift.status !== 'OPEN') return [];
    return qrisSales.filter(
      q => q.shiftId === activeShift.id && matchDate(q.date) && matchKasir(q.cashierName)
    );
  }, [qrisSales, activeShift, dateRange, selectedCashier, todayStr]);

  const filteredStockEntries = useMemo(
    () => stockEntries.filter(e => matchDate(e.date) && matchKasir(e.cashierName)),
    [stockEntries, dateRange, selectedCashier, todayStr]
  );

  // ── BLOK 1: PERFORMA PER OPERATOR / PROVIDER ──
  const operatorStats = useMemo(() => {
    const map = new Map<
      PaketDataOperator,
      { operator: PaketDataOperator; qty: number; cashPcs: number; qrisPcs: number; omset: number; hpp: number; laba: number }
    >();

    const ensureOp = (op: PaketDataOperator) => {
      if (!map.has(op)) {
        map.set(op, { operator: op, qty: 0, cashPcs: 0, qrisPcs: 0, omset: 0, hpp: 0, laba: 0 });
      }
      return map.get(op)!;
    };

    filteredClosings.forEach(c => {
      c.items.forEach(it => {
        if (it.soldPcs <= 0) return;
        const row = ensureOp(it.operator);
        row.qty += it.soldPcs;
        row.cashPcs += it.cashPcs;
        row.qrisPcs += it.qrisPcs;
        row.omset += it.totalOmset;
        row.hpp += it.totalCost;
        row.laba += it.profit;
      });
    });

    filteredSusulan.forEach(s => {
      const row = ensureOp(s.operator);
      row.qty += s.qty;
      if (s.paymentMethod === 'QRIS') row.qrisPcs += s.qty;
      else row.cashPcs += s.qty;
      row.omset += s.totalAmount;
      row.hpp += s.totalCost;
      row.laba += s.totalAmount - s.totalCost;
    });

    filteredLiveQris.forEach(q => {
      const row = ensureOp(q.operator);
      row.qty += q.qty;
      row.qrisPcs += q.qty;
      row.omset += q.totalAmount;
      row.hpp += q.totalCost;
      row.laba += q.totalAmount - q.totalCost;
    });

    const list = PAKET_DATA_OPERATOR_ORDER.map(op => map.get(op)).filter(
      (r): r is NonNullable<typeof r> => Boolean(r && r.qty > 0)
    );
    const totalLaba = list.reduce((a, b) => a + b.laba, 0);
    return {
      rows: list.sort((a, b) => b.omset - a.omset),
      totalQty: list.reduce((a, b) => a + b.qty, 0),
      totalOmset: list.reduce((a, b) => a + b.omset, 0),
      totalHpp: list.reduce((a, b) => a + b.hpp, 0),
      totalLaba,
    };
  }, [filteredClosings, filteredSusulan, filteredLiveQris]);

  // ── BLOK 2: ANALISIS ARUS KAS PER SHIFT ──
  const shiftBreakdown = useMemo(() => {
    type CashierBreakdownRow = {
      name: string;
      count: number;
      qty: number;
      cash: number;
      qris: number;
      omset: number;
      diff: number;
    };
    type ShiftGroup = {
      id: 'shift1' | 'shift2' | 'shift3' | 'susulan' | 'liveQris';
      label: string;
      count: number;
      qty: number;
      cash: number;
      qris: number;
      omset: number;
      diff: number;
      cashiers: string[];
      cashierRows: CashierBreakdownRow[];
      closings: PaketDataClosingRecord[];
      susulanSales: PaketDataAfterClosingSale[];
      qrisList: PaketDataQrisSale[];
    };

    const makeGroup = (id: ShiftGroup['id'], label: string): ShiftGroup => ({
      id,
      label,
      count: 0,
      qty: 0,
      cash: 0,
      qris: 0,
      omset: 0,
      diff: 0,
      cashiers: [],
      cashierRows: [],
      closings: [],
      susulanSales: [],
      qrisList: [],
    });

    const groups = {
      shift1: makeGroup('shift1', 'Shift 1 (Pagi)'),
      shift2: makeGroup('shift2', 'Shift 2 (Siang)'),
      shift3: makeGroup('shift3', 'Shift 3+ (Malam / Lanjutan)'),
      susulan: makeGroup('susulan', 'Jual Susulan Pasca Closing'),
      liveQris: makeGroup('liveQris', 'QRIS Shift Berjalan (Belum Closing)'),
    };

    const cashierMaps: Record<ShiftGroup['id'], Map<string, CashierBreakdownRow>> = {
      shift1: new Map(),
      shift2: new Map(),
      shift3: new Map(),
      susulan: new Map(),
      liveQris: new Map(),
    };

    const addCashierRow = (
      gid: ShiftGroup['id'],
      rawName: string,
      delta: { count: number; qty: number; cash: number; qris: number; omset: number; diff: number }
    ) => {
      const name = (rawName || 'Kasir').trim() || 'Kasir';
      const map = cashierMaps[gid];
      const cur = map.get(name) || { name, count: 0, qty: 0, cash: 0, qris: 0, omset: 0, diff: 0 };
      cur.count += delta.count;
      cur.qty += delta.qty;
      cur.cash += delta.cash;
      cur.qris += delta.qris;
      cur.omset += delta.omset;
      cur.diff += delta.diff;
      map.set(name, cur);
    };

    filteredClosings.forEach(c => {
      const target =
        c.shiftNumber === 1
          ? groups.shift1
          : c.shiftNumber === 2
            ? groups.shift2
            : groups.shift3;
      target.count += 1;
      target.qty += c.totalSoldPcs;
      target.cash += c.cashExpected;
      target.qris += c.qrisAmount;
      target.omset += c.totalOmset;
      target.diff += c.cashDifference;
      target.closings.push(c);
      addCashierRow(target.id, c.cashierFromName, {
        count: 1,
        qty: c.totalSoldPcs,
        cash: c.cashExpected,
        qris: c.qrisAmount,
        omset: c.totalOmset,
        diff: c.cashDifference,
      });
    });

    filteredSusulan.forEach(s => {
      const isQris = s.paymentMethod === 'QRIS';
      groups.susulan.count += 1;
      groups.susulan.qty += s.qty;
      if (isQris) groups.susulan.qris += s.totalAmount;
      else groups.susulan.cash += s.totalAmount;
      groups.susulan.omset += s.totalAmount;
      groups.susulan.susulanSales.push(s);
      addCashierRow('susulan', s.cashierName, {
        count: 1,
        qty: s.qty,
        cash: isQris ? 0 : s.totalAmount,
        qris: isQris ? s.totalAmount : 0,
        omset: s.totalAmount,
        diff: 0,
      });
    });

    filteredLiveQris.forEach(q => {
      groups.liveQris.count += 1;
      groups.liveQris.qty += q.qty;
      groups.liveQris.qris += q.totalAmount;
      groups.liveQris.omset += q.totalAmount;
      groups.liveQris.qrisList.push(q);
      addCashierRow('liveQris', q.cashierName, {
        count: 1,
        qty: q.qty,
        cash: 0,
        qris: q.totalAmount,
        omset: q.totalAmount,
        diff: 0,
      });
    });

    return Object.values(groups).map(g => {
      const rows = Array.from(cashierMaps[g.id].values()).sort((a, b) => b.omset - a.omset);
      return {
        ...g,
        cashierRows: rows,
        cashiers: rows.map(r => r.name),
      };
    });
  }, [filteredClosings, filteredSusulan, filteredLiveQris]);

  const shiftGlobalSummary = useMemo(() => {
    const totalCount = shiftBreakdown.reduce((s, g) => s + g.count, 0);
    const totalQty = shiftBreakdown.reduce((s, g) => s + g.qty, 0);
    const totalCash = shiftBreakdown.reduce((s, g) => s + g.cash, 0);
    const totalQris = shiftBreakdown.reduce((s, g) => s + g.qris, 0);
    const totalOmset = shiftBreakdown.reduce((s, g) => s + g.omset, 0);
    const totalDiff = shiftBreakdown.reduce((s, g) => s + g.diff, 0);
    return { totalCount, totalQty, totalCash, totalQris, totalOmset, totalDiff };
  }, [shiftBreakdown]);

  // ── BLOK 3: PERPUTARAN STOK (FAST MOVING VS DEAD STOCK 14-30 HARI) ──
  const turnover = useMemo(() => {
    // Fast moving sesuai periode laporan terpilih
    const soldMap = new Map<
      string,
      { productId: string; name: string; operator: PaketDataOperator; qty: number; omset: number; laba: number }
    >();

    const addSale = (id: string, name: string, op: PaketDataOperator, qty: number, omset: number, hpp: number) => {
      if (qty <= 0) return;
      const cur = soldMap.get(id) || { productId: id, name, operator: op, qty: 0, omset: 0, laba: 0 };
      cur.qty += qty;
      cur.omset += omset;
      cur.laba += omset - hpp;
      soldMap.set(id, cur);
    };

    filteredClosings.forEach(c => {
      c.items.forEach(it => addSale(it.productId, it.productName, it.operator, it.soldPcs, it.totalOmset, it.totalCost));
    });
    filteredSusulan.forEach(s => {
      addSale(s.productId, s.productName, s.operator, s.qty, s.totalAmount, s.totalCost);
    });
    filteredLiveQris.forEach(q => {
      addSale(q.productId, q.productName, q.operator, q.qty, q.totalAmount, q.totalCost);
    });

    const fastMoving = Array.from(soldMap.values())
      .map(item => {
        const prod = products.find(p => p.id === item.productId);
        return { ...item, currentStock: prod?.currentStock ?? 0 };
      })
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 8);

    // Dead Stock (0 terjual dalam 14 atau 30 hari terakhir dari hari ini)
    const cutoffDate = shiftPaketDataDaysAgo(deadStockWindowDays - 1);
    const activeSoldRecently = new Set<string>();
    closings.forEach(c => {
      if (c.date >= cutoffDate && c.date <= todayStr) {
        c.items.forEach(it => {
          if (it.soldPcs > 0) activeSoldRecently.add(it.productId);
        });
      }
    });
    afterClosingSales.forEach(s => {
      if (s.date >= cutoffDate && s.date <= todayStr && s.qty > 0) {
        activeSoldRecently.add(s.productId);
      }
    });
    if (activeShift && activeShift.status === 'OPEN') {
      qrisSales.forEach(q => {
        if (q.shiftId === activeShift.id && q.date >= cutoffDate && q.date <= todayStr && q.qty > 0) {
          activeSoldRecently.add(q.productId);
        }
      });
    }

    const deadStock = products
      .filter(p => !p.isHidden && p.currentStock > 0 && !activeSoldRecently.has(p.id))
      .map(p => ({
        product: p,
        frozenCapital: p.currentStock * p.costPrice,
      }))
      .sort((a, b) => b.frozenCapital - a.frozenCapital);

    const deadStockCapital = deadStock.reduce((acc, d) => acc + d.frozenCapital, 0);

    return { fastMoving, deadStock, deadStockCapital };
  }, [
    products,
    closings,
    afterClosingSales,
    qrisSales,
    activeShift,
    filteredClosings,
    filteredSusulan,
    filteredLiveQris,
    deadStockWindowDays,
    todayStr,
  ]);

  // ── BLOK 4: BELANJA MODAL (RESTOK) VS OMSET MASUK ──
  const capitalStats = useMemo(() => {
    const restokPcs = filteredStockEntries.reduce((a, e) => a + e.qty, 0);
    const restokCost = filteredStockEntries.reduce((a, e) => a + e.totalCost, 0);
    const totalOmset = operatorStats.totalOmset;
    const totalLaba = operatorStats.totalLaba;
    const netCashFlow = totalOmset - restokCost;
    const marginPct = totalOmset > 0 ? ((totalLaba / totalOmset) * 100).toFixed(1) : '0';

    const byOp = new Map<PaketDataOperator, { qty: number; cost: number }>();
    filteredStockEntries.forEach(e => {
      const cur = byOp.get(e.operator) || { qty: 0, cost: 0 };
      cur.qty += e.qty;
      cur.cost += e.totalCost;
      byOp.set(e.operator, cur);
    });
    const restokByOp = PAKET_DATA_OPERATOR_ORDER.map(op => ({
      operator: op,
      ...(byOp.get(op) || { qty: 0, cost: 0 }),
    })).filter(r => r.qty > 0);

    const currentAssetValue = products
      .filter(p => !p.isHidden)
      .reduce((acc, p) => acc + p.currentStock * p.costPrice, 0);

    return { restokPcs, restokCost, totalOmset, totalLaba, netCashFlow, marginPct, restokByOp, currentAssetValue };
  }, [filteredStockEntries, operatorStats, products]);

  // ── BLOK 5: EKSPOR WHATSAPP & CSV ──
  const totalCashPeriod = shiftBreakdown.reduce((a, s) => a + s.cash, 0);
  const totalQrisPeriod = shiftBreakdown.reduce((a, s) => a + s.qris, 0);

  // ── BLOK 6: AGREGASI PERFORMA BULANAN & TAHUNAN (DENGAN RINCIAN HARIAN) ──
  const { availableYears, monthlyCards, yearTotals } = useMemo(() => {
    const dayMap = new Map<
      string,
      {
        date: string;
        omset: number;
        hpp: number;
        laba: number;
        tunai: number;
        qris: number;
        qty: number;
        cashPcs: number;
        qrisPcs: number;
        closings: PaketDataClosingRecord[];
        prodMap: Map<string, DaySoldProduct>;
      }
    >();

    const ensureDay = (date: string) => {
      if (!dayMap.has(date)) {
        dayMap.set(date, {
          date,
          omset: 0,
          hpp: 0,
          laba: 0,
          tunai: 0,
          qris: 0,
          qty: 0,
          cashPcs: 0,
          qrisPcs: 0,
          closings: [],
          prodMap: new Map(),
        });
      }
      return dayMap.get(date)!;
    };

    const addDayProduct = (
      day: ReturnType<typeof ensureDay>,
      item: {
        productId: string;
        productName: string;
        operator: PaketDataOperator;
        cashPcs: number;
        qrisPcs: number;
        omset: number;
        hpp: number;
        laba: number;
      }
    ) => {
      const existing = day.prodMap.get(item.productId) || {
        productId: item.productId,
        productName: item.productName,
        operator: item.operator,
        qty: 0,
        cashPcs: 0,
        qrisPcs: 0,
        omset: 0,
        hpp: 0,
        laba: 0,
      };
      existing.cashPcs += item.cashPcs;
      existing.qrisPcs += item.qrisPcs;
      existing.qty += item.cashPcs + item.qrisPcs;
      existing.omset += item.omset;
      existing.hpp += item.hpp;
      existing.laba += item.laba;
      day.prodMap.set(item.productId, existing);
    };

    closings.forEach(c => {
      if (!matchKasir(c.cashierFromName) || !c.date) return;
      const day = ensureDay(c.date);
      day.closings.push(c);
      day.omset += c.totalOmset;
      day.hpp += c.totalModalHpp;
      day.laba += c.totalLabaBersih;
      day.tunai += Math.max(0, c.totalOmset - c.qrisAmount);
      day.qris += c.qrisAmount;
      day.qty += c.totalSoldPcs;
      day.cashPcs += c.totalCashPcs;
      day.qrisPcs += c.totalQrisPcs;

      c.items.forEach(it => {
        if (it.soldPcs <= 0) return;
        addDayProduct(day, {
          productId: it.productId,
          productName: it.productName,
          operator: it.operator,
          cashPcs: it.cashPcs,
          qrisPcs: it.qrisPcs,
          omset: it.totalOmset,
          hpp: it.totalCost,
          laba: it.profit,
        });
      });
    });

    afterClosingSales.forEach(s => {
      if (!matchKasir(s.cashierName) || !s.date) return;
      const day = ensureDay(s.date);
      const isQris = s.paymentMethod === 'QRIS';
      const laba = s.totalAmount - s.totalCost;
      day.omset += s.totalAmount;
      day.hpp += s.totalCost;
      day.laba += laba;
      if (isQris) {
        day.qris += s.totalAmount;
        day.qrisPcs += s.qty;
      } else {
        day.tunai += s.totalAmount;
        day.cashPcs += s.qty;
      }
      day.qty += s.qty;

      addDayProduct(day, {
        productId: s.productId,
        productName: s.productName,
        operator: s.operator,
        cashPcs: isQris ? 0 : s.qty,
        qrisPcs: isQris ? s.qty : 0,
        omset: s.totalAmount,
        hpp: s.totalCost,
        laba,
      });
    });

    if (activeShift && activeShift.status === 'OPEN') {
      qrisSales.forEach(q => {
        if (q.shiftId !== activeShift.id || !matchKasir(q.cashierName) || !q.date) return;
        const day = ensureDay(q.date);
        const laba = q.totalAmount - q.totalCost;
        day.omset += q.totalAmount;
        day.hpp += q.totalCost;
        day.laba += laba;
        day.qris += q.totalAmount;
        day.qrisPcs += q.qty;
        day.qty += q.qty;

        addDayProduct(day, {
          productId: q.productId,
          productName: q.productName,
          operator: q.operator,
          cashPcs: 0,
          qrisPcs: q.qty,
          omset: q.totalAmount,
          hpp: q.totalCost,
          laba,
        });
      });
    }

    const allDays: DayPerformanceSummary[] = Array.from(dayMap.values())
      .map(d => ({
        date: d.date,
        omset: d.omset,
        hpp: d.hpp,
        laba: d.laba,
        tunai: d.tunai,
        qris: d.qris,
        qty: d.qty,
        cashPcs: d.cashPcs,
        qrisPcs: d.qrisPcs,
        closings: d.closings,
        products: Array.from(d.prodMap.values()).sort((a, b) => b.qty - a.qty),
      }))
      .sort((a, b) => b.date.localeCompare(a.date));

    // Agregasi per bulan (seluruh tahun untuk pembanding vs bulan lalu)
    const monthMap = new Map<
      string,
      {
        monthKey: string;
        omset: number;
        hpp: number;
        laba: number;
        tunai: number;
        qris: number;
        qty: number;
        days: DayPerformanceSummary[];
      }
    >();

    // Pastikan bulan berjalan selalu muncul
    monthMap.set(currentMonthKey, {
      monthKey: currentMonthKey,
      omset: 0,
      hpp: 0,
      laba: 0,
      tunai: 0,
      qris: 0,
      qty: 0,
      days: [],
    });

    allDays.forEach(d => {
      const mKey = d.date.slice(0, 7);
      if (!monthMap.has(mKey)) {
        monthMap.set(mKey, {
          monthKey: mKey,
          omset: 0,
          hpp: 0,
          laba: 0,
          tunai: 0,
          qris: 0,
          qty: 0,
          days: [],
        });
      }
      const m = monthMap.get(mKey)!;
      m.omset += d.omset;
      m.hpp += d.hpp;
      m.laba += d.laba;
      m.tunai += d.tunai;
      m.qris += d.qris;
      m.qty += d.qty;
      m.days.push(d);
    });

    const yearsSet = new Set<string>([currentYear]);
    monthMap.forEach((_, mKey) => yearsSet.add(mKey.slice(0, 4)));
    const yearsList = Array.from(yearsSet).sort((a, b) => b.localeCompare(a));

    const filteredMonths = Array.from(monthMap.values())
      .filter(m => selectedYear === 'all' || m.monthKey.slice(0, 4) === selectedYear)
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey))
      .map(m => {
        const activeDays = m.days.filter(d => d.qty > 0 || d.omset > 0).length;
        const avgPerDay = activeDays > 0 ? Math.round(m.omset / activeDays) : 0;
        const marginPct = m.omset > 0 ? ((m.laba / m.omset) * 100).toFixed(1) : '0';
        const prevMonth = monthMap.get(getPrevMonthKey(m.monthKey));
        const vsPrevPct =
          prevMonth && prevMonth.omset > 0
            ? Math.round(((m.omset - prevMonth.omset) / prevMonth.omset) * 100)
            : null;
        return {
          ...m,
          title: formatMonthTitleId(m.monthKey),
          isCurrentMonth: m.monthKey === currentMonthKey,
          activeDays,
          avgPerDay,
          marginPct,
          vsPrevPct,
        };
      });

    const yOmset = filteredMonths.reduce((s, m) => s + m.omset, 0);
    const yLaba = filteredMonths.reduce((s, m) => s + m.laba, 0);
    const yQty = filteredMonths.reduce((s, m) => s + m.qty, 0);
    const yTunai = filteredMonths.reduce((s, m) => s + m.tunai, 0);
    const yQris = filteredMonths.reduce((s, m) => s + m.qris, 0);
    const yMargin = yOmset > 0 ? ((yLaba / yOmset) * 100).toFixed(1) : '0';

    return {
      availableYears: yearsList,
      monthlyCards: filteredMonths,
      yearTotals: {
        omset: yOmset,
        laba: yLaba,
        qty: yQty,
        tunai: yTunai,
        qris: yQris,
        marginPct: yMargin,
      },
    };
  }, [closings, afterClosingSales, qrisSales, activeShift, selectedCashier, selectedYear, currentMonthKey, currentYear]);

  const handleCopyWhatsApp = async () => {
    const lines = [
      `*LAPORAN PAKET DATA — ${storeName}*`,
      `Periode: ${periodLabel}`,
      selectedCashier === 'Semua' ? 'Kasir: Semua Kasir' : `Kasir: ${selectedCashier}`,
      '--------------------------------',
      `Total Terjual: ${operatorStats.totalQty} pcs`,
      `Total Omset: ${formatRupiah(operatorStats.totalOmset).replace(',00', '')}`,
      `  • Cash Laci: ${formatRupiah(totalCashPeriod).replace(',00', '')}`,
      `  • QRIS: ${formatRupiah(totalQrisPeriod).replace(',00', '')}`,
      `Modal Terjual (HPP): ${formatRupiah(operatorStats.totalHpp).replace(',00', '')}`,
      `Laba Bersih: ${formatRupiah(operatorStats.totalLaba).replace(',00', '')} (${capitalStats.marginPct}%)`,
      `Belanja Restok: ${capitalStats.restokPcs} pcs (${formatRupiah(capitalStats.restokCost).replace(',00', '')})`,
      `Aset Stok Tersedia Saat Ini: ${formatRupiah(capitalStats.currentAssetValue).replace(',00', '')}`,
      '',
      '*Performa per Provider:*',
      ...(operatorStats.rows.length > 0
        ? operatorStats.rows.map(
            r => `- ${r.operator}: ${r.qty} pcs | Omset ${formatRupiah(r.omset).replace(',00', '')} | Laba ${formatRupiah(r.laba).replace(',00', '')}`
          )
        : ['- Belum ada penjualan di periode ini']),
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedWa(true);
      showToast?.('Ringkasan laporan WhatsApp disalin ke clipboard.');
      setTimeout(() => setCopiedWa(false), 2500);
    } catch {
      showToast?.('Gagal menyalin otomatis. Izinkan akses clipboard di browser.');
    }
  };

  const handleDownloadCsv = () => {
    const csvEscape = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows: string[] = [];

    rows.push(['LAPORAN PAKET DATA', storeName, periodLabel, selectedCashier === 'Semua' ? 'Semua Kasir' : selectedCashier].map(csvEscape).join(','));
    rows.push('');
    rows.push(['RINGKASAN BISNIS', 'Nilai'].map(csvEscape).join(','));
    rows.push(['Total Terjual (pcs)', operatorStats.totalQty].map(csvEscape).join(','));
    rows.push(['Total Omset', operatorStats.totalOmset].map(csvEscape).join(','));
    rows.push(['Cash Laci', totalCashPeriod].map(csvEscape).join(','));
    rows.push(['QRIS Non-Tunai', totalQrisPeriod].map(csvEscape).join(','));
    rows.push(['Modal Terjual (HPP)', operatorStats.totalHpp].map(csvEscape).join(','));
    rows.push(['Laba Bersih', operatorStats.totalLaba].map(csvEscape).join(','));
    rows.push(['Belanja Restok (pcs)', capitalStats.restokPcs].map(csvEscape).join(','));
    rows.push(['Belanja Restok (Rp)', capitalStats.restokCost].map(csvEscape).join(','));
    rows.push('');
    rows.push(['PERFORMA PROVIDER', 'Qty', 'Cash Pcs', 'QRIS Pcs', 'Omset', 'HPP', 'Laba Bersih'].map(csvEscape).join(','));
    operatorStats.rows.forEach(r => {
      rows.push([r.operator, r.qty, r.cashPcs, r.qrisPcs, r.omset, r.hpp, r.laba].map(csvEscape).join(','));
    });
    rows.push('');
    rows.push(['RIWAYAT CLOSING SHIFT', 'Tanggal', 'Shift', 'Serah', 'Terima', 'Terjual', 'Cash Sistem', 'Cash Fisik', 'Selisih', 'QRIS', 'Omset', 'Laba'].map(csvEscape).join(','));
    filteredClosings.forEach(c => {
      rows.push(
        [
          c.id,
          c.date,
          c.shiftName,
          c.cashierFromName,
          c.cashierToName,
          c.totalSoldPcs,
          c.cashExpected,
          c.cashPhysical,
          c.cashDifference,
          c.qrisAmount,
          c.totalOmset,
          c.totalLabaBersih,
        ]
          .map(csvEscape)
          .join(',')
      );
    });

    const blob = new Blob(['\uFEFF' + rows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Laporan_PaketData_${todayStr}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast?.('File CSV Laporan Paket Data berhasil diunduh.');
  };

  return (
    <div className="space-y-3 pb-10">
      {/* SWITCHER 2 SUB-TAB LAPORAN: LAPORAN PERIODE VS PERFORMA BULANAN & TAHUNAN */}
      <div className="grid grid-cols-2 gap-1.5 bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 p-1.5 rounded-2xl shadow-xs">
        <button
          type="button"
          onClick={() => setSubTab('periode')}
          className={cn(
            'py-2 px-3 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer',
            subTab === 'periode'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/40'
          )}
        >
          <BarChart3 className="w-3.5 h-3.5 shrink-0" />
          <span>Laporan Periode</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('bulanan')}
          className={cn(
            'py-2 px-3 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer',
            subTab === 'bulanan'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700/40'
          )}
        >
          <CalendarDays className="w-3.5 h-3.5 shrink-0" />
          <span>Bulanan &amp; Tahunan</span>
        </button>
      </div>

      {subTab === 'periode' ? (
        <>
      {/* FILTER HARI INI / FILTER TANGGAL POPUP + EKSPOR CEPAT */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-2 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <PaketDataDateRangeFilter value={dateRange} onChange={setDateRange} />
            {selectedCashier !== 'Semua' && (
              <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 text-[9.5px] font-black">
                Kasir: {selectedCashier}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopyWhatsApp}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black inline-flex items-center gap-1 cursor-pointer active:scale-95 transition"
            >
              {copiedWa ? <Check className="w-3 h-3" /> : <Share2 className="w-3 h-3" />}
              <span>{copiedWa ? 'Tersalin!' : 'Salin WA'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadCsv}
              className="px-2.5 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-[10px] font-black inline-flex items-center gap-1 cursor-pointer active:scale-95 transition"
            >
              <Download className="w-3 h-3" />
              <span>Excel/CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* GRID LAPORAN: BLOK 1 & BLOK 4 SEJAJAR DI PC, STACK RAPI DI TABLET/HP */}
      <div className={cn('grid gap-3', isPc ? 'grid-cols-12' : 'grid-cols-1')}>
        {/* BLOK 1: PERFORMA PER OPERATOR / PROVIDER */}
        <div className={cn(isPc && 'col-span-7', 'bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-xs space-y-2.5')}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4 text-blue-600" />
              <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase">
                1. Performa per Operator / Provider
              </h3>
            </div>
            <span className="text-[10px] font-bold text-slate-400">
              {operatorStats.totalQty} pcs terjual
            </span>
          </div>

          {operatorStats.rows.length === 0 ? (
            <p className="text-center py-6 text-[11px] font-bold text-slate-400">
              Belum ada data penjualan pada periode {periodLabel}.
            </p>
          ) : (
            <div className="space-y-2">
              {operatorStats.rows.map(row => {
                const sharePct =
                  operatorStats.totalLaba > 0
                    ? Math.max(0, Math.round((row.laba / operatorStats.totalLaba) * 100))
                    : 0;
                const marginPct = row.omset > 0 ? Math.round((row.laba / row.omset) * 100) : 0;

                return (
                  <div
                    key={row.operator}
                    className="rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700/70 p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <ProviderLogo operator={row.operator} size="xs" />
                        <div>
                          <p className="text-[11.5px] font-black text-slate-900 dark:text-white">{row.operator}</p>
                          <p className="text-[9.5px] font-bold text-slate-500">
                            {row.qty} pcs (Cash {row.cashPcs} • QRIS {row.qrisPcs})
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[11.5px] font-black text-slate-900 dark:text-white tabular-nums">
                          {formatRupiah(row.omset).replace(',00', '')}
                        </p>
                        <p className="text-[9.5px] font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                          Laba {formatRupiah(row.laba).replace(',00', '')} (+{marginPct}%)
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600"
                          style={{ width: `${Math.min(100, sharePct)}%` }}
                        />
                      </div>
                      <span className="text-[9px] font-black text-slate-500 tabular-nums w-20 text-right">
                        {sharePct}% kontribusi
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* BLOK 4: BELANJA MODAL (RESTOK) VS OMSET MASUK */}
        <div className={cn(isPc && 'col-span-5', 'bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-xs space-y-2.5')}>
          <div className="flex items-center gap-1.5">
            <ArrowDownToLine className="w-4 h-4 text-emerald-600" />
            <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase">
              4. Belanja Modal (Restok) vs Omset
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/50 p-2.5">
              <p className="text-[9px] font-bold uppercase text-blue-600 dark:text-blue-400">Omset Masuk</p>
              <p className="text-sm font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                {formatRupiah(capitalStats.totalOmset).replace(',00', '')}
              </p>
              <p className="text-[9px] font-bold text-emerald-600 mt-0.5 tabular-nums">
                Laba {formatRupiah(capitalStats.totalLaba).replace(',00', '')} ({capitalStats.marginPct}%)
              </p>
            </div>

            <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 p-2.5">
              <p className="text-[9px] font-bold uppercase text-amber-600 dark:text-amber-400">Belanja Restok</p>
              <p className="text-sm font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                {formatRupiah(capitalStats.restokCost).replace(',00', '')}
              </p>
              <p className="text-[9px] font-bold text-slate-500 mt-0.5 tabular-nums">
                {capitalStats.restokPcs} pcs masuk ke stok
              </p>
            </div>
          </div>

          <div
            className={cn(
              'rounded-xl border p-2.5 flex items-center justify-between',
              capitalStats.netCashFlow >= 0
                ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/50'
                : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/50'
            )}
          >
            <div>
              <p className="text-[9.5px] font-black uppercase text-slate-600 dark:text-slate-300">
                Selisih Arus Kas (Omset - Restok)
              </p>
              <p className="text-[9px] font-medium text-slate-500">
                Nilai Aset Stok Tersimpan: {formatRupiah(capitalStats.currentAssetValue).replace(',00', '')}
              </p>
            </div>
            <p
              className={cn(
                'text-sm font-black tabular-nums',
                capitalStats.netCashFlow >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'
              )}
            >
              {capitalStats.netCashFlow >= 0 ? '+' : ''}
              {formatRupiah(capitalStats.netCashFlow).replace(',00', '')}
            </p>
          </div>

          {capitalStats.restokByOp.length > 0 && (
            <div className="space-y-1 pt-1 border-t border-slate-100 dark:border-slate-700/70">
              <p className="text-[9.5px] font-black uppercase text-slate-500">Rincian Belanja per Provider</p>
              {capitalStats.restokByOp.map(r => (
                <div key={r.operator} className="flex items-center justify-between text-[10.5px]">
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    {r.operator} <span className="text-slate-400">({r.qty} pcs)</span>
                  </span>
                  <span className="font-black text-slate-900 dark:text-white tabular-nums">
                    {formatRupiah(r.cost).replace(',00', '')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* BLOK 2: ANALISIS ARUS KAS PER SHIFT (GAMBARAN GLOBAL DI HALAMAN LUAR + KLIK RINCIAN POPUP) */}
      <button
        type="button"
        onClick={() => {
          setShiftPopupFilter('all');
          setShowShiftModal(true);
        }}
        className="w-full text-left bg-white dark:bg-slate-800/90 hover:border-amber-300 dark:hover:border-amber-600 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-xs space-y-2 transition cursor-pointer active:scale-[0.995]"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Clock className="w-4 h-4 text-amber-600 shrink-0" />
            <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase truncate">
              2. Analisis Arus Kas per Shift (Cash vs QRIS)
            </h3>
          </div>
          <span className="px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-[9.5px] font-black inline-flex items-center gap-0.5 shrink-0">
            <span>Rincian</span>
            <ChevronRight className="w-3 h-3" />
          </span>
        </div>

        {/* Ringkasan Global 3 Kolom Ramping (Pas di Layar HP) */}
        <div className="rounded-xl border border-slate-200/90 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 grid grid-cols-3 divide-x divide-slate-200 dark:divide-slate-700 overflow-hidden">
          <div className="px-2.5 py-2">
            <p className="text-[8.5px] font-bold text-emerald-600 dark:text-emerald-400 uppercase">Cash Laci</p>
            <p className="text-[11px] sm:text-xs font-black text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5 truncate">
              {formatRupiah(shiftGlobalSummary.totalCash).replace(',00', '')}
            </p>
          </div>
          <div className="px-2.5 py-2">
            <p className="text-[8.5px] font-bold text-sky-600 dark:text-sky-400 uppercase">QRIS Non-Tunai</p>
            <p className="text-[11px] sm:text-xs font-black text-sky-700 dark:text-sky-300 tabular-nums mt-0.5 truncate">
              {formatRupiah(shiftGlobalSummary.totalQris).replace(',00', '')}
            </p>
          </div>
          <div className="px-2.5 py-2 bg-amber-50/60 dark:bg-amber-950/25">
            <p className="text-[8.5px] font-bold text-amber-700 dark:text-amber-300 uppercase">Total Omset</p>
            <p className="text-[11px] sm:text-xs font-black text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
              {formatRupiah(shiftGlobalSummary.totalOmset).replace(',00', '')}
            </p>
          </div>
        </div>

        {/* Info Singkat Global + Status Selisih */}
        <div className="flex items-center justify-between gap-2 text-[9.5px]">
          <span className="font-bold text-slate-500 dark:text-slate-400 truncate tabular-nums">
            {selectedCashier === 'Semua' ? 'Semua Kasir' : `Kasir: ${selectedCashier}`} • {shiftGlobalSummary.totalCount} Aktivitas • {shiftGlobalSummary.totalQty} pcs terjual
          </span>
          <span
            className={cn(
              'px-2 py-0.5 rounded-md text-[8.5px] font-black shrink-0 tabular-nums',
              shiftGlobalSummary.totalDiff === 0
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
            )}
          >
            {shiftGlobalSummary.totalDiff === 0
              ? 'Klop (0)'
              : `Selisih ${shiftGlobalSummary.totalDiff > 0 ? '+' : ''}${formatRupiah(shiftGlobalSummary.totalDiff).replace(',00', '')}`}
          </span>
        </div>
      </button>

      {/* BLOK 3: PERPUTARAN STOK (FAST MOVING VS DEAD STOCK 14-30 HARI) */}
      <div className={cn('grid gap-3', isPc ? 'grid-cols-2' : 'grid-cols-1')}>
        {/* Fast Moving */}
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Flame className="w-4 h-4 text-orange-500" />
              <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase">
                3A. Produk Terlaris (Fast Moving)
              </h3>
            </div>
            <span className="text-[9.5px] font-bold text-slate-400">Periode terpilih</span>
          </div>

          {turnover.fastMoving.length === 0 ? (
            <p className="text-center py-6 text-[11px] font-bold text-slate-400">
              Belum ada produk terjual di periode ini.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
              {turnover.fastMoving.map((item, idx) => (
                <div key={item.productId} className="py-1.5 flex items-center justify-between gap-2 text-[10.5px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded-lg bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-300 font-black text-[9.5px] flex items-center justify-center shrink-0">
                      #{idx + 1}
                    </span>
                    <ProviderLogo operator={item.operator} productName={item.name} size="xs" />
                    <div className="min-w-0">
                      <p className="font-black text-slate-900 dark:text-white truncate">{item.name}</p>
                      <p className="text-[9px] font-semibold text-slate-400">
                        Sisa stok: {item.currentStock} pcs • Laba {formatRupiah(item.laba).replace(',00', '')}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-black text-orange-600 dark:text-orange-400 tabular-nums">{item.qty} pcs</p>
                    <p className="text-[9px] font-bold text-slate-500 tabular-nums">
                      {formatRupiah(item.omset).replace(',00', '')}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Dead Stock 14 / 30 Hari */}
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Snowflake className="w-4 h-4 text-sky-500" />
              <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase">
                3B. Dead Stock ({deadStockWindowDays} Hari)
              </h3>
            </div>
            <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg">
              {([14, 30] as const).map(d => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDeadStockWindowDays(d)}
                  className={cn(
                    'px-2 py-0.5 rounded-md text-[9.5px] font-black cursor-pointer',
                    deadStockWindowDays === d
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-500 dark:text-slate-300'
                  )}
                >
                  {d} Hari
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-800/50 px-2.5 py-1.5 flex items-center justify-between text-[10px]">
            <span className="font-bold text-sky-800 dark:text-sky-200 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" />
              {turnover.deadStock.length} produk belum laku dalam {deadStockWindowDays} hari
            </span>
            <span className="font-black text-sky-900 dark:text-sky-100 tabular-nums">
              Modal Mengendap: {formatRupiah(turnover.deadStockCapital).replace(',00', '')}
            </span>
          </div>

          {turnover.deadStock.length === 0 ? (
            <p className="text-center py-6 text-[11px] font-bold text-emerald-600">
              Semua produk aktif berputar dalam {deadStockWindowDays} hari terakhir.
            </p>
          ) : (
            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700/60">
              {turnover.deadStock.map(({ product, frozenCapital }) => (
                <div key={product.id} className="py-1.5 flex items-center justify-between gap-2 text-[10.5px]">
                  <div className="flex items-center gap-2 min-w-0">
                    <ProviderLogo operator={product.operator} productName={product.name} size="xs" />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white truncate">{product.name}</p>
                      <p className="text-[9px] font-semibold text-slate-400">
                        {product.operator} • Modal @{formatRupiah(product.costPrice).replace(',00', '')}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-black text-slate-700 dark:text-slate-200 tabular-nums">
                      {product.currentStock} pcs
                    </p>
                    <p className="text-[9px] font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                      {formatRupiah(frozenCapital).replace(',00', '')}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* BLOK 5 FOOTER INFO EKSPOR */}
      <div className="bg-slate-100 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px]">
        <span className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
          <Copy className="w-3.5 h-3.5 text-slate-400" />
          5. Ekspor Cepat tersedia di kanan atas bar filter ({periodLabel}).
        </span>
        <span className="font-bold text-slate-400 flex items-center gap-1">
          <Layers className="w-3 h-3" /> Akuntansi Double-Entry Terisolasi
        </span>
      </div>
        </>
      ) : (
        /* SUB-TAB 2: PEMBANDING PERFORMA BULANAN & TAHUNAN (+ RINCIAN HARIAN KLIK POPUP) */
        <div className="space-y-3">
          {/* Header & Pemilih Tahun */}
          <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-xs space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                  <CalendarDays className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-tight">
                    Pembanding Performa Bulanan
                  </h3>
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    Omzet, laba, margin, dan rincian harian per tahun ({selectedCashier})
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 flex-wrap">
                {availableYears.map(yr => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setSelectedYear(yr)}
                    className={cn(
                      'px-2.5 py-1 rounded-xl text-[10px] font-black border cursor-pointer transition-all',
                      selectedYear === yr
                        ? 'bg-indigo-600 border-indigo-600 text-white shadow-2xs'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    )}
                  >
                    {yr}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSelectedYear('all')}
                  className={cn(
                    'px-2.5 py-1 rounded-xl text-[10px] font-black border cursor-pointer transition-all',
                    selectedYear === 'all'
                      ? 'bg-indigo-600 border-indigo-600 text-white shadow-2xs'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  )}
                >
                  Semua
                </button>
              </div>
            </div>

            {/* Ringkasan Total Tahun Terpilih */}
            <div className={cn('grid gap-2', isPc ? 'grid-cols-4' : 'grid-cols-2')}>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700 px-2.5 py-2">
                <p className="text-[9px] font-bold uppercase text-slate-400">
                  Omzet {selectedYear === 'all' ? 'Semua Tahun' : selectedYear}
                </p>
                <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {formatRupiah(yearTotals.omset).replace(',00', '')}
                </p>
              </div>
              <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 px-2.5 py-2">
                <p className="text-[9px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Laba &amp; Margin</p>
                <p className="text-xs sm:text-sm font-black text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                  {formatRupiah(yearTotals.laba).replace(',00', '')}{' '}
                  <span className="text-[10px]">({yearTotals.marginPct}%)</span>
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700 px-2.5 py-2">
                <p className="text-[9px] font-bold uppercase text-slate-400">Total Terjual</p>
                <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {yearTotals.qty} pcs
                </p>
              </div>
              <div className="rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/50 px-2.5 py-2">
                <p className="text-[9px] font-bold uppercase text-sky-700 dark:text-sky-300">Tunai vs QRIS</p>
                <p className="text-[10.5px] font-black text-slate-800 dark:text-slate-100 tabular-nums mt-0.5 truncate">
                  {formatRupiah(yearTotals.tunai).replace(',00', '')} • {formatRupiah(yearTotals.qris).replace(',00', '')}
                </p>
              </div>
            </div>
          </div>

          {/* Kartu Per Bulan */}
          <div className={cn('grid gap-3', isPc ? 'grid-cols-2 items-start' : 'grid-cols-1')}>
            {monthlyCards.map(m => {
              const isExpanded = Boolean(expandedMonths[m.monthKey]);
              return (
                <div
                  key={m.monthKey}
                  className={cn(
                    'rounded-2xl border p-3.5 shadow-xs space-y-2.5 transition-all',
                    m.isCurrentMonth
                      ? 'bg-gradient-to-br from-slate-700 via-slate-600 to-slate-500 border-slate-500 text-white'
                      : 'bg-white dark:bg-slate-800/95 border-slate-200 dark:border-slate-700'
                  )}
                >
                  {/* Baris Judul Bulan + Status + Tren vs Bulan Lalu */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h4
                          className={cn(
                            'text-sm font-black tracking-tight',
                            m.isCurrentMonth ? 'text-white' : 'text-slate-900 dark:text-white'
                          )}
                        >
                          {m.title}
                        </h4>
                        <span
                          className={cn(
                            'px-2 py-0.5 rounded-full text-[8.5px] font-black uppercase tracking-wider',
                            m.isCurrentMonth
                              ? 'bg-indigo-500/80 text-white border border-indigo-300/40'
                              : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                          )}
                        >
                          {m.isCurrentMonth ? 'SEDANG BERJALAN' : 'TUTUP BUKU'}
                        </span>
                      </div>
                      <p
                        className={cn(
                          'text-[10px] font-semibold mt-0.5 tabular-nums',
                          m.isCurrentMonth ? 'text-slate-200' : 'text-slate-400'
                        )}
                      >
                        {m.activeDays} hari aktif jualan • {m.qty} pcs terjual
                      </p>
                    </div>

                    {m.vsPrevPct !== null && (
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-black border shrink-0 tabular-nums',
                          m.vsPrevPct >= 0
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        )}
                      >
                        {m.vsPrevPct >= 0 ? (
                          <TrendingUp className="w-3 h-3" />
                        ) : (
                          <TrendingDown className="w-3 h-3" />
                        )}
                        <span>{m.vsPrevPct >= 0 ? `+${m.vsPrevPct}%` : `${m.vsPrevPct}%`} vs bln lalu</span>
                      </span>
                    )}
                  </div>

                  {/* Kotak 3 Metrik Utama */}
                  <div
                    className={cn(
                      'rounded-2xl p-2.5 grid grid-cols-3 gap-2',
                      m.isCurrentMonth
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-900/70 border border-slate-100 dark:border-slate-700/70'
                    )}
                  >
                    <div>
                      <p className="text-[8.5px] font-bold text-slate-400 uppercase">OMZET PENJUALAN</p>
                      <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
                        {formatRupiah(m.omset).replace(',00', '')}
                      </p>
                    </div>
                    <div>
                      <p className="text-[8.5px] font-bold text-slate-400 uppercase">RATA-RATA / HARI</p>
                      <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tabular-nums mt-0.5 truncate">
                        {formatRupiah(m.avgPerDay).replace(',00', '')}
                      </p>
                    </div>
                    <div>
                      <p className="text-[8.5px] font-bold text-slate-400 uppercase">LABA &amp; MARGIN</p>
                      <p className="text-xs sm:text-sm font-black text-indigo-600 dark:text-indigo-400 tabular-nums mt-0.5 truncate">
                        {m.marginPct}%
                      </p>
                      <p className="text-[9px] font-bold text-emerald-600 tabular-nums truncate">
                        {formatRupiah(m.laba).replace(',00', '')}
                      </p>
                    </div>
                  </div>

                  {/* Baris Tunai / QRIS + Tombol Lihat Rincian Harian */}
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <div className={cn('font-bold tabular-nums flex items-center gap-1.5 flex-wrap', m.isCurrentMonth ? 'text-slate-100' : 'text-slate-600 dark:text-slate-300')}>
                      <span>
                        Tunai:{' '}
                        <strong className={m.isCurrentMonth ? 'text-emerald-300' : 'text-emerald-600 dark:text-emerald-400'}>
                          {formatRupiah(m.tunai).replace(',00', '')}
                        </strong>
                      </span>
                      <span className="opacity-50">•</span>
                      <span>
                        QRIS:{' '}
                        <strong className={m.isCurrentMonth ? 'text-sky-200' : 'text-sky-600 dark:text-sky-400'}>
                          {formatRupiah(m.qris).replace(',00', '')}
                        </strong>
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={m.days.length === 0}
                      onClick={() =>
                        setExpandedMonths(prev => ({ ...prev, [m.monthKey]: !prev[m.monthKey] }))
                      }
                      className={cn(
                        'inline-flex items-center gap-1 text-[10px] font-black cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed shrink-0',
                        m.isCurrentMonth ? 'text-sky-200 hover:text-white' : 'text-blue-600 dark:text-blue-400 hover:underline'
                      )}
                    >
                      <span>{isExpanded ? 'Tutup Rincian' : `Lihat ${m.days.length} Tanggal`}</span>
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>

                  {/* Daftar Rincian Harian Saat Di-Expand (Bisa Diklik untuk Detail Hari Itu) */}
                  {isExpanded && m.days.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700 space-y-1.5">
                      <p
                        className={cn(
                          'text-[9.5px] font-black uppercase tracking-wider',
                          m.isCurrentMonth ? 'text-slate-200' : 'text-slate-500'
                        )}
                      >
                        AKTIVITAS HARIAN {m.title.toUpperCase()} (KLIK TANGGAL UNTUK RINCIAN):
                      </p>
                      <div className="space-y-1.5 max-h-64 overflow-y-auto pr-0.5">
                        {m.days.map(day => (
                          <button
                            key={day.date}
                            type="button"
                            onClick={() => setSelectedDayDetail(day)}
                            className="w-full text-left bg-white dark:bg-slate-900/70 hover:bg-indigo-50/70 dark:hover:bg-slate-700/50 border border-slate-200/90 dark:border-slate-700 rounded-xl px-3 py-2 flex items-center justify-between gap-2 transition cursor-pointer"
                          >
                            <div className="min-w-0">
                              <p className="text-[11px] font-black text-slate-900 dark:text-white">
                                {formatDateShortId(day.date)}
                              </p>
                              <p className="text-[9px] font-semibold text-slate-400 tabular-nums">
                                Laba {formatRupiah(day.laba).replace(',00', '')} • Cash {day.cashPcs} • QRIS {day.qrisPcs}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <div className="text-right tabular-nums">
                                <span className="text-[11.5px] font-black text-slate-900 dark:text-white">
                                  {formatRupiah(day.omset).replace(',00', '')}
                                </span>
                                <span className="ml-1.5 text-[9.5px] font-bold text-slate-400">
                                  {day.qty} pcs
                                </span>
                              </div>
                              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* POPUP RINCIAN DETAIL PENJUALAN TANGGAL TERPILIH */}
      {selectedDayDetail && (
        <div
          className="fixed inset-0 z-[130] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setSelectedDayDetail(null)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-md h-[90vh] max-h-[90vh] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="px-4 py-3.5 bg-gradient-to-r from-blue-600 to-indigo-700 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <p className="text-[9.5px] font-bold text-blue-100 uppercase tracking-wider">Rincian Penjualan Harian</p>
                <h4 className="text-xs font-black truncate mt-0.5">{formatDateFullId(selectedDayDetail.date)}</h4>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDayDetail(null)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Tutup rincian harian"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 overflow-y-auto space-y-2.5 flex-1">
              {/* 4 KPI Harian */}
              <div className="grid grid-cols-2 gap-1.5 text-center">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 p-2">
                  <p className="text-[8.5px] font-bold uppercase text-slate-400">Omset</p>
                  <p className="text-xs font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {formatRupiah(selectedDayDetail.omset).replace(',00', '')}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 p-2">
                  <p className="text-[8.5px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Laba</p>
                  <p className="text-xs font-black text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                    {formatRupiah(selectedDayDetail.laba).replace(',00', '')}
                  </p>
                </div>
                <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-2">
                  <p className="text-[8.5px] font-bold uppercase text-amber-700 dark:text-amber-300 inline-flex items-center justify-center gap-1">
                    <Banknote className="w-3 h-3" /> Tunai ({selectedDayDetail.cashPcs})
                  </p>
                  <p className="text-xs font-black text-amber-700 dark:text-amber-300 tabular-nums mt-0.5">
                    {formatRupiah(selectedDayDetail.tunai).replace(',00', '')}
                  </p>
                </div>
                <div className="rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 p-2">
                  <p className="text-[8.5px] font-bold uppercase text-sky-700 dark:text-sky-300 inline-flex items-center justify-center gap-1">
                    <QrCode className="w-3 h-3" /> QRIS ({selectedDayDetail.qrisPcs})
                  </p>
                  <p className="text-xs font-black text-sky-700 dark:text-sky-300 tabular-nums mt-0.5">
                    {formatRupiah(selectedDayDetail.qris).replace(',00', '')}
                  </p>
                </div>
              </div>

              {/* Daftar Shift Closing Hari Itu */}
              {selectedDayDetail.closings.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                    Shift Closing ({selectedDayDetail.closings.length})
                  </p>
                  <div className="space-y-1">
                    {selectedDayDetail.closings.map(c => (
                      <div
                        key={c.id}
                        className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 px-3 py-2 flex items-center justify-between gap-2 text-[10.5px]"
                      >
                        <div className="min-w-0">
                          <p className="font-black text-slate-900 dark:text-white truncate">{c.shiftName}</p>
                          <p className="text-[9px] text-slate-500 truncate">
                            {c.cashierFromName} → {c.cashierToName}
                          </p>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <p className="font-black text-slate-900 dark:text-white">{formatRupiah(c.totalOmset).replace(',00', '')}</p>
                          <p className="text-[9px] font-bold text-emerald-600">{c.totalSoldPcs} pcs • Laba {formatRupiah(c.totalLabaBersih).replace(',00', '')}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Daftar Produk Terjual Hari Itu */}
              <div className="space-y-1.5">
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                  Rincian Produk Terjual ({selectedDayDetail.products.length} item • {selectedDayDetail.qty} pcs)
                </p>
                {selectedDayDetail.products.length === 0 ? (
                  <p className="text-center py-4 text-xs font-semibold text-slate-400">
                    Tidak ada rincian produk pada tanggal ini.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-700/60 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
                    {selectedDayDetail.products.map(p => (
                      <div key={p.productId} className="px-3 py-2 flex items-center justify-between gap-2 text-[10.5px] bg-white dark:bg-slate-800">
                        <div className="flex items-center gap-2 min-w-0">
                          <ProviderLogo operator={p.operator} productName={p.productName} size="xs" />
                          <div className="min-w-0">
                            <p className="font-black text-slate-900 dark:text-white truncate">{p.productName}</p>
                            <p className="text-[9px] text-slate-400 tabular-nums">
                              Cash {p.cashPcs} • QRIS {p.qrisPcs} • Laba {formatRupiah(p.laba).replace(',00', '')}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <p className="font-black text-slate-900 dark:text-white">{formatRupiah(p.omset).replace(',00', '')}</p>
                          <p className="text-[9px] font-bold text-blue-600 dark:text-blue-400">{p.qty} pcs</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* POPUP RINCIAN ARUS KAS PER SHIFT (SERAGAM MAX-W-MD & KOMPAK) */}
      {showShiftModal && (
        <div
          className="fixed inset-0 z-[130] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setShowShiftModal(false)}
        >
          <div
            onClick={e => e.stopPropagation()}
            className="w-full max-w-md max-h-[88vh] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header Ringkas */}
            <div className="px-4 py-3.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <p className="text-[9.5px] font-bold text-amber-50 uppercase tracking-wider">
                  Rincian Arus Kas per Shift
                </p>
                <h4 className="text-xs font-black truncate mt-0.5">
                  {periodLabel} • {selectedCashier === 'Semua' ? 'Semua Kasir' : selectedCashier}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowShiftModal(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Tutup rincian shift"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter Chip Kategori Shift Ramping */}
            <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/50 flex items-center gap-1 overflow-x-auto hide-scrollbar shrink-0">
              <button
                type="button"
                onClick={() => setShiftPopupFilter('all')}
                className={cn(
                  'px-2 py-0.5 rounded-full text-[9px] font-black whitespace-nowrap border cursor-pointer transition',
                  shiftPopupFilter === 'all'
                    ? 'bg-amber-600 border-amber-600 text-white'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                )}
              >
                Semua
              </button>
              {shiftBreakdown.map(s => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setShiftPopupFilter(s.id)}
                  className={cn(
                    'px-2 py-0.5 rounded-full text-[9px] font-black whitespace-nowrap border cursor-pointer transition',
                    shiftPopupFilter === s.id
                      ? 'bg-amber-600 border-amber-600 text-white'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  )}
                >
                  {s.id === 'shift1'
                    ? 'Shift 1'
                    : s.id === 'shift2'
                      ? 'Shift 2'
                      : s.id === 'shift3'
                        ? 'Shift 3+'
                        : s.id === 'susulan'
                          ? 'Susulan'
                          : 'QRIS Aktif'}
                  {s.count > 0 ? ` (${s.count})` : ''}
                </button>
              ))}
            </div>

            {/* Body Detail Shift (Padat & Pas di Layar HP Tanpa Scroll Samping) */}
            <div className="p-3 overflow-y-auto space-y-2">
              {shiftBreakdown
                .filter(s => shiftPopupFilter === 'all' || s.id === shiftPopupFilter)
                .map(s => {
                  // Saat mode 'Semua', shift yang masih 0x cukup tampil 1 baris tipis agar tidak makan tempat
                  if (shiftPopupFilter === 'all' && s.count === 0) {
                    return (
                      <div
                        key={s.id}
                        className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30 px-2.5 py-1.5 flex items-center justify-between gap-2 opacity-65"
                      >
                        <span className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300 truncate">
                          {s.label}
                        </span>
                        <span className="text-[9.5px] font-bold text-slate-400 shrink-0 tabular-nums">
                          0x • 0 pcs • Rp 0 • Klop (0)
                        </span>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={s.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 p-2.5 space-y-2 shadow-2xs"
                    >
                      {/* Judul Shift + Kasir + Status */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                          <h5 className="text-[11px] font-black text-slate-900 dark:text-white truncate">
                            {s.label}
                          </h5>
                          {s.cashiers.length > 0 && (
                            <span className="px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[8.5px] font-bold truncate max-w-[130px]">
                              {s.cashiers.join(', ')}
                            </span>
                          )}
                        </div>
                        <span
                          className={cn(
                            'px-1.5 py-0.5 rounded-md text-[8.5px] font-black shrink-0 tabular-nums',
                            s.diff === 0
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                          )}
                        >
                          {s.diff === 0
                            ? 'Klop (0)'
                            : `${s.diff > 0 ? '+' : ''}${formatRupiah(s.diff).replace(',00', '')}`}
                        </span>
                      </div>

                      {/* Strip Statistik Ramping 2 Baris x 3 Kolom */}
                      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/60 overflow-hidden divide-y divide-slate-200 dark:divide-slate-700">
                        <div className="grid grid-cols-3 divide-x divide-slate-200 dark:divide-slate-700">
                          <div className="px-2 py-1">
                            <p className="text-[7.5px] font-bold text-slate-400 uppercase">Jumlah</p>
                            <p className="text-[10.5px] font-black text-slate-900 dark:text-white tabular-nums">
                              {s.count}x
                            </p>
                          </div>
                          <div className="px-2 py-1">
                            <p className="text-[7.5px] font-bold text-slate-400 uppercase">Terjual</p>
                            <p className="text-[10.5px] font-black text-slate-900 dark:text-white tabular-nums">
                              {s.qty} pcs
                            </p>
                          </div>
                          <div className="px-2 py-1">
                            <p className="text-[7.5px] font-bold text-slate-400 uppercase">Selisih</p>
                            <p
                              className={cn(
                                'text-[10px] font-black tabular-nums truncate',
                                s.diff === 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                              )}
                            >
                              {s.diff === 0
                                ? 'Klop (0)'
                                : `${s.diff > 0 ? '+' : ''}${formatRupiah(s.diff).replace(',00', '')}`}
                            </p>
                          </div>
                        </div>
                        <div className="grid grid-cols-3 divide-x divide-slate-200 dark:divide-slate-700">
                          <div className="px-2 py-1">
                            <p className="text-[7.5px] font-bold text-emerald-600 dark:text-emerald-400 uppercase">Cash Laci</p>
                            <p className="text-[10px] font-black text-emerald-700 dark:text-emerald-300 tabular-nums truncate">
                              {formatRupiah(s.cash).replace(',00', '')}
                            </p>
                          </div>
                          <div className="px-2 py-1">
                            <p className="text-[7.5px] font-bold text-sky-600 dark:text-sky-400 uppercase">QRIS</p>
                            <p className="text-[10px] font-black text-sky-700 dark:text-sky-300 tabular-nums truncate">
                              {formatRupiah(s.qris).replace(',00', '')}
                            </p>
                          </div>
                          <div className="px-2 py-1 bg-amber-50/60 dark:bg-amber-950/25">
                            <p className="text-[7.5px] font-bold text-amber-700 dark:text-amber-300 uppercase">Total Omset</p>
                            <p className="text-[10px] font-black text-slate-900 dark:text-white tabular-nums truncate">
                              {formatRupiah(s.omset).replace(',00', '')}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Rincian Per Kasir (Jika Lebih Dari 1 Kasir) */}
                      {s.cashierRows.length > 1 && (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 overflow-hidden">
                          {s.cashierRows.map(kr => (
                            <div key={kr.name} className="px-2 py-1 flex items-center justify-between gap-2 text-[9.5px]">
                              <span className="font-bold text-slate-700 dark:text-slate-200 truncate">
                                {kr.name} <span className="text-slate-400 font-semibold">({kr.qty} pcs)</span>
                              </span>
                              <span className="font-black text-slate-900 dark:text-white shrink-0 tabular-nums">
                                {formatRupiah(kr.omset).replace(',00', '')}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Daftar Transaksi / Closing Ringkas */}
                      {(s.closings.length > 0 || s.susulanSales.length > 0 || s.qrisList.length > 0) && (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-100 dark:border-slate-800 overflow-hidden max-h-40 overflow-y-auto">
                          {s.closings.map(c => (
                            <div key={c.id} className="px-2 py-1 flex items-center justify-between gap-2 text-[9.5px] bg-slate-50/50 dark:bg-slate-900/40">
                              <div className="min-w-0">
                                <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                                  {c.date} • {c.cashierFromName} → {c.cashierToName}
                                </p>
                                <p className="text-[8.5px] text-slate-400 tabular-nums">
                                  {c.totalSoldPcs} pcs • Cash {formatRupiah(c.cashExpected).replace(',00', '')} • QRIS {formatRupiah(c.qrisAmount).replace(',00', '')}
                                </p>
                              </div>
                              <span className="font-black text-slate-900 dark:text-white shrink-0 tabular-nums">
                                {formatRupiah(c.totalOmset).replace(',00', '')}
                              </span>
                            </div>
                          ))}

                          {s.susulanSales.map(item => (
                            <div key={item.id} className="px-2 py-1 flex items-center justify-between gap-2 text-[9.5px] bg-slate-50/50 dark:bg-slate-900/40">
                              <div className="min-w-0">
                                <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                                  {item.qty}x {item.productName}
                                </p>
                                <p className="text-[8.5px] text-slate-400">
                                  {item.date} • {item.cashierName} • {item.paymentMethod}
                                </p>
                              </div>
                              <span className="font-black text-slate-900 dark:text-white shrink-0 tabular-nums">
                                {formatRupiah(item.totalAmount).replace(',00', '')}
                              </span>
                            </div>
                          ))}

                          {s.qrisList.map(q => {
                            const qTime = (() => {
                              try {
                                return new Date(q.timestamp).toLocaleTimeString('id-ID', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                });
                              } catch {
                                return '';
                              }
                            })();
                            return (
                              <div key={q.id} className="px-2 py-1 flex items-center justify-between gap-2 text-[9.5px] bg-sky-50/50 dark:bg-sky-950/25">
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                                    {q.qty}x {q.productName}
                                  </p>
                                  <p className="text-[8.5px] text-slate-400">
                                    {q.date}{qTime ? ` • ${qTime}` : ''} • {q.cashierName}
                                  </p>
                                </div>
                                <span className="font-black text-sky-700 dark:text-sky-300 shrink-0 tabular-nums">
                                  {formatRupiah(q.totalAmount).replace(',00', '')}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {s.count === 0 && (
                        <p className="text-center py-2 text-[10px] font-semibold text-slate-400">
                          Belum ada transaksi pada shift ini ({periodLabel}).
                        </p>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PaketDataLaporanTab;
