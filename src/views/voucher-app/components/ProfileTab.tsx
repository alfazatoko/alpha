/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  User, 
  Lock, 
  Bell, 
  Database, 
  CreditCard, 
  Info, 
  ShieldAlert, 
  CheckCircle, 
  Calendar, 
  Activity, 
  History, 
  Users, 
  ChevronRight, 
  ChevronDown, 
  Upload, 
  Download,
  Award
} from 'lucide-react';
import type { Cashier, ShiftHandover, Transaction, VoucherProduct, UserRole } from '../types';

interface ProfileTabProps {
  activeCashier: Cashier;
  nextCashier: Cashier;
  shiftHandovers: ShiftHandover[];
  transactions: Transaction[];
  products: VoucherProduct[];
  userRole: UserRole;
  onOpenHandoverModal: () => void;
  onSeedDemoData: () => void;
  onClearAllData: () => void;
  onImportBackup: (importedData: any) => void;
}

export default function ProfileTab({
  activeCashier,
  nextCashier,
  shiftHandovers,
  transactions,
  products,
  userRole,
  onOpenHandoverModal,
  onSeedDemoData,
  onClearAllData,
  onImportBackup
}: ProfileTabProps) {
  // Option toggles
  const [pushNotif, setPushNotif] = useState(true);
  const [emailNotif, setEmailNotif] = useState(false);
  const [soundNotif, setSoundNotif] = useState(true);
  
  // Payment methods
  const [qrisActive, setQrisActive] = useState(true);
  const [cashActive, setCashActive] = useState(true);

  // Password modification
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  
  // Section expanders for clean mobile feel
  const [expandedSection, setExpandedSection] = useState<string | null>(null);

  // Avatar zoom lightbox
  const [showAvatarZoom, setShowAvatarZoom] = useState(false);

  // Status message
  const [backupMsg, setBackupMsg] = useState('');

  // Calculate cashier stats
  const activeCashierSales = transactions.filter(
    t => t.type === 'PENJUALAN' && t.cashierName === activeCashier.name
  );
  const totalSalesRevenue = activeCashierSales.reduce((acc, s) => acc + s.amount, 0);
  const totalSalesCount = activeCashierSales.reduce((acc, s) => acc + s.quantity, 0);

  const toggleSection = (sectionName: string) => {
    setExpandedSection(prev => prev === sectionName ? null : sectionName);
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!oldPassword || !newPassword) return;
    setSuccessMsg('Sandi berhasil diperbarui secara aman!');
    setOldPassword('');
    setNewPassword('');
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const handleDownloadBackup = () => {
    const backupObj = {
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      products,
      transactions,
      handovers: shiftHandovers,
    };
    
    try {
      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupObj, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `voucherku-backup-${new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0]}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      setBackupMsg('Cadangan data berhasil diunduh!');
      setTimeout(() => setBackupMsg(''), 4000);
    } catch (err) {
      alert('Gagal membuat file cadangan data.');
    }
  };

  const handleRestoreImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const fileReader = new FileReader();
    fileReader.onload = (event) => {
      try {
        const json = JSON.parse(event.target?.result as string);
        if (json && json.products) {
          onImportBackup(json);
          setBackupMsg('Cadangan data berhasil dipulihkan!');
          setTimeout(() => setBackupMsg(''), 4000);
        } else {
          alert('Format file cadangan tidak valid.');
        }
      } catch (err) {
        alert('Gagal membaca file cadangan JSON.');
      }
    };
    fileReader.readAsText(files[0]);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-2.5 pb-28" id="profile-tab-container">
      
      {/* Profil Header Card */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl p-4 relative overflow-hidden flex items-center gap-3.5 shadow-xs" id="profile-header-card">
        {/* Profile Avatar — klik untuk zoom */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setShowAvatarZoom(true)}
            className="relative group cursor-pointer focus:outline-none"
            title="Klik untuk perbesar foto"
          >
            <img
              src={activeCashier.avatar}
              alt={activeCashier.name}
              className="w-16 h-16 rounded-full object-cover border-2 border-indigo-500/30 shadow-sm transition-transform duration-200 group-hover:scale-105"
            />
          </button>
          <span className="absolute bottom-0 right-0 bg-emerald-500 border-2 border-white dark:border-slate-800 w-3.5 h-3.5 rounded-full" />
        </div>

        {/* Profile details */}
        <div className="flex-1 min-w-0 leading-tight">
          <h3 className="text-base font-black text-slate-900 dark:text-white truncate">{activeCashier.name}</h3>
          <p className="text-[11px] text-indigo-600 dark:text-indigo-400 font-bold uppercase tracking-wider mt-0.5">{activeCashier.role}</p>
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">{activeCashier.email}</p>
        </div>
      </div>


      {/* Daftar Kasir & Status Shift */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl overflow-hidden shadow-xs">
        <button
          type="button"
          onClick={() => toggleSection('roster')}
          className="w-full flex justify-between items-center p-3.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200 hover:bg-slate-50/70 dark:hover:bg-slate-700/20 transition cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Daftar Kasir &amp; Status Shift
          </span>
          {expandedSection === 'roster' ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
        </button>

        {expandedSection === 'roster' && (
          <div className="px-3.5 pb-3.5 pt-2.5 space-y-2 border-t border-slate-100 dark:border-slate-700/70">
            {/* Active Cashier */}
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60">
              <div className="flex items-center gap-2.5 min-w-0">
                <img src={activeCashier.avatar} alt={activeCashier.name} className="w-8 h-8 rounded-full object-cover shrink-0" />
                <div className="min-w-0 leading-tight">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">{activeCashier.name} (Anda)</h4>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Kasir aktif • Shift berjalan</p>
                </div>
              </div>
              <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20 shrink-0">
                Bertugas
              </span>
            </div>

            {/* Standby Cashier */}
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60">
              <div className="flex items-center gap-2.5 min-w-0">
                <img src={nextCashier.avatar} alt={nextCashier.name} className="w-8 h-8 rounded-full object-cover shrink-0" />
                <div className="min-w-0 leading-tight">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate">{nextCashier.name}</h4>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">Penerima shift berikutnya</p>
                </div>
              </div>
              <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700/60 px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-600 shrink-0">
                Siap Giliran
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Ringkasan Shift Saya */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl overflow-hidden shadow-xs">
        <button
          type="button"
          onClick={() => toggleSection('reports')}
          className="w-full flex justify-between items-center p-3.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200 hover:bg-slate-50/70 dark:hover:bg-slate-700/20 transition cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Ringkasan Shift Saya
          </span>
          {expandedSection === 'reports' ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
        </button>

        {expandedSection === 'reports' && (
          <div className="px-3.5 pb-3.5 pt-2.5 space-y-2.5 border-t border-slate-100 dark:border-slate-700/70">
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60 p-3 rounded-xl leading-tight">
                <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-wider">Voucher Terjual</span>
                <p className="text-base font-black tabular-nums text-slate-900 dark:text-white mt-1">{totalSalesCount} pcs</p>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60 p-3 rounded-xl leading-tight">
                <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-wider">Total Penjualan</span>
                <p className="text-base font-black tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">Rp {totalSalesRevenue.toLocaleString('id-ID')}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenHandoverModal}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs rounded-xl transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
            >
              Tutup Shift &amp; Serah Terima
            </button>
          </div>
        )}
      </div>

      {/* Pengaturan & Cadangan Data */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200/90 dark:border-slate-700/80 rounded-2xl overflow-hidden shadow-xs">
        <button
          type="button"
          onClick={() => toggleSection('appSettings')}
          className="w-full flex justify-between items-center p-3.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200 hover:bg-slate-50/70 dark:hover:bg-slate-700/20 transition cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Pengaturan &amp; Cadangan Data
          </span>
          {expandedSection === 'appSettings' ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
        </button>

        {expandedSection === 'appSettings' && (
          <div className="px-3.5 pb-4 pt-2.5 space-y-4 border-t border-slate-100 dark:border-slate-700/70">
            {/* Notifikasi & Peringatan */}
            <div className="space-y-2.5">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">Notifikasi &amp; Peringatan</p>
              <div className="flex justify-between items-center text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">Notifikasi Layar</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" checked={pushNotif} onChange={() => setPushNotif(!pushNotif)} className="sr-only peer" />
                  <div className="w-9 h-5 bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">Suara Peringatan</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" checked={soundNotif} onChange={() => setSoundNotif(!soundNotif)} className="sr-only peer" />
                  <div className="w-9 h-5 bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>
            </div>

            {/* Cadangan & Pemulihan Data (Owner) */}
            {userRole === 'owner' && (
              <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-700/70">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">Cadangan &amp; Pemulihan Data</p>
                {backupMsg && (
                  <p className="text-[10.5px] text-indigo-700 dark:text-indigo-300 font-bold bg-indigo-50 dark:bg-indigo-500/10 p-2.5 rounded-xl border border-indigo-200 dark:border-indigo-500/25">
                    {backupMsg}
                  </p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="flex items-center justify-center gap-1.5 py-2 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700/60 transition cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" /> Unduh Cadangan
                  </button>
                  <label className="flex items-center justify-center gap-1.5 py-2 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700/60 transition cursor-pointer text-center">
                    <Upload className="h-3.5 w-3.5" /> Pulihkan Data
                    <input type="file" onChange={handleRestoreImport} accept=".json" className="hidden" />
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('Reset database & gunakan data contoh bawaan?')) {
                        onSeedDemoData();
                        setBackupMsg('Data contoh berhasil dimuat.');
                        setTimeout(() => setBackupMsg(''), 4000);
                      }
                    }}
                    className="py-2 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/25 text-[10.5px] font-bold rounded-xl transition cursor-pointer"
                  >
                    Isi Data Contoh
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm('PERHATIAN: Seluruh data produk dan transaksi akan dihapus permanen. Lanjutkan?')) {
                        onClearAllData();
                        setBackupMsg('Semua data telah dihapus.');
                        setTimeout(() => setBackupMsg(''), 4000);
                      }
                    }}
                    className="py-2 bg-rose-50 dark:bg-rose-500/10 hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/25 text-[10.5px] font-bold rounded-xl transition cursor-pointer"
                  >
                    Hapus Semua Data
                  </button>
                </div>
              </div>
            )}

            {/* Metode Pembayaran */}
            <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-700/70">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <CreditCard className="h-3.5 w-3.5" /> Metode Pembayaran
              </p>
              <div className="flex justify-between items-center text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">QRIS / Transfer</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" checked={qrisActive} onChange={() => setQrisActive(!qrisActive)} className="sr-only peer" />
                  <div className="w-9 h-5 bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-200">Pembayaran Tunai</span>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" checked={cashActive} onChange={() => setCashActive(!cashActive)} className="sr-only peer" />
                  <div className="w-9 h-5 bg-slate-200 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-indigo-600"></div>
                </label>
              </div>
            </div>

            {/* Tentang Modul Voucher */}
            <div className="p-3 bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60 rounded-xl text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
              <p className="font-extrabold text-slate-800 dark:text-slate-100">Tentang Modul Voucher</p>
              <p className="leading-relaxed">Sistem pencatatan stok voucher, penjualan cepat, dan serah terima shift kasir secara real-time.</p>
            </div>
          </div>
        )}
      </div>

      {/* Avatar Zoom Lightbox */}
      <AnimatePresence>
        {showAvatarZoom && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md"
            onClick={() => setShowAvatarZoom(false)}
          >
            <motion.div
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.7, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
              className="relative flex flex-col items-center gap-3"
              onClick={e => e.stopPropagation()}
            >
              {/* Photo */}
              <img
                src={activeCashier.avatar}
                alt={activeCashier.name}
                className="w-52 h-52 rounded-3xl object-cover shadow-2xl border-4 border-white/20"
              />
              {/* Name badge */}
              <div className="text-center">
                <p className="text-white font-black text-base tracking-tight">{activeCashier.name}</p>
                <p className="text-indigo-300 text-[11px] font-bold uppercase tracking-widest mt-0.5">{activeCashier.role}</p>
              </div>
              {/* Close hint */}
              <button
                type="button"
                onClick={() => setShowAvatarZoom(false)}
                className="mt-1 px-5 py-2 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-black transition cursor-pointer"
              >
                Tutup
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
