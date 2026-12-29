import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Box,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Layers,
  QrCode,
  Search,
  ShieldAlert,
  User,
  X,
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
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);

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

  const selectedLogIndex = useMemo(
    () => (selectedLogId ? filteredLogs.findIndex(l => l.id === selectedLogId) : -1),
    [filteredLogs, selectedLogId]
  );
  const selectedLog = selectedLogIndex >= 0 ? filteredLogs[selectedLogIndex] : null;

  useEffect(() => {
    if (!selectedLog) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedLogId(null);
      } else if (e.key === 'ArrowLeft' && selectedLogIndex > 0) {
        e.preventDefault();
        setSelectedLogId(filteredLogs[selectedLogIndex - 1].id);
      } else if (e.key === 'ArrowRight' && selectedLogIndex < filteredLogs.length - 1) {
        e.preventDefault();
        setSelectedLogId(filteredLogs[selectedLogIndex + 1].id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedLog, selectedLogIndex, filteredLogs]);

  const formatLogTime = (timestamp: string) => {
    try {
      return new Date(timestamp).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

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
              const timeStr = formatLogTime(log.timestamp);

              return (
                <button
                  key={log.id}
                  type="button"
                  onClick={() => setSelectedLogId(log.id)}
                  className={cn(
                    'w-full text-left p-2.5 rounded-xl border flex items-start gap-2.5 cursor-pointer transition-all active:scale-[0.995]',
                    isAuditLoss
                      ? 'bg-rose-50/60 dark:bg-rose-950/20 border-rose-200/80 dark:border-rose-800/60 hover:border-rose-400'
                      : 'bg-slate-50/80 dark:bg-slate-900/50 border-slate-100 dark:border-slate-700/60 hover:border-blue-300 dark:hover:border-blue-600 hover:bg-blue-50/30 dark:hover:bg-slate-900'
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
                    <p className="text-[10.5px] font-medium text-slate-600 dark:text-slate-300 mt-0.5 leading-snug line-clamp-2">
                      {log.detail}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                        {isAuditLoss && lossVal > 0 && (
                          <span className="inline-block px-2 py-0.5 rounded-md bg-rose-600 text-white text-[9px] font-black tabular-nums">
                            Potensi Rugi Modal: {formatRupiah(lossVal).replace(',00', '')}
                          </span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-0.5 text-[9.5px] font-black text-blue-600 dark:text-blue-400 shrink-0">
                        Rincian
                        <ChevronRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Popup Rincian Notifikasi (Full Text & Metadata) */}
      {selectedLog && (() => {
        const badge = getBadgeStyle(selectedLog.category);
        const Icon = badge.icon;
        const isAuditLoss =
          selectedLog.metadata?.reasonType === 'audit_loss' ||
          selectedLog.title.startsWith('[Audit Hilang/Rusak]');
        const isSaleFix =
          selectedLog.metadata?.reasonType === 'sale' ||
          selectedLog.title.startsWith('[Koreksi Penjualan]');
        const lossVal =
          selectedLog.metadata?.lossAmount ??
          (selectedLog.metadata?.delta && selectedLog.metadata.delta < 0 && selectedLog.metadata?.unitCost
            ? Math.abs(selectedLog.metadata.delta) * selectedLog.metadata.unitCost
            : 0);
        const meta = selectedLog.metadata;
        const hasStockMeta =
          meta &&
          (meta.oldStock !== undefined ||
            meta.newStock !== undefined ||
            meta.delta !== undefined ||
            meta.unitCost !== undefined ||
            meta.unitPrice !== undefined ||
            lossVal > 0);
        const timeStr = formatLogTime(selectedLog.timestamp);

        return (
          <div
            className="fixed inset-0 z-[130] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
            onClick={() => setSelectedLogId(null)}
          >
            <div
              className="w-full max-w-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header Modal */}
              <div className="bg-gradient-to-r from-slate-800 to-slate-900 px-4 py-3.5 flex items-start justify-between gap-2 text-white shrink-0">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider shrink-0',
                        isAuditLoss
                          ? 'bg-rose-500 text-white'
                          : isSaleFix
                            ? 'bg-blue-500 text-white'
                            : 'bg-white/20 text-white'
                      )}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{isAuditLoss ? 'Audit Rugi' : isSaleFix ? 'Koreksi Jual' : badge.tag}</span>
                    </span>
                    <span className="text-[9.5px] font-bold text-slate-300 uppercase tracking-wider">
                      Notifikasi Aktivitas
                    </span>
                  </div>
                  <h4 className="text-xs font-black text-white leading-snug break-words mt-1.5">
                    {selectedLog.title}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLogId(null)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white shrink-0 cursor-pointer"
                  aria-label="Tutup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Body Modal */}
              <div className="p-4 space-y-3 overflow-y-auto">
                {/* Info Waktu & Pelaku */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700/70 px-3 py-2">
                    <p className="text-[9px] font-bold text-slate-400 uppercase flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Tanggal & Jam
                    </p>
                    <p className="text-[11px] font-black text-slate-800 dark:text-slate-100 mt-0.5 tabular-nums">
                      {selectedLog.date}{timeStr ? ` • ${timeStr}` : ''}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700/70 px-3 py-2">
                    <p className="text-[9px] font-bold text-slate-400 uppercase flex items-center gap-1">
                      <User className="w-3 h-3" />
                      Dilakukan Oleh
                    </p>
                    <p className="text-[11px] font-black text-slate-800 dark:text-slate-100 mt-0.5 truncate">
                      {selectedLog.actorName || '-'}
                    </p>
                  </div>
                </div>

                {/* Isi Teks Lengkap */}
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 p-3">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[9.5px] font-black text-slate-400 uppercase tracking-wider">
                      Keterangan Lengkap
                    </span>
                    {meta?.isHighRisk && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-black uppercase">
                        Perlu Perhatian
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
                    {selectedLog.detail}
                  </p>
                </div>

                {/* Detail Metadata Stok / Nominal Jika Ada */}
                {hasStockMeta && meta && (
                  <div className="rounded-2xl bg-blue-50/60 dark:bg-slate-800/80 border border-blue-100 dark:border-slate-700 p-3 space-y-2">
                    <p className="text-[9.5px] font-black text-blue-700 dark:text-blue-300 uppercase tracking-wider">
                      Rincian Perubahan Data
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {meta.oldStock !== undefined && (
                        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 px-2.5 py-1.5">
                          <p className="text-[8.5px] font-bold text-slate-400 uppercase">Stok Awal</p>
                          <p className="text-xs font-black text-slate-800 dark:text-white tabular-nums">
                            {meta.oldStock} pcs
                          </p>
                        </div>
                      )}
                      {meta.newStock !== undefined && (
                        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 px-2.5 py-1.5">
                          <p className="text-[8.5px] font-bold text-slate-400 uppercase">Stok Baru</p>
                          <p className="text-xs font-black text-slate-800 dark:text-white tabular-nums">
                            {meta.newStock} pcs
                          </p>
                        </div>
                      )}
                      {meta.delta !== undefined && (
                        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 px-2.5 py-1.5">
                          <p className="text-[8.5px] font-bold text-slate-400 uppercase">Selisih</p>
                          <p
                            className={cn(
                              'text-xs font-black tabular-nums',
                              meta.delta > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : meta.delta < 0
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-slate-700 dark:text-slate-200'
                            )}
                          >
                            {meta.delta > 0 ? `+${meta.delta}` : meta.delta} pcs
                          </p>
                        </div>
                      )}
                      {meta.unitCost !== undefined && meta.unitCost > 0 && (
                        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 px-2.5 py-1.5">
                          <p className="text-[8.5px] font-bold text-slate-400 uppercase">Harga Modal</p>
                          <p className="text-[11px] font-black text-slate-800 dark:text-white tabular-nums">
                            {formatRupiah(meta.unitCost).replace(',00', '')}
                          </p>
                        </div>
                      )}
                      {meta.unitPrice !== undefined && meta.unitPrice > 0 && (
                        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 px-2.5 py-1.5">
                          <p className="text-[8.5px] font-bold text-slate-400 uppercase">Harga Jual</p>
                          <p className="text-[11px] font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                            {formatRupiah(meta.unitPrice).replace(',00', '')}
                          </p>
                        </div>
                      )}
                    </div>
                    {isAuditLoss && lossVal > 0 && (
                      <div className="rounded-xl bg-rose-600 text-white px-3 py-2 flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase">Potensi Rugi Modal</span>
                        <span className="text-xs font-black tabular-nums">
                          {formatRupiah(lossVal).replace(',00', '')}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Footer Navigasi Sebelumnya / Berikutnya */}
              <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={selectedLogIndex <= 0}
                  onClick={() => {
                    if (selectedLogIndex > 0) {
                      setSelectedLogId(filteredLogs[selectedLogIndex - 1].id);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10.5px] font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Sebelumnya
                </button>
                <span className="text-[10px] font-black text-slate-500 tabular-nums">
                  {selectedLogIndex + 1} / {filteredLogs.length}
                </span>
                <button
                  type="button"
                  disabled={selectedLogIndex >= filteredLogs.length - 1}
                  onClick={() => {
                    if (selectedLogIndex < filteredLogs.length - 1) {
                      setSelectedLogId(filteredLogs[selectedLogIndex + 1].id);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[10.5px] font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  Berikutnya
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default PaketDataNotifikasiTab;

