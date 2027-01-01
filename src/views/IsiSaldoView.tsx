import React, { useRef, useState, useEffect, useMemo } from 'react'
import { GlobalHeader } from '../components/GlobalHeader';
import { OwnerPinModal } from '../components/OwnerPinModal';
import { formatInputRupiah, cn, formatRupiah, parseNominal, parseLocalISO } from '../lib/utils'
import type { OperkanSaldo, Transaction } from '../types'
import { supabase } from '../lib/supabase'
import {
  isWalletModeEnabled,
  calculateWalletBalances,
  getStoredCustomLabels,
  getVisibleTransferChannels,
  type TransferSystemId,
  type WalletEndpointId,
  type WalletChannelKey
} from '../lib/categoryHelper'

interface IsiSaldoViewProps {
  active: boolean
  isPc?: boolean
  setActiveView: (v: string) => void
  isiJenis: string
  setIsiJenis: (v: string) => void
  isiNominal: string
  setIsiNominal: (v: string) => void
  isiKeterangan: string
  setIsiKeterangan: (v: string) => void
  handleSimpanIsiSaldo: (
    bypassDuplicateCheck?: any,
    override?: {
      jenis: 'Saldo Bank' | 'Modal Tunai Kasir'
      channelId?: TransferSystemId
      nominal: number
      keterangan: string
      targetKasirId?: string
      isLegacyFlow?: boolean
      isSaldoAwal?: boolean
      onSuccess?: () => void
    }
  ) => void
  onSimpanPindahSaldo?: (payload: {
    fromId: WalletEndpointId
    toId: WalletChannelKey
    nominal: number
    adminPindah: number
    keterangan: string
    targetKasirId?: string
    onSuccess?: () => void
  }) => void
  onSimpanAmbilTunaiOwner?: (payload: {
    nominal: number
    keterangan: string
    targetKasirId?: string
    onSuccess?: () => void
  }) => void
  onSimpanSaldoAwalBatch?: (payload: {
    items: Array<
      | { kind: 'channel'; channelId: TransferSystemId; nominal: number }
      | { kind: 'laci'; nominal: number }
    >
    keterangan: string
    targetKasirId?: string
    onSuccess?: () => void
  }) => void
  googleUid?: string
  onToggleWalletMode?: (nextVal: boolean) => void
  isAllStoreSelected?: boolean
  filterKasir?: string
  setFilterKasir?: (v: string) => void
  kasirList?: Record<string, any>
  transactions?: Transaction[]
  financialSettings?: Record<string, any> | null
  penjualanVoucherTunai?: number
  penjualanPaketDataQris?: number
  penjualanPosTunai?: number
  penjualanPosQris?: number
  isSaving?: boolean
  showToast: (m: string) => void
  storeName?: string
  storeSubtext?: string
  storePhoto?: string
  kasirName?: string
  kasirRole?: string
  setIsSidePanelOpen?: (v: boolean) => void
  activeStoreId?: string
  // Props baru untuk sistem operan saldo
  pendingOperkan?: OperkanSaldo | null
  currentUsername?: string
  onTerimaOperkan?: (operkan: OperkanSaldo) => void
}

const IsiSaldoView: React.FC<IsiSaldoViewProps> = (props) => {
  const nominalRef = useRef<HTMLInputElement>(null)
  const keteranganRef = useRef<HTMLTextAreaElement>(null)
  const handleSubmitLegacyRef = useRef<(() => void) | null>(null)

  const [currentTime, setCurrentTime] = useState(new Date())
  const [showOperkanModal, setShowOperkanModal] = useState(false)
  const [isConfirmingOperkan, setIsConfirmingOperkan] = useState(false)
  // Step konfirmasi: null = tampilan info, 'terima' = konfirmasi terima, 'ambil' = konfirmasi ambil kembali
  const [confirmStep, setConfirmStep] = useState<null | 'terima' | 'ambil'>(null)
  
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const dayName = currentTime.toLocaleDateString('id-ID', { weekday: 'long' })
  const fullDate = currentTime.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
  const clockStr = currentTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

  const DEFAULT_ISI_SALDO_OPTIONS = ['BANK', 'FLIP', 'ORDER KUOTA', 'DANA', 'TAMBAH SALDOBANK']

  const [quickOptions, setQuickOptions] = useState<string[]>(() => {
    const storeId = props.activeStoreId || 'default';
    const saved = localStorage.getItem(`alphaPro_${storeId}_isi_saldo_options`) || localStorage.getItem('alphaPro_isi_saldo_options');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) {}
    }
    return DEFAULT_ISI_SALDO_OPTIONS;
  });

  const [showManageOptionsModal, setShowManageOptionsModal] = useState(false);
  const [editingOptions, setEditingOptions] = useState<string[]>([]);
  const [newOptionInput, setNewOptionInput] = useState('');
  const [isSavingOptions, setIsSavingOptions] = useState(false);

  // Sync dari Supabase & Realtime Event
  useEffect(() => {
    const storeId = props.activeStoreId;
    if (!storeId || storeId === 'all') return;

    const fetchCloudOptions = async () => {
      try {
        const { data } = await supabase
          .from('store_custom_labels')
          .select('labels')
          .eq('store_id', storeId)
          .maybeSingle();

        if (data && data.labels && Array.isArray(data.labels.ISI_SALDO_OPTIONS) && data.labels.ISI_SALDO_OPTIONS.length > 0) {
          setQuickOptions(data.labels.ISI_SALDO_OPTIONS);
          localStorage.setItem(`alphaPro_${storeId}_isi_saldo_options`, JSON.stringify(data.labels.ISI_SALDO_OPTIONS));
          localStorage.setItem('alphaPro_isi_saldo_options', JSON.stringify(data.labels.ISI_SALDO_OPTIONS));
        }
      } catch (e) {}
    };

    fetchCloudOptions();

    const handleOptionsUpdated = (e: any) => {
      if (e.detail?.options && Array.isArray(e.detail.options)) {
        setQuickOptions(e.detail.options);
      }
    };

    window.addEventListener('alphaIsiSaldoOptionsUpdated', handleOptionsUpdated);
    return () => window.removeEventListener('alphaIsiSaldoOptionsUpdated', handleOptionsUpdated);
  }, [props.activeStoreId]);

  const handleOpenManageOptions = () => {
    setEditingOptions([...quickOptions]);
    setNewOptionInput('');
    setShowManageOptionsModal(true);
  };

  const handleAddOption = () => {
    const trimmed = newOptionInput.trim().toUpperCase();
    if (!trimmed) return;
    if (editingOptions.includes(trimmed)) {
      props.showToast('Nama pilihan sudah ada!');
      return;
    }
    setEditingOptions(prev => [...prev, trimmed]);
    setNewOptionInput('');
  };

  const handleRemoveOption = (index: number) => {
    if (editingOptions.length <= 1) {
      props.showToast('Minimal harus ada 1 pilihan!');
      return;
    }
    setEditingOptions(prev => prev.filter((_, i) => i !== index));
  };

  const handleEditOptionChange = (index: number, val: string) => {
    setEditingOptions(prev => {
      const next = [...prev];
      next[index] = val.toUpperCase();
      return next;
    });
  };

  const handleResetToDefault = () => {
    setEditingOptions([...DEFAULT_ISI_SALDO_OPTIONS]);
  };

  const handleSaveManageOptions = async () => {
    const cleaned = editingOptions.map(o => o.trim().toUpperCase()).filter(Boolean);
    if (cleaned.length === 0) {
      props.showToast('Pilihan tidak boleh kosong!');
      return;
    }
    setIsSavingOptions(true);
    setQuickOptions(cleaned);

    const storeId = props.activeStoreId || 'default';
    localStorage.setItem(`alphaPro_${storeId}_isi_saldo_options`, JSON.stringify(cleaned));
    localStorage.setItem('alphaPro_isi_saldo_options', JSON.stringify(cleaned));

    window.dispatchEvent(new CustomEvent('alphaIsiSaldoOptionsUpdated', {
      detail: { options: cleaned, storeId }
    }));

    if (props.activeStoreId && props.activeStoreId !== 'all') {
      try {
        const { data } = await supabase
          .from('store_custom_labels')
          .select('labels')
          .eq('store_id', props.activeStoreId)
          .maybeSingle();

        const currentLabels = (data && data.labels && typeof data.labels === 'object') ? data.labels : {};
        const updatedLabels = { ...currentLabels, ISI_SALDO_OPTIONS: cleaned };

        await supabase.from('store_custom_labels').upsert({
          store_id: props.activeStoreId,
          labels: updatedLabels,
          updated_at: new Date().toISOString()
        }, { onConflict: 'store_id' });
      } catch (err) {
        console.error('Error saving isi saldo options to cloud:', err);
      }
    }

    setIsSavingOptions(false);
    setShowManageOptionsModal(false);
    props.showToast('Pilihan cepat Tambah Saldo berhasil disimpan!');
  };

  const toggleOption = (opt: string) => {
    let current = props.isiKeterangan
      .split(',')
      .map(s => s.trim())
      .filter(s => s.length > 0)

    if (current.includes(opt)) {
      current = current.filter(c => c !== opt)
    } else {
      current.push(opt)
    }
    props.setIsiKeterangan(current.join(', '))
  }

  useEffect(() => {
    if (!props.active) return
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
        return
      }

      const num = parseInt(e.key, 10);
      if (!isNaN(num) && num >= 1 && num <= quickOptions.length) {
        e.preventDefault();
        toggleOption(quickOptions[num - 1]);
      }
    }
    window.addEventListener('keydown', handleGlobalKeyDown)
    return () => window.removeEventListener('keydown', handleGlobalKeyDown)
  }, [props.active, props.isiKeterangan, quickOptions])

  const handleKeyDown = (e: React.KeyboardEvent, nextRef?: React.RefObject<any>, isLast: boolean = false) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      if (isLast) {
        handleSubmitLegacyRef.current?.()
      } else {
        nextRef?.current?.focus()
      }
    }
  }

  // Helper: apakah user ini adalah pengirim atau penerima?
  const operkan = props.pendingOperkan
  const isPengirim = operkan?.pengirim_id === props.currentUsername
  const isPenerima = operkan?.penerima_id === props.currentUsername
  const hasOperkan = !!operkan && (isPengirim || isPenerima)

  const handleKonfirmasiOperkan = async (action: 'terima' | 'ambil') => {
    if (!operkan || !props.onTerimaOperkan) return
    setIsConfirmingOperkan(true)
    try {
      await props.onTerimaOperkan(operkan)
      setShowOperkanModal(false)
      setConfirmStep(null)
    } finally {
      setIsConfirmingOperkan(false)
    }
  }

  const closeModal = () => {
    if (isConfirmingOperkan) return
    setShowOperkanModal(false)
    setConfirmStep(null)
  }

  // â”€â”€ Popup Konfirmasi Operan Saldo (2 Tahap) â”€â”€
  const renderOperkanModal = () => {
    if (!showOperkanModal || !operkan) return null
    const tanggalKirim = new Date(operkan.tanggal_kirim)
    const tglStr = tanggalKirim.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
    const jamStr = tanggalKirim.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

    // â”€â”€ TAHAP 2: Konfirmasi Final â”€â”€
    if (confirmStep) {
      const isTerima = confirmStep === 'terima'
      return (
        <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={closeModal} />
          <div className="relative z-10 bg-white dark:bg-slate-800 w-full sm:max-w-sm rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-700 animate-in slide-in-from-bottom-4 duration-200">
            {/* Header konfirmasi */}
            <div className={cn(
              "px-5 py-4 text-white",
              isTerima
                ? "bg-gradient-to-r from-emerald-500 to-teal-600"
                : "bg-gradient-to-r from-rose-500 to-red-600"
            )}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center flex-shrink-0">
                  <i className={cn("text-xl", isTerima ? "fa-solid fa-circle-check" : "fa-solid fa-rotate-left")} />
                </div>
                <div>
                  <h3 className="font-black text-sm uppercase tracking-widest">
                    {isTerima ? "Konfirmasi Terima Saldo" : "Konfirmasi Ambil Kembali"}
                  </h3>
                  <p className="text-[10px] opacity-85 font-medium mt-0.5">
                    {isTerima
                      ? "Saldo akan masuk ke saldo bank kamu"
                      : "Saldo akan kembali ke saldo bank kasir pengirim"
                    }
                  </p>
                </div>
              </div>
            </div>

            <div className="p-5 space-y-4">
              {/* Rincian singkat */}
              <div className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-2">
                  {isTerima ? "Saldo yang akan kamu terima" : "Saldo yang akan diambil kembali"}
                </p>
                {operkan.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between items-center">
                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase">{item.keterangan || `Aplikasi ${idx + 1}`}</span>
                    <span className="text-[11px] font-black text-emerald-600 dark:text-emerald-400">{formatRupiah(item.nominal)}</span>
                  </div>
                ))}
                <div className="flex justify-between items-center pt-2 border-t border-slate-200 dark:border-slate-700 mt-1">
                  <span className="text-[10px] font-black text-slate-500 uppercase">TOTAL</span>
                  <span className="text-sm font-black text-emerald-600 dark:text-emerald-400">{formatRupiah(operkan.nominal_total)}</span>
                </div>
              </div>

              {/* Info aksi */}
              <div className={cn(
                "rounded-xl px-4 py-3 border text-xs font-semibold",
                isTerima
                  ? "bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                  : "bg-rose-50 dark:bg-rose-900/20 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300"
              )}>
                <i className={cn("mr-1.5", isTerima ? "fa-solid fa-info-circle" : "fa-solid fa-triangle-exclamation")} />
                {isTerima
                  ? `Transaksi "Isi Saldo Bank" akan dibuat atas namamu (${operkan.penerima_name}).`
                  : `Transaksi "Isi Saldo Bank" akan dikembalikan ke ${operkan.pengirim_name}. Operan ini akan dibatalkan.`
                }
              </div>

              {/* Tombol final */}
              <div className="space-y-2 pt-1">
                <button
                  onClick={() => handleKonfirmasiOperkan(confirmStep)}
                  disabled={isConfirmingOperkan}
                  className={cn(
                    "w-full py-3.5 rounded-2xl text-sm font-black uppercase tracking-widest shadow-lg transition-all active:scale-[0.98] disabled:opacity-60 flex items-center justify-center gap-2 text-white",
                    isTerima
                      ? "bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 shadow-emerald-500/25"
                      : "bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 shadow-rose-500/25"
                  )}
                >
                  {isConfirmingOperkan ? (
                    <><i className="fa-solid fa-circle-notch fa-spin" /> Memproses...</>
                  ) : isTerima ? (
                    <><i className="fa-solid fa-check-circle" /> Ya, Terima Saldo</>
                  ) : (
                    <><i className="fa-solid fa-rotate-left" /> Ya, Ambil Kembali</>
                  )}
                </button>
                <button
                  onClick={() => setConfirmStep(null)}
                  disabled={isConfirmingOperkan}
                  className="w-full bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-300 py-3 rounded-2xl text-xs font-black uppercase tracking-widest transition-all disabled:opacity-60"
                >
                  <i className="fa-solid fa-arrow-left mr-1.5" /> Kembali
                </button>
              </div>
            </div>
          </div>
        </div>
      )
    }

    // â”€â”€ TAHAP 1: Tampilan Rincian + Pilihan Aksi â”€â”€
    return (
      <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4">
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={closeModal} />
        <div className="relative z-10 bg-white dark:bg-slate-800 w-full sm:max-w-sm rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-700 animate-in slide-in-from-bottom-4 duration-300">
          {/* Header */}
          <div className={cn(
            "px-5 py-4 flex items-center justify-between",
            isPenerima
              ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white"
              : "bg-gradient-to-r from-slate-600 to-slate-700 text-white"
          )}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center">
                <i className={cn("text-lg", isPenerima ? "fa-solid fa-bell" : "fa-solid fa-clock")} />
              </div>
              <div>
                <h3 className="font-black text-sm uppercase tracking-widest">
                  {isPenerima ? "Rincian Saldo Operan" : "Saldo Operan Menunggu"}
                </h3>
                <p className="text-[10px] opacity-80 font-medium mt-0.5">
                  {isPenerima ? "Dikirim oleh " + operkan.pengirim_name : "Belum dikonfirmasi " + operkan.penerima_name}
                </p>
              </div>
            </div>
            <button onClick={closeModal} className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center transition-colors">
              <i className="fa-solid fa-xmark text-sm" />
            </button>
          </div>

          {/* Body */}
          <div className="p-5 space-y-4">
            {/* Info Pengirim & Penerima */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3 border border-slate-100 dark:border-slate-700">
                <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Dari</p>
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center text-white text-[9px] font-black shadow-sm uppercase flex-shrink-0">
                    {operkan.pengirim_name.charAt(0)}
                  </div>
                  <span className="text-xs font-black text-slate-800 dark:text-slate-200 truncate">{operkan.pengirim_name}</span>
                </div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3 border border-slate-100 dark:border-slate-700">
                <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest mb-1">Untuk</p>
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center text-white text-[9px] font-black shadow-sm uppercase flex-shrink-0">
                    {operkan.penerima_name.charAt(0)}
                  </div>
                  <span className="text-xs font-black text-slate-800 dark:text-slate-200 truncate">{operkan.penerima_name}</span>
                </div>
              </div>
            </div>

            {/* Tanggal Kirim */}
            <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <i className="fa-solid fa-calendar-clock text-[10px] text-slate-400" />
              <span className="font-semibold">Dikirim: {tglStr}, pukul {jamStr}</span>
            </div>

            {/* Rincian Saldo */}
            <div className="bg-gradient-to-br from-slate-50 to-slate-100/50 dark:from-slate-900/50 dark:to-slate-900/30 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 space-y-2">
              <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest mb-2">Rincian Saldo</p>
              {operkan.items.map((item, idx) => (
                <div key={idx} className="flex justify-between items-center py-1.5 border-b border-slate-200/70 dark:border-slate-700/50 last:border-0">
                  <span className="text-[11px] font-black text-slate-700 dark:text-slate-300 uppercase tracking-wide">{item.keterangan || `Aplikasi ${idx + 1}`}</span>
                  <span className="text-[11px] font-black text-emerald-600 dark:text-emerald-400">{formatRupiah(item.nominal)}</span>
                </div>
              ))}
              <div className="flex justify-between items-center pt-2 mt-1">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">TOTAL</span>
                <span className="text-base font-black text-emerald-600 dark:text-emerald-400">{formatRupiah(operkan.nominal_total)}</span>
              </div>
            </div>

            {/* Catatan */}
            {operkan.catatan && (
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-xl p-3">
                <p className="text-[8px] font-black text-amber-600 uppercase tracking-widest mb-1">Catatan Pengirim</p>
                <p className="text-xs text-slate-700 dark:text-slate-300 font-medium italic">"{operkan.catatan}"</p>
              </div>
            )}

            {/* Pilihan Aksi — Tahap 1 */}
            <div className="pt-1 space-y-2">
              {isPenerima && (
                <button
                  onClick={() => setConfirmStep('terima')}
                  className="w-full bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white py-3.5 rounded-2xl text-sm font-black uppercase tracking-widest shadow-lg shadow-emerald-500/25 transition-all active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  <i className="fa-solid fa-check-circle" /> Terima Saldo
                </button>
              )}
              {isPengirim && (
                <button
                  onClick={() => setConfirmStep('ambil')}
                  className="w-full bg-gradient-to-r from-rose-500 to-red-500 hover:from-rose-600 hover:to-red-600 text-white py-3.5 rounded-2xl text-sm font-black uppercase tracking-widest shadow-lg shadow-rose-500/20 transition-all active:scale-[0.98] flex items-center justify-center gap-2"
                >
                  <i className="fa-solid fa-rotate-left" /> Ambil Kembali
                </button>
              )}
              <button
                onClick={closeModal}
                className="w-full bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-300 py-3 rounded-2xl text-xs font-black uppercase tracking-widest transition-all"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // â”€â”€ Tombol Banner SALDO OPERAN â”€â”€
  const renderOperkanBanner = () => {
    if (!hasOperkan) return null

    return (
      <button
        onClick={() => setShowOperkanModal(true)}
        className={cn(
          "w-full flex items-center gap-3 p-3.5 rounded-2xl border-2 transition-all active:scale-[0.98] shadow-lg relative overflow-hidden",
          isPenerima
            ? "bg-gradient-to-r from-amber-500 to-orange-500 border-amber-400 text-white shadow-amber-400/30"
            : "bg-gradient-to-r from-slate-500 to-slate-600 border-slate-400 text-white shadow-slate-400/20"
        )}
      >
        {/* Animasi pulse untuk penerima */}
        {isPenerima && (
          <span className="absolute top-2 right-2 flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-white"></span>
          </span>
        )}

        <div className={cn(
          "w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0",
          isPenerima ? "bg-white/25" : "bg-white/15"
        )}>
          <i className={cn("text-lg", isPenerima ? "fa-solid fa-bell" : "fa-solid fa-clock")} />
        </div>

        <div className="flex-1 text-left">
          <p className="text-[11px] font-black uppercase tracking-widest leading-none">
            {isPenerima ? "🔔 ADA SALDO OPERAN UNTUKMU!" : "⏳ SALDO OPERAN MENUNGGU"}
          </p>
          <p className="text-[10px] opacity-85 font-semibold mt-0.5">
            {isPenerima
              ? `dari ${operkan?.pengirim_name} — ${formatRupiah(operkan?.nominal_total || 0)}`
              : `Menunggu ${operkan?.penerima_name} konfirmasi`
            }
          </p>
        </div>

        <div className="flex-shrink-0">
          <i className="fa-solid fa-chevron-right text-sm opacity-80" />
        </div>
      </button>
    )
  }

  const renderManageOptionsModal = () => {
    if (!showManageOptionsModal) return null;

    return (
      <div 
        className="fixed inset-0 z-[300] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-200"
        onClick={(e) => {
          e.stopPropagation();
          setShowManageOptionsModal(false);
        }}
      >
        <div 
          className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-700 animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh] relative z-10"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white p-4 px-5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                <i className="fa-solid fa-sliders text-sm"></i>
              </div>
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider">Atur Pilihan Cepat Saldo</h3>
                <p className="text-[10px] text-blue-100 font-medium">Khusus Akun Owner Toko</p>
              </div>
            </div>
            <button 
              type="button"
              onClick={() => setShowManageOptionsModal(false)}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-all"
            >
              <i className="fa-solid fa-xmark text-sm"></i>
            </button>
          </div>

          {/* Content */}
          <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 custom-scrollbar">
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 block mb-2">
                Daftar Pilihan Aktif ({editingOptions.length})
              </label>
              <div className="space-y-2">
                {editingOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900/50 p-2 rounded-xl border border-slate-200 dark:border-slate-700">
                    <span className="w-6 h-6 rounded-lg bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 font-black text-xs flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <input 
                      type="text"
                      value={opt}
                      onChange={(e) => handleEditOptionChange(idx, e.target.value)}
                      className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-black uppercase text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
                    />
                    <button 
                      type="button"
                      onClick={() => handleRemoveOption(idx)}
                      className="w-7 h-7 rounded-lg bg-red-50 hover:bg-red-500 hover:text-white text-red-500 flex items-center justify-center transition-all shrink-0"
                      title="Hapus"
                    >
                      <i className="fa-solid fa-trash-can text-xs"></i>
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Tambah baru */}
            <div className="bg-slate-50 dark:bg-slate-900/40 p-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700">
              <label className="text-[9px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 block mb-1.5">
                + Tambah Pilihan Baru
              </label>
              <div className="flex gap-2">
                <input 
                  type="text"
                  placeholder="Contoh: SINERGI PULSA, GOPAY, dll"
                  value={newOptionInput}
                  onChange={e => setNewOptionInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddOption(); } }}
                  className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-black uppercase text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
                />
                <button 
                  type="button"
                  onClick={handleAddOption}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-black px-3.5 py-2 rounded-xl text-xs transition-all flex items-center gap-1 shrink-0"
                >
                  <i className="fa-solid fa-plus text-xs"></i> Tambah
                </button>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="p-4 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
            <button 
              type="button"
              onClick={handleResetToDefault}
              className="text-[10px] font-bold text-slate-500 hover:text-red-500 underline decoration-dotted"
            >
              Reset Default
            </button>
            <div className="flex items-center gap-2">
              <button 
                type="button"
                onClick={() => setShowManageOptionsModal(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
              >
                Batal
              </button>
              <button 
                type="button"
                onClick={handleSaveManageOptions}
                disabled={isSavingOptions}
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider shadow-md shadow-blue-600/30 transition-all flex items-center gap-1.5"
              >
                <i className="fa-solid fa-check"></i> Simpan
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // MODE DOMPET DIGITAL PER-APLIKASI (TAHAP 2: KARTU SALDO, TAMBAH & PINDAH)
  // ============================================================================
  const walletMode = isWalletModeEnabled(props.financialSettings);

  const [customLabels, setCustomLabels] = useState<Record<string, any>>(() =>
    getStoredCustomLabels(props.activeStoreId)
  );

  useEffect(() => {
    setCustomLabels(getStoredCustomLabels(props.activeStoreId));
    const handleLabelsUpdated = () => {
      setCustomLabels(getStoredCustomLabels(props.activeStoreId));
    };
    window.addEventListener('alphaCustomLabelsUpdated', handleLabelsUpdated);
    return () => window.removeEventListener('alphaCustomLabelsUpdated', handleLabelsUpdated);
  }, [props.activeStoreId]);

  const walletBalances = useMemo(
    () =>
      calculateWalletBalances(props.transactions || [], customLabels, {
        voucherTunai: (props.penjualanVoucherTunai || 0) + (props.penjualanPosTunai || 0),
        paketDataQris: props.penjualanPaketDataQris || 0,
        posQris: props.penjualanPosQris || 0
      }),
    [props.transactions, customLabels, props.penjualanVoucherTunai, props.penjualanPosTunai, props.penjualanPaketDataQris, props.penjualanPosQris]
  );

  const activeChannelIds = useMemo<TransferSystemId[]>(() => {
    const visible = getVisibleTransferChannels(customLabels)
      .map(c => c.id)
      .filter(id => !walletBalances.channels[id]?.hidden);
    return visible.length > 0 ? visible : ['BANK'];
  }, [walletBalances, customLabels]);

  const [selectedInspectWallet, setSelectedInspectWallet] = useState<WalletChannelKey | 'LACI' | 'OWNER_NON_TUNAI'>('BANK');
  const [showInspectDrawer, setShowInspectDrawer] = useState<boolean>(true);
  const [actionPopup, setActionPopup] = useState<
    null | { kind: 'channel'; channelId: TransferSystemId } | { kind: 'laci' } | { kind: 'owner' }
  >(null);
  const [channelPopupTab, setChannelPopupTab] = useState<'tambah' | 'pindah'>('tambah');
  const [laciPopupTab, setLaciPopupTab] = useState<'modal' | 'setor' | 'ambil'>('modal');
  const [showSaldoAwalPopup, setShowSaldoAwalPopup] = useState(false);
  const [showModalRekapPopup, setShowModalRekapPopup] = useState(false);
  const [saldoAwalInputs, setSaldoAwalInputs] = useState<Record<string, string>>({});
  const [saldoAwalNote, setSaldoAwalNote] = useState('');

  // State Tab Tambah Saldo
  const [topupTarget, setTopupTarget] = useState<TransferSystemId | 'MODAL_TUNAI'>('BANK');
  const [topupNominal, setTopupNominal] = useState('');
  const [topupNote, setTopupNote] = useState('');

  // State Tab Pindah Saldo
  const [fromEndpoint, setFromEndpoint] = useState<WalletEndpointId>('BANK');
  const [toEndpoint, setToEndpoint] = useState<WalletChannelKey>('PPOB');
  const [pindahNominal, setPindahNominal] = useState('');
  const [pindahAdmin, setPindahAdmin] = useState('');
  const [pindahNote, setPindahNote] = useState('');

  // State Tab Ambil Tunai Owner & Pindah Dompet Owner (Wajib PIN Owner)
  const [ambilNominal, setAmbilNominal] = useState('');
  const [ambilNote, setAmbilNote] = useState('');
  const [pinModalMode, setPinModalMode] = useState<null | 'ambil' | 'pindah_owner'>(null);

  // Jaga agar default channel & source !== destination selalu valid ketika channel hidden berubah
  useEffect(() => {
    if (topupTarget !== 'MODAL_TUNAI' && !activeChannelIds.includes(topupTarget)) {
      setTopupTarget(activeChannelIds[0]);
    }
    if (fromEndpoint !== 'LACI' && fromEndpoint !== 'UMUM' && fromEndpoint !== 'OWNER_NON_TUNAI') {
      if (!activeChannelIds.includes(fromEndpoint)) {
        setFromEndpoint(activeChannelIds[0]);
      }
    }
    if (!activeChannelIds.includes(toEndpoint as TransferSystemId) || toEndpoint === fromEndpoint) {
      const alt = activeChannelIds.find(id => id !== fromEndpoint) || activeChannelIds[0];
      setToEndpoint(alt);
    }
  }, [activeChannelIds, fromEndpoint, toEndpoint, topupTarget]);

  const CHANNEL_STYLES: Record<
    WalletChannelKey | 'LACI',
    { bg: string; badge: string; ring: string; iconBg: string }
  > = {
    BANK: {
      bg: 'from-blue-600 to-indigo-700',
      badge: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
      ring: 'ring-2 ring-blue-500 border-blue-400',
      iconBg: 'bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-400'
    },
    ewallet: {
      bg: 'from-sky-500 to-cyan-600',
      badge: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
      ring: 'ring-2 ring-sky-500 border-sky-400',
      iconBg: 'bg-sky-100 text-sky-600 dark:bg-sky-900/40 dark:text-sky-400'
    },
    BANK_2: {
      bg: 'from-violet-600 to-purple-700',
      badge: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800',
      ring: 'ring-2 ring-violet-500 border-violet-400',
      iconBg: 'bg-violet-100 text-violet-600 dark:bg-violet-900/40 dark:text-violet-400'
    },
    PPOB: {
      bg: 'from-amber-500 to-orange-600',
      badge: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
      ring: 'ring-2 ring-amber-500 border-amber-400',
      iconBg: 'bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-400'
    },
    PPOB_2: {
      bg: 'from-emerald-500 to-teal-600',
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
      ring: 'ring-2 ring-emerald-500 border-emerald-400',
      iconBg: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400'
    },
    APP_6: {
      bg: 'from-purple-600 to-fuchsia-700',
      badge: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800',
      ring: 'ring-2 ring-purple-500 border-purple-400',
      iconBg: 'bg-purple-100 text-purple-600 dark:bg-purple-900/40 dark:text-purple-400'
    },
    APP_7: {
      bg: 'from-indigo-600 to-blue-700',
      badge: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800',
      ring: 'ring-2 ring-indigo-500 border-indigo-400',
      iconBg: 'bg-indigo-100 text-indigo-600 dark:bg-indigo-900/40 dark:text-indigo-400'
    },
    APP_8: {
      bg: 'from-cyan-600 to-teal-700',
      badge: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/50 dark:text-cyan-300 dark:border-cyan-800',
      ring: 'ring-2 ring-cyan-500 border-cyan-400',
      iconBg: 'bg-cyan-100 text-cyan-600 dark:bg-cyan-900/40 dark:text-cyan-400'
    },
    APP_9: {
      bg: 'from-rose-600 to-pink-700',
      badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
      ring: 'ring-2 ring-rose-500 border-rose-400',
      iconBg: 'bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400'
    },
    APP_10: {
      bg: 'from-teal-600 to-emerald-700',
      badge: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800',
      ring: 'ring-2 ring-teal-500 border-teal-400',
      iconBg: 'bg-teal-100 text-teal-600 dark:bg-teal-900/40 dark:text-teal-400'
    },
    UMUM: {
      bg: 'from-slate-600 to-slate-700',
      badge: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
      ring: 'ring-2 ring-slate-500 border-slate-400',
      iconBg: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
    },
    LACI: {
      bg: 'from-emerald-600 to-green-700',
      badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
      ring: 'ring-2 ring-emerald-500 border-emerald-400',
      iconBg: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-400'
    }
  };

  const getEndpointMeta = (ep: WalletEndpointId): { label: string; balance: number; icon: string } => {
    if (ep === 'LACI') {
      return {
        label: 'Laci Kasir (Tunai)',
        balance: walletBalances.laciKasir.saldoAkhir,
        icon: 'fa-cash-register'
      };
    }
    if (ep === 'OWNER_NON_TUNAI') {
      return {
        label: 'Dompet Owner (Non Tunai)',
        balance: walletBalances.dompetOwner.saldoAkhir,
        icon: 'fa-vault'
      };
    }
    if (ep === 'UMUM') {
      return {
        label: walletBalances.umum.label,
        balance: walletBalances.umum.saldoAkhir,
        icon: walletBalances.umum.icon
      };
    }
    const ch = walletBalances.channels[ep];
    return {
      label: ch.label,
      balance: ch.saldoAkhir,
      icon: ch.icon
    };
  };

  const topupNominalNum = parseNominal(topupNominal);
  const pindahNominalNum = parseNominal(pindahNominal);
  const pindahAdminNum = parseNominal(pindahAdmin);
  const ambilNominalNum = parseNominal(ambilNominal);

  const openChannelPopup = (channelId: TransferSystemId) => {
    setTopupTarget(channelId);
    setFromEndpoint(channelId);
    const alt = activeChannelIds.find(id => id !== channelId) || activeChannelIds[0];
    setToEndpoint(alt);
    setChannelPopupTab('tambah');
    setActionPopup({ kind: 'channel', channelId });
  };

  const openLaciPopup = (tab: 'modal' | 'setor' | 'ambil' = 'modal') => {
    setTopupTarget('MODAL_TUNAI');
    setFromEndpoint('LACI');
    setToEndpoint(activeChannelIds[0]);
    setLaciPopupTab(tab);
    setActionPopup({ kind: 'laci' });
  };

  const openSaldoAwalPopup = () => {
    setSaldoAwalInputs({});
    setSaldoAwalNote('');
    setShowSaldoAwalPopup(true);
  };

  const handleSubmitSaldoAwalBatch = () => {
    if (props.isSaving) return;
    if (!props.onSimpanSaldoAwalBatch) {
      return props.showToast('Fitur Input Saldo Awal belum terhubung!');
    }
    if (props.kasirRole === 'owner' && !resolvedOwnerTargetKasir) {
      return props.showToast('Pilih nama kasir terlebih dahulu! Owner tidak membuat transaksi.');
    }
    const items: Array<
      | { kind: 'channel'; channelId: TransferSystemId; nominal: number }
      | { kind: 'laci'; nominal: number }
    > = [];
    activeChannelIds.forEach(id => {
      const val = parseNominal(saldoAwalInputs[id] || '');
      if (val > 0) items.push({ kind: 'channel', channelId: id, nominal: val });
    });
    const laciVal = parseNominal(saldoAwalInputs.LACI || '');
    if (laciVal > 0) {
      items.push({ kind: 'laci', nominal: laciVal });
    }
    if (items.length === 0) {
      return props.showToast('Isi minimal satu nominal Saldo Awal!');
    }
    props.onSimpanSaldoAwalBatch({
      items,
      keterangan: saldoAwalNote,
      targetKasirId: props.kasirRole === 'owner' ? resolvedOwnerTargetKasir : undefined,
      onSuccess: () => {
        setSaldoAwalInputs({});
        setSaldoAwalNote('');
        setShowSaldoAwalPopup(false);
      }
    });
  };

  const openOwnerPopup = () => {
    setFromEndpoint('OWNER_NON_TUNAI');
    setToEndpoint(activeChannelIds[0]);
    setActionPopup({ kind: 'owner' });
  };

  const handleRequestAmbilTunai = () => {
    if (props.isSaving) return;
    if (!props.onSimpanAmbilTunaiOwner) {
      return props.showToast('Fitur ambil tunai belum terhubung!');
    }
    if (ambilNominalNum <= 0) {
      return props.showToast('Nominal ambil tunai harus lebih dari 0!');
    }
    if (props.kasirRole === 'owner' && !resolvedOwnerTargetKasir) {
      return props.showToast('Pilih nama kasir terlebih dahulu! Owner tidak membuat transaksi.');
    }
    setPinModalMode('ambil');
  };

  const executePindahSaldo = () => {
    const netToDest = Math.max(0, pindahNominalNum - pindahAdminNum);
    props.onSimpanPindahSaldo?.({
      fromId: fromEndpoint,
      toId: toEndpoint,
      nominal: netToDest,
      adminPindah: pindahAdminNum,
      keterangan: pindahNote,
      targetKasirId: props.kasirRole === 'owner' ? resolvedOwnerTargetKasir : undefined,
      onSuccess: () => {
        setPindahNominal('');
        setPindahAdmin('');
        setPindahNote('');
        setActionPopup(null);
      }
    });
  };

  const handleConfirmedPinAction = () => {
    const mode = pinModalMode;
    setPinModalMode(null);
    if (mode === 'ambil') {
      props.onSimpanAmbilTunaiOwner?.({
        nominal: ambilNominalNum,
        keterangan: ambilNote,
        targetKasirId: props.kasirRole === 'owner' ? resolvedOwnerTargetKasir : undefined,
        onSuccess: () => {
          setAmbilNominal('');
          setAmbilNote('');
          setActionPopup(null);
        }
      });
    } else if (mode === 'pindah_owner') {
      executePindahSaldo();
    }
  };

  const srcMeta = getEndpointMeta(fromEndpoint);
  const dstMeta = getEndpointMeta(toEndpoint);
  const totalOutFromSource = pindahNominalNum;
  const netToDest = Math.max(0, pindahNominalNum - pindahAdminNum);
  const isAdminExceedsNominal = pindahNominalNum > 0 && pindahAdminNum >= pindahNominalNum;
  const isSourceInsufficient = pindahNominalNum > 0 && totalOutFromSource > srcMeta.balance;
  const canSwapEndpoints =
    fromEndpoint !== 'LACI' &&
    fromEndpoint !== 'OWNER_NON_TUNAI' &&
    fromEndpoint !== 'UMUM' &&
    toEndpoint !== 'UMUM';

  // Daftar akun kasir (kecuali Owner, karena Owner tidak membuat transaksi)
  const kasirOptions = useMemo(() => {
    const list = props.kasirList || {};
    return Object.entries(list)
      .filter(([uname, acct]: [string, any]) => uname !== 'owner' && acct?.role !== 'owner')
      .map(([uname, acct]: [string, any]) => ({
        username: uname,
        name: acct?.name || uname
      }));
  }, [props.kasirList]);

  const [ownerTargetKasir, setOwnerTargetKasir] = useState<string>('');

  useEffect(() => {
    if (props.kasirRole !== 'owner') return;
    if (props.filterKasir && props.filterKasir !== 'Semua' && props.filterKasir !== 'owner') {
      setOwnerTargetKasir(props.filterKasir);
    } else if (ownerTargetKasir && !kasirOptions.some(k => k.username === ownerTargetKasir)) {
      setOwnerTargetKasir('');
    }
  }, [props.kasirRole, props.filterKasir, kasirOptions, ownerTargetKasir]);

  const resolvedOwnerTargetKasir =
    props.kasirRole !== 'owner'
      ? ''
      : (props.filterKasir && props.filterKasir !== 'Semua' && props.filterKasir !== 'owner'
          ? props.filterKasir
          : ownerTargetKasir);

  const needsKasirSelection = props.kasirRole === 'owner' && !resolvedOwnerTargetKasir;

  const getKasirDisplayLabel = (uname: string) =>
    kasirOptions.find(k => k.username === uname)?.name || uname;

  const renderKasirFilterBar = (compact = false, mini = false) => {
    if (props.kasirRole !== 'owner' || !props.setFilterKasir) return null;
    const isAllKasir = !props.filterKasir || props.filterKasir === 'Semua';

    if (mini) {
      return (
        <div className="rounded-xl border bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 px-2 py-1.5 shadow-xs flex items-center gap-1.5 min-w-0 h-full">
          <div className="w-6 h-6 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 text-[10px]">
            <i className="fa-solid fa-user-check"></i>
          </div>
          <select
            value={props.filterKasir || 'Semua'}
            onChange={e => props.setFilterKasir?.(e.target.value)}
            aria-label="Filter Kasir"
            className="flex-1 min-w-0 bg-transparent text-[10px] font-black text-slate-800 dark:text-slate-100 outline-none cursor-pointer truncate pr-1"
          >
            <option value="Semua">Semua Kasir</option>
            {kasirOptions.map(k => (
              <option key={k.username} value={k.username}>
                {k.name}
              </option>
            ))}
          </select>
        </div>
      );
    }

    return (
      <div
        className={cn(
          "rounded-2xl border bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2.5",
          compact ? "px-3 py-1.5" : "p-3 shadow-sm"
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 text-xs">
            <i className="fa-solid fa-user-check"></i>
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-wider block leading-tight">
              Filter Kasir
            </span>
            {!compact && (
              <span className="text-[8px] font-bold text-slate-400 block truncate">
                {isAllKasir ? 'Menampilkan gabungan seluruh kasir' : `Saldo milik ${getKasirDisplayLabel(props.filterKasir || '')}`}
              </span>
            )}
          </div>
        </div>

        <select
          value={props.filterKasir || 'Semua'}
          onChange={e => props.setFilterKasir?.(e.target.value)}
          className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-[10px] font-black text-slate-800 dark:text-slate-100 outline-none focus:border-indigo-500 cursor-pointer max-w-[180px]"
        >
          <option value="Semua">Semua Kasir</option>
          {kasirOptions.map(k => (
            <option key={k.username} value={k.username}>
              {k.name}
            </option>
          ))}
        </select>
      </div>
    );
  };

  const renderTargetKasirSelectorBox = () => {
    if (props.kasirRole !== 'owner') return null;

    const filterIsSpecific =
      props.filterKasir && props.filterKasir !== 'Semua' && props.filterKasir !== 'owner';

    if (filterIsSpecific) {
      return (
        <div className="p-2.5 rounded-xl bg-emerald-50/90 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between gap-2 text-[10px]">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 font-bold">
            <i className="fa-solid fa-user-tag shrink-0"></i>
            <span>Dicatat atas nama kasir:</span>
          </div>
          <span className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white font-black uppercase tracking-wider">
            {getKasirDisplayLabel(resolvedOwnerTargetKasir)}
          </span>
        </div>
      );
    }

    return (
      <div
        className={cn(
          "p-3 rounded-xl border space-y-2",
          resolvedOwnerTargetKasir
            ? "bg-blue-50/80 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800"
            : "bg-amber-50/90 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700"
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <label className="text-[9px] font-black uppercase tracking-widest text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <i className={cn("fa-solid", resolvedOwnerTargetKasir ? "fa-user-check text-blue-600" : "fa-triangle-exclamation text-amber-600")}></i>
            PILIH NAMA KASIR TUJUAN (WAJIB)
          </label>
          <span className="text-[8px] font-bold text-slate-500 dark:text-slate-400">
            Owner tidak membuat transaksi
          </span>
        </div>

        {kasirOptions.length === 0 ? (
          <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
            Belum ada akun kasir terdaftar di toko ini. Tambahkan kasir terlebih dahulu di menu Akun.
          </p>
        ) : (
          <select
            value={ownerTargetKasir}
            onChange={e => setOwnerTargetKasir(e.target.value)}
            className="form-input-modern w-full text-xs font-black"
          >
            <option value="">-- Pilih Nama Kasir Penerima --</option>
            {kasirOptions.map(k => (
              <option key={k.username} value={k.username}>
                {k.name} (@{k.username})
              </option>
            ))}
          </select>
        )}
      </div>
    );
  };

  const handleSubmitLegacyIsiSaldo = () => {
    if (props.isSaving) return;
    if (props.kasirRole === 'owner') {
      if (!props.isiJenis) {
        return props.showToast('Pilih jenis saldo!');
      }
      if (parseNominal(props.isiNominal) <= 0) {
        return props.showToast('Nominal tidak valid!');
      }
      if (!resolvedOwnerTargetKasir) {
        return props.showToast('Pilih nama kasir terlebih dahulu! Owner tidak membuat transaksi.');
      }
      props.handleSimpanIsiSaldo(false, {
        jenis: props.isiJenis as 'Saldo Bank' | 'Modal Tunai Kasir',
        nominal: parseNominal(props.isiNominal),
        keterangan: props.isiKeterangan,
        targetKasirId: resolvedOwnerTargetKasir,
        isLegacyFlow: true
      });
      return;
    }
    props.handleSimpanIsiSaldo();
  };
  handleSubmitLegacyRef.current = handleSubmitLegacyIsiSaldo;

  const handleSubmitWalletTopup = () => {
    if (props.isSaving) return;
    if (topupNominalNum <= 0) {
      return props.showToast('Nominal tambah saldo harus lebih dari 0!');
    }
    if (props.kasirRole === 'owner' && !resolvedOwnerTargetKasir) {
      return props.showToast('Pilih nama kasir terlebih dahulu! Owner tidak membuat transaksi.');
    }
    props.handleSimpanIsiSaldo(false, {
      jenis: topupTarget === 'MODAL_TUNAI' ? 'Modal Tunai Kasir' : 'Saldo Bank',
      channelId: topupTarget === 'MODAL_TUNAI' ? undefined : topupTarget,
      nominal: topupNominalNum,
      keterangan: topupNote,
      targetKasirId: props.kasirRole === 'owner' ? resolvedOwnerTargetKasir : undefined,
      isSaldoAwal: false,
      onSuccess: () => {
        setTopupNominal('');
        setTopupNote('');
        setActionPopup(null);
      }
    });
  };

  const handleSubmitPindahSaldo = () => {
    if (props.isSaving) return;
    if (!props.onSimpanPindahSaldo) {
      return props.showToast('Fitur pindah saldo belum terhubung!');
    }
    if (fromEndpoint === toEndpoint) {
      return props.showToast('Dompet asal dan tujuan tidak boleh sama!');
    }
    if (pindahNominalNum <= 0) {
      return props.showToast('Nominal pindah harus lebih dari 0!');
    }
    if (pindahAdminNum >= pindahNominalNum) {
      return props.showToast('Biaya admin harus lebih kecil dari nominal pindah!');
    }
    if (props.kasirRole === 'owner' && !resolvedOwnerTargetKasir) {
      return props.showToast('Pilih nama kasir terlebih dahulu! Owner tidak membuat transaksi.');
    }
    if (fromEndpoint === 'OWNER_NON_TUNAI') {
      setPinModalMode('pindah_owner');
      return;
    }
    executePindahSaldo();
  };

  const hasAnySaldoAwalToday = useMemo(() => {
    return (
      activeChannelIds.some(id => (walletBalances.channels[id]?.saldoAwal || 0) > 0) ||
      walletBalances.laciKasir.modalTunaiMasuk > 0
    );
  }, [activeChannelIds, walletBalances]);

  const modalSummary = useMemo(() => {
    const allWallets = [...Object.values(walletBalances.channels), walletBalances.umum];
    const appSaldoAwal = allWallets.reduce((s, w) => s + (w?.saldoAwal || 0), 0);
    const appTopupMasuk = allWallets.reduce((s, w) => s + (w?.topupMasuk || 0), 0);
    const totalIsiAplikasi = appSaldoAwal + appTopupMasuk;

    const totalTambahLaci = walletBalances.laciKasir.modalTunaiMasuk || 0;
    const totalModalSemua = totalIsiAplikasi + totalTambahLaci;

    const terpakaiAplikasi = allWallets.reduce((s, w) => s + (w?.transaksiKeluar || 0), 0);
    const terpakaiLaciTarik = walletBalances.laciKasir.tarikTunaiKeluar || 0;
    const totalTerpakai = terpakaiAplikasi + terpakaiLaciTarik;

    const sisaAplikasi = walletBalances.totalAsetBank || 0;
    const sisaLaci = walletBalances.laciKasir.saldoAkhir || 0;
    const totalSisa = sisaAplikasi + sisaLaci;

    return {
      appSaldoAwal,
      appTopupMasuk,
      totalIsiAplikasi,
      totalTambahLaci,
      totalModalSemua,
      terpakaiAplikasi,
      terpakaiLaciTarik,
      totalTerpakai,
      sisaAplikasi,
      sisaLaci,
      totalSisa
    };
  }, [walletBalances]);

  const formatNoRp = (val: number) => formatRupiah(val).replace(/^Rp\s*/i, '');

  const renderWalletCards = () => {
    const showUmumCard =
      walletBalances.umum.saldoAkhir !== 0 || walletBalances.umum.mutations.length > 0;

    return (
      <div className="space-y-1.5 sm:space-y-2">
        {/* Posisi A: Tombol Cepat Input Saldo Awal (1 klik untuk semua aplikasi & laci) */}
        <button
          type="button"
          onClick={openSaldoAwalPopup}
          className="w-full rounded-2xl border border-indigo-200 dark:border-indigo-800/70 bg-gradient-to-r from-indigo-50 via-blue-50 to-indigo-50 dark:from-indigo-950/50 dark:via-blue-950/40 dark:to-indigo-950/50 px-3 py-2.5 flex items-center justify-between gap-2.5 text-left shadow-xs hover:border-indigo-400 transition-all active:scale-[0.99] cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 text-xs shadow-xs">
              <i className="fa-solid fa-sun"></i>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[13px] sm:text-sm font-black uppercase tracking-wide text-indigo-950 dark:text-indigo-100 leading-none">
                  Input Saldo Awal
                </span>
                {hasAnySaldoAwalToday ? (
                  <span className="px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                    ✓ Sudah Ada
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase bg-indigo-100 text-indigo-700 dark:bg-indigo-900/70 dark:text-indigo-300">
                    Awal Shift
                  </span>
                )}
              </div>
              <p className="text-[9px] font-bold text-slate-600 dark:text-slate-300 truncate mt-1">
                Isi saldo awal semua aplikasi & laci sekaligus
              </p>
            </div>
          </div>
          <span className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-wider shrink-0 flex items-center gap-1.5 shadow-sm">
            <i className="fa-solid fa-plus text-[10px]"></i> Isi
          </span>
        </button>

        {/* Ringkasan Gabungan: Total Aset Bank & Laci Kasir */}
        <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
          <div className="rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-700 p-2.5 sm:p-3 text-white shadow-md shadow-blue-600/15 relative overflow-hidden flex flex-col justify-between">
            <div className="flex items-center justify-between gap-1.5 mb-1">
              <span className="text-[9px] font-black uppercase tracking-wider text-blue-100 truncate">
                Aset Bank
              </span>
              <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                <i className="fa-solid fa-building-columns text-xs text-white/90"></i>
              </div>
            </div>
            <div>
              <p className="text-sm sm:text-lg font-black tabular-nums leading-tight truncate">
                {formatRupiah(walletBalances.totalAsetBank)}
              </p>
              <p className="text-[8.5px] font-bold text-blue-100/90 mt-1 truncate">
                Isi: {formatNoRp(modalSummary.totalIsiAplikasi)} • Pakai: {formatNoRp(modalSummary.terpakaiAplikasi)}
              </p>
            </div>
          </div>

          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              setSelectedInspectWallet('LACI');
              setShowInspectDrawer(true);
            }}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setSelectedInspectWallet('LACI');
                setShowInspectDrawer(true);
              }
            }}
            className={cn(
              "rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 p-2.5 sm:p-3 text-white shadow-md shadow-emerald-600/15 text-left transition-all relative overflow-hidden cursor-pointer flex flex-col justify-between",
              selectedInspectWallet === 'LACI' && "ring-2 ring-emerald-300"
            )}
          >
            <div className="flex items-center justify-between gap-1.5 mb-1">
              <span className="text-[9px] font-black uppercase tracking-wider text-emerald-100 truncate">
                Laci Kasir
              </span>
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  openLaciPopup('modal');
                }}
                title="Tambah Modal Laci / Setor ke Aplikasi / Ambil Tunai Owner"
                className="w-8 h-8 rounded-xl bg-white/25 hover:bg-white/35 text-white flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer shadow-xs"
              >
                <i className="fa-solid fa-plus text-sm font-black"></i>
              </button>
            </div>
            <div>
              <p className="text-sm sm:text-lg font-black tabular-nums leading-tight truncate">
                {formatRupiah(walletBalances.laciKasir.saldoAkhir)}
              </p>
              <p className="text-[8.5px] font-bold text-emerald-100/90 mt-1 truncate">
                Tambah: {formatNoRp(modalSummary.totalTambahLaci)}
                {walletBalances.laciKasir.ambilTunaiOwner > 0
                  ? ` • Ambil: ${formatNoRp(walletBalances.laciKasir.ambilTunaiOwner)}`
                  : ''}
              </p>
            </div>
          </div>
        </div>

        {/* Rekap Modal & Pemakaian Global (Klik untuk Rincian Popup) */}
        <button
          type="button"
          onClick={() => setShowModalRekapPopup(true)}
          className="w-full text-left bg-white dark:bg-slate-800 hover:bg-slate-50/90 dark:hover:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700 px-3 py-2.5 shadow-sm transition-all active:scale-[0.99] cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <i className="fa-solid fa-scale-balanced text-indigo-600 text-xs shrink-0"></i>
              <h3 className="text-[10.5px] font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider truncate">
                Rekap Modal &amp; Pemakaian
              </h3>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[9.5px] font-black bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800 tabular-nums shrink-0">
              Total Modal: {formatRupiah(modalSummary.totalModalSemua)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2 mt-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-700/70">
            <p className="text-[9.5px] font-bold text-slate-600 dark:text-slate-300 tabular-nums leading-snug">
              Modal Bank: <span className="font-black text-blue-700 dark:text-blue-300">{formatNoRp(modalSummary.totalIsiAplikasi)}</span>
              <span className="mx-1 text-slate-300 dark:text-slate-600">•</span>
              Modal Laci: <span className="font-black text-emerald-700 dark:text-emerald-300">{formatNoRp(modalSummary.totalTambahLaci)}</span>
            </p>
            <span className="inline-flex items-center gap-1 text-[9px] font-black text-indigo-600 dark:text-indigo-400 uppercase tracking-wide shrink-0">
              Rincian <i className="fa-solid fa-chevron-right text-[8px]"></i>
            </span>
          </div>
        </button>

        {/* Kartu Dompet Owner (Saldo Non Tunai: Tarik Tunai, QRIS & Admin Dalam) */}
        <div
          role="button"
          tabIndex={0}
          onClick={() => {
            setSelectedInspectWallet('OWNER_NON_TUNAI');
            setShowInspectDrawer(true);
          }}
          onKeyDown={e => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setSelectedInspectWallet('OWNER_NON_TUNAI');
              setShowInspectDrawer(true);
            }
          }}
          className={cn(
            "w-full rounded-2xl bg-gradient-to-r from-slate-800 via-slate-900 to-zinc-900 border border-slate-700/80 p-2.5 sm:p-3 text-white shadow-md shadow-slate-900/20 text-left transition-all relative overflow-hidden cursor-pointer",
            selectedInspectWallet === 'OWNER_NON_TUNAI' && "ring-2 ring-amber-400"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                  Dompet Owner (Saldo Non Tunai)
                </span>
              </div>
              <p className="text-base sm:text-lg font-black tabular-nums leading-tight mt-1 text-white">
                {formatRupiah(walletBalances.dompetOwner.saldoAkhir)}
              </p>
            </div>
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                openOwnerPopup();
              }}
              title="Pindah saldo dari Dompet Owner ke Aplikasi Kasir (Wajib PIN Owner)"
              className="px-2.5 h-8 rounded-xl bg-white/15 hover:bg-white/25 border border-white/15 text-white flex items-center gap-1.5 shrink-0 transition-all active:scale-95 cursor-pointer text-[9.5px] font-black uppercase tracking-wider"
            >
              <i className="fa-solid fa-right-left text-[10px]"></i>
              <span>Pindah</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-2.5 pt-2 border-t border-slate-700/80 text-[9px] font-bold">
            <div className="truncate">
              <span className="text-slate-400 block text-[8px] uppercase">Total Tarik Tunai</span>
              <span className="font-black text-emerald-300 tabular-nums">+{formatNoRp(walletBalances.dompetOwner.tarikTunaiMasuk)}</span>
            </div>
            <div className="truncate text-right">
              <span className="text-slate-400 block text-[8px] uppercase">Total Kas Non Tunai</span>
              <span className="font-black text-amber-300 tabular-nums">
                +{formatNoRp(walletBalances.dompetOwner.nonTunaiMasuk + walletBalances.dompetOwner.adminDalamMasuk + walletBalances.dompetOwner.qrisMasuk)}
              </span>
            </div>
          </div>
          {(walletBalances.dompetOwner.pindahKeluar + walletBalances.dompetOwner.biayaAdminPindah) > 0 && (
            <div className="mt-1.5 text-[9px] font-black text-amber-300 flex items-center justify-between">
              <span>Dipindah ke App:</span>
              <span className="tabular-nums">-{formatRupiah(walletBalances.dompetOwner.pindahKeluar + walletBalances.dompetOwner.biayaAdminPindah)}</span>
            </div>
          )}
        </div>

        {/* Kartu Saldo Per Aplikasi (1 Baris Penuh + 4 Kolom Rincian Rapat + Tombol + Besar) */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-2.5 sm:p-3 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-2">
            <div className="min-w-0">
              <h3 className="text-[11px] font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5 truncate">
                <i className="fa-solid fa-wallet text-blue-600 shrink-0"></i> Saldo Per Aplikasi
              </h3>
              <p className="text-[9px] font-bold text-slate-500 dark:text-slate-400 truncate mt-0.5">
                Ketuk kartu: lihat mutasi • Tombol +: tambah / pindah saldo
              </p>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800 shrink-0">
              Dompet ON
            </span>
          </div>

          <div className="space-y-1.5">
            {activeChannelIds.map(id => {
              const ch = walletBalances.channels[id];
              const style = CHANNEL_STYLES[id];
              const isSelected = selectedInspectWallet === id;
              const isMinus = ch.saldoAkhir < 0;
              const totalMasuk = ch.topupMasuk + ch.pindahMasuk;
              const totalKeluar = ch.transaksiKeluar + ch.pindahKeluar + ch.biayaAdminPindah;

              return (
                <div
                  key={id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setSelectedInspectWallet(id);
                    setShowInspectDrawer(true);
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedInspectWallet(id);
                      setShowInspectDrawer(true);
                    }
                  }}
                  className={cn(
                    "p-2.5 rounded-xl sm:rounded-2xl border text-left transition-all bg-slate-50/70 dark:bg-slate-900/50 hover:bg-white dark:hover:bg-slate-900 cursor-pointer",
                    isSelected ? style.ring : "border-slate-200 dark:border-slate-700"
                  )}
                >
                  {/* Baris Atas: Nama Aplikasi, Saldo Besar, Tombol Pensil */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className={cn("w-7 h-7 rounded-xl flex items-center justify-center shrink-0 text-[11px]", style.iconBg)}>
                        <i className={cn("fa-solid", ch.icon)}></i>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] sm:text-xs font-black text-slate-800 dark:text-slate-100 uppercase tracking-tight block truncate leading-tight">
                          {ch.label}
                        </span>
                        <span className="text-[8px] font-bold text-slate-400 dark:text-slate-500 block leading-tight">
                          {ch.mutations.length} mutasi
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <div className="text-right">
                        <p
                          className={cn(
                            "text-sm sm:text-base font-black tabular-nums leading-none",
                            isMinus ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"
                          )}
                        >
                          {formatRupiah(ch.saldoAkhir)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          openChannelPopup(id);
                        }}
                        title={`Tambah / Pindah Saldo ${ch.label}`}
                        className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-600 hover:bg-blue-700 text-white shadow-sm shadow-blue-600/25 flex items-center justify-center transition-all active:scale-95 cursor-pointer shrink-0"
                      >
                        <i className="fa-solid fa-plus text-base sm:text-lg font-black"></i>
                      </button>
                    </div>
                  </div>

                  {/* 4 Rincian 1 Baris (Opsi 1): Awal | Masuk | Keluar | Akhir tanpa Rp */}
                  <div className="mt-1.5 pt-1.5 border-t border-slate-200/80 dark:border-slate-700/60 grid grid-cols-4 gap-1 text-center">
                    <div className="px-1 py-0.5 rounded-lg bg-white/80 dark:bg-slate-800/70 min-w-0">
                      <span className="text-[8px] font-bold text-slate-500 dark:text-slate-400 block leading-tight">Awal</span>
                      <span className="text-[9.5px] sm:text-[10.5px] font-black text-slate-700 dark:text-slate-200 tabular-nums block truncate leading-tight mt-0.5">
                        {formatNoRp(ch.saldoAwal)}
                      </span>
                    </div>
                    <div className="px-1 py-0.5 rounded-lg bg-white/80 dark:bg-slate-800/70 min-w-0">
                      <span className="text-[8px] font-bold text-slate-500 dark:text-slate-400 block leading-tight">Masuk</span>
                      <span className="text-[9.5px] sm:text-[10.5px] font-black text-emerald-600 dark:text-emerald-400 tabular-nums block truncate leading-tight mt-0.5">
                        {totalMasuk > 0 ? `+${formatNoRp(totalMasuk)}` : '0'}
                      </span>
                    </div>
                    <div className="px-1 py-0.5 rounded-lg bg-white/80 dark:bg-slate-800/70 min-w-0">
                      <span className="text-[8px] font-bold text-slate-500 dark:text-slate-400 block leading-tight">Keluar</span>
                      <span className="text-[9.5px] sm:text-[10.5px] font-black text-rose-600 dark:text-rose-400 tabular-nums block truncate leading-tight mt-0.5">
                        {totalKeluar > 0 ? `-${formatNoRp(totalKeluar)}` : '0'}
                      </span>
                    </div>
                    <div className="px-1 py-0.5 rounded-lg bg-blue-50/80 dark:bg-blue-950/35 min-w-0">
                      <span className="text-[8px] font-black text-slate-700 dark:text-slate-200 block leading-tight">Akhir</span>
                      <span className={cn("text-[9.5px] sm:text-[10.5px] font-black tabular-nums block truncate leading-tight mt-0.5", isMinus ? "text-rose-600 dark:text-rose-400" : "text-blue-700 dark:text-blue-300")}>
                        {formatNoRp(ch.saldoAkhir)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}

            {showUmumCard && (() => {
              const u = walletBalances.umum;
              const totalMasuk = u.topupMasuk + u.pindahMasuk;
              const totalKeluar = u.transaksiKeluar + u.pindahKeluar + u.biayaAdminPindah;
              return (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setSelectedInspectWallet('UMUM');
                    setShowInspectDrawer(true);
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedInspectWallet('UMUM');
                      setShowInspectDrawer(true);
                    }
                  }}
                  className={cn(
                    "p-2.5 rounded-xl sm:rounded-2xl border text-left transition-all bg-slate-50/70 dark:bg-slate-900/50 cursor-pointer",
                    selectedInspectWallet === 'UMUM' ? CHANNEL_STYLES.UMUM.ring : "border-slate-200 dark:border-slate-700"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className={cn("w-7 h-7 rounded-xl flex items-center justify-center shrink-0 text-[11px]", CHANNEL_STYLES.UMUM.iconBg)}>
                        <i className="fa-solid fa-piggy-bank"></i>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] sm:text-xs font-black text-slate-800 dark:text-slate-100 uppercase block truncate leading-tight">
                          Saldo Umum
                        </span>
                        <span className="text-[8px] font-bold text-slate-400 block truncate leading-tight">
                          Tanpa label aplikasi
                        </span>
                      </div>
                    </div>
                    <span className="text-sm font-black tabular-nums text-slate-900 dark:text-white shrink-0">
                      {formatRupiah(u.saldoAkhir)}
                    </span>
                  </div>
                  <div className="mt-1.5 pt-1.5 border-t border-slate-200/80 dark:border-slate-700/60 grid grid-cols-4 gap-1 text-center">
                    <div className="px-1 py-0.5 rounded-lg bg-white/80 dark:bg-slate-800/70 min-w-0">
                      <span className="text-[8px] font-bold text-slate-500 block leading-tight">Awal</span>
                      <span className="text-[9.5px] sm:text-[10.5px] font-black tabular-nums text-slate-700 dark:text-slate-200 block truncate leading-tight mt-0.5">
                        {formatNoRp(u.saldoAwal)}
                      </span>
                    </div>
                    <div className="px-1 py-0.5 rounded-lg bg-white/80 dark:bg-slate-800/70 min-w-0">
                      <span className="text-[8px] font-bold text-slate-500 block leading-tight">Masuk</span>
                      <span className="text-[9.5px] sm:text-[10.5px] font-black tabular-nums text-emerald-600 block truncate leading-tight mt-0.5">
                        {totalMasuk > 0 ? `+${formatNoRp(totalMasuk)}` : '0'}
                      </span>
                    </div>
                    <div className="px-1 py-0.5 rounded-lg bg-white/80 dark:bg-slate-800/70 min-w-0">
                      <span className="text-[8px] font-bold text-slate-500 block leading-tight">Keluar</span>
                      <span className="text-[9.5px] sm:text-[10.5px] font-black tabular-nums text-rose-600 block truncate leading-tight mt-0.5">
                        {totalKeluar > 0 ? `-${formatNoRp(totalKeluar)}` : '0'}
                      </span>
                    </div>
                    <div className="px-1 py-0.5 rounded-lg bg-slate-200/60 dark:bg-slate-700/60 min-w-0">
                      <span className="text-[8px] font-black text-slate-700 dark:text-slate-200 block leading-tight">Akhir</span>
                      <span className="text-[9.5px] sm:text-[10.5px] font-black tabular-nums text-slate-900 dark:text-white block truncate leading-tight mt-0.5">
                        {formatNoRp(u.saldoAkhir)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    );
  };

  const renderActionPopupModal = () => {
    if (!actionPopup) return null;
    const quickAmounts = [100000, 500000, 1000000, 2000000];

    const renderPindahFormSection = (fixedSource?: 'LACI' | 'OWNER_NON_TUNAI') => (
      <div className="space-y-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-11 gap-2 items-end">
          <div className="sm:col-span-5">
            <label className="block text-[9px] font-black text-slate-600 dark:text-slate-300 mb-1 uppercase tracking-widest">
              DARI DOMPET ASAL
            </label>
            {fixedSource ? (
              <div className="form-input-modern w-full text-xs font-black bg-slate-100 dark:bg-slate-900 flex items-center justify-between">
                <span className="truncate">{srcMeta.label}</span>
                <span className="text-[10px] text-slate-500 ml-1 shrink-0">{formatRupiah(srcMeta.balance)}</span>
              </div>
            ) : (
              <select
                value={fromEndpoint}
                onChange={e => {
                  const nextFrom = e.target.value as WalletEndpointId;
                  setFromEndpoint(nextFrom);
                  if (nextFrom === toEndpoint) {
                    const alt = activeChannelIds.find(id => id !== nextFrom) || activeChannelIds[0];
                    setToEndpoint(alt);
                  }
                }}
                className="form-input-modern w-full text-xs font-black"
              >
                {activeChannelIds.map(id => (
                  <option key={id} value={id}>
                    {walletBalances.channels[id].label} ({formatRupiah(walletBalances.channels[id].saldoAkhir)})
                  </option>
                ))}
                <option value="LACI">
                  Laci Kasir / Tunai ({formatRupiah(walletBalances.laciKasir.saldoAkhir)})
                </option>
                <option value="OWNER_NON_TUNAI">
                  Dompet Owner / Non Tunai ({formatRupiah(walletBalances.dompetOwner.saldoAkhir)}) — PIN
                </option>
                {(walletBalances.umum.saldoAkhir !== 0 || fromEndpoint === 'UMUM') && (
                  <option value="UMUM">
                    Saldo Umum ({formatRupiah(walletBalances.umum.saldoAkhir)})
                  </option>
                )}
              </select>
            )}
          </div>

          {!fixedSource && (
            <div className="sm:col-span-1 flex justify-center">
              <button
                type="button"
                disabled={!canSwapEndpoints}
                onClick={() => {
                  if (!canSwapEndpoints) return;
                  const oldFrom = fromEndpoint as TransferSystemId;
                  const oldTo = toEndpoint as TransferSystemId;
                  setFromEndpoint(oldTo);
                  setToEndpoint(oldFrom);
                }}
                title={canSwapEndpoints ? 'Tukar posisi asal & tujuan' : 'Setor Tunai / Dompet Owner hanya bisa ke Aplikasi'}
                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-indigo-50 hover:text-indigo-600 flex items-center justify-center transition-all disabled:opacity-40 cursor-pointer"
              >
                <i className="fa-solid fa-right-left text-[11px]"></i>
              </button>
            </div>
          )}

          <div className={fixedSource ? "sm:col-span-6" : "sm:col-span-5"}>
            <label className="block text-[9px] font-black text-slate-600 dark:text-slate-300 mb-1 uppercase tracking-widest">
              KE DOMPET TUJUAN
            </label>
            <select
              value={toEndpoint}
              onChange={e => setToEndpoint(e.target.value as WalletChannelKey)}
              className="form-input-modern w-full text-xs font-black"
            >
              {activeChannelIds
                .filter(id => id !== fromEndpoint)
                .map(id => (
                  <option key={id} value={id}>
                    {walletBalances.channels[id].label} ({formatRupiah(walletBalances.channels[id].saldoAkhir)})
                  </option>
                ))}
            </select>
          </div>
        </div>

        {fromEndpoint === 'LACI' && (
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-[10px] font-bold text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
            <i className="fa-solid fa-money-bill-transfer mt-0.5 shrink-0"></i>
            <span>
              <strong>Setor Tunai Laci → Aplikasi:</strong> Laci Kasir berkurang &amp; {dstMeta.label} bertambah.
            </span>
          </div>
        )}

        {fromEndpoint === 'OWNER_NON_TUNAI' && (
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[10px] font-bold text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <i className="fa-solid fa-shield-halved mt-0.5 shrink-0 text-amber-600"></i>
            <span>
              <strong>Wajib PIN Owner:</strong> Memindahkan dana penampung Owner ke {dstMeta.label}.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[9px] font-black text-slate-600 dark:text-slate-300 mb-1 uppercase tracking-widest">
              NOMINAL PINDAH (RP)
            </label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="0"
              value={pindahNominal}
              onChange={e => setPindahNominal(formatInputRupiah(e.target.value))}
              className="form-input-modern w-full text-base font-black text-indigo-700 dark:text-indigo-300 tabular-nums"
            />
          </div>

          <div>
            <label className="block text-[9px] font-black text-slate-600 dark:text-slate-300 mb-1 uppercase tracking-widest">
              BIAYA ADMIN (OPSIONAL)
            </label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="0"
              value={pindahAdmin}
              onChange={e => setPindahAdmin(formatInputRupiah(e.target.value))}
              className="form-input-modern w-full text-base font-black text-slate-700 dark:text-slate-200 tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {quickAmounts.map(amt => (
            <button
              key={amt}
              type="button"
              onClick={() => setPindahNominal(formatInputRupiah(String(amt)))}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 dark:bg-slate-900 dark:text-slate-300 text-[9px] font-black border border-slate-200 dark:border-slate-700 cursor-pointer"
            >
              {amt >= 1000000 ? `${amt / 1000000} Jt` : `${amt / 1000} Rb`}
            </button>
          ))}
          {pindahNominal && (
            <button
              type="button"
              onClick={() => {
                setPindahNominal('');
                setPindahAdmin('');
              }}
              className="px-2 py-1 rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 text-[9px] font-black cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>

        <div>
          <label className="block text-[9px] font-black text-slate-600 dark:text-slate-300 mb-1 uppercase tracking-widest">
            CATATAN (OPSIONAL)
          </label>
          <input
            type="text"
            placeholder="Contoh: Isi stok Order Kuota"
            value={pindahNote}
            onChange={e => setPindahNote(e.target.value)}
            className="form-input-modern w-full text-xs"
          />
        </div>

        {isAdminExceedsNominal && (
          <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700 text-[10px] font-bold text-rose-700 dark:text-rose-300 flex items-start gap-2">
            <i className="fa-solid fa-circle-exclamation text-rose-600 mt-0.5 shrink-0"></i>
            <span>
              Biaya admin ({formatRupiah(pindahAdminNum)}) harus lebih kecil dari nominal pindah ({formatRupiah(pindahNominalNum)}).
            </span>
          </div>
        )}

        {isSourceInsufficient && (
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-[10px] font-bold text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <i className="fa-solid fa-triangle-exclamation text-amber-600 mt-0.5 shrink-0"></i>
            <span>
              Saldo <strong>{srcMeta.label}</strong> ({formatRupiah(srcMeta.balance)}) lebih kecil dari total keluar ({formatRupiah(totalOutFromSource)}).
            </span>
          </div>
        )}

        {pindahNominalNum > 0 && (
          <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/60 space-y-1 text-[11px]">
            <div className="flex items-center justify-between text-[9px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
              <span>Rincian Potong Biaya Admin</span>
              <span>{pindahAdminNum > 0 ? `Admin -${formatRupiah(pindahAdminNum)}` : 'Gratis Admin'}</span>
            </div>
            <div className="flex items-center justify-between font-bold text-slate-700 dark:text-slate-200 tabular-nums">
              <span className="truncate pr-2">Keluar {srcMeta.label}:</span>
              <span className="text-rose-600 dark:text-rose-400 font-black">
                {formatRupiah(srcMeta.balance)} → {formatRupiah(srcMeta.balance - totalOutFromSource)}
              </span>
            </div>
            {pindahAdminNum > 0 && (
              <div className="flex items-center justify-between font-bold text-slate-500 dark:text-slate-400 tabular-nums text-[10px]">
                <span className="truncate pr-2">Biaya Admin (Potong Saldo &amp; Laba):</span>
                <span className="font-black text-amber-700 dark:text-amber-400">
                  -{formatRupiah(pindahAdminNum)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between font-bold text-slate-700 dark:text-slate-200 tabular-nums">
              <span className="truncate pr-2">Bersih Masuk {dstMeta.label}:</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-black">
                {formatRupiah(dstMeta.balance)} → {formatRupiah(dstMeta.balance + netToDest)}
              </span>
            </div>
          </div>
        )}

        {renderTargetKasirSelectorBox()}

        <button
          type="button"
          onClick={handleSubmitPindahSaldo}
          disabled={props.isSaving || pindahNominalNum <= 0 || isAdminExceedsNominal || fromEndpoint === toEndpoint || needsKasirSelection}
          className={cn(
            "w-full text-white text-xs font-black py-3.5 rounded-xl shadow-md transition-all active:scale-[0.98] uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer",
            fromEndpoint === 'OWNER_NON_TUNAI'
              ? "bg-amber-600 hover:bg-amber-700 shadow-amber-600/20"
              : "bg-indigo-600 hover:bg-indigo-700 shadow-indigo-600/20"
          )}
        >
          {props.isSaving ? (
            <i className="fa-solid fa-circle-notch fa-spin"></i>
          ) : (
            <i className={cn("fa-solid", fromEndpoint === 'OWNER_NON_TUNAI' ? "fa-shield-halved" : "fa-right-left")}></i>
          )}
          {props.isSaving
            ? 'MEMPROSES...'
            : fromEndpoint === 'OWNER_NON_TUNAI'
              ? 'VERIFIKASI PIN & PINDAH DARI OWNER'
              : 'PROSES PINDAH SALDO'}
        </button>
      </div>
    );

    const renderTopupFormSection = (isLaciModalOnly: boolean) => {
      const targetBal = isLaciModalOnly
        ? walletBalances.laciKasir.saldoAkhir
        : walletBalances.channels[topupTarget === 'MODAL_TUNAI' ? activeChannelIds[0] : topupTarget]?.saldoAkhir || 0;
      const targetLbl = isLaciModalOnly
        ? 'Laci Kasir (Modal Tunai)'
        : walletBalances.channels[topupTarget === 'MODAL_TUNAI' ? activeChannelIds[0] : topupTarget]?.label || '';

      return (
        <div className="space-y-3.5">
          <div>
            <label className="block text-[9px] font-black text-slate-600 dark:text-slate-300 mb-1 uppercase tracking-widest">
              {isLaciModalOnly ? 'NOMINAL MODAL TUNAI (RP)' : 'NOMINAL TAMBAH SALDO (RP)'}
            </label>
            <input
              type="text"
              inputMode="numeric"
              placeholder="0"
              value={topupNominal}
              onChange={e => setTopupNominal(formatInputRupiah(e.target.value))}
              className="form-input-modern w-full text-lg font-black text-blue-700 dark:text-blue-300 tabular-nums"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {quickAmounts.map(amt => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setTopupNominal(formatInputRupiah(String(amt)))}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 dark:bg-slate-900 dark:text-slate-300 text-[9px] font-black border border-slate-200 dark:border-slate-700 cursor-pointer"
                >
                  {amt >= 1000000 ? `${amt / 1000000} Jt` : `${amt / 1000} Rb`}
                </button>
              ))}
              {topupNominal && (
                <button
                  type="button"
                  onClick={() => setTopupNominal('')}
                  className="px-2 py-1 rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 text-[9px] font-black cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[9px] font-black text-slate-600 dark:text-slate-300 mb-1 uppercase tracking-widest">
              CATATAN (OPSIONAL)
            </label>
            <input
              type="text"
              placeholder={isLaciModalOnly ? 'Contoh: Tambah uang kembalian' : 'Contoh: Deposit dari Owner'}
              value={topupNote}
              onChange={e => setTopupNote(e.target.value)}
              className="form-input-modern w-full text-xs"
            />
          </div>

          {topupNominalNum > 0 && (
            <div className="p-3 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 space-y-1">
              <div className="text-[9px] font-black uppercase tracking-wider text-blue-700 dark:text-blue-300">
                Simulasi Setelah Simpan ({targetLbl})
              </div>
              <div className="flex items-center justify-between text-xs font-black text-slate-800 dark:text-slate-100 tabular-nums">
                <span>{formatRupiah(targetBal)}</span>
                <i className="fa-solid fa-arrow-right text-[10px] text-blue-500"></i>
                <span className="text-emerald-600 dark:text-emerald-400">
                  {formatRupiah(targetBal + topupNominalNum)}
                </span>
              </div>
            </div>
          )}

          {renderTargetKasirSelectorBox()}

          <button
            type="button"
            onClick={handleSubmitWalletTopup}
            disabled={props.isSaving || topupNominalNum <= 0 || needsKasirSelection}
            className={cn(
              "w-full text-white text-xs font-black py-3.5 rounded-xl shadow-md transition-all active:scale-[0.98] uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer",
              isLaciModalOnly
                ? "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20"
                : "bg-blue-600 hover:bg-blue-700 shadow-blue-600/20"
            )}
          >
            {props.isSaving ? (
              <i className="fa-solid fa-circle-notch fa-spin"></i>
            ) : (
              <i className="fa-solid fa-cloud-arrow-up"></i>
            )}
            {props.isSaving ? 'MEMPROSES...' : isLaciModalOnly ? 'SIMPAN MODAL TUNAI LACI' : 'SIMPAN SALDO'}
          </button>
        </div>
      );
    };

    const renderAmbilOwnerSection = () => (
      <div className="space-y-3.5">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60">
            <div className="text-[9px] font-black text-emerald-700 dark:text-emerald-300 uppercase">Sisa Laci Kasir</div>
            <div className="text-sm font-black text-emerald-900 dark:text-white tabular-nums mt-0.5">
              {formatRupiah(walletBalances.laciKasir.saldoAkhir)}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60">
            <div className="text-[9px] font-black text-amber-700 dark:text-amber-300 uppercase">Diambil Hari Ini</div>
            <div className="text-sm font-black text-amber-900 dark:text-white tabular-nums mt-0.5">
              {formatRupiah(walletBalances.laciKasir.ambilTunaiOwner)}
            </div>
          </div>
        </div>

        <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/50 text-[10px] font-bold text-amber-800 dark:text-amber-200 flex items-start gap-2">
          <i className="fa-solid fa-shield-halved mt-0.5 shrink-0 text-amber-600"></i>
          <span>Memerlukan verifikasi <strong>PIN Owner</strong>. Memotong uang fisik Laci tanpa ubah omzet/laba.</span>
        </div>

        <div>
          <label className="block text-[9px] font-black text-slate-600 dark:text-slate-300 mb-1 uppercase tracking-widest">
            NOMINAL TUNAI DIAMBIL OWNER (RP)
          </label>
          <input
            type="text"
            inputMode="numeric"
            placeholder="0"
            value={ambilNominal}
            onChange={e => setAmbilNominal(formatInputRupiah(e.target.value))}
            className="form-input-modern w-full text-lg font-black text-amber-700 dark:text-amber-300 tabular-nums"
          />
          <div className="flex flex-wrap gap-1.5 mt-2">
            {quickAmounts.map(amt => (
              <button
                key={amt}
                type="button"
                onClick={() => setAmbilNominal(formatInputRupiah(String(amt)))}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-amber-50 text-slate-700 hover:text-amber-700 dark:bg-slate-900 dark:text-slate-300 text-[9px] font-black border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                {amt >= 1000000 ? `${amt / 1000000} Jt` : `${amt / 1000} Rb`}
              </button>
            ))}
            {walletBalances.laciKasir.saldoAkhir > 0 && (
              <button
                type="button"
                onClick={() => setAmbilNominal(formatInputRupiah(String(walletBalances.laciKasir.saldoAkhir)))}
                className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 text-[9px] font-black border border-emerald-200 dark:border-emerald-800 cursor-pointer"
              >
                Semua Laci
              </button>
            )}
          </div>
        </div>

        <div>
          <label className="block text-[9px] font-black text-slate-600 dark:text-slate-300 mb-1 uppercase tracking-widest">
            CATATAN (OPSIONAL)
          </label>
          <input
            type="text"
            placeholder="Contoh: Setoran tunai siang oleh Owner"
            value={ambilNote}
            onChange={e => setAmbilNote(e.target.value)}
            className="form-input-modern w-full text-xs"
          />
        </div>

        {ambilNominalNum > walletBalances.laciKasir.saldoAkhir && (
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-[10px] font-bold text-amber-800 dark:text-amber-200 flex items-start gap-2">
            <i className="fa-solid fa-triangle-exclamation text-amber-600 mt-0.5 shrink-0"></i>
            <span>Nominal melebihi sisa Laci Kasir saat ini ({formatRupiah(walletBalances.laciKasir.saldoAkhir)}).</span>
          </div>
        )}

        {renderTargetKasirSelectorBox()}

        <button
          type="button"
          onClick={handleRequestAmbilTunai}
          disabled={props.isSaving || ambilNominalNum <= 0 || needsKasirSelection}
          className="w-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-black py-3.5 rounded-xl shadow-md shadow-amber-600/20 transition-all active:scale-[0.98] uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          {props.isSaving ? (
            <i className="fa-solid fa-circle-notch fa-spin"></i>
          ) : (
            <i className="fa-solid fa-shield-halved"></i>
          )}
          {props.isSaving ? 'MEMPROSES...' : 'VERIFIKASI PIN & AMBIL TUNAI'}
        </button>

        {walletBalances.laciKasir.ambilOwnerMutations.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-700/70 space-y-1.5 max-h-32 overflow-y-auto">
            <div className="text-[9px] font-black uppercase text-slate-500">Riwayat Ambil Hari Ini</div>
            {[...walletBalances.laciKasir.ambilOwnerMutations]
              .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
              .map((m, idx) => (
                <div key={`${m.id}-${idx}`} className="flex items-center justify-between text-[10px] p-2 rounded-lg bg-amber-50/50 dark:bg-amber-950/20">
                  <span className="font-bold text-slate-700 dark:text-slate-200 truncate pr-2">{m.label}</span>
                  <span className="font-black text-rose-600 tabular-nums shrink-0">{formatRupiah(m.amount)}</span>
                </div>
              ))}
          </div>
        )}
      </div>
    );

    const popupHeaderTitle =
      actionPopup.kind === 'channel'
        ? walletBalances.channels[actionPopup.channelId]?.label
        : actionPopup.kind === 'laci'
          ? 'Kelola Laci Kasir (Tunai)'
          : 'Pindah dari Dompet Owner';

    const popupHeaderBalance =
      actionPopup.kind === 'channel'
        ? walletBalances.channels[actionPopup.channelId]?.saldoAkhir || 0
        : actionPopup.kind === 'laci'
          ? walletBalances.laciKasir.saldoAkhir
          : walletBalances.dompetOwner.saldoAkhir;

    const popupHeaderBg =
      actionPopup.kind === 'owner'
        ? 'from-slate-800 to-slate-900'
        : actionPopup.kind === 'laci'
          ? 'from-emerald-600 to-teal-700'
          : 'from-blue-600 to-indigo-700';

    return (
      <div className="fixed inset-0 z-[240] flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150">
        <div className="w-full max-w-md bg-white dark:bg-slate-800 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden max-h-[90vh] flex flex-col">
          <div className={cn("bg-gradient-to-r px-5 py-4 flex items-center justify-between text-white shrink-0", popupHeaderBg)}>
            <div className="min-w-0">
              <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider truncate">{popupHeaderTitle}</h3>
              <p className="text-[11px] font-black text-white/90 tabular-nums mt-0.5">
                Saldo Saat Ini: {formatRupiah(popupHeaderBalance)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActionPopup(null)}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
            >
              <i className="fa-solid fa-xmark text-sm"></i>
            </button>
          </div>

          {actionPopup.kind === 'channel' && (
            <div className="p-2 bg-slate-100 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setChannelPopupTab('tambah')}
                className={cn(
                  "py-2 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer",
                  channelPopupTab === 'tambah' ? "bg-blue-600 text-white shadow-xs" : "text-slate-600 dark:text-slate-400"
                )}
              >
                <i className="fa-solid fa-plus-circle"></i> Tambah Saldo
              </button>
              <button
                type="button"
                onClick={() => setChannelPopupTab('pindah')}
                className={cn(
                  "py-2 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer",
                  channelPopupTab === 'pindah' ? "bg-indigo-600 text-white shadow-xs" : "text-slate-600 dark:text-slate-400"
                )}
              >
                <i className="fa-solid fa-right-left"></i> Pindah Saldo
              </button>
            </div>
          )}

          {actionPopup.kind === 'laci' && (
            <div className="p-2 bg-slate-100 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-700 grid grid-cols-3 gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setLaciPopupTab('modal');
                  setTopupTarget('MODAL_TUNAI');
                }}
                className={cn(
                  "py-2 px-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer",
                  laciPopupTab === 'modal' ? "bg-emerald-600 text-white shadow-xs" : "text-slate-600 dark:text-slate-400"
                )}
              >
                <i className="fa-solid fa-plus-circle"></i> Modal Tunai
              </button>
              <button
                type="button"
                onClick={() => {
                  setLaciPopupTab('setor');
                  setFromEndpoint('LACI');
                }}
                className={cn(
                  "py-2 px-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer",
                  laciPopupTab === 'setor' ? "bg-indigo-600 text-white shadow-xs" : "text-slate-600 dark:text-slate-400"
                )}
              >
                <i className="fa-solid fa-right-left"></i> Setor ke App
              </button>
              <button
                type="button"
                onClick={() => setLaciPopupTab('ambil')}
                className={cn(
                  "py-2 px-1.5 rounded-xl text-[9px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer",
                  laciPopupTab === 'ambil' ? "bg-amber-600 text-white shadow-xs" : "text-slate-600 dark:text-slate-400"
                )}
              >
                <i className="fa-solid fa-hand-holding-dollar"></i> Ambil Owner
              </button>
            </div>
          )}

          <div className="p-4 overflow-y-auto">
            {actionPopup.kind === 'channel' &&
              (channelPopupTab === 'tambah' ? renderTopupFormSection(false) : renderPindahFormSection())}
            {actionPopup.kind === 'laci' &&
              (laciPopupTab === 'modal'
                ? renderTopupFormSection(true)
                : laciPopupTab === 'setor'
                  ? renderPindahFormSection('LACI')
                  : renderAmbilOwnerSection())}
            {actionPopup.kind === 'owner' && renderPindahFormSection('OWNER_NON_TUNAI')}
          </div>
        </div>
      </div>
    );
  };

  const renderSaldoAwalPopup = () => {
    if (!showSaldoAwalPopup) return null;

    const batchItemsCount =
      activeChannelIds.filter(id => parseNominal(saldoAwalInputs[id] || '') > 0).length +
      (parseNominal(saldoAwalInputs.LACI || '') > 0 ? 1 : 0);

    const batchTotalNominal =
      activeChannelIds.reduce((sum, id) => sum + parseNominal(saldoAwalInputs[id] || ''), 0) +
      parseNominal(saldoAwalInputs.LACI || '');

    const laciAwalTercatat = walletBalances.laciKasir.modalTunaiMasuk || 0;

    return (
      <div className="fixed inset-0 z-[240] flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150">
        <div className="w-full max-w-md bg-white dark:bg-slate-800 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden max-h-[92vh] flex flex-col">
          {/* Header */}
          <div className="bg-gradient-to-r from-indigo-600 to-blue-700 px-4 sm:px-5 py-3.5 flex items-center justify-between text-white shrink-0">
            <div className="min-w-0 pr-2">
              <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider truncate flex items-center gap-1.5">
                <i className="fa-solid fa-sun text-amber-300"></i> Input Saldo Awal
              </h3>
              <p className="text-[10px] font-bold text-indigo-100 truncate mt-0.5">
                Isi yang ada saldo awalnya saja (kosongkan jika Rp 0)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSaldoAwalPopup(false)}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
            >
              <i className="fa-solid fa-xmark text-sm"></i>
            </button>
          </div>

          {/* Body Scrollable */}
          <div className="p-3.5 sm:p-4 overflow-y-auto space-y-3">
            {hasAnySaldoAwalToday && (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 flex items-start gap-2 text-[10px] text-amber-800 dark:text-amber-200 font-bold leading-snug">
                <i className="fa-solid fa-triangle-exclamation text-amber-600 dark:text-amber-400 mt-0.5 shrink-0"></i>
                <span>
                  Hari ini sudah ada Saldo Awal / Operan Shift tercatat. Isi hanya dompet yang masih Rp 0 agar tidak dobel.
                </span>
              </div>
            )}

            {/* Daftar Dompet Aplikasi + Laci Kasir */}
            <div className="space-y-2">
              {activeChannelIds.map(id => {
                const ch = walletBalances.channels[id];
                const style = CHANNEL_STYLES[id];
                const awalTercatat = ch?.saldoAwal || 0;
                const valStr = saldoAwalInputs[id] || '';
                const valNum = parseNominal(valStr);

                return (
                  <div
                    key={id}
                    className={cn(
                      "p-2.5 rounded-2xl border flex items-center justify-between gap-2 transition-all",
                      valNum > 0
                        ? "bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-300 dark:border-indigo-700"
                        : "bg-slate-50/80 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700"
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div className={cn("w-7 h-7 rounded-xl flex items-center justify-center shrink-0 text-[11px]", style.iconBg)}>
                        <i className={cn("fa-solid", ch.icon)}></i>
                      </div>
                      <div className="min-w-0">
                        <span className="text-[11px] font-black text-slate-800 dark:text-slate-100 uppercase block truncate leading-tight">
                          {ch.label}
                        </span>
                        <span
                          className={cn(
                            "text-[9px] font-bold block truncate mt-0.5 tabular-nums",
                            awalTercatat > 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-400 dark:text-slate-500"
                          )}
                        >
                          Awal: {formatRupiah(awalTercatat)}
                        </span>
                      </div>
                    </div>

                    <div className="relative w-[132px] sm:w-[150px] shrink-0">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-400 pointer-events-none">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={valStr}
                        onChange={e =>
                          setSaldoAwalInputs(prev => ({
                            ...prev,
                            [id]: formatInputRupiah(e.target.value)
                          }))
                        }
                        className="w-full pl-7 pr-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-black text-right text-slate-900 dark:text-white tabular-nums outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                );
              })}

              {/* Baris Laci Kasir (Tunai) */}
              <div
                className={cn(
                  "p-2.5 rounded-2xl border flex items-center justify-between gap-2 transition-all",
                  parseNominal(saldoAwalInputs.LACI || '') > 0
                    ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700"
                    : "bg-slate-50/80 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700"
                )}
              >
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div className="w-7 h-7 rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300 flex items-center justify-center shrink-0 text-[11px]">
                    <i className="fa-solid fa-cash-register"></i>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-black text-slate-800 dark:text-slate-100 uppercase block truncate leading-tight">
                      Laci Kasir
                    </span>
                    <span
                      className={cn(
                        "text-[9px] font-bold block truncate mt-0.5 tabular-nums",
                        laciAwalTercatat > 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-400 dark:text-slate-500"
                      )}
                    >
                      Awal: {formatRupiah(laciAwalTercatat)}
                    </span>
                  </div>
                </div>

                <div className="relative w-[132px] sm:w-[150px] shrink-0">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-400 pointer-events-none">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={saldoAwalInputs.LACI || ''}
                    onChange={e =>
                      setSaldoAwalInputs(prev => ({
                        ...prev,
                        LACI: formatInputRupiah(e.target.value)
                      }))
                    }
                    className="w-full pl-7 pr-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-black text-right text-slate-900 dark:text-white tabular-nums outline-none focus:border-emerald-500"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-[9px] font-black text-slate-600 dark:text-slate-300 mb-1 uppercase tracking-widest">
                CATATAN (OPSIONAL)
              </label>
              <input
                type="text"
                placeholder="Contoh: Saldo awal shift pagi"
                value={saldoAwalNote}
                onChange={e => setSaldoAwalNote(e.target.value)}
                className="form-input-modern w-full text-xs"
              />
            </div>

            {renderTargetKasirSelectorBox()}
          </div>

          {/* Footer Ringkasan & Simpan */}
          <div className="px-3.5 sm:px-4 py-3 bg-slate-50 dark:bg-slate-900/70 border-t border-slate-200 dark:border-slate-700 space-y-2.5 shrink-0">
            <div className="flex items-center justify-between text-[11px] font-black">
              <span className="text-slate-500 dark:text-slate-400">
                {batchItemsCount} dompet diisi
              </span>
              <span className="text-indigo-700 dark:text-indigo-300 tabular-nums">
                Total: {formatRupiah(batchTotalNominal)}
              </span>
            </div>
            <button
              type="button"
              onClick={handleSubmitSaldoAwalBatch}
              disabled={props.isSaving || batchItemsCount === 0 || needsKasirSelection}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black py-3 rounded-xl shadow-md shadow-indigo-600/20 transition-all active:scale-[0.98] uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {props.isSaving ? (
                <i className="fa-solid fa-circle-notch fa-spin"></i>
              ) : (
                <i className="fa-solid fa-cloud-arrow-up"></i>
              )}
              {props.isSaving ? 'MEMPROSES...' : 'SIMPAN SALDO AWAL'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderModalRekapPopup = () => {
    if (!showModalRekapPopup) return null;

    return (
      <div
        className="fixed inset-0 z-[240] flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150"
        onClick={() => setShowModalRekapPopup(false)}
      >
        <div
          className="w-full max-w-md bg-white dark:bg-slate-800 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden max-h-[90vh] flex flex-col"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-indigo-600 to-blue-700 px-4 sm:px-5 py-3.5 flex items-center justify-between text-white shrink-0">
            <div className="min-w-0 pr-2">
              <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider flex items-center gap-1.5">
                <i className="fa-solid fa-scale-balanced text-indigo-100"></i> Rincian Modal &amp; Pemakaian
              </h3>
              <p className="text-[10px] font-bold text-indigo-100 mt-0.5 tabular-nums">
                Total Modal Awal: {formatRupiah(modalSummary.totalModalSemua)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowModalRekapPopup(false)}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
            >
              <i className="fa-solid fa-xmark text-sm"></i>
            </button>
          </div>

          {/* Body */}
          <div className="p-3.5 sm:p-4 overflow-y-auto space-y-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-200/90 dark:divide-slate-700/80 overflow-hidden bg-white dark:bg-slate-800/60">
              {/* 1. Modal Bank / Isi Saldo Aplikasi */}
              <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                <div className="min-w-0">
                  <span className="text-[10.5px] font-black text-blue-700 dark:text-blue-300 uppercase tracking-wide block">
                    Modal Bank (Isi Saldo Aplikasi)
                  </span>
                  <p className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                    Awal: {formatNoRp(modalSummary.appSaldoAwal)} + Isi: {formatNoRp(modalSummary.appTopupMasuk)}
                  </p>
                </div>
                <p className="text-xs sm:text-sm font-black text-blue-900 dark:text-blue-100 tabular-nums shrink-0 text-right">
                  {formatRupiah(modalSummary.totalIsiAplikasi)}
                </p>
              </div>

              {/* 2. Modal Laci / Tambah Laci Kasir */}
              <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                <div className="min-w-0">
                  <span className="text-[10.5px] font-black text-emerald-700 dark:text-emerald-300 uppercase tracking-wide block">
                    Modal Laci (Tambah Laci Kasir)
                  </span>
                  <p className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                    Total modal tunai laci masuk hari ini
                  </p>
                </div>
                <p className="text-xs sm:text-sm font-black text-emerald-900 dark:text-emerald-100 tabular-nums shrink-0 text-right">
                  {formatRupiah(modalSummary.totalTambahLaci)}
                </p>
              </div>

              {/* Total Modal Gabungan */}
              <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-slate-50 dark:bg-slate-900/50">
                <span className="text-[10.5px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-wide">
                  Total Modal Awal (Bank + Laci)
                </span>
                <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tabular-nums shrink-0 text-right">
                  {formatRupiah(modalSummary.totalModalSemua)}
                </p>
              </div>

              {/* 3. Total Terpakai */}
              <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                <div className="min-w-0">
                  <span className="text-[10.5px] font-black text-rose-700 dark:text-rose-300 uppercase tracking-wide block">
                    Total Terpakai
                  </span>
                  <p className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                    App: {formatNoRp(modalSummary.terpakaiAplikasi)} • Tarik Laci: {formatNoRp(modalSummary.terpakaiLaciTarik)}
                  </p>
                </div>
                <p className="text-xs sm:text-sm font-black text-rose-700 dark:text-rose-300 tabular-nums shrink-0 text-right">
                  {formatRupiah(modalSummary.totalTerpakai)}
                </p>
              </div>

              {/* 4. Sisa Bank + Laci */}
              <div className="flex items-center justify-between gap-2 px-3 py-2.5 bg-indigo-50/60 dark:bg-indigo-950/30">
                <div className="min-w-0">
                  <span className="text-[10.5px] font-black text-indigo-700 dark:text-indigo-300 uppercase tracking-wide block">
                    Sisa Bank + Laci Saat Ini
                  </span>
                  <p className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                    Bank: {formatNoRp(modalSummary.sisaAplikasi)} • Laci: {formatNoRp(modalSummary.sisaLaci)}
                  </p>
                </div>
                <p className="text-xs sm:text-sm font-black text-indigo-900 dark:text-indigo-100 tabular-nums shrink-0 text-right">
                  {formatRupiah(modalSummary.totalSisa)}
                </p>
              </div>
            </div>

            <p className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 leading-relaxed px-1">
              * Setoran tunai dari Laci ke Aplikasi tidak dihitung dobel sebagai Modal Awal karena merupakan perpindahan kas internal.
            </p>
          </div>

          {/* Footer */}
          <div className="px-3.5 sm:px-4 py-3 bg-slate-50 dark:bg-slate-900/70 border-t border-slate-200 dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => setShowModalRekapPopup(false)}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-indigo-600 dark:hover:bg-indigo-700 text-white text-xs font-black uppercase tracking-widest cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    );
  };

  const renderWalletMutationsCard = () => {
    const isLaciSelected = selectedInspectWallet === 'LACI';
    const isOwnerSelected = selectedInspectWallet === 'OWNER_NON_TUNAI';
    const inspectedChannel = !isLaciSelected && !isOwnerSelected
      ? (selectedInspectWallet === 'UMUM' ? walletBalances.umum : walletBalances.channels[selectedInspectWallet])
      : null;

    const rawMutations = isOwnerSelected
      ? walletBalances.dompetOwner.mutations
      : (inspectedChannel?.mutations || []);

    const sortedMutations = [...rawMutations]
      .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
      .slice(0, 12);

    return (
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5 shadow-sm">
        <button
          type="button"
          onClick={() => setShowInspectDrawer(v => !v)}
          className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="min-w-0">
            <h4 className="text-[11px] font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center gap-1.5 truncate">
              <i className={cn("fa-solid", isOwnerSelected ? "fa-vault text-amber-600" : "fa-clock-rotate-left text-indigo-600")}></i>
              {isLaciSelected
                ? 'Rincian Arus Laci Kasir'
                : isOwnerSelected
                  ? 'Mutasi Dompet Owner (Saldo Non Tunai)'
                  : `Mutasi ${inspectedChannel?.label || ''}`}
            </h4>
            <p className="text-[9px] font-bold text-slate-400">
              {isLaciSelected
                ? 'Ringkasan uang fisik masuk & keluar hari ini'
                : `${rawMutations.length} mutasi tercatat hari ini`}
            </p>
          </div>
          <i className={cn("fa-solid fa-chevron-down text-xs text-slate-400 transition-transform", showInspectDrawer && "rotate-180")}></i>
        </button>

        {showInspectDrawer && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-700/70">
            {isLaciSelected ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 text-[10px]">
                  <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/60">
                    <div className="text-slate-400 font-bold">Modal Awal Tunai</div>
                    <div className="font-black text-slate-800 dark:text-white tabular-nums">+{formatRupiah(walletBalances.laciKasir.modalTunaiMasuk)}</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/60">
                    <div className="text-slate-400 font-bold">Penjualan + Admin + Paket/POS</div>
                    <div className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                      +{formatRupiah(
                        walletBalances.laciKasir.penjualanDigitalTunai +
                          walletBalances.laciKasir.penjualanAksesorisTunai +
                          walletBalances.laciKasir.adminTunai +
                          walletBalances.laciKasir.voucherTunai
                      )}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/60">
                    <div className="text-slate-400 font-bold">Tarik Tunai &amp; Setor App</div>
                    <div className="font-black text-rose-600 dark:text-rose-400 tabular-nums">
                      -{formatRupiah(
                        walletBalances.laciKasir.tarikTunaiKeluar +
                          walletBalances.laciKasir.setorKeAplikasi +
                          walletBalances.laciKasir.biayaAdminSetor
                      )}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/40">
                    <div className="text-amber-700 dark:text-amber-300 font-bold">Diambil Owner (Tunai)</div>
                    <div className="font-black text-rose-600 dark:text-rose-400 tabular-nums">
                      -{formatRupiah(walletBalances.laciKasir.ambilTunaiOwner)}
                    </div>
                  </div>
                </div>
                {walletBalances.laciKasir.ambilOwnerMutations.length > 0 && (
                  <div className="space-y-1 max-h-36 overflow-y-auto pr-1">
                    {[...walletBalances.laciKasir.ambilOwnerMutations]
                      .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
                      .map((m, idx) => {
                        const jam = m.timestamp ? parseLocalISO(m.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
                        return (
                          <div key={`${m.id}-${idx}`} className="flex items-center justify-between gap-2 p-2 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 text-[10px]">
                            <span className="font-bold text-slate-700 dark:text-slate-200 truncate">{jam} • {m.label}</span>
                            <span className="font-black text-rose-600 dark:text-rose-400 tabular-nums shrink-0">{formatRupiah(m.amount)}</span>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            ) : sortedMutations.length === 0 ? (
              <p className="text-center py-4 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Belum ada mutasi di dompet ini hari ini
              </p>
            ) : (
              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {sortedMutations.map((m, idx) => {
                  const jam = m.timestamp ? parseLocalISO(m.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
                  const isPos = m.amount >= 0;
                  return (
                    <div
                      key={`${m.id}-${idx}`}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/50 text-[10px]"
                    >
                      <div className="min-w-0">
                        <div className="font-black text-slate-700 dark:text-slate-200 truncate">
                          {m.label}
                        </div>
                        <div className="text-[8px] font-bold text-slate-400 flex items-center gap-1.5">
                          {jam && (
                            <>
                              <span>{jam}</span>
                              <span>•</span>
                            </>
                          )}
                          <span>{m.type.replace('_', ' ')}</span>
                          {m.adminPindah ? <span>• Adm {formatRupiah(m.adminPindah)}</span> : null}
                        </div>
                      </div>
                      <span
                        className={cn(
                          "font-black tabular-nums whitespace-nowrap",
                          isPos ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
                        )}
                      >
                        {isPos ? '+' : ''}{formatRupiah(m.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderWalletModeSwitchCard = (compact = false, mini = false) => {
    if (props.kasirRole !== 'owner' || !props.onToggleWalletMode) return null;
    const isAll = Boolean(props.isAllStoreSelected) || props.activeStoreId === 'all' || !props.activeStoreId;

    if (mini) {
      return (
        <div
          className={cn(
            "rounded-xl border transition-all flex items-center justify-between gap-1.5 px-2 py-1.5 shadow-xs min-w-0 h-full",
            walletMode
              ? "bg-emerald-50/90 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70"
              : "bg-slate-100/90 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
          )}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <div
              className={cn(
                "w-6 h-6 rounded-lg flex items-center justify-center shrink-0 text-[10px]",
                walletMode
                  ? "bg-emerald-600 text-white"
                  : "bg-white dark:bg-slate-700 text-slate-500 dark:text-slate-300 border border-slate-200 dark:border-slate-600"
              )}
            >
              <i className="fa-solid fa-wallet"></i>
            </div>
            <div className="min-w-0 flex items-center gap-1">
              <span className="text-[10px] font-black text-slate-800 dark:text-slate-100 uppercase tracking-tight truncate">
                Dompet
              </span>
              <span
                className={cn(
                  "text-[7.5px] font-black px-1 py-0.5 rounded-full uppercase shrink-0 leading-none",
                  walletMode
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-300/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                )}
              >
                {walletMode ? 'ON' : 'OFF'}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={isAll}
            onClick={() => props.onToggleWalletMode?.(!walletMode)}
            title={isAll ? 'Pilih toko spesifik terlebih dahulu' : walletMode ? 'Matikan Mode Dompet (OFF)' : 'Aktifkan Mode Dompet (ON)'}
            className={cn(
              "w-9 h-5 rounded-full p-0.5 transition-all duration-300 relative shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
              walletMode ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-600"
            )}
          >
            <div
              className={cn(
                "w-4 h-4 bg-white rounded-full shadow-sm transition-all duration-300",
                walletMode ? "translate-x-4" : "translate-x-0"
              )}
            ></div>
          </button>
        </div>
      );
    }

    return (
      <div
        className={cn(
          "rounded-2xl border transition-all flex items-center justify-between gap-3",
          walletMode
            ? "bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70"
            : "bg-slate-100/90 dark:bg-slate-800 border-slate-200 dark:border-slate-700",
          compact ? "px-3.5 py-2" : "p-3.5 shadow-sm"
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={cn(
              "w-8 h-8 rounded-xl flex items-center justify-center shrink-0 text-xs",
              walletMode
                ? "bg-emerald-600 text-white"
                : "bg-white dark:bg-slate-700 text-slate-500 dark:text-slate-300 border border-slate-200 dark:border-slate-600"
            )}
          >
            <i className="fa-solid fa-wallet"></i>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-black text-slate-800 dark:text-slate-100 uppercase tracking-tight">
                Mode Dompet Per-Aplikasi
              </span>
              <span
                className={cn(
                  "text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-wider",
                  walletMode
                    ? "bg-emerald-600 text-white"
                    : "bg-slate-300/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                )}
              >
                {walletMode ? 'ON' : 'OFF'}
              </span>
            </div>
            {!compact && (
              <p className="text-[9px] font-bold text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                {isAll
                  ? 'Pilih toko spesifik terlebih dahulu (bukan Semua Cabang) untuk mengubah ON/OFF.'
                  : walletMode
                    ? 'Aktif per toko — pisah saldo Bank UOB, DANA, Flip, Order Kuota & pindah saldo'
                    : 'Aktifkan untuk pisahkan saldo per aplikasi & fitur pindah saldo'}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          disabled={isAll}
          onClick={() => props.onToggleWalletMode?.(!walletMode)}
          title={isAll ? 'Pilih toko spesifik terlebih dahulu' : walletMode ? 'Matikan Mode Dompet (OFF)' : 'Aktifkan Mode Dompet (ON)'}
          className={cn(
            "w-12 h-6 rounded-full p-0.5 transition-all duration-300 relative shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed",
            walletMode ? "bg-emerald-600" : "bg-slate-300 dark:bg-slate-600"
          )}
        >
          <div
            className={cn(
              "w-5 h-5 bg-white rounded-full shadow-sm transition-all duration-300",
              walletMode ? "translate-x-6" : "translate-x-0"
            )}
          ></div>
        </button>
      </div>
    );
  };

  if (props.isPc) {
    if (walletMode) {
      return (
        <div className={cn("flex-grow h-full flex flex-col bg-slate-50 dark:bg-slate-900 overflow-hidden", props.active ? "flex" : "hidden")}>
          {renderOperkanModal()}
          <OwnerPinModal
            open={pinModalMode !== null}
            title="Verifikasi PIN Owner"
            subtitle={
              pinModalMode === 'pindah_owner'
                ? `Pindah Dompet Owner → ${dstMeta.label}`
                : 'Ambil Uang Tunai Laci Kasir'
            }
            amountPreview={pinModalMode === 'pindah_owner' ? pindahNominalNum : ambilNominalNum}
            targetKasirLabel={props.kasirRole === 'owner' ? getKasirDisplayLabel(resolvedOwnerTargetKasir) : props.kasirName}
            googleUid={props.googleUid}
            kasirList={props.kasirList}
            onClose={() => setPinModalMode(null)}
            onVerified={handleConfirmedPinAction}
          />
          <div className="flex items-center justify-between gap-4 px-8 py-5 bg-white dark:bg-slate-800 border-b border-slate-100 dark:border-slate-700 shadow-sm flex-shrink-0">
            <div>
              <h1 className="text-base font-black text-slate-800 dark:text-slate-100 tracking-wide uppercase flex items-center gap-2">
                Kelola Aset & Dompet Aplikasi
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
                  DOMPET AKTIF
                </span>
              </h1>
              <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase mt-0.5">
                Pantau saldo real per aplikasi, top-up dompet spesifik, dan pindah saldo antar aplikasi / laci kasir
              </p>
            </div>
            <div className="flex items-center gap-2.5 flex-wrap justify-end shrink-0">
              {renderKasirFilterBar(true)}
              {renderWalletModeSwitchCard(true)}
              <button
                type="button"
                onClick={() => props.setActiveView('view-beranda')}
                className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer"
              >
                <i className="fa-solid fa-arrow-left"></i> Kembali ke Beranda
              </button>
            </div>
          </div>

          <div className="flex-grow p-6 lg:p-8 overflow-y-auto scrollbar-thin">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 max-w-6xl mx-auto items-start">
              <div className="lg:col-span-7 space-y-4">
                {hasOperkan && (
                  <div className="rounded-3xl overflow-hidden shadow-sm">
                    {renderOperkanBanner()}
                  </div>
                )}
                {renderWalletCards()}
              </div>
              <div className="lg:col-span-5">
                {renderWalletMutationsCard()}
              </div>
            </div>
          </div>
          {renderActionPopupModal()}
          {renderSaldoAwalPopup()}
          {renderModalRekapPopup()}
          {renderManageOptionsModal()}
        </div>
      );
    }

    return (
      <div className={cn("flex-grow h-full flex flex-col bg-slate-50 dark:bg-slate-900 overflow-hidden", props.active ? "flex" : "hidden")}>
        {renderOperkanModal()}
        {/* Header Breadcrumb */}
        <div className="flex items-center justify-between gap-4 px-8 py-6 bg-white dark:bg-slate-800 border-b border-slate-100 dark:border-slate-700 shadow-sm flex-shrink-0">
          <div>
            <h1 className="text-base font-black text-slate-800 dark:text-slate-100 tracking-wide uppercase">Pengaturan Saldo & Modal</h1>
            <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase mt-0.5">Top-up saldo plafon bank, saldo aplikasi HP, atau setoran modal kasir</p>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap justify-end shrink-0">
            {renderKasirFilterBar(true)}
            {renderWalletModeSwitchCard(true)}
          </div>
        </div>

        {/* Content Pane */}
        <div className="flex-grow p-8 overflow-y-auto scrollbar-thin flex items-start justify-center">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 w-full max-w-5xl items-start">
            {/* Description/Explanation Cards */}
            <div className="lg:col-span-5 space-y-4">
              {/* Banner Operan Saldo (PC) */}
              {hasOperkan && (
                <div className="rounded-3xl overflow-hidden shadow-sm">
                  {renderOperkanBanner()}
                </div>
              )}
              <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm">
                <h3 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest mb-4 flex items-center gap-2">
                  <i className="fa-solid fa-circle-info text-blue-600"></i> Informasi Jenis Saldo
                </h3>
                
                <div className="space-y-4 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <div className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-700/50">
                    <p className="font-black text-slate-800 dark:text-slate-200 text-[10px] uppercase tracking-wider mb-1 flex items-center gap-1.5">
                      <i className="fa-solid fa-building-columns text-blue-600"></i> Saldo Bank (Plafon)
                    </p>
                    <p className="text-[11px] leading-relaxed">Uang digital yang mengendap di rekening bank terdaftar (misal: BRI, Mandiri, BCA) sebagai plafon transaksi Brilink.</p>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-700/50">
                    <p className="font-black text-slate-800 dark:text-slate-200 text-[10px] uppercase tracking-wider mb-1 flex items-center gap-1.5">
                      <i className="fa-solid fa-mobile-screen-button text-emerald-600"></i> Saldo Real Aplikasi (HP)
                    </p>
                    <p className="text-[11px] leading-relaxed">Saldo modal di dalam aplikasi keagenan HP (misal: Brilink Mobile, Kioser, dll) yang langsung berkurang saat melakukan transfer.</p>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-700/50">
                    <p className="font-black text-slate-800 dark:text-slate-200 text-[10px] uppercase tracking-wider mb-1 flex items-center gap-1.5">
                      <i className="fa-solid fa-cash-register text-amber-600"></i> Modal Tunai Kasir
                    </p>
                    <p className="text-[11px] leading-relaxed">Uang tunai cash di laci kasir (fisik) yang disiapkan sebagai modal kembalian atau penarikan tunai.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Input Form */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-100 dark:border-slate-700 shadow-sm space-y-6">
              <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-widest mb-1">Form Manajemen Saldo</h3>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase">Lakukan input penyesuaian/top-up saldo di bawah ini</p>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2 ml-1">JENIS SALDO</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button 
                      onClick={() => props.setIsiJenis('Saldo Bank')}
                      className={cn("py-3.5 px-4 rounded-xl border flex items-center justify-center gap-2 text-[10px] sm:text-xs font-black uppercase tracking-widest transition-all", props.isiJenis === 'Saldo Bank' ? "bg-blue-600 border-blue-500 text-white shadow-md shadow-blue-500/20" : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-blue-400/50")}
                    >
                      <i className="fa-solid fa-building-columns"></i> SALDO BANK
                    </button>
                    <button 
                      onClick={() => props.setIsiJenis('Modal Tunai Kasir')}
                      className={cn("py-3.5 px-4 rounded-xl border flex items-center justify-center gap-2 text-[10px] sm:text-xs font-black uppercase tracking-widest transition-all", props.isiJenis === 'Modal Tunai Kasir' ? "bg-emerald-600 border-emerald-500 text-white shadow-md shadow-emerald-500/20" : "bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:border-emerald-400/50")}
                    >
                      <i className="fa-solid fa-money-bill-wave"></i> KASIR (TUNAI)
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2 ml-1">NOMINAL TOP-UP (RP)</label>
                  <input 
                    ref={nominalRef}
                    type="text" 
                    inputMode="numeric" 
                    placeholder="0" 
                    value={props.isiNominal}
                    onChange={(e) => props.setIsiNominal(formatInputRupiah(e.target.value))}
                    onKeyDown={(e) => handleKeyDown(e, keteranganRef)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3.5 text-xs font-black text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800/20 tracking-wider"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest ml-1">
                      PILIHAN CEPAT (KLIK / TEKAN ANGKA)
                    </label>
                    {props.kasirRole === 'owner' && (
                      <button
                        type="button"
                        onClick={handleOpenManageOptions}
                        className="text-[9px] font-black text-blue-600 hover:text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-900/40 px-2 py-0.5 rounded-md border border-blue-200 dark:border-blue-900/50 flex items-center gap-1 transition-all"
                        title="Atur Nama Pilihan Cepat (Khusus Owner)"
                      >
                        <i className="fa-solid fa-pen-to-square text-[8px]" /> Atur Pilihan (Owner)
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {quickOptions.map((opt, idx) => {
                      const isSelected = props.isiKeterangan.split(',').map(s=>s.trim()).includes(opt)
                      return (
                        <button 
                          key={opt}
                          type="button"
                          onClick={() => toggleOption(opt)}
                          className={cn(
                            "px-3 py-1.5 rounded-lg border text-[9px] font-black uppercase tracking-widest transition-all", 
                            isSelected 
                              ? "bg-blue-600 border-blue-600 text-white shadow-sm" 
                              : "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-blue-400/50"
                          )}
                        >
                          {idx + 1}. {opt}
                        </button>
                      )
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2 ml-1">KETERANGAN</label>
                  <textarea 
                    ref={keteranganRef}
                    rows={3} 
                    placeholder="Contoh: Setoran tunai sore hari..." 
                    value={props.isiKeterangan}
                    onChange={(e) => props.setIsiKeterangan(e.target.value)}
                    onKeyDown={(e) => handleKeyDown(e, undefined, true)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800/20 resize-none"
                  ></textarea>
                </div>

                {renderTargetKasirSelectorBox()}

                <button 
                  onClick={handleSubmitLegacyIsiSaldo} 
                  disabled={props.isSaving || needsKasirSelection}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black py-4 rounded-xl shadow-md transition-all active:scale-95 uppercase tracking-widest mt-2 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:scale-100"
                  style={{ color: '#ffffff' }}
                >
                  {props.isSaving ? (
                    <i className="fa-solid fa-circle-notch fa-spin"></i>
                  ) : (
                    <i className="fa-solid fa-cloud-arrow-up"></i>
                  )}
                  {props.isSaving ? 'MEMPROSES...' : 'SIMPAN SALDO'}
                </button>
            </div>
          </div>
        </div>
      </div>
      {renderManageOptionsModal()}
    </div>
  )
}

  return (
    <div className={cn("page-view hide-scrollbar bg-gray-50/50", props.active && "active")}>
      {renderOperkanModal()}
      <OwnerPinModal
        open={pinModalMode !== null}
        title="Verifikasi PIN Owner"
        subtitle={
          pinModalMode === 'pindah_owner'
            ? `Pindah Dompet Owner → ${dstMeta.label}`
            : 'Ambil Uang Tunai Laci Kasir'
        }
        amountPreview={pinModalMode === 'pindah_owner' ? pindahNominalNum : ambilNominalNum}
        targetKasirLabel={props.kasirRole === 'owner' ? getKasirDisplayLabel(resolvedOwnerTargetKasir) : props.kasirName}
        googleUid={props.googleUid}
        kasirList={props.kasirList}
        onClose={() => setPinModalMode(null)}
        onVerified={handleConfirmedPinAction}
      />
      {/* HEADER TOKO IDENTIK BERANDA */}
      <GlobalHeader 
        storePhoto={props.storePhoto}
        storeName={props.storeName}
        storeSubtext={props.storeSubtext}
        kasirName={props.kasirName}
        kasirRole={props.kasirRole}
        dayName={dayName}
        fullDate={fullDate}
        clockStr={clockStr}
        onMenuClick={() => props.setIsSidePanelOpen?.(true)}
        compactMode={false}
        extraBgPadding={false}
      />

      <div className="mx-1.5 mb-2.5 mt-[-1.5rem] relative z-[40]">
        <div className="bg-gradient-to-r from-[#004A8B] to-[#0069BA] rounded-t-[1.5rem] rounded-b-[2rem] shadow-lg border-[2px] border-white p-3.5 overflow-hidden relative">
          <div className="flex items-center gap-3">
             <div className="w-10 h-10 rounded-full border border-white/40 bg-white/10 flex items-center justify-center shrink-0">
               <i className="fa-solid fa-vault text-lg text-white"></i>
             </div>
             <div className="flex-1 min-w-0">
               <p className="text-[10px] font-bold text-white mb-0.5 truncate">
                 {walletMode ? 'Dompet aktif • kelola per aplikasi' : 'Atur modal & rekap harian'}
               </p>
               <h2 className="text-base font-black text-white leading-none truncate">
                 {walletMode ? 'Kelola Aset & Dompet' : 'Pengaturan Saldo'}
               </h2>
             </div>
          </div>
        </div>
      </div>

      <div className="px-1.5 pb-[110px] space-y-2">
        {props.kasirRole === 'owner' && (props.onToggleWalletMode || props.setFilterKasir) && (
          <div
            className={cn(
              "grid gap-1.5 items-stretch",
              props.onToggleWalletMode && props.setFilterKasir ? "grid-cols-2" : "grid-cols-1"
            )}
          >
            {renderWalletModeSwitchCard(true, true)}
            {renderKasirFilterBar(true, true)}
          </div>
        )}

        {/* Banner Operan Saldo (Mobile) */}
        {hasOperkan && (
          <div className="mx-0.5">
            {renderOperkanBanner()}
          </div>
        )}

        {walletMode ? (
          <div className="space-y-2">
            {renderWalletCards()}
            {renderWalletMutationsCard()}
          </div>
        ) : (
        <div className="p-4 shadow-sm border border-gray-200 rounded-xl bg-white space-y-3">

          <h3 className="font-black text-black text-[11px] mb-3 flex items-center gap-2 uppercase tracking-tighter">
            <i className="fa-solid fa-vault text-blue-700"></i> MANAJEMEN SALDO
          </h3>
          
          <div>
            <label className="block text-[9px] font-black text-black mb-1.5 uppercase tracking-widest">JENIS SALDO</label>
            <div className="grid grid-cols-2 gap-2">
              <button 
                onClick={() => props.setIsiJenis('Saldo Bank')}
                className={cn("py-3 px-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all", props.isiJenis === 'Saldo Bank' ? "bg-blue-600 border-blue-500 text-white shadow-md shadow-blue-500/20" : "bg-gray-50 border-gray-200 text-gray-600")}
              >
                <i className="fa-solid fa-building-columns text-sm"></i> 
                <div className="flex flex-col items-center leading-tight">
                  <span className="text-[9px] font-black uppercase tracking-widest text-center">SALDO BANK</span>
                  <span className="text-[7px] font-bold opacity-80 uppercase tracking-tight text-center mt-0.5 whitespace-nowrap">(SALDO APLIKASI DIGITAL)</span>
                </div>
              </button>
              <button 
                onClick={() => props.setIsiJenis('Modal Tunai Kasir')}
                className={cn("py-3 px-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition-all", props.isiJenis === 'Modal Tunai Kasir' ? "bg-emerald-600 border-emerald-500 text-white shadow-md shadow-emerald-500/20" : "bg-gray-50 border-gray-200 text-gray-600")}
              >
                <i className="fa-solid fa-money-bill-wave text-sm"></i> 
                <div className="flex flex-col items-center leading-tight">
                  <span className="text-[9px] font-black uppercase tracking-widest text-center">SALDO TUNAI</span>
                  <span className="text-[7.5px] font-bold opacity-80 uppercase tracking-wider text-center mt-0.5">(LACI KASIR)</span>
                </div>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[9px] font-black text-black mb-1 uppercase tracking-widest">NOMINAL TOP-UP</label>
            <input 
              ref={nominalRef}
              type="text" 
              inputMode="numeric" 
              placeholder="0" 
              value={props.isiNominal}
              onChange={(e) => props.setIsiNominal(formatInputRupiah(e.target.value))}
              onKeyDown={(e) => handleKeyDown(e, keteranganRef)}
              className="form-input-modern w-full"
            />
          </div>

          <div className="space-y-1 mt-1">
            <div className="flex items-center justify-between">
              <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest">
                PILIHAN CEPAT
              </label>
              {props.kasirRole === 'owner' && (
                <button
                  type="button"
                  onClick={handleOpenManageOptions}
                  className="text-[9px] font-bold text-blue-600 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 rounded-md border border-blue-200 flex items-center gap-1 transition-all"
                >
                  <i className="fa-solid fa-pen-to-square text-[8px]" /> Atur (Owner)
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {quickOptions.map((opt, idx) => {
                const isSelected = props.isiKeterangan.split(',').map(s=>s.trim()).includes(opt)
                return (
                  <button 
                    key={opt}
                    type="button"
                    onClick={() => toggleOption(opt)}
                    className={cn(
                      "px-2.5 py-1.5 rounded-lg border text-[9px] font-black uppercase tracking-widest transition-all", 
                      isSelected 
                        ? "bg-blue-600 border-blue-600 text-white shadow-sm" 
                        : "bg-white border-gray-300 text-gray-500 hover:border-blue-400"
                    )}
                  >
                    {idx + 1}. {opt}
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label className="block text-[9px] font-black text-black mb-1 uppercase tracking-widest">KETERANGAN</label>
            <textarea 
              ref={keteranganRef}
              rows={2} 
              placeholder="Contoh: Setoran tunai sore hari..." 
              value={props.isiKeterangan}
              onChange={(e) => props.setIsiKeterangan(e.target.value)}
              onKeyDown={(e) => handleKeyDown(e, undefined, true)}
              className="form-input-modern w-full resize-none"
            ></textarea>
          </div>

          {renderTargetKasirSelectorBox()}

          <button 
            onClick={handleSubmitLegacyIsiSaldo} 
            disabled={props.isSaving || needsKasirSelection}
            className="w-full bg-blue-700 text-white text-[10px] font-black py-3 rounded-lg hover:bg-blue-800 shadow-md transition-all active:scale-95 uppercase tracking-widest mt-2 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed disabled:scale-100"
          >
            {props.isSaving ? (
              <i className="fa-solid fa-circle-notch fa-spin"></i>
            ) : (
              <i className="fa-solid fa-cloud-arrow-up"></i>
            )}
            {props.isSaving ? 'MEMPROSES...' : 'SIMPAN SALDO'}
          </button>
        </div>
        )}
      </div>
      {/* MODAL KELOLA PILIHAN CEPAT (KHUSUS OWNER) */}
      {renderActionPopupModal()}
      {renderSaldoAwalPopup()}
      {renderModalRekapPopup()}
      {renderManageOptionsModal()}
    </div>
  )
}

export default IsiSaldoView
