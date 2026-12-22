/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Bell, 
  Search, 
  Calendar, 
  Filter, 
  CheckCircle2, 
  AlertCircle, 
  Info, 
  Smartphone, 
  Clock, 
  Trash2, 
  ChevronRight, 
  Inbox, 
  ArrowRight, 
  TrendingDown, 
  TrendingUp, 
  User, 
  ShieldAlert, 
  ArrowUpRight, 
  DollarSign,
  ArrowLeft,
  SlidersHorizontal,
  Package,
  Check,
  RefreshCw,
  PlusCircle,
  MinusCircle
} from 'lucide-react';
import type { LiveNotification, UserRole } from '../types';

interface LogAktivitasTabProps {
  notifications: LiveNotification[];
  userRole: UserRole;
  theme?: 'dark' | 'light';
  postClosingTransactions?: any[];
  onResolvePostClosing?: (ids: string[]) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onNavigate?: (tab: any) => void;
  onBack?: () => void;
}

export default function LogAktivitasTab({ 
  notifications, 
  userRole,
  theme = 'dark',
  postClosingTransactions = [],
  onResolvePostClosing,
  onMarkAllRead,
  onClearAll,
  onNavigate,
  onBack
}: LogAktivitasTabProps) {
  const isLight = theme === 'light';
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<'all' | 'warning' | 'transfer' | 'success' | 'info'>('all');
  const [selectedDate, setSelectedDate] = useState(() => {
    const today = new Date();
    return new Date(today.getTime() - (today.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
  }); // YYYY-MM-DD
  const [showHighRiskOnly, setShowHighRiskOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [filterPascaClosing, setFilterPascaClosing] = useState(false);

  // Helper: cek apakah notif adalah jual cepat (tidak boleh dihapus)
  const isQuickSaleNotif = (n: LiveNotification) => 
    n.type === 'transfer' && (n.title.includes('Penjualan') || n.title.includes('Voucher Digital'));

  // Stats calculation — HANYA HARI INI
  const stats = useMemo(() => {
    const today = new Date();
    const todayStr = new Date(today.getTime() - (today.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
    const todayNotifs = notifications.filter(n => n.timestamp.startsWith(todayStr));
    
    return {
      total: todayNotifs.length,
      unread: todayNotifs.filter(n => !n.isRead).length,
      highRisk: todayNotifs.filter(n => n.metadata?.isHighRisk || n.type === 'warning').length,
      todayCount: todayNotifs.length,
      allTotal: notifications.length,
      potentialLoss: todayNotifs.reduce((sum, n) => {
        if (n.metadata?.reason === 'audit' && n.metadata.delta && n.metadata.delta < 0) {
          return sum + (Math.abs(n.metadata.delta) * (n.metadata.unitPrice || 0));
        }
        return sum;
      }, 0)
    };
  }, [notifications]);

  // Filtering
  const filteredNotifications = useMemo(() => {
    return notifications.filter(n => {
      const matchSearch = n.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          n.message.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (n.metadata?.productName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (n.metadata?.cashierName || '').toLowerCase().includes(searchQuery.toLowerCase());
      const matchType = selectedType === 'all' || n.type === selectedType;
      const matchDate = selectedDate ? n.timestamp.startsWith(selectedDate) : true;
      const matchHighRisk = showHighRiskOnly ? (n.metadata?.isHighRisk || n.type === 'warning') : true;
      return matchSearch && matchType && matchDate && matchHighRisk;
    });
  }, [notifications, searchQuery, selectedType, selectedDate, showHighRiskOnly]);

  // Grouping by Date
  const groupedNotifications = useMemo(() => {
    const groups: Record<string, LiveNotification[]> = {};
    filteredNotifications.forEach(n => {
      const d = new Date(n.timestamp);
      const dateKey = d.toLocaleDateString('id-ID', { 
        weekday: 'long', 
        year: 'numeric', 
        month: 'long', 
        day: 'numeric' 
      });
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(n);
    });
    return Object.entries(groups).sort((a, b) => {
       const timeA = new Date(a[1][0].timestamp).getTime();
       const timeB = new Date(b[1][0].timestamp).getTime();
       return timeB - timeA;
    });
  }, [filteredNotifications]);

  const formatTime = (isoString: string) => {
    return new Date(isoString).toLocaleTimeString('id-ID', { 
      hour: '2-digit', 
      minute: '2-digit'
    });
  };

  const getTypeStyles = (type: string, isHighRisk?: boolean) => {
    if (isHighRisk) {
      return {
        bg: isLight ? 'bg-red-100 text-red-700 border-red-200' : 'bg-red-500/20 text-red-500 font-black dark:text-red-400 border-red-500/40',
        cardBorder: isLight ? 'border-red-300 shadow-xs' : 'border-red-500/40',
        badgeBg: isLight ? 'bg-red-100 text-red-800' : 'bg-red-500/30 text-red-300',
        icon: <ShieldAlert className="w-6 h-6" />
      };
    }
    switch (type) {
      case 'warning':
        return {
          bg: isLight ? 'bg-rose-100 text-rose-700 border-rose-200' : 'bg-rose-500/20 text-rose-500 font-black dark:text-rose-400 border-rose-500/30',
          cardBorder: isLight ? 'border-rose-200 shadow-xs' : 'border-rose-500/30',
          badgeBg: isLight ? 'bg-rose-100 text-rose-800' : 'bg-rose-500/20 text-rose-300',
          icon: <AlertCircle className="w-6 h-6" />
        };
      case 'transfer':
        return {
          bg: isLight ? 'bg-indigo-100 text-indigo-700 border-indigo-200' : 'bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border-indigo-500/30',
          cardBorder: isLight ? 'border-indigo-200 shadow-xs' : 'border-indigo-500/30',
          badgeBg: isLight ? 'bg-indigo-100 text-indigo-800' : 'bg-indigo-500/20 text-indigo-700 dark:text-indigo-300',
          icon: <Smartphone className="w-6 h-6" />
        };
      case 'success':
        return {
          bg: isLight ? 'bg-emerald-100 text-emerald-700 border-emerald-200' : 'bg-emerald-500/20 text-emerald-500 font-black dark:text-emerald-400 border-emerald-500/30',
          cardBorder: isLight ? 'border-emerald-200 shadow-xs' : 'border-emerald-500/30',
          badgeBg: isLight ? 'bg-emerald-100 text-emerald-800' : 'bg-emerald-500/20 text-emerald-300',
          icon: <CheckCircle2 className="w-6 h-6" />
        };
      default:
        return {
          bg: isLight ? 'bg-blue-100 text-blue-700 border-blue-200' : 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
          cardBorder: isLight ? 'border-slate-200 shadow-xs' : 'border-slate-200 dark:border-white/10',
          badgeBg: isLight ? 'bg-slate-100 text-slate-700' : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300',
          icon: <Info className="w-6 h-6" />
        };
    }
  };

  return (
    <div className={`max-w-3xl mx-auto space-y-2.5 pb-28 ${isLight ? 'text-slate-900' : 'text-slate-100'}`} id="notifikasi-page-container">
      {/* Header: compact single row layout */}
      <div className="p-3 rounded-2xl bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 shadow-xs">
        {/* Row 1: icon + title + buttons */}
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/60 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-600 transition cursor-pointer flex items-center justify-center shrink-0"
              title="Kembali ke Beranda"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border border-amber-200/70 dark:border-amber-800/50 flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4" />
          </div>
          <div className="flex-1 min-w-0 leading-tight">
            <h2 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
              Notifikasi &amp; Aktivitas
            </h2>
            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate mt-0.5">
              Pantau penjualan, stok masuk, dan selisih audit
            </p>
          </div>
          {/* Action buttons compact */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onMarkAllRead}
              className="px-2.5 py-1.5 rounded-xl font-bold text-[10px] flex items-center gap-1 transition cursor-pointer border bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border-indigo-200 dark:bg-indigo-500/20 dark:hover:bg-indigo-500/30 dark:text-indigo-300 dark:border-indigo-500/40"
              title="Tandai semua sudah dibaca"
            >
              <Check className="w-3 h-3" />
              Dibaca
            </button>
            <button
              type="button"
              onClick={onClearAll}
              className="px-2.5 py-1.5 rounded-xl font-bold text-[10px] flex items-center gap-1 transition cursor-pointer border bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-500/20 dark:hover:bg-rose-500/30 dark:text-rose-300 dark:border-rose-500/40"
              title="Bersihkan notifikasi"
            >
              <Trash2 className="w-3 h-3" />
              Bersihkan
            </button>
          </div>
        </div>

        {/* Stat cards: 4 compact boxes in 1 row */}
        <div className="grid grid-cols-4 gap-1.5 mt-2.5">
          <button
            type="button"
            onClick={() => { setSelectedType('all'); setShowHighRiskOnly(false); }}
            className="p-2 rounded-xl border flex flex-col items-center justify-center text-center gap-0.5 transition-all active:scale-95 bg-slate-50 hover:bg-slate-100 border-slate-200/80 dark:bg-slate-900/60 dark:hover:bg-slate-800 dark:border-slate-700/70"
          >
            <span className="text-[9.5px] font-bold uppercase tracking-wide leading-none text-slate-500 dark:text-slate-400">Hari Ini</span>
            <span className="text-base sm:text-lg font-black tabular-nums leading-tight text-slate-900 dark:text-white">{stats.todayCount}</span>
          </button>

          <button
            type="button"
            onClick={() => { setSelectedType('warning'); setShowHighRiskOnly(true); }}
            className="p-2 rounded-xl border flex flex-col items-center justify-center text-center gap-0.5 transition-all active:scale-95 bg-rose-50/80 hover:bg-rose-100 border-rose-200 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 dark:border-rose-500/25"
          >
            <span className="text-[9.5px] font-bold uppercase tracking-wide leading-none text-rose-600 dark:text-rose-400">Peringatan</span>
            <span className="text-base sm:text-lg font-black tabular-nums leading-tight text-rose-700 dark:text-rose-300">{stats.highRisk}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedType('all')}
            className="p-2 rounded-xl border flex flex-col items-center justify-center text-center gap-0.5 transition-all active:scale-95 bg-blue-50/80 hover:bg-blue-100 border-blue-200 dark:bg-blue-500/10 dark:hover:bg-blue-500/20 dark:border-blue-500/25"
          >
            <span className="text-[9.5px] font-bold uppercase tracking-wide leading-none text-blue-600 dark:text-blue-400">Blm Dibaca</span>
            <span className="text-base sm:text-lg font-black tabular-nums leading-tight text-blue-700 dark:text-blue-300">{stats.unread}</span>
          </button>

          <button
            type="button"
            onClick={() => setSelectedType('all')}
            className="p-2 rounded-xl border flex flex-col items-center justify-center text-center gap-0.5 transition-all active:scale-95 bg-amber-50/80 hover:bg-amber-100 border-amber-200 dark:bg-amber-500/10 dark:hover:bg-amber-500/20 dark:border-amber-500/25"
          >
            <span className="text-[9.5px] font-bold uppercase tracking-wide leading-none text-amber-600 dark:text-amber-400">Selisih</span>
            <span className="text-sm sm:text-base font-black tabular-nums leading-tight text-amber-800 dark:text-amber-300">
              {stats.potentialLoss > 0 ? `${(stats.potentialLoss/1000).toFixed(0)}K` : 'Rp0'}
            </span>
          </button>
        </div>
      </div>

      {/* SPECIAL BANNER: Penjualan Pasca-Closing */}
      {postClosingTransactions && postClosingTransactions.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-600/50 rounded-2xl p-3.5 shadow-xs relative overflow-hidden">
          <div className="relative z-10">
            <div className="flex items-start justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-4.5 h-4.5" />
                </div>
                <div className="leading-tight">
                  <h3 className="text-xs font-black text-amber-900 dark:text-amber-300 uppercase tracking-wider">Penjualan Setelah Tutup Toko</h3>
                  <p className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 mt-0.5">Perlu konfirmasi pencatatan</p>
                </div>
              </div>
            </div>

            <div className="bg-white/80 dark:bg-slate-900/60 rounded-xl p-2.5 border border-amber-200/80 dark:border-amber-700/30 mb-2.5">
              <ul className="space-y-1.5 mb-2">
                {postClosingTransactions.map(t => (
                  <li key={t.id} className="flex justify-between items-center text-xs">
                    <span className="font-semibold text-slate-800 dark:text-amber-100 flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0"></span>
                      {t.quantity}x {t.productName || 'Voucher'} <span className="text-[9.5px] text-amber-700 dark:text-amber-400 font-bold px-1.5 py-0.5 bg-amber-100 dark:bg-amber-800/30 rounded-md">{t.paymentMethod || 'TUNAI'}</span>
                    </span>
                    <span className="font-extrabold tabular-nums text-amber-800 dark:text-amber-300">Rp {t.amount.toLocaleString('id-ID')}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2 border-t border-amber-200/80 dark:border-amber-700/30 flex justify-between items-center">
                <span className="text-[10.5px] font-bold text-amber-800 dark:text-amber-400">Total Penjualan:</span>
                <span className="text-sm font-black tabular-nums text-amber-800 dark:text-amber-300">
                  Rp {postClosingTransactions.reduce((sum, t) => sum + (Number(t.amount) || 0), 0).toLocaleString('id-ID')}
                </span>
              </div>
            </div>

            <p className="text-[10px] text-amber-800/80 dark:text-amber-200/70 font-medium mb-2.5 leading-snug">
              Pastikan uang hasil penjualan di atas sudah disisihkan atau diserahkan sebelum menandai selesai.
            </p>

            <button
              type="button"
              onClick={() => onResolvePostClosing && onResolvePostClosing(postClosingTransactions.map(t => t.id))}
              className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-black text-xs uppercase tracking-wider shadow-sm transition-all active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Tandai Selesai
            </button>
          </div>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="p-3 rounded-2xl bg-white/95 dark:bg-slate-800/95 border border-slate-200/90 dark:border-slate-700/80 space-y-2.5 sticky top-0 z-20 backdrop-blur-md shadow-xs">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Cari voucher, kasir, atau aktivitas..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl pl-9 pr-3 py-2 text-xs font-semibold outline-none transition border bg-slate-50 dark:bg-slate-900/80 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-indigo-500 focus:bg-white dark:focus:bg-slate-900"
            />
          </div>

          <button 
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={`px-3 py-2 rounded-xl border flex items-center gap-1.5 text-xs font-bold transition cursor-pointer ${
              showFilters 
                ? (isLight ? 'bg-indigo-600 text-slate-900 dark:text-white keep-white border-indigo-600' : 'bg-cyan-500 text-white keep-white border-cyan-500')
                : (isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200' : 'bg-white border border-slate-200 shadow-sm dark:bg-white/5 dark:border-transparent hover:bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10')
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">Filter</span>
          </button>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          <button
            onClick={() => { setSelectedType('all'); setFilterPascaClosing(false); }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer border ${
              !filterPascaClosing && selectedType === 'all'
                ? (isLight ? 'bg-indigo-600 text-slate-900 dark:text-white keep-white border-indigo-600 shadow-xs' : 'bg-cyan-500 text-white keep-white border-cyan-500')
                : (isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200' : 'bg-slate-50 dark:bg-slate-900/60 hover:bg-white border-slate-200 shadow-sm dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/5')
            }`}
          >
            Semua Log
          </button>
          
          {/* Tombol khusus Pasca Closing */}
          <button
            onClick={() => setFilterPascaClosing(v => !v)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer border flex items-center gap-1 ${
              filterPascaClosing
                ? 'bg-yellow-500 text-white border-yellow-500 shadow-md shadow-yellow-500/30'
                : (isLight ? 'bg-yellow-50 hover:bg-yellow-100 text-yellow-700 border-yellow-300' : 'bg-yellow-500/10 hover:bg-yellow-500/20 text-yellow-400 border-yellow-500/30')
            }`}
          >
            ⏰ Pasca Closing
            {postClosingTransactions.length > 0 && (
              <span className={`text-[9px] font-black px-1.5 py-0.5 rounded-full ml-0.5 ${
                filterPascaClosing ? 'bg-white/30 text-white' : 'bg-yellow-500 text-white'
              }`}>
                {postClosingTransactions.length}
              </span>
            )}
          </button>

          {[
            { id: 'warning', label: '🚨 Peringatan' },
            { id: 'success', label: '✅ Tambah Stok' },
            { id: 'transfer', label: '📱 Serah Terima' },
            { id: 'info', label: 'ℹ️ Lainnya' },
          ].map(f => (
            <button
              key={f.id}
              onClick={() => { setSelectedType(f.id as any); setFilterPascaClosing(false); }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer border ${
                !filterPascaClosing && selectedType === f.id
                  ? (isLight ? 'bg-indigo-600 text-slate-900 dark:text-white keep-white border-indigo-600 shadow-xs' : 'bg-cyan-500 text-white keep-white border-cyan-500')
                  : (isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200' : 'bg-slate-50 dark:bg-slate-900/60 hover:bg-white border-slate-200 shadow-sm dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/5')
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Extended Filter Drawer (Date & High Risk) */}
        <AnimatePresence>
          {showFilters && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden pt-2 border-t border-dashed border-slate-200"
            >
              <div className="grid grid-cols-2 gap-3 mt-1">
                <div className={`flex items-center justify-between rounded-xl px-3 py-1.5 border ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-white border-slate-200 shadow-sm dark:bg-slate-900 border-slate-200 dark:border-white/10'}`}>
                  <div className="flex items-center gap-2 w-full">
                    <Calendar className="w-4 h-4 text-indigo-500 shrink-0" />
                    <input 
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className={`w-full text-xs font-bold outline-none bg-transparent ${
                        isLight ? 'text-slate-800' : 'text-slate-900 dark:text-white'
                      }`}
                    />
                  </div>
                  {selectedDate !== new Date(new Date().getTime() - (new Date().getTimezoneOffset() * 60000)).toISOString().split('T')[0] && (
                    <button 
                      onClick={() => setSelectedDate(new Date(new Date().getTime() - (new Date().getTimezoneOffset() * 60000)).toISOString().split('T')[0])}
                      className="text-[10px] text-indigo-500 hover:underline font-bold shrink-0 ml-2"
                    >
                      Hari Ini
                    </button>
                  )}
                </div>

                <button 
                  onClick={() => setShowHighRiskOnly(!showHighRiskOnly)}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer w-full ${
                    showHighRiskOnly 
                      ? (isLight ? 'bg-rose-600 text-slate-900 dark:text-white keep-white border-rose-600' : 'bg-rose-500 text-white keep-white border-rose-500')
                      : (isLight ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-rose-500/10 text-rose-500 font-black dark:text-rose-400 border-rose-500/20')
                  }`}
                >
                  <span className="text-sm shrink-0">⚠️</span> Tampilkan Hanya Risiko
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Mode Pasca Closing: tampilkan transaksi pasca-closing saja */}
      {filterPascaClosing ? (
        <div className="space-y-3">
          <div className={`px-3 py-2 rounded-xl border flex items-center gap-2 ${
            isLight ? 'bg-yellow-50 border-yellow-200' : 'bg-yellow-500/10 border-yellow-500/30'
          }`}>
            <span className="text-base">⏰</span>
            <div>
              <p className={`text-xs font-black ${isLight ? 'text-yellow-800' : 'text-yellow-400'}`}>Mode: Pasca Closing</p>
              <p className={`text-[10px] ${isLight ? 'text-yellow-700/70' : 'text-yellow-500/70'}`}>
                Menampilkan {postClosingTransactions.length} penjualan setelah closing terakhir
              </p>
            </div>
          </div>

          {postClosingTransactions.length === 0 ? (
            <div className={`p-10 rounded-2xl border text-center flex flex-col items-center justify-center ${
              isLight ? 'bg-white border-slate-200' : 'bg-white dark:bg-slate-900/30 border-slate-200 dark:border-white/10'
            }`}>
              <span className="text-4xl mb-3">🎉</span>
              <h3 className={`text-base font-black ${isLight ? 'text-slate-800' : 'text-slate-900 dark:text-white'}`}>
                Tidak Ada Penjualan Pasca Closing
              </h3>
              <p className={`text-xs mt-1 max-w-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                Semua penjualan sudah diselesaikan sebelum closing. Bagus!
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {postClosingTransactions.map(t => (
                <div key={t.id} className={`px-3 py-2.5 rounded-xl border ${
                  isLight ? 'bg-white border-yellow-200 shadow-xs' : 'bg-yellow-900/20 border-yellow-600/30'
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        isLight ? 'bg-yellow-100 text-yellow-600' : 'bg-yellow-500/20 text-yellow-400'
                      }`}>
                        <span className="text-sm">🛒</span>
                      </div>
                      <div>
                        <p className={`text-xs font-black ${isLight ? 'text-slate-900' : 'text-yellow-100'}`}>
                          {t.quantity}x {t.productName || 'Voucher'}
                        </p>
                        <p className={`text-[9px] font-semibold ${isLight ? 'text-slate-400' : 'text-yellow-500/70'}`}>
                          {t.cashierName || '-'} • {t.paymentMethod || 'TUNAI'} •{' '}
                          {new Date(t.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    </div>
                    <span className={`text-sm font-black ${isLight ? 'text-yellow-700' : 'text-yellow-300'}`}>
                      Rp{Number(t.amount).toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>
              ))}

              {/* Total footer */}
              <div className={`px-3 py-2.5 rounded-xl border mt-1 flex justify-between items-center ${
                isLight ? 'bg-yellow-50 border-yellow-300' : 'bg-yellow-500/20 border-yellow-500/40'
              }`}>
                <span className={`text-xs font-black ${isLight ? 'text-yellow-800' : 'text-yellow-300'}`}>
                  Total Penjualan Pasca Closing
                </span>
                <span className={`text-base font-black ${isLight ? 'text-yellow-700' : 'text-yellow-300'}`}>
                  Rp{postClosingTransactions.reduce((s, t) => s + (Number(t.amount) || 0), 0).toLocaleString('id-ID')}
                </span>
              </div>

              {onResolvePostClosing && (
                <button
                  onClick={() => onResolvePostClosing(postClosingTransactions.map(t => t.id))}
                  className="w-full py-2.5 bg-yellow-500 hover:bg-yellow-600 text-white rounded-xl font-black text-xs uppercase tracking-widest shadow-md transition-all active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Selesaikan & Arsipkan
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
      <div className="space-y-4">
        {groupedNotifications.length === 0 ? (
          <div className={`p-10 rounded-2xl border text-center flex flex-col items-center justify-center ${
            isLight ? 'bg-white border-slate-200' : 'bg-white dark:bg-slate-900/30 border-slate-200 dark:border-white/10'
          }`}>
            <Inbox className={`w-12 h-12 mb-3 opacity-40 ${isLight ? 'text-slate-600 dark:text-slate-400' : 'text-slate-600'}`} />
            <h3 className={`text-base font-black ${isLight ? 'text-slate-800' : 'text-slate-900 dark:text-white'}`}>
              Tidak Ada Pemberitahuan
            </h3>
            <p className={`text-xs mt-1 max-w-xs ${isLight ? 'text-slate-600 dark:text-slate-400' : 'text-slate-600 dark:text-slate-400'}`}>
              Belum ada log atau aktivitas yang cocok dengan filter pencarian Anda.
            </p>
          </div>
        ) : (
          groupedNotifications.map(([date, items]) => (
            <div key={date} className="space-y-3">
              {/* Date Group Heading */}
              <div className="flex items-center gap-3 px-1">
                <span className={`text-xs font-black uppercase tracking-wider px-3 py-1 rounded-lg border ${
                  isLight ? 'bg-slate-100 text-slate-700 border-slate-200' : 'bg-white border-slate-200 shadow-sm dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10'
                }`}>
                  {date}
                </span>
                <div className={`h-px flex-1 ${isLight ? 'bg-slate-200' : 'bg-slate-100 dark:bg-white/10'}`}></div>
              </div>

              {/* Large Column Card Items */}
              <div className="space-y-3">
                {items.map((n) => {
                  const style = getTypeStyles(n.type, n.metadata?.isHighRisk);
                  const delta = n.metadata?.delta || 0;
                  const unitPrice = n.metadata?.unitPrice || 0;
                  const totalRupiahImpact = Math.abs(delta * unitPrice);

                  return (
                    <div 
                      key={n.id}
                      className={`px-3 py-2.5 rounded-xl border transition-all ${
                        isLight 
                          ? `bg-white ${style.cardBorder} hover:shadow-sm` 
                          : `bg-white dark:bg-slate-900/90 ${style.cardBorder}`
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {/* Compact Icon */}
                        <div className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${style.bg}`}>
                          <div className="scale-75">{style.icon}</div>
                        </div>

                        {/* Content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <h4 className={`text-xs font-black truncate ${isLight ? 'text-slate-900' : 'text-slate-900 dark:text-white'}`}>
                                {n.title}
                              </h4>
                              {!n.isRead && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[8px] font-black bg-blue-600 text-white shrink-0 animate-pulse">
                                  BARU
                                </span>
                              )}
                              {n.metadata?.isHighRisk && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[8px] font-black bg-red-600 text-white shrink-0">
                                  RISIKO
                                </span>
                              )}
                            </div>
                            <span className={`text-[9px] font-mono shrink-0 ${
                              isLight ? 'text-slate-400' : 'text-slate-500'
                            }`}>
                              {formatTime(n.timestamp)}
                            </span>
                          </div>

                          <p className={`text-[10px] mt-0.5 leading-snug ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                            {n.message}
                          </p>

                          {/* Inline stock delta badges */}
                          {n.metadata && (n.metadata.oldStock !== undefined || delta !== 0) && (
                            <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                              {n.metadata.oldStock !== undefined && (
                                <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                                  isLight ? 'bg-slate-100 text-slate-600' : 'bg-white/5 text-slate-400'
                                }`}>
                                  {n.metadata.oldStock} → {n.metadata.newStock ?? '-'}
                                </span>
                              )}
                              {delta !== 0 && (
                                <span className={`text-[9px] font-black px-1.5 py-0.5 rounded font-mono ${
                                  delta > 0 
                                    ? (isLight ? 'bg-emerald-100 text-emerald-700' : 'bg-emerald-500/20 text-emerald-400')
                                    : (isLight ? 'bg-rose-100 text-rose-700' : 'bg-rose-500/20 text-rose-400')
                                }`}>
                                  {delta > 0 ? `+${delta}` : delta} pcs
                                </span>
                              )}
                              {totalRupiahImpact > 0 && (
                                <span className={`text-[9px] font-black px-1.5 py-0.5 rounded font-mono ${
                                  isLight ? 'bg-amber-100 text-amber-700' : 'bg-amber-500/20 text-amber-400'
                                }`}>
                                  Rp{totalRupiahImpact.toLocaleString('id-ID')}
                                </span>
                              )}
                            </div>
                          )}

                          {n.metadata?.cashierName && (
                            <div className={`mt-1 text-[9px] font-bold flex items-center gap-1 ${
                              isLight ? 'text-slate-400' : 'text-slate-500'
                            }`}>
                              <User className="w-2.5 h-2.5" />
                              {n.metadata.cashierName}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
      )}
    </div>
  );
}
