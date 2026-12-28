import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Box,
  ClipboardCheck,
  Layers,
  QrCode,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { cn, formatRupiah, getLocalDateString } from '../../../lib/utils';
import PaketDataDateRangeFilter, {
  formatPaketDataDateRangeLabel,
  matchPaketDataDateRange,
  type PaketDataDateRangeValue,
} from './PaketDataDateRangeFilter';
import type { PaketDataAuditCategory, PaketDataAuditLog } from '../types';

interface PaketDataNotifikasiTabProps {
  logs: PaketDataAuditLog[];
}

const CATEGORY_CHIPS: { id: 'semua' | 'audit_loss' | PaketDataAuditCategory; label: string }[] = [
  { id: 'semua', label: 'Semua' },
  { id: 'audit_loss', label: 'Hilang / Rugi' },
  { id: 'produk', label: 'Produk' },
  { id: 'stok', label: 'Stok & Revisi' },
  { id: 'closing', label: 'Closing Shift' },
  { id: 'qris', label: 'QRIS' },
  { id: 'susulan', label: 'Susulan' },
  { id: 'alert', label: 'Stok Kritis' },
];

export const PaketDataNotifikasiTab: React.FC<PaketDataNotifikasiTabProps> = ({
  logs,
}) => {
  const todayStr = getLocalDateString();
  const [selectedCategory, setSelectedCategory] = useState<'semua' | 'audit_loss' | PaketDataAuditCategory>('semua');
  const [dateRange, setDateRange] = useState<PaketDataDateRangeValue>({
    mode: 'today',
    startDate: todayStr,
    endDate: todayStr,
  });
  const [searchQuery, setSearchQuery] = useState('');

  const logsInRange = useMemo(
    () => logs.filter(log => matchPaketDataDateRange(log.date, dateRange, todayStr)),
    [logs, dateRange, todayStr]
  );

  const auditLossStats = useMemo(() => {
    let lossCount = 0;
    let totalLossRupiah = 0;
    let totalLossPcs = 0;
    logsInRange.forEach(log => {
      const isAuditLoss =
        log.metadata?.reasonType === 'audit_loss' ||
        log.title.startsWith('[Audit Hilang/Rusak]');
      if (!isAuditLoss) return;
      lossCount += 1;
      const absDelta = log.metadata?.delta && log.metadata.delta < 0 ? Math.abs(log.metadata.delta) : 0;
      totalLossPcs += absDelta;
      const lossAmt =
        log.metadata?.lossAmount ??
        (absDelta > 0 && log.metadata?.unitCost ? absDelta * log.metadata.unitCost : 0);
      totalLossRupiah += lossAmt;
    });
    return { lossCount, totalLossRupiah, totalLossPcs };
  }, [logsInRange]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logsInRange.filter(log => {
      const isAuditLoss =
        log.metadata?.reasonType === 'audit_loss' ||
        log.title.startsWith('[Audit Hilang/Rusak]');
      if (selectedCategory === 'audit_loss') {
        if (!isAuditLoss) return false;
      } else if (selectedCategory !== 'semua' && log.category !== selectedCategory) {
        return false;
      }
      if (
        q &&
        !log.title.toLowerCase().includes(q) &&
        !log.detail.toLowerCase().includes(q) &&
        !log.actorName.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [logsInRange, selectedCategory, searchQuery]);

  const getBadgeStyle = (category: PaketDataAuditCategory) => {
    switch (category) {
      case 'produk':
        return {
          bg: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-900/40 dark:text-indigo-300 dark:border-indigo-700/60',
          icon: Box,
          tag: 'Produk',
        };
      case 'stok':
        return {
          bg: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-700/60',
          icon: Layers,
          tag: 'Stok',
        };
      case 'closing':
        return {
          bg: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700/60',
          icon: ClipboardCheck,
          tag: 'Closing',
        };
      case 'qris':
        return {
          bg: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-900/40 dark:text-sky-300 dark:border-sky-700/60',
          icon: QrCode,
          tag: 'QRIS',
        };
      case 'susulan':
        return {
          bg: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700/60',
          icon: Bell,
          tag: 'Susulan',
        };
      case 'alert':
        return {
          bg: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/40 dark:text-rose-300 dark:border-rose-700/60',
          icon: AlertTriangle,
          tag: 'Stok Kritis',
        };
    }
  };

  return (
    <div className="space-y-2.5 pb-6">
      {/* Filter Bar: Selalu 1 Baris (Hari Ini + Filter Tanggal Popup + Cari) untuk HP & Tablet */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-2 space-y-2 shadow-xs">
        <div className="flex items-center gap-1.5 flex-nowrap">
          <PaketDataDateRangeFilter value={dateRange} onChange={setDateRange} />

          <div className="relative flex-1 min-w-0">
            <Search className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari log / produk..."
              className="w-full min-w-0 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-6 sm:pl-7 pr-2 py-1 sm:py-1.5 text-[10px] sm:text-[10.5px] font-bold text-slate-800 dark:text-white outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {/* Chip Kategori Log */}
        <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar pb-0.5">
          {CATEGORY_CHIPS.map(chip => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setSelectedCategory(chip.id)}
              className={cn(
                'px-2.5 py-1 rounded-full text-[9.5px] font-black whitespace-nowrap border cursor-pointer transition-all',
                selectedCategory === chip.id
                  ? chip.id === 'audit_loss'
                    ? 'bg-rose-600 border-rose-600 text-white shadow-2xs'
                    : 'bg-blue-600 border-blue-600 text-white shadow-2xs'
                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-300'
              )}
            >
              {chip.label}
              {chip.id === 'audit_loss' && auditLossStats.lossCount > 0 && ` (${auditLossStats.lossCount})`}
            </button>
          ))}
        </div>
      </div>

      {/* Ringkasan Potensi Rugi Audit Stok */}
      {auditLossStats.lossCount > 0 && (
        <div className="bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-800/70 rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2 shadow-2xs">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[10.5px] font-black text-rose-900 dark:text-rose-100 uppercase">
                Audit Pengurangan / Hilang ({auditLossStats.lossCount} Kejadian • {auditLossStats.totalLossPcs} pcs)
              </p>
              <p className="text-[9.5px] font-semibold text-rose-700 dark:text-rose-300 truncate">
                Pemisahan audit rugi agar tidak tercampur dengan penjualan
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[8.5px] font-bold text-rose-500 uppercase">Potensi Rugi</p>
            <p className="text-xs sm:text-sm font-black text-rose-700 dark:text-rose-300 tabular-nums">
              {formatRupiah(auditLossStats.totalLossRupiah).replace(',00', '')}
            </p>
          </div>
        </div>
      )}

      {/* Daftar Log Audit */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 space-y-2 shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-2">
          <h3 className="text-[11px] font-black text-slate-900 dark:text-white uppercase">
            Audit Log Aktivitas ({filteredLogs.length})
          </h3>
          <span className="text-[9.5px] font-semibold text-slate-400">
            {formatPaketDataDateRangeLabel(dateRange, todayStr)}
          </span>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="py-8 text-center">
            <Bell className="w-7 h-7 text-slate-300 mx-auto mb-1.5" />
            <p className="text-xs font-bold text-slate-400">Tidak ada log aktivitas untuk filter ini</p>
          </div>
        ) : (
          <div className="space-y-1.5">
            {filteredLogs.map(log => {
              const badge = getBadgeStyle(log.category);
              const Icon = badge.icon;
              const isAuditLoss =
                log.metadata?.reasonType === 'audit_loss' ||
                log.title.startsWith('[Audit Hilang/Rusak]');
              const isSaleFix =
                log.metadata?.reasonType === 'sale' ||
                log.title.startsWith('[Koreksi Penjualan]');
              const lossVal =
                log.metadata?.lossAmount ??
                (log.metadata?.delta && log.metadata.delta < 0 && log.metadata?.unitCost
                  ? Math.abs(log.metadata.delta) * log.metadata.unitCost
                  : 0);
              const timeStr = (() => {
                try {
                  return new Date(log.timestamp).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                  });
                } catch {
                  return '';
                }
              })();

              return (
                <div
                  key={log.id}
                  className={cn(
                    'p-2.5 rounded-xl border flex items-start gap-2.5',
                    isAuditLoss
                      ? 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200/80 dark:border-rose-800/60'
                      : 'bg-slate-50/80 dark:bg-slate-900/50 border-slate-100 dark:border-slate-700/60'
                  )}
                >
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[9px] font-black shrink-0 mt-0.5',
                      isAuditLoss
                        ? 'bg-rose-100 text-rose-700 border-rose-300 dark:bg-rose-900/50 dark:text-rose-200 dark:border-rose-700'
                        : isSaleFix
                          ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/40 dark:text-blue-200 dark:border-blue-700'
                          : badge.bg
                    )}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{isAuditLoss ? 'Audit Rugi' : isSaleFix ? 'Koreksi Jual' : badge.tag}</span>
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-black text-slate-900 dark:text-white truncate">{log.title}</p>
                      <span className="text-[9px] font-semibold text-slate-400 shrink-0 tabular-nums">
                        {log.date} • {timeStr}
                      </span>
                    </div>
                    <p className="text-[10.5px] font-medium text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                      {log.detail}
                    </p>
                    {isAuditLoss && lossVal > 0 && (
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-rose-600 text-white text-[9px] font-black tabular-nums">
                        Potensi Rugi Modal: {formatRupiah(lossVal).replace(',00', '')}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default PaketDataNotifikasiTab;

