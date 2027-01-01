import React, { useState, useMemo } from 'react'
import { formatRupiah, formatInputRupiah, parseNominal, parseLocalISO, cn } from '../lib/utils'
import {
  getConfiguredTransferChannels,
  getStoredCustomLabels,
  type TransferSystemId,
  type WalletEndpointId,
  type WalletChannelKey,
  type WalletBalancesResult
} from '../lib/categoryHelper'

export interface WalletBreakdownModalProps {
  open: boolean
  onClose: () => void
  walletBalances: WalletBalancesResult
  isSaving?: boolean
  kasirRole?: string
  filterKasir?: string
  kasirList?: Record<string, any>
  effectiveStoreId?: string
  showToast: (m: string) => void
  onManageAssetClick?: () => void
  handleSimpanIsiSaldo?: (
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
}

export const WalletBreakdownModal: React.FC<WalletBreakdownModalProps> = ({
  open,
  onClose,
  walletBalances,
  isSaving = false,
  kasirRole,
  filterKasir,
  kasirList,
  effectiveStoreId,
  showToast,
  onManageAssetClick,
  handleSimpanIsiSaldo,
  onSimpanPindahSaldo
}) => {
  const [expandedWalletMutationId, setExpandedWalletMutationId] = useState<string | null>(null)
  const [activeActionChannel, setActiveActionChannel] = useState<TransferSystemId | null>(null)
  const [actionTab, setActionTab] = useState<'tambah' | 'pindah'>('tambah')

  // State Tambah Saldo Cepat
  const [topupNominal, setTopupNominal] = useState('')
  const [topupNote, setTopupNote] = useState('')

  // State Pindah Saldo Antar Dompet + Konfirmasi Ulang (Tanpa PIN)
  const [fromEndpoint, setFromEndpoint] = useState<WalletEndpointId>('BANK')
  const [toEndpoint, setToEndpoint] = useState<WalletChannelKey>('ewallet')
  const [pindahNominal, setPindahNominal] = useState('')
  const [pindahAdmin, setPindahAdmin] = useState('')
  const [pindahNote, setPindahNote] = useState('')
  const [confirmPindahStep, setConfirmPindahStep] = useState(false)

  // Pemilih Kasir (jika login Owner & filter masih 'Semua')
  const [ownerTargetKasir, setOwnerTargetKasir] = useState('')

  const visibleChannels = useMemo(
    () =>
      getConfiguredTransferChannels(getStoredCustomLabels(effectiveStoreId))
        .map(c => walletBalances.channels[c.id])
        .filter(ch => ch && !ch.hidden),
    [walletBalances, effectiveStoreId]
  )

  const nonOwnerCashiers = useMemo(
    () =>
      Object.entries(kasirList || {})
        .filter(([uname, acct]: [string, any]) => uname !== 'owner' && acct?.role !== 'owner')
        .map(([uname, acct]: [string, any]) => ({ username: uname, name: acct?.name || uname })),
    [kasirList]
  )

  if (!open) return null

  const needsOwnerKasirDropdown =
    kasirRole === 'owner' && (!filterKasir || filterKasir === 'Semua' || filterKasir === 'owner')
  const resolvedQuickKasir =
    kasirRole !== 'owner'
      ? ''
      : !needsOwnerKasirDropdown
        ? filterKasir!
        : ownerTargetKasir || (nonOwnerCashiers.length === 1 ? nonOwnerCashiers[0].username : '')

  const hasValidStore = Boolean(effectiveStoreId && effectiveStoreId !== 'all')

  const resetForms = () => {
    setActiveActionChannel(null)
    setActionTab('tambah')
    setTopupNominal('')
    setTopupNote('')
    setPindahNominal('')
    setPindahAdmin('')
    setPindahNote('')
    setConfirmPindahStep(false)
  }

  const handleCloseModal = () => {
    resetForms()
    onClose()
  }

  const getEndpointLabel = (ep: WalletEndpointId) => {
    if (ep === 'LACI') return 'Laci Kasir (Tunai)'
    if (ep === 'OWNER_NON_TUNAI') return 'Dompet Owner'
    if (ep === 'UMUM') return 'Saldo Umum'
    return walletBalances.channels[ep]?.label || ep
  }

  const getEndpointBalance = (ep: WalletEndpointId) => {
    if (ep === 'LACI') return walletBalances.laciKasir.saldoAkhir
    if (ep === 'OWNER_NON_TUNAI') return walletBalances.dompetOwner.saldoAkhir
    if (ep === 'UMUM') return walletBalances.umum.saldoAkhir
    return walletBalances.channels[ep]?.saldoAkhir || 0
  }

  const openChannelQuickAction = (chId: TransferSystemId) => {
    if (activeActionChannel === chId) {
      resetForms()
      return
    }
    const otherApp = visibleChannels.find(c => c.id !== chId)?.id || chId
    setActiveActionChannel(chId)
    setActionTab('tambah')
    setTopupNominal('')
    setTopupNote('')
    setFromEndpoint(chId)
    setToEndpoint(otherApp)
    setPindahNominal('')
    setPindahAdmin('')
    setPindahNote('')
    setConfirmPindahStep(false)
    if (needsOwnerKasirDropdown && !ownerTargetKasir && nonOwnerCashiers.length > 0) {
      setOwnerTargetKasir(nonOwnerCashiers[0].username)
    }
  }

  const activeQuickChannelObj = activeActionChannel ? walletBalances.channels[activeActionChannel] : null

  const handleSubmitQuickTopup = (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeActionChannel || isSaving) return
    if (!handleSimpanIsiSaldo) {
      showToast('Fitur tambah saldo belum terhubung.')
      return
    }
    if (kasirRole === 'owner' && !hasValidStore) {
      showToast('Pilih toko spesifik terlebih dahulu!')
      return
    }
    const nom = parseNominal(topupNominal)
    if (nom <= 0) {
      showToast('Masukkan nominal tambah saldo (> 0)!')
      return
    }
    if (kasirRole === 'owner' && !resolvedQuickKasir) {
      showToast('Pilih nama kasir terlebih dahulu!')
      return
    }
    handleSimpanIsiSaldo(false, {
      jenis: 'Saldo Bank',
      channelId: activeActionChannel,
      nominal: nom,
      keterangan: topupNote,
      targetKasirId: kasirRole === 'owner' ? resolvedQuickKasir : undefined,
      isSaldoAwal: false,
      onSuccess: () => {
        resetForms()
      }
    })
  }

  const pindahNominalNum = parseNominal(pindahNominal)
  const pindahAdminNum = parseNominal(pindahAdmin)
  const totalOutFromSource = pindahNominalNum
  const netToDest = Math.max(0, pindahNominalNum - pindahAdminNum)
  const isAdminExceedsNominal = pindahNominalNum > 0 && pindahAdminNum >= pindahNominalNum
  const srcLabel = getEndpointLabel(fromEndpoint)
  const dstLabel = getEndpointLabel(toEndpoint)
  const srcBalance = getEndpointBalance(fromEndpoint)
  const dstBalance = getEndpointBalance(toEndpoint)
  const isSourceInsufficient = pindahNominalNum > 0 && totalOutFromSource > srcBalance
  const canSwapEndpoints = fromEndpoint !== 'LACI' && fromEndpoint !== 'UMUM' && toEndpoint !== 'UMUM'

  const handleOpenConfirmPindah = (e: React.FormEvent) => {
    e.preventDefault()
    if (isSaving) return
    if (!onSimpanPindahSaldo) {
      showToast('Fitur pindah saldo belum terhubung.')
      return
    }
    if (kasirRole === 'owner' && !hasValidStore) {
      showToast('Pilih toko spesifik terlebih dahulu!')
      return
    }
    if (fromEndpoint === toEndpoint) {
      showToast('Dompet asal dan tujuan tidak boleh sama!')
      return
    }
    if (pindahNominalNum <= 0) {
      showToast('Masukkan nominal pindah saldo (> 0)!')
      return
    }
    if (pindahAdminNum >= pindahNominalNum) {
      showToast('Biaya admin harus lebih kecil dari nominal pindah!')
      return
    }
    if (kasirRole === 'owner' && !resolvedQuickKasir) {
      showToast('Pilih nama kasir terlebih dahulu!')
      return
    }
    setConfirmPindahStep(true)
  }

  const handleExecutePindah = () => {
    if (!onSimpanPindahSaldo || isSaving) return
    onSimpanPindahSaldo({
      fromId: fromEndpoint,
      toId: toEndpoint,
      nominal: netToDest,
      adminPindah: pindahAdminNum,
      keterangan: pindahNote,
      targetKasirId: kasirRole === 'owner' ? resolvedQuickKasir : undefined,
      onSuccess: () => {
        resetForms()
      }
    })
  }

  const dompetTarik = walletBalances.dompetOwner.tarikTunaiMasuk
  const dompetKasNonTunai =
    walletBalances.dompetOwner.nonTunaiMasuk +
    walletBalances.dompetOwner.adminDalamMasuk +
    walletBalances.dompetOwner.qrisMasuk
  const dompetOwnerTotal = walletBalances.dompetOwner.saldoAkhir

  return (
    <div
      className="fixed inset-0 z-[240] flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={handleCloseModal}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-slate-800 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden max-h-[88vh] flex flex-col"
      >
        <div className="bg-gradient-to-r from-blue-600 to-indigo-700 px-5 py-4 flex items-center justify-between text-white shrink-0">
          <div className="min-w-0">
            <h3 className="text-xs font-black uppercase tracking-wider truncate">Rincian Dompet Per-Aplikasi</h3>
            <p className="text-[10px] font-bold text-blue-100 mt-0.5 truncate">
              Saldo real • tekan + untuk tambah atau pindah saldo
            </p>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
          >
            <i className="fa-solid fa-xmark text-sm"></i>
          </button>
        </div>

        <div className="p-3.5 sm:p-4 space-y-3 overflow-y-auto">
          <div className="p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 flex items-center justify-between">
            <span className="text-[10px] font-black text-blue-800 dark:text-blue-200 uppercase tracking-wider">
              Total Aset Bank
            </span>
            <span className="text-base font-black text-blue-700 dark:text-blue-300 tabular-nums">
              {formatRupiah(walletBalances.totalAsetBank)}
            </span>
          </div>

          {activeQuickChannelObj && (
            <div className="p-3 rounded-2xl bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/50 dark:to-indigo-950/40 border-2 border-blue-400 dark:border-blue-600 space-y-2.5 shadow-sm animate-in fade-in duration-150">
              {/* Header + Tab Switcher (Tambah Saldo | Pindah Saldo) */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-7 h-7 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <i className={cn("fa-solid text-xs", activeQuickChannelObj.icon)}></i>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-black text-blue-950 dark:text-white uppercase truncate">
                      {activeQuickChannelObj.label}
                    </p>
                    <p className="text-[9px] font-bold text-blue-600 dark:text-blue-300 tabular-nums">
                      Saldo: {formatRupiah(activeQuickChannelObj.saldoAkhir)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetForms}
                  className="w-6 h-6 rounded-full bg-white/80 dark:bg-slate-800 text-slate-500 flex items-center justify-center cursor-pointer shrink-0"
                  title="Tutup aksi cepat"
                >
                  <i className="fa-solid fa-xmark text-[10px]"></i>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-blue-200/80 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => {
                    setActionTab('tambah')
                    setConfirmPindahStep(false)
                  }}
                  className={cn(
                    "py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-all",
                    actionTab === 'tambah'
                      ? "bg-blue-600 text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-slate-800"
                  )}
                >
                  <i className="fa-solid fa-plus text-[9px]"></i> Tambah Saldo
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActionTab('pindah')
                    setConfirmPindahStep(false)
                  }}
                  className={cn(
                    "py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-all",
                    actionTab === 'pindah'
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:bg-indigo-50 dark:hover:bg-slate-800"
                  )}
                >
                  <i className="fa-solid fa-right-left text-[9px]"></i> Pindah Saldo
                </button>
              </div>

              {kasirRole === 'owner' && !hasValidStore ? (
                <p className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-2.5 py-2">
                  Pilih cabang/toko spesifik di header terlebih dahulu untuk menambah atau memindahkan saldo.
                </p>
              ) : actionTab === 'tambah' ? (
                <form onSubmit={handleSubmitQuickTopup} className="space-y-2">
                  {needsOwnerKasirDropdown && (
                    <div>
                      <label className="block text-[9px] font-black text-slate-600 dark:text-slate-300 uppercase mb-1">
                        Atas Nama Kasir
                      </label>
                      <select
                        value={resolvedQuickKasir}
                        onChange={(e) => setOwnerTargetKasir(e.target.value)}
                        className="w-full bg-white dark:bg-slate-900 border border-blue-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-[11px] font-black text-slate-900 dark:text-white outline-none"
                      >
                        <option value="">-- Pilih Kasir --</option>
                        {nonOwnerCashiers.map(k => (
                          <option key={k.username} value={k.username}>
                            {k.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400 pointer-events-none select-none">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        autoFocus
                        value={formatInputRupiah(topupNominal)}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^0-9]/g, '')
                          setTopupNominal(raw ? String(parseInt(raw, 10)) : '')
                        }}
                        placeholder="0"
                        className="w-full bg-white dark:bg-slate-900 border border-blue-300 dark:border-blue-700 rounded-xl pl-9 pr-3 py-2 text-sm font-black text-slate-900 dark:text-white outline-none focus:border-blue-600 tabular-nums"
                      />
                    </div>

                    <div className="grid grid-cols-4 gap-1 mt-1.5">
                      {[
                        { label: '+500rb', add: 500000 },
                        { label: '+1 Jt', add: 1000000 },
                        { label: '+2 Jt', add: 2000000 },
                        { label: '+5 Jt', add: 5000000 }
                      ].map(preset => (
                        <button
                          key={preset.add}
                          type="button"
                          onClick={() => {
                            const next = parseNominal(topupNominal) + preset.add
                            setTopupNominal(String(next))
                          }}
                          className="py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-blue-600 hover:text-white border border-blue-200 dark:border-slate-700 text-[9.5px] font-black text-blue-700 dark:text-blue-300 transition-colors cursor-pointer"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <input
                    type="text"
                    value={topupNote}
                    onChange={(e) => setTopupNote(e.target.value)}
                    placeholder="Catatan (opsional, misal: Tambah modal aplikasi)"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-[10.5px] font-bold text-slate-800 dark:text-white outline-none focus:border-blue-500"
                  />

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={resetForms}
                      className="py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10.5px] font-black text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving}
                      className="col-span-2 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[10.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm cursor-pointer active:scale-95 transition-all"
                    >
                      <i className="fa-solid fa-check text-[10px]"></i>
                      <span>{isSaving ? 'Menyimpan...' : 'Simpan Saldo'}</span>
                    </button>
                  </div>
                </form>
              ) : confirmPindahStep ? (
                /* LANGKAH 2: KONFIRMASI ULANG PINDAH SALDO (TANPA PIN, RINCIAN LENGKAP) */
                <div className="space-y-2.5 animate-in fade-in duration-150">
                  <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 space-y-1.5 text-[10.5px]">
                    <div className="flex items-center justify-between pb-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-[9.5px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                        <i className="fa-solid fa-circle-check"></i> Konfirmasi Ulang Pindah Saldo
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
                      <span className="text-slate-500">Jalur Transfer:</span>
                      <span className="font-black text-slate-900 dark:text-white text-right truncate">
                        {srcLabel} → {dstLabel}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10.5px] font-black tabular-nums">
                      <span className="text-rose-700 dark:text-rose-300">Total Keluar ({srcLabel}):</span>
                      <span className="text-rose-600 dark:text-rose-400">
                        -{formatRupiah(totalOutFromSource)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10px] font-bold tabular-nums">
                      <span className="text-slate-500">Biaya Admin (Potong Saldo):</span>
                      <span className="font-black text-slate-700 dark:text-slate-200">
                        {pindahAdminNum > 0 ? `-${formatRupiah(pindahAdminNum)}` : 'Rp 0 (Gratis)'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-dashed border-slate-200 dark:border-slate-700 text-[10.5px] font-black tabular-nums">
                      <span className="text-emerald-700 dark:text-emerald-300">Bersih Masuk ke {dstLabel}:</span>
                      <span className="text-emerald-600 dark:text-emerald-400">
                        +{formatRupiah(netToDest)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5 pt-1 text-[9.5px] tabular-nums">
                      <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-100 dark:border-slate-700">
                        <span className="text-[8px] font-bold text-slate-400 block uppercase truncate">Sisa {srcLabel}</span>
                        <span className={cn("font-black", (srcBalance - totalOutFromSource) < 0 ? "text-rose-600" : "text-slate-800 dark:text-white")}>
                          {formatRupiah(srcBalance - totalOutFromSource)}
                        </span>
                      </div>
                      <div className="p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 border border-slate-100 dark:border-slate-700 text-right">
                        <span className="text-[8px] font-bold text-slate-400 block uppercase truncate">Saldo {dstLabel}</span>
                        <span className="font-black text-emerald-600 dark:text-emerald-400">
                          {formatRupiah(dstBalance + netToDest)}
                        </span>
                      </div>
                    </div>

                    {pindahNote.trim() && (
                      <p className="text-[9.5px] font-semibold text-slate-500 pt-0.5 truncate">
                        Catatan: &ldquo;{pindahNote.trim()}&rdquo;
                      </p>
                    )}
                  </div>

                  {isSourceInsufficient && (
                    <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700 text-[9.5px] font-bold text-rose-700 dark:text-rose-300 flex items-start gap-1.5">
                      <i className="fa-solid fa-triangle-exclamation mt-0.5 shrink-0"></i>
                      <span>
                        Saldo {srcLabel} kurang ({formatRupiah(srcBalance)} &lt; {formatRupiah(totalOutFromSource)}). Pastikan nominal benar sebelum melanjutkan.
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmPindahStep(false)}
                      className="py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-black text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      ← Ubah
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={handleExecutePindah}
                      className="col-span-2 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[10.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm cursor-pointer active:scale-95 transition-all"
                    >
                      <i className="fa-solid fa-check text-[10px]"></i>
                      <span>{isSaving ? 'Menyimpan...' : 'Ya, Pindah Sekarang'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* LANGKAH 1: FORM PINDAH SALDO ANTAR DOMPET */
                <form onSubmit={handleOpenConfirmPindah} className="space-y-2">
                  {needsOwnerKasirDropdown && (
                    <div>
                      <label className="block text-[9px] font-black text-slate-600 dark:text-slate-300 uppercase mb-1">
                        Atas Nama Kasir
                      </label>
                      <select
                        value={resolvedQuickKasir}
                        onChange={(e) => setOwnerTargetKasir(e.target.value)}
                        className="w-full bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-[11px] font-black text-slate-900 dark:text-white outline-none"
                      >
                        <option value="">-- Pilih Kasir --</option>
                        {nonOwnerCashiers.map(k => (
                          <option key={k.username} value={k.username}>
                            {k.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Dari -> Ke */}
                  <div className="grid grid-cols-11 gap-1.5 items-end">
                    <div className="col-span-5">
                      <label className="block text-[8.5px] font-black text-slate-500 uppercase mb-0.5">
                        Dari Dompet
                      </label>
                      <select
                        value={fromEndpoint}
                        onChange={(e) => {
                          const nextFrom = e.target.value as WalletEndpointId
                          setFromEndpoint(nextFrom)
                          if (nextFrom === toEndpoint) {
                            const alt = visibleChannels.find(c => c.id !== nextFrom)?.id
                            if (alt) setToEndpoint(alt)
                          }
                        }}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2 py-1.5 text-[10px] font-black text-slate-800 dark:text-white outline-none"
                      >
                        {visibleChannels.map(ch => (
                          <option key={ch.id} value={ch.id}>
                            {ch.label} ({formatRupiah(ch.saldoAkhir)})
                          </option>
                        ))}
                        <option value="LACI">
                          Laci Kasir ({formatRupiah(walletBalances.laciKasir.saldoAkhir)})
                        </option>
                      </select>
                    </div>

                    <div className="col-span-1 flex justify-center pb-0.5">
                      <button
                        type="button"
                        disabled={!canSwapEndpoints}
                        onClick={() => {
                          if (!canSwapEndpoints) return
                          const oldFrom = fromEndpoint as TransferSystemId
                          const oldTo = toEndpoint as TransferSystemId
                          setFromEndpoint(oldTo)
                          setToEndpoint(oldFrom)
                        }}
                        title="Tukar posisi asal & tujuan"
                        className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-indigo-600 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                      >
                        <i className="fa-solid fa-right-left text-[10px]"></i>
                      </button>
                    </div>

                    <div className="col-span-5">
                      <label className="block text-[8.5px] font-black text-slate-500 uppercase mb-0.5">
                        Ke Dompet Tujuan
                      </label>
                      <select
                        value={toEndpoint}
                        onChange={(e) => setToEndpoint(e.target.value as WalletChannelKey)}
                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2 py-1.5 text-[10px] font-black text-slate-800 dark:text-white outline-none"
                      >
                        {visibleChannels
                          .filter(c => c.id !== fromEndpoint)
                          .map(ch => (
                            <option key={ch.id} value={ch.id}>
                              {ch.label} ({formatRupiah(ch.saldoAkhir)})
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>

                  {/* Nominal Pindah & Biaya Admin */}
                  <div className="grid grid-cols-2 gap-1.5">
                    <div>
                      <label className="block text-[8.5px] font-black text-slate-500 uppercase mb-0.5">
                        Nominal Pindah
                      </label>
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-400 pointer-events-none select-none">
                          Rp
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoFocus
                          value={formatInputRupiah(pindahNominal)}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/[^0-9]/g, '')
                            setPindahNominal(raw ? String(parseInt(raw, 10)) : '')
                          }}
                          placeholder="0"
                          className="w-full bg-white dark:bg-slate-900 border border-indigo-300 dark:border-indigo-700 rounded-xl pl-7 pr-2 py-1.5 text-xs font-black text-indigo-700 dark:text-indigo-300 outline-none focus:border-indigo-600 tabular-nums"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[8.5px] font-black text-slate-500 uppercase mb-0.5">
                        Biaya Admin (Opsional)
                      </label>
                      <div className="relative">
                        <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-400 pointer-events-none select-none">
                          Rp
                        </span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formatInputRupiah(pindahAdmin)}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/[^0-9]/g, '')
                            setPindahAdmin(raw ? String(parseInt(raw, 10)) : '')
                          }}
                          placeholder="0"
                          className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-7 pr-2 py-1.5 text-xs font-black text-slate-800 dark:text-white outline-none focus:border-indigo-500 tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Preset Nominal Cepat Pindah */}
                  <div className="grid grid-cols-5 gap-1">
                    {[
                      { label: '500rb', val: 500000 },
                      { label: '1 Jt', val: 1000000 },
                      { label: '2 Jt', val: 2000000 },
                      { label: '5 Jt', val: 5000000 }
                    ].map(p => (
                      <button
                        key={p.val}
                        type="button"
                        onClick={() => setPindahNominal(String(p.val))}
                        className="py-1 rounded-lg bg-white dark:bg-slate-800 hover:bg-indigo-600 hover:text-white border border-indigo-200 dark:border-slate-700 text-[9px] font-black text-indigo-700 dark:text-indigo-300 cursor-pointer transition-colors"
                      >
                        {p.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setPindahNominal('')
                        setPindahAdmin('')
                      }}
                      className="py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-800 text-[9px] font-black cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>

                  <input
                    type="text"
                    value={pindahNote}
                    onChange={(e) => setPindahNote(e.target.value)}
                    placeholder="Catatan (opsional, misal: Isi stok Flip / Order Kuota)"
                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-[10.5px] font-bold text-slate-800 dark:text-white outline-none focus:border-indigo-500"
                  />

                  {/* Peringatan Biaya Admin >= Nominal */}
                  {isAdminExceedsNominal && (
                    <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700 text-[9.5px] font-bold text-rose-700 dark:text-rose-300 flex items-start gap-1.5">
                      <i className="fa-solid fa-circle-exclamation text-rose-600 mt-0.5 shrink-0"></i>
                      <span>
                        Biaya admin ({formatRupiah(pindahAdminNum)}) harus lebih kecil dari nominal pindah ({formatRupiah(pindahNominalNum)}).
                      </span>
                    </div>
                  )}

                  {/* Peringatan Saldo Kurang */}
                  {isSourceInsufficient && (
                    <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-[9.5px] font-bold text-amber-800 dark:text-amber-200 flex items-start gap-1.5">
                      <i className="fa-solid fa-triangle-exclamation text-amber-600 mt-0.5 shrink-0"></i>
                      <span>
                        Saldo <strong>{srcLabel}</strong> ({formatRupiah(srcBalance)}) lebih kecil dari total keluar ({formatRupiah(totalOutFromSource)}).
                      </span>
                    </div>
                  )}

                  {/* Rincian Kecil & Jelas Sebelum Konfirmasi */}
                  {pindahNominalNum > 0 && (
                    <div className="p-2.5 rounded-xl bg-white/90 dark:bg-slate-900/80 border border-indigo-200 dark:border-indigo-800/70 space-y-1 text-[9.5px] tabular-nums">
                      <p className="text-[8.5px] font-black uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                        Rincian Pindah Saldo:
                      </p>
                      <div className="flex items-center justify-between text-rose-700 dark:text-rose-300 font-black">
                        <span>Total Keluar ({srcLabel}):</span>
                        <span>
                          -{formatRupiah(totalOutFromSource)} ({formatRupiah(srcBalance)} → {formatRupiah(srcBalance - totalOutFromSource)})
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-slate-600 dark:text-slate-300 font-bold">
                        <span>Biaya Admin (Potong Saldo):</span>
                        <span className="font-black">
                          {pindahAdminNum > 0 ? `-${formatRupiah(pindahAdminNum)}` : 'Rp 0'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-slate-700 dark:text-slate-200 font-bold pt-0.5 border-t border-slate-100 dark:border-slate-800">
                        <span>Bersih Masuk ({dstLabel}):</span>
                        <span className="font-black text-emerald-600 dark:text-emerald-400">
                          +{formatRupiah(netToDest)} ({formatRupiah(dstBalance)} → {formatRupiah(dstBalance + netToDest)})
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={resetForms}
                      className="py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10.5px] font-black text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={isSaving || pindahNominalNum <= 0 || isAdminExceedsNominal || fromEndpoint === toEndpoint}
                      className="col-span-2 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[10.5px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm cursor-pointer active:scale-95 transition-all"
                    >
                      <span>Lanjut Konfirmasi</span>
                      <i className="fa-solid fa-chevron-right text-[9px]"></i>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* DAFTAR DOMPET PER APLIKASI */}
          <div className="space-y-1.5">
            {visibleChannels.map(ch => {
              const isExpanded = expandedWalletMutationId === ch.id
              const isTopupActive = activeActionChannel === ch.id
              const sortedMuts = [...ch.mutations].sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
              return (
                <div
                  key={ch.id}
                  className={cn(
                    "rounded-xl bg-slate-50 dark:bg-slate-900/60 border overflow-hidden transition-colors",
                    isTopupActive
                      ? "border-blue-500 ring-1 ring-blue-300 dark:border-blue-500"
                      : "border-slate-100 dark:border-slate-700/60"
                  )}
                >
                  <div className="flex items-center justify-between gap-2 p-2.5">
                    <button
                      type="button"
                      onClick={() => setExpandedWalletMutationId(prev => prev === ch.id ? null : ch.id)}
                      className="flex-1 flex items-center justify-between gap-2 text-xs text-left min-w-0 hover:opacity-80 transition-opacity cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <i className={cn("fa-solid text-blue-600 w-4 text-center shrink-0", ch.icon)}></i>
                        <div className="min-w-0">
                          <span className="font-black text-slate-800 dark:text-slate-100 block truncate">{ch.label}</span>
                          <span className="text-[9px] font-bold text-slate-400">
                            {ch.mutations.length} mutasi • klik detail
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={cn("font-black tabular-nums", ch.saldoAkhir < 0 ? "text-rose-600" : "text-slate-900 dark:text-white")}>
                          {formatRupiah(ch.saldoAkhir)}
                        </span>
                        <i className={cn("fa-solid fa-chevron-down text-[10px] text-slate-400 transition-transform", isExpanded && "rotate-180")}></i>
                      </div>
                    </button>

                    {(handleSimpanIsiSaldo || onSimpanPindahSaldo) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          openChannelQuickAction(ch.id as TransferSystemId)
                        }}
                        title={`Tambah / Pindah Saldo ${ch.label}`}
                        className={cn(
                          "w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all active:scale-95 cursor-pointer shadow-xs",
                          isTopupActive
                            ? "bg-slate-800 text-white"
                            : "bg-blue-600 hover:bg-blue-700 text-white"
                        )}
                      >
                        <i className={cn("fa-solid text-xs font-black", isTopupActive ? "fa-minus" : "fa-plus")}></i>
                      </button>
                    )}
                  </div>
                  {isExpanded && (
                    <div className="px-2.5 pb-2.5 pt-1 border-t border-slate-200/70 dark:border-slate-700/60 space-y-1 max-h-44 overflow-y-auto">
                      {sortedMuts.length === 0 ? (
                        <p className="text-[10px] font-bold text-slate-400 text-center py-2">
                          Belum ada mutasi hari ini
                        </p>
                      ) : (
                        sortedMuts.map((m, idx) => {
                          const jam = m.timestamp ? parseLocalISO(m.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : ''
                          const isPos = m.amount >= 0
                          return (
                            <div key={`${m.id}-${idx}`} className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-white dark:bg-slate-800 text-[10px]">
                              <div className="min-w-0">
                                <div className="font-bold text-slate-700 dark:text-slate-200 truncate">{m.label}</div>
                                <div className="text-[8.5px] font-semibold text-slate-400">{jam} • {m.type.replace('_', ' ')}</div>
                              </div>
                              <span className={cn("font-black tabular-nums shrink-0", isPos ? "text-emerald-600" : "text-rose-600")}>
                                {isPos ? '+' : ''}{formatRupiah(m.amount)}
                              </span>
                            </div>
                          )
                        })
                      )}
                    </div>
                  )}
                </div>
              )
            })}
            {walletBalances.umum.saldoAkhir !== 0 && (
              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700/60 text-xs">
                <span className="font-black text-slate-600 dark:text-slate-300">Saldo Umum</span>
                <span className="font-black tabular-nums">{formatRupiah(walletBalances.umum.saldoAkhir)}</span>
              </div>
            )}
          </div>

          {/* DOMPET OWNER (SALDO NON TUNAI) */}
          <div className="rounded-2xl bg-gradient-to-br from-slate-800 via-slate-900 to-zinc-900 border border-slate-700/80 text-white overflow-hidden">
            <button
              type="button"
              onClick={() => setExpandedWalletMutationId(prev => prev === 'OWNER_NON_TUNAI' ? null : 'OWNER_NON_TUNAI')}
              className="w-full p-3.5 text-left space-y-2 cursor-pointer hover:bg-white/5 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black text-amber-300 uppercase tracking-wider flex items-center gap-1.5">
                  <i className="fa-solid fa-vault"></i> Dompet Owner (Saldo Non Tunai)
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-black text-white tabular-nums">
                    {formatRupiah(dompetOwnerTotal)}
                  </span>
                  <i className={cn("fa-solid fa-chevron-down text-[10px] text-slate-400 transition-transform", expandedWalletMutationId === 'OWNER_NON_TUNAI' && "rotate-180")}></i>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[9px] font-bold text-slate-300 pt-1.5 border-t border-slate-700/80">
                <div>
                  <span className="block text-[8px] text-slate-400 uppercase">Total Tarik Tunai</span>
                  <span className="font-black tabular-nums text-emerald-300">+{formatRupiah(dompetTarik).replace('Rp ', '')}</span>
                </div>
                <div className="text-right">
                  <span className="block text-[8px] text-slate-400 uppercase">Total Kas Non Tunai</span>
                  <span className="font-black tabular-nums text-amber-300">+{formatRupiah(dompetKasNonTunai).replace('Rp ', '')}</span>
                </div>
              </div>
            </button>
            {expandedWalletMutationId === 'OWNER_NON_TUNAI' && (
              <div className="px-3 pb-3 pt-1.5 border-t border-slate-700/80 space-y-1 max-h-40 overflow-y-auto">
                {walletBalances.dompetOwner.mutations.length === 0 ? (
                  <p className="text-[10px] font-bold text-slate-400 text-center py-2">
                    Belum ada mutasi Dompet Owner hari ini
                  </p>
                ) : (
                  [...walletBalances.dompetOwner.mutations]
                    .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''))
                    .map((m, idx) => {
                      const jam = m.timestamp ? parseLocalISO(m.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : ''
                      const isPos = m.amount >= 0
                      return (
                        <div key={`${m.id}-${idx}`} className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-white/10 text-[10px]">
                          <span className="font-bold text-slate-200 truncate">{jam ? `${jam} • ${m.label}` : m.label}</span>
                          <span className={cn("font-black tabular-nums shrink-0", isPos ? "text-emerald-300" : "text-rose-300")}>
                            {isPos ? '+' : ''}{formatRupiah(m.amount)}
                          </span>
                        </div>
                      )
                    })
                )}
              </div>
            )}
          </div>

          {walletBalances.laciKasir.ambilTunaiOwner > 0 && (
            <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50 flex items-center justify-between text-[10px]">
              <span className="font-bold text-emerald-800 dark:text-emerald-300">Tunai Diambil Owner Hari Ini</span>
              <span className="font-black text-rose-600 dark:text-rose-400 tabular-nums">-{formatRupiah(walletBalances.laciKasir.ambilTunaiOwner)}</span>
            </div>
          )}
        </div>

        <div className="p-4 pt-2 border-t border-slate-100 dark:border-slate-700 grid grid-cols-2 gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleCloseModal}
            className="py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-black uppercase cursor-pointer"
          >
            Tutup
          </button>
          {onManageAssetClick && (
            <button
              type="button"
              onClick={() => {
                handleCloseModal()
                onManageAssetClick()
              }}
              className="py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black uppercase cursor-pointer flex items-center justify-center gap-1.5"
            >
              <i className="fa-solid fa-wallet text-[11px]"></i> Kelola Aset
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export default WalletBreakdownModal

