import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  BarChart3,
  Check,
  Clock,
  Copy,
  Download,
  Flame,
  Layers,
  Share2,
  Snowflake,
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
  const [dateRange, setDateRange] = useState<PaketDataDateRangeValue>({
    mode: 'today',
    startDate: todayStr,
    endDate: todayStr,
  });
  const [deadStockWindowDays, setDeadStockWindowDays] = useState<14 | 30>(14);
  const [copiedWa, setCopiedWa] = useState(false);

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
    const groups = {
      shift1: { label: 'Shift 1 (Pagi)', count: 0, qty: 0, cash: 0, qris: 0, omset: 0, diff: 0 },
      shift2: { label: 'Shift 2 (Siang)', count: 0, qty: 0, cash: 0, qris: 0, omset: 0, diff: 0 },
      shift3: { label: 'Shift 3+ (Malam / Lanjutan)', count: 0, qty: 0, cash: 0, qris: 0, omset: 0, diff: 0 },
      susulan: { label: 'Jual Susulan Pasca Closing', count: 0, qty: 0, cash: 0, qris: 0, omset: 0, diff: 0 },
      liveQris: { label: 'QRIS Shift Berjalan (Belum Closing)', count: 0, qty: 0, cash: 0, qris: 0, omset: 0, diff: 0 },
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
    });

    filteredSusulan.forEach(s => {
      groups.susulan.count += 1;
      groups.susulan.qty += s.qty;
      if (s.paymentMethod === 'QRIS') groups.susulan.qris += s.totalAmount;
      else groups.susulan.cash += s.totalAmount;
      groups.susulan.omset += s.totalAmount;
    });

    filteredLiveQris.forEach(q => {
      groups.liveQris.count += 1;
      groups.liveQris.qty += q.qty;
      groups.liveQris.qris += q.totalAmount;
      groups.liveQris.omset += q.totalAmount;
    });

    return Object.values(groups);
  }, [filteredClosings, filteredSusulan, filteredLiveQris]);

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

      {/* BLOK 2: ANALISIS ARUS KAS PER SHIFT */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-xs space-y-2">
        <div className="flex items-center gap-1.5">
          <Clock className="w-4 h-4 text-amber-600" />
          <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase">
            2. Analisis Arus Kas per Shift (Cash vs QRIS)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[10.5px]">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-700 text-[9px] font-black text-slate-500 uppercase">
                <th className="px-2.5 py-2">Kategori Shift</th>
                <th className="px-2 py-2 text-center">Jumlah</th>
                <th className="px-2 py-2 text-center">Terjual</th>
                <th className="px-2 py-2 text-right">Cash Laci</th>
                <th className="px-2 py-2 text-right">QRIS Non-Tunai</th>
                <th className="px-2 py-2 text-right">Total Omset</th>
                <th className="px-2.5 py-2 text-right">Selisih Shift</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
              {shiftBreakdown.map(s => (
                <tr key={s.label} className={cn(s.count === 0 && 'opacity-50')}>
                  <td className="px-2.5 py-2 font-black text-slate-800 dark:text-white">{s.label}</td>
                  <td className="px-2 py-2 text-center font-bold tabular-nums">{s.count}x</td>
                  <td className="px-2 py-2 text-center font-bold tabular-nums">{s.qty} pcs</td>
                  <td className="px-2 py-2 text-right font-bold text-emerald-700 dark:text-emerald-300 tabular-nums whitespace-nowrap">
                    {formatRupiah(s.cash).replace(',00', '')}
                  </td>
                  <td className="px-2 py-2 text-right font-bold text-sky-700 dark:text-sky-300 tabular-nums whitespace-nowrap">
                    {formatRupiah(s.qris).replace(',00', '')}
                  </td>
                  <td className="px-2 py-2 text-right font-black text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                    {formatRupiah(s.omset).replace(',00', '')}
                  </td>
                  <td
                    className={cn(
                      'px-2.5 py-2 text-right font-black tabular-nums whitespace-nowrap',
                      s.diff === 0 ? 'text-emerald-600' : 'text-rose-600'
                    )}
                  >
                    {s.diff === 0 ? 'Klop (0)' : `${s.diff > 0 ? '+' : ''}${formatRupiah(s.diff).replace(',00', '')}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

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
    </div>
  );
};

export default PaketDataLaporanTab;
