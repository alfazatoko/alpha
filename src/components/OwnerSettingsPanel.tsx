import React, { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { cn, getLocalISOString } from '../lib/utils'
import { supabase } from '../lib/supabase'
import type { Transaction, Store } from '../types'
import type { KasirAccount } from './LoginScreen'
import { AUDIO_PRESETS, playPresetSound, preloadTransactionSound } from '../lib/audioManager'

export interface OwnerSettingsPanelProps {
  transactions: Transaction[]
  absensiList?: any[]
  storeName?: string
  showToast: (m: string) => void
  onConfirm: (t: string, m: string, c: () => void) => void
  activeStoreId: string
  onSaveCashierSelf?: (username: string, updatedAccount: { name: string, pin: string, [key: string]: any }) => Promise<void>
  kasirList?: Record<string, KasirAccount>
  userId?: string
  googleEmail?: string
  stores?: Store[]
  onUploadToCloud?: () => Promise<void>
  onDownloadFromCloud?: (silent?: boolean) => Promise<void>
  onOpenCustomAplikasi?: () => void
}

type SettingPopupCategory = 'finansial' | 'keamanan' | 'dashboard_audio' | 'cloud' | 'backup'

export const OwnerSettingsPanel: React.FC<OwnerSettingsPanelProps> = ({
  transactions,
  absensiList,
  storeName,
  showToast,
  onConfirm,
  activeStoreId,
  onSaveCashierSelf,
  kasirList,
  userId,
  googleEmail,
  stores,
  onUploadToCloud,
  onDownloadFromCloud,
  onOpenCustomAplikasi
}) => {
  const [openCategory, setOpenCategory] = useState<SettingPopupCategory | null>(null)
  const [resetStep, setResetStep] = useState(0)

  // --- 1. BEBAN & FINANSIAL TOKO ---
  const defaultFinancial: Record<string, string> = {
    startDate: '',
    rentPeriod: 'bulanan',
    rentAmount: '',
    rentDueDate: '',
    electricityBill: '',
    wifiBill: ''
  }
  const [financialSettings, setFinancialSettings] = useState<Record<string, string>>(defaultFinancial)

  useEffect(() => {
    try {
      const key = activeStoreId && activeStoreId !== 'all' ? `alphaPro_${activeStoreId}_financial` : 'alphaPro_financial'
      const saved = localStorage.getItem(key)
      if (saved) {
        setFinancialSettings({ ...defaultFinancial, ...JSON.parse(saved) })
      } else {
        setFinancialSettings(defaultFinancial)
      }
    } catch {}
  }, [activeStoreId])

  const handleSaveFinancial = (key: string, value: string) => {
    const storeKey = activeStoreId && activeStoreId !== 'all' ? `alphaPro_${activeStoreId}_financial` : 'alphaPro_financial'
    let currentRaw: Record<string, string> = {}
    try {
      const stored = localStorage.getItem(storeKey)
      if (stored) currentRaw = JSON.parse(stored)
    } catch {}
    const newSettings = { ...currentRaw, ...financialSettings, [key]: value }
    setFinancialSettings(newSettings)
    localStorage.setItem(storeKey, JSON.stringify(newSettings))
  }

  // --- 2. PIN & KEAMANAN AKUN (PIN Masuk, Owner, Darurat, Cloud) ---
  const storageKeyPin = activeStoreId && activeStoreId !== 'all' ? `alphaPro_${activeStoreId}_isPinEnabled` : 'alphaPro_isPinEnabled'
  const [isPinEnabled, setIsPinEnabled] = useState(() => localStorage.getItem(storageKeyPin) !== 'false')
  useEffect(() => { setIsPinEnabled(localStorage.getItem(storageKeyPin) !== 'false') }, [storageKeyPin])

  const togglePin = () => {
    const newValue = !isPinEnabled
    setIsPinEnabled(newValue)
    localStorage.setItem(storageKeyPin, newValue.toString())
    showToast(newValue ? 'PIN masuk diaktifkan!' : 'PIN masuk dinonaktifkan!')
  }

  const [openSecuritySub, setOpenSecuritySub] = useState<'ownerPin' | 'takeoverPin' | 'cloudAuth'>('ownerPin')
  const [ownerPinOld, setOwnerPinOld] = useState('')
  const [ownerPinNew, setOwnerPinNew] = useState('')
  const [ownerPinConfirm, setOwnerPinConfirm] = useState('')
  const [showOwnerPin, setShowOwnerPin] = useState(false)

  const handleSaveOwnerPin = async () => {
    if (!ownerPinNew || ownerPinNew.length < 4) return showToast('Password / PIN baru minimal 4 karakter!')
    if (ownerPinNew !== ownerPinConfirm) return showToast('Konfirmasi password tidak cocok!')

    const ownerAcc = kasirList?.['owner']
    const localPin = userId ? localStorage.getItem(`alphaPro_${userId}_ownerPin`) || '0000' : '0000'
    const correctOldPin = (ownerAcc?.pin) || localPin
    if (correctOldPin && correctOldPin !== ownerPinOld) return showToast('Password / PIN lama tidak sesuai!')

    if (onSaveCashierSelf) {
      try {
        await onSaveCashierSelf('owner', { name: 'Owner', pin: ownerPinNew, role: 'owner' })
        setOwnerPinOld('')
        setOwnerPinNew('')
        setOwnerPinConfirm('')
        showToast('Password / PIN Owner berhasil diperbarui!')
      } catch (err: any) {
        showToast(err?.message || 'Gagal memperbarui Password Owner')
      }
    } else {
      showToast('Fungsi simpan akun Owner tidak tersedia')
    }
  }

  const takeoverPinKey = activeStoreId && activeStoreId !== 'all'
    ? `alphaPro_${activeStoreId}_takeoverPin`
    : 'alphaPro_takeoverPin'
  const [takeoverPinValue, setTakeoverPinValue] = useState(() => {
    try { return localStorage.getItem(takeoverPinKey) || '1234' } catch { return '1234' }
  })
  const [takeoverPinInput, setTakeoverPinInput] = useState('')
  const [takeoverPinConfirmInput, setTakeoverPinConfirmInput] = useState('')
  const [showTakeoverPinField, setShowTakeoverPinField] = useState(false)
  const [takeoverPinSaved, setTakeoverPinSaved] = useState(false)

  useEffect(() => {
    try {
      setTakeoverPinValue(localStorage.getItem(takeoverPinKey) || '1234')
    } catch {
      setTakeoverPinValue('1234')
    }
  }, [takeoverPinKey])

  const [cloudPasswordInput, setCloudPasswordInput] = useState('')
  const [cloudPasswordConfirm, setCloudPasswordConfirm] = useState('')
  const [showCloudPass, setShowCloudPass] = useState(false)
  const [isSavingCloudAuth, setIsSavingCloudAuth] = useState(false)

  const handleSaveCloudAuth = async () => {
    if (!cloudPasswordInput || cloudPasswordInput.length < 6) {
      return showToast('Password Cloud minimal 6 karakter!')
    }
    if (cloudPasswordInput !== cloudPasswordConfirm) {
      return showToast('Konfirmasi password Cloud tidak cocok!')
    }
    try {
      setIsSavingCloudAuth(true)
      const { error } = await supabase.auth.updateUser({ password: cloudPasswordInput })
      if (error) throw error
      setCloudPasswordInput('')
      setCloudPasswordConfirm('')
      showToast('Password login Cloud berhasil diperbarui!')
    } catch (err: any) {
      showToast('Gagal memperbarui password: ' + (err?.message || 'Terjadi kesalahan'))
    } finally {
      setIsSavingCloudAuth(false)
    }
  }

  // --- 3. DASHBOARD & SUARA NOTIFIKASI ---
  const storageKeyFilter = activeStoreId && activeStoreId !== 'all' ? `alphaPro_${activeStoreId}_showKasirFilter` : 'alphaPro_showKasirFilter'
  const [showKasirFilter, setShowKasirFilter] = useState(() => localStorage.getItem(storageKeyFilter) !== 'false')
  useEffect(() => { setShowKasirFilter(localStorage.getItem(storageKeyFilter) !== 'false') }, [storageKeyFilter])

  const toggleFilterKasir = () => {
    const newValue = !showKasirFilter
    setShowKasirFilter(newValue)
    localStorage.setItem(storageKeyFilter, newValue.toString())
    window.dispatchEvent(new Event('storage'))
    window.dispatchEvent(new Event('alphaShowKasirFilterChanged'))
    showToast(newValue ? 'Filter kasir di Beranda ditampilkan' : 'Filter kasir di Beranda disembunyikan')
  }

  const audioStoresList = useMemo(() => {
    if (stores && stores.length > 0) return stores
    if (activeStoreId && activeStoreId !== 'all') return [{ id: activeStoreId, name: storeName || 'Toko Utama' } as Store]
    return []
  }, [stores, activeStoreId, storeName])

  const [selectedAudioStoreId, setSelectedAudioStoreId] = useState<string>(() => {
    if (activeStoreId && activeStoreId !== 'all') return activeStoreId
    return audioStoresList[0]?.id || ''
  })
  const [activeSoundPreset, setActiveSoundPreset] = useState('ting')
  const [activeCustomAudioUrl, setActiveCustomAudioUrl] = useState<string | null>(null)
  const [isPlayingSoundId, setIsPlayingSoundId] = useState<string | null>(null)
  const [audioSaveToast, setAudioSaveToast] = useState<string | null>(null)

  useEffect(() => {
    if (activeStoreId && activeStoreId !== 'all') {
      setSelectedAudioStoreId(activeStoreId)
    } else if ((!selectedAudioStoreId || selectedAudioStoreId === 'all') && audioStoresList.length > 0) {
      setSelectedAudioStoreId(audioStoresList[0].id)
    }
  }, [activeStoreId, audioStoresList, selectedAudioStoreId])

  useEffect(() => {
    if (!selectedAudioStoreId || selectedAudioStoreId === 'all') return
    let localPreset = 'ting'
    let localCustom: string | null = null
    const saved = localStorage.getItem(`alphaPro_${selectedAudioStoreId}_audio_settings`)
    if (saved) {
      try {
        const parsed = JSON.parse(saved)
        if (parsed.transaction_sound_type) localPreset = parsed.transaction_sound_type
        if (parsed.transaction_sound_url) localCustom = parsed.transaction_sound_url
      } catch {}
    }
    setActiveSoundPreset(localPreset)
    setActiveCustomAudioUrl(localCustom)

    supabase.from('store_settings').select('audio_settings').eq('store_id', selectedAudioStoreId).maybeSingle().then(({ data }) => {
      if (data?.audio_settings) {
        const s = data.audio_settings
        setActiveSoundPreset(s.transaction_sound_type || 'ting')
        setActiveCustomAudioUrl(s.transaction_sound_url || null)
        localStorage.setItem(`alphaPro_${selectedAudioStoreId}_audio_settings`, JSON.stringify(s))
      }
    })
  }, [selectedAudioStoreId])

  const handleSelectSoundPreset = async (presetId: string) => {
    if (!selectedAudioStoreId || selectedAudioStoreId === 'all') {
      return showToast('Pilih toko terlebih dahulu!')
    }
    setIsPlayingSoundId(presetId)
    playPresetSound(presetId)
    setTimeout(() => setIsPlayingSoundId(null), 1000)
    setActiveSoundPreset(presetId)

    try {
      const { data } = await supabase.from('store_settings').select('audio_settings').eq('store_id', selectedAudioStoreId).maybeSingle()
      const existing = data?.audio_settings || {}
      const updated = { ...existing, transaction_sound_type: presetId }
      await supabase.from('store_settings').upsert({ store_id: selectedAudioStoreId, audio_settings: updated })
      localStorage.setItem(`alphaPro_${selectedAudioStoreId}_audio_settings`, JSON.stringify(updated))
      preloadTransactionSound(selectedAudioStoreId)

      const sName = audioStoresList.find(s => s.id === selectedAudioStoreId)?.name || 'Toko'
      const presetObj = AUDIO_PRESETS.find(p => p.id === presetId)
      const msg = `Suara "${presetObj?.name || presetId}" aktif untuk ${sName}!`
      setAudioSaveToast(msg)
      showToast(msg)
      setTimeout(() => setAudioSaveToast(null), 2800)
    } catch {}
  }

  const handleUploadCustomSound = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 250 * 1024) return showToast('Ukuran file maksimal 250KB!')
    if (!selectedAudioStoreId || selectedAudioStoreId === 'all') return showToast('Pilih toko terlebih dahulu!')

    const reader = new FileReader()
    reader.onload = async (ev) => {
      try {
        const base64Audio = ev.target?.result as string
        setActiveCustomAudioUrl(base64Audio)
        setActiveSoundPreset('custom')
        playPresetSound('custom', base64Audio)

        const { data } = await supabase.from('store_settings').select('audio_settings').eq('store_id', selectedAudioStoreId).maybeSingle()
        const existing = data?.audio_settings || {}
        const updated = { ...existing, transaction_sound_type: 'custom', transaction_sound_url: base64Audio }
        await supabase.from('store_settings').upsert({ store_id: selectedAudioStoreId, audio_settings: updated })
        localStorage.setItem(`alphaPro_${selectedAudioStoreId}_audio_settings`, JSON.stringify(updated))
        preloadTransactionSound(selectedAudioStoreId)

        const sName = audioStoresList.find(s => s.id === selectedAudioStoreId)?.name || 'Toko'
        setAudioSaveToast(`Suara custom tersimpan untuk ${sName}!`)
        showToast(`Suara custom tersimpan untuk ${sName}!`)
        setTimeout(() => setAudioSaveToast(null), 2800)
      } catch (err: any) {
        showToast('Gagal simpan audio: ' + (err?.message || 'Error'))
      }
    }
    reader.readAsDataURL(file)
  }

  const handleDeleteCustomSound = async () => {
    if (!selectedAudioStoreId || selectedAudioStoreId === 'all') return
    onConfirm('HAPUS SUARA CUSTOM', 'Hapus suara custom dan kembali ke suara bawaan (Ting Klasik)?', async () => {
      try {
        setActiveCustomAudioUrl(null)
        setActiveSoundPreset('ting')
        playPresetSound('ting')
        const { data } = await supabase.from('store_settings').select('audio_settings').eq('store_id', selectedAudioStoreId).maybeSingle()
        const existing = { ...(data?.audio_settings || {}) }
        delete existing.transaction_sound_url
        existing.transaction_sound_type = 'ting'
        await supabase.from('store_settings').upsert({ store_id: selectedAudioStoreId, audio_settings: existing })
        localStorage.setItem(`alphaPro_${selectedAudioStoreId}_audio_settings`, JSON.stringify(existing))
        preloadTransactionSound(selectedAudioStoreId)
        setAudioSaveToast('Suara custom dihapus, kembali ke Ting Klasik.')
        setTimeout(() => setAudioSaveToast(null), 2800)
      } catch {}
    })
  }

  // --- 4. SINKRONISASI & CLOUD DATA ---
  const [isCloudLoading, setIsCloudLoading] = useState(false)
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(() => {
    try { return localStorage.getItem('alpha_last_sync_time') } catch { return null }
  })
  const [dbStatus, setDbStatus] = useState<'checking' | 'connected' | 'disconnected'>('checking')
  const [dbPingTime, setDbPingTime] = useState<number | null>(null)

  const checkDatabaseConnection = async (showNotification = false) => {
    try {
      setDbStatus('checking')
      const start = performance.now()
      const { error } = await supabase.from('transactions').select('id', { count: 'exact', head: true }).limit(1)
      const ping = Math.round(performance.now() - start)
      if (error) throw error
      setDbStatus('connected')
      setDbPingTime(ping)
      if (showNotification) showToast(`Server Online (${ping} ms)`)
    } catch {
      setDbStatus('disconnected')
      setDbPingTime(null)
      if (showNotification) showToast('Database Offline / Terputus')
    }
  }

  useEffect(() => {
    checkDatabaseConnection()
  }, [])

  const handleUploadToCloud = async () => {
    if (!onUploadToCloud) return showToast('Fungsi upload cloud belum tersedia')
    setIsCloudLoading(true)
    try {
      await onUploadToCloud()
      const now = new Date().toISOString()
      localStorage.setItem('alpha_last_sync_time', now)
      setLastSyncTime(now)
      setDbStatus('connected')
      showToast('Data lokal berhasil dikirim ke Cloud!')
    } catch {
      setDbStatus('disconnected')
    } finally {
      setIsCloudLoading(false)
    }
  }

  const handleDownloadFromCloud = async () => {
    if (!onDownloadFromCloud) return showToast('Fungsi ambil cloud belum tersedia')
    onConfirm(
      'DOWNLOAD DARI CLOUD',
      'Pengaturan lokal perangkat ini (Kasir, PIN, dll) akan disamakan dengan data dari Cloud. Lanjutkan?',
      async () => {
        setIsCloudLoading(true)
        try {
          await onDownloadFromCloud(false)
          const now = new Date().toISOString()
          localStorage.setItem('alpha_last_sync_time', now)
          setLastSyncTime(now)
          setDbStatus('connected')
          showToast('Data terbaru berhasil diunduh dari Cloud!')
        } catch {
          setDbStatus('disconnected')
        } finally {
          setIsCloudLoading(false)
        }
      }
    )
  }

  const handleSyncAll = async () => {
    if (!onUploadToCloud || !onDownloadFromCloud) return showToast('Fungsi sinkronisasi belum tersedia')
    setIsCloudLoading(true)
    try {
      await onUploadToCloud()
      await onDownloadFromCloud(true)
      const now = new Date().toISOString()
      localStorage.setItem('alpha_last_sync_time', now)
      setLastSyncTime(now)
      setDbStatus('connected')
      showToast('Sinkronisasi data berhasil!')
    } catch {
      setDbStatus('disconnected')
    } finally {
      setIsCloudLoading(false)
    }
  }

  // --- 5. BACKUP, EKSPOR & RESET SISTEM ---
  const handleBackup = async () => {
    try {
      const backupData = {
        store: storeName || 'ALFAZA CELL',
        timestamp: getLocalISOString(),
        data: {
          transactions,
          absensi: absensiList || [],
          catatanIzin: JSON.parse(localStorage.getItem(`alphaPro_${activeStoreId}_catatanIzin`) || '[]')
        }
      }
      const jsonString = JSON.stringify(backupData, null, 2)
      const filename = `ALPHA_BACKUP_${new Date().toISOString().slice(0, 10)}.json`
      const { Capacitor } = await import('@capacitor/core')

      if (Capacitor.isNativePlatform()) {
        const { Filesystem, Directory } = await import('@capacitor/filesystem')
        const { Share } = await import('@capacitor/share')
        const base64Data = btoa(unescape(encodeURIComponent(jsonString)))
        const result = await Filesystem.writeFile({ path: filename, data: base64Data, directory: Directory.Cache })
        await Share.share({ title: 'Backup Data ALPHA', url: result.uri })
      } else {
        const blob = new Blob([jsonString], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = filename
        a.click()
        URL.revokeObjectURL(url)
      }
      showToast('Backup JSON berhasil dibuat!')
    } catch (e: any) {
      showToast('Gagal backup: ' + e.message)
    }
  }

  const handleExportCSV = () => {
    const txs = transactions || []
    if (txs.length === 0) return showToast('Belum ada data transaksi')
    const headers = ['ID Transaksi', 'Tanggal', 'Waktu', 'Kasir', 'Kategori', 'Keterangan', 'Nominal (Rp)', 'Admin/Fee (Rp)', 'Tipe']
    const rows = txs.map((t: any) => {
      const date = new Date(t.timestamp)
      return [
        t.id,
        date.toLocaleDateString('id-ID'),
        date.toLocaleTimeString('id-ID'),
        t.kasir_id || '-',
        t.kategori,
        (t.keterangan || '').replace(/,/g, ' '),
        t.nominal,
        t.adminFee || 0,
        t.jenis || '-'
      ].join(',')
    })
    const csvContent = [headers.join(','), ...rows].join('\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `ALPHA_TRANSAKSI_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    showToast('Ekspor CSV berhasil!')
  }

  const handleReset = async () => {
    onConfirm(
      'RESET SISTEM',
      'Apakah Anda yakin? Seluruh data transaksi dan absensi akan dihapus permanen dan tidak bisa dikembalikan!',
      async () => {
        setResetStep(2)
        try {
          let txQuery = supabase.from('transactions').delete().neq('id', '00000000-0000-0000-0000-000000000000')
          if (activeStoreId !== 'all') txQuery = txQuery.eq('store_id', activeStoreId)
          const { error: txError } = await txQuery

          let absQuery = supabase.from('absensi').delete().neq('id', 0)
          if (activeStoreId !== 'all') absQuery = absQuery.eq('store_id', activeStoreId)
          const { error: absError } = await absQuery

          localStorage.removeItem(`alphaPro_${activeStoreId}_catatanIzin`)
          if (txError || absError) throw new Error('Beberapa data gagal dihapus')

          showToast('Sistem berhasil direset!')
          setTimeout(() => window.location.reload(), 2000)
        } catch (e: any) {
          showToast('Reset gagal: ' + e.message)
          setResetStep(0)
        }
      }
    )
  }

  if (activeStoreId === 'all') {
    return (
      <div className="p-6 text-center bg-amber-50 border border-amber-100 rounded-2xl">
        <i className="fa-solid fa-store-slash text-amber-500 text-3xl mb-3"></i>
        <p className="text-xs font-black text-amber-800 uppercase tracking-widest">PILIH TOKO TERLEBIH DAHULU</p>
        <p className="text-[10px] text-amber-600/80 font-bold uppercase mt-1">Silakan pilih salah satu toko untuk melihat pengaturan.</p>
      </div>
    )
  }

  const hasFinancialData = Boolean(
    Number(financialSettings.rentAmount || 0) > 0 ||
    Number(financialSettings.electricityBill || 0) > 0 ||
    Number(financialSettings.wifiBill || 0) > 0
  )

  const modalMeta: Record<SettingPopupCategory, { title: string; subtitle: string; icon: string }> = {
    finansial: {
      title: 'Beban & Finansial Toko',
      subtitle: 'Sewa toko, listrik & WiFi (Laba Bersih)',
      icon: 'fa-wallet'
    },
    keamanan: {
      title: 'PIN & Keamanan Akun',
      subtitle: 'PIN masuk, PIN Owner, PIN Darurat & Cloud',
      icon: 'fa-shield-halved'
    },
    dashboard_audio: {
      title: 'Dashboard & Suara Notifikasi',
      subtitle: 'Tampilan Beranda Owner & bel transaksi kasir',
      icon: 'fa-sliders'
    },
    cloud: {
      title: 'Sinkronisasi & Data Online',
      subtitle: 'Cek server, upload & tarik data cloud',
      icon: 'fa-database'
    },
    backup: {
      title: 'Backup, Ekspor & Reset Sistem',
      subtitle: 'Unduh JSON, CSV/Excel & reset database toko',
      icon: 'fa-cloud-arrow-down'
    }
  }

  return (
    <div className="space-y-4 pb-10">
      {/* Kelompok 1: Keuangan & Keamanan */}
      <div>
        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1.5 mb-1.5">
          Keuangan &amp; Keamanan Toko
        </p>
        <div className="bg-white rounded-2xl border border-slate-300/80 shadow-sm overflow-hidden divide-y divide-slate-200/80">
          {/* 1. Beban & Finansial Toko */}
          <button
            type="button"
            onClick={() => setOpenCategory('finansial')}
            className="w-full flex items-center px-4 py-3.5 hover:bg-orange-50/40 active:bg-orange-50 transition-colors text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-500 flex items-center justify-center shrink-0 mr-3">
              <i className="fa-solid fa-wallet text-xs"></i>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-[11.5px] font-black text-slate-900 leading-tight">Beban &amp; Finansial Toko</p>
                <span className={cn(
                  "text-[8px] font-black px-1.5 py-0.5 rounded-full",
                  hasFinancialData ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60" : "bg-slate-100 text-slate-500"
                )}>
                  {hasFinancialData ? 'Terisi' : 'Belum Diatur'}
                </span>
              </div>
              <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">Sewa toko, listrik, WiFi (otomatis Laba Bersih)</p>
            </div>
            <i className="fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2" />
          </button>

          {/* 2. PIN & Keamanan Akun */}
          <button
            type="button"
            onClick={() => setOpenCategory('keamanan')}
            className="w-full flex items-center px-4 py-3.5 hover:bg-blue-50/40 active:bg-blue-50 transition-colors text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mr-3">
              <i className="fa-solid fa-shield-halved text-xs"></i>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-[11.5px] font-black text-slate-900 leading-tight">PIN &amp; Keamanan Akun</p>
                <span className={cn(
                  "text-[8px] font-black px-1.5 py-0.5 rounded-full",
                  isPinEnabled ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60" : "bg-slate-100 text-slate-500"
                )}>
                  {isPinEnabled ? 'PIN Aktif' : 'Nonaktif'}
                </span>
              </div>
              <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">PIN masuk, password Owner, PIN darurat &amp; Cloud</p>
            </div>
            <i className="fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2" />
          </button>
        </div>
      </div>

      {/* Kelompok 2: Tampilan, Cloud & Backup */}
      <div>
        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest px-1.5 mb-1.5">
          Tampilan, Cloud &amp; Backup Data
        </p>
        <div className="bg-white rounded-2xl border border-slate-300/80 shadow-sm overflow-hidden divide-y divide-slate-200/80">
          {/* 3. Dashboard & Suara Notifikasi */}
          <button
            type="button"
            onClick={() => setOpenCategory('dashboard_audio')}
            className="w-full flex items-center px-4 py-3.5 hover:bg-purple-50/40 active:bg-purple-50 transition-colors text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0 mr-3">
              <i className="fa-solid fa-volume-high text-xs"></i>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-[11.5px] font-black text-slate-900 leading-tight">Dashboard &amp; Suara Notifikasi</p>
                <span className={cn(
                  "text-[8px] font-black px-1.5 py-0.5 rounded-full",
                  showKasirFilter ? "bg-indigo-50 text-indigo-700 border border-indigo-200/60" : "bg-slate-100 text-slate-500"
                )}>
                  Filter {showKasirFilter ? 'On' : 'Off'}
                </span>
              </div>
              <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">Filter kasir di Beranda &amp; nada bel transaksi</p>
            </div>
            <i className="fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2" />
          </button>

          {/* 4. Sinkronisasi & Data Online */}
          <button
            type="button"
            onClick={() => setOpenCategory('cloud')}
            className="w-full flex items-center px-4 py-3.5 hover:bg-cyan-50/40 active:bg-cyan-50 transition-colors text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-xl bg-cyan-50 text-cyan-700 flex items-center justify-center shrink-0 mr-3">
              <i className="fa-solid fa-database text-xs"></i>
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-[11.5px] font-black text-slate-900 leading-tight">Sinkronisasi &amp; Data Online</p>
                <span className={cn(
                  "text-[8px] font-black px-1.5 py-0.5 rounded-full",
                  dbStatus === 'connected' ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60" : "bg-amber-50 text-amber-700"
                )}>
                  {dbStatus === 'connected' ? 'Online' : dbStatus === 'checking' ? 'Cek' : 'Offline'}
                </span>
              </div>
              <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">Status server, upload lokal &amp; ambil data Cloud</p>
            </div>
            <i className="fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2" />
          </button>

          {/* 5. Backup, Ekspor & Reset Sistem */}
          <button
            type="button"
            onClick={() => setOpenCategory('backup')}
            className="w-full flex items-center px-4 py-3.5 hover:bg-slate-50 active:bg-slate-100 transition-colors text-left cursor-pointer"
          >
            <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 mr-3">
              <i className="fa-solid fa-cloud-arrow-down text-xs"></i>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[11.5px] font-black text-slate-900 leading-tight">Backup, Ekspor &amp; Reset Sistem</p>
              <p className="text-[9.5px] text-slate-500 font-medium mt-0.5 truncate">Ekspor JSON, CSV/Excel &amp; reset seluruh data toko</p>
            </div>
            <i className="fa-solid fa-chevron-right text-[10px] text-slate-400 ml-2" />
          </button>
        </div>
      </div>

      {onOpenCustomAplikasi && (
        <button
          type="button"
          onClick={onOpenCustomAplikasi}
          className="w-full p-3 rounded-2xl bg-indigo-50/70 hover:bg-indigo-100/70 border border-indigo-200/70 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <i className="fa-solid fa-sliders text-[10px]"></i>
            </div>
            <div className="min-w-0">
              <p className="text-[10.5px] font-black text-indigo-950 truncate">Kategori Transfer &amp; 10 Dompet Aplikasi</p>
              <p className="text-[8.5px] font-bold text-indigo-700 truncate">Atur tampil/sembunyi, urutan &amp; nama aplikasi di kasir</p>
            </div>
          </div>
          <i className="fa-solid fa-chevron-right text-[10px] text-indigo-500 shrink-0" />
        </button>
      )}

      {/* ── UNIFIED POPUP MODAL (PORTAL KE BODY AGAR TIDAK TERTUTUP NAVBAR) ── */}
      {openCategory && typeof document !== 'undefined' && createPortal((() => {
        const meta = modalMeta[openCategory]
        return (
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150"
            onClick={() => setOpenCategory(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white dark:bg-slate-800 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden max-h-[88vh] flex flex-col"
            >
              {/* Header */}
              <div className="bg-gradient-to-r from-[#004A8B] to-[#0069BA] px-5 py-4 flex items-center justify-between text-white shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <i className={cn("fa-solid text-sm", meta.icon)}></i>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-black uppercase tracking-wider truncate">{meta.title}</h3>
                    <p className="text-[10px] font-bold text-blue-100 mt-0.5 truncate">{meta.subtitle}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpenCategory(null)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                >
                  <i className="fa-solid fa-xmark text-sm"></i>
                </button>
              </div>

              {/* Body */}
              <div className="p-3.5 sm:p-4 space-y-3 overflow-y-auto bg-slate-50/70 dark:bg-slate-900/40">
                {/* 1. BEBAN & FINANSIAL */}
                {openCategory === 'finansial' && (
                  <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs space-y-3">
                    <p className="text-[9.5px] font-bold text-slate-500 leading-snug">
                      Data beban bulanan digunakan otomatis untuk menghitung <strong>Laba Bersih</strong> toko. Perubahan tersimpan otomatis.
                    </p>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[9.5px] font-black text-slate-600 uppercase tracking-wide ml-1 mb-1 block">Tgl Mulai Sewa</label>
                        <input
                          type="date"
                          value={financialSettings.startDate}
                          onChange={e => handleSaveFinancial('startDate', e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-[#004A8B] focus:bg-white"
                        />
                      </div>
                      <div>
                        <label className="text-[9.5px] font-black text-slate-600 uppercase tracking-wide ml-1 mb-1 block">Periode Sewa</label>
                        <select
                          value={financialSettings.rentPeriod}
                          onChange={e => handleSaveFinancial('rentPeriod', e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-[#004A8B] focus:bg-white"
                        >
                          <option value="bulanan">Bulanan</option>
                          <option value="tahunan">Tahunan</option>
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="text-[9.5px] font-black text-slate-600 uppercase tracking-wide ml-1 mb-1 block">Nominal Sewa</label>
                      <div className="relative">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">Rp</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={financialSettings.rentAmount}
                          onChange={e => handleSaveFinancial('rentAmount', e.target.value.replace(/\D/g, ''))}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-black text-slate-800 outline-none focus:border-[#004A8B] focus:bg-white"
                          placeholder="0"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="text-[9.5px] font-black text-slate-600 uppercase tracking-wide ml-1 mb-1 block">Listrik / bln</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">Rp</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={financialSettings.electricityBill}
                            onChange={e => handleSaveFinancial('electricityBill', e.target.value.replace(/\D/g, ''))}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-black text-slate-800 outline-none focus:border-[#004A8B] focus:bg-white"
                            placeholder="0"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="text-[9.5px] font-black text-slate-600 uppercase tracking-wide ml-1 mb-1 block">WiFi / bln</label>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">Rp</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={financialSettings.wifiBill}
                            onChange={e => handleSaveFinancial('wifiBill', e.target.value.replace(/\D/g, ''))}
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-black text-slate-800 outline-none focus:border-[#004A8B] focus:bg-white"
                            placeholder="0"
                          />
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        showToast('Beban & Finansial Toko tersimpan!')
                        setOpenCategory(null)
                      }}
                      className="w-full py-2.5 rounded-xl bg-[#004A8B] hover:bg-[#003a6e] text-white text-[10.5px] font-black uppercase tracking-wider cursor-pointer"
                    >
                      Selesai &amp; Tutup
                    </button>
                  </div>
                )}

                {/* 2. PIN & KEAMANAN AKUN */}
                {openCategory === 'keamanan' && (
                  <>
                    <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-blue-50 text-[#004A8B] flex items-center justify-center shrink-0">
                          <i className="fa-solid fa-key text-xs"></i>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="text-[11.5px] font-black text-slate-900 leading-tight">Gunakan PIN Masuk</p>
                            <span className={cn(
                              "text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase",
                              isPinEnabled ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60" : "bg-slate-100 text-slate-500"
                            )}>
                              {isPinEnabled ? 'Aktif' : 'Off'}
                            </span>
                          </div>
                          <p className="text-[9.5px] text-slate-500 font-medium truncate mt-0.5">Wajibkan PIN saat login kasir &amp; owner</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={togglePin}
                        className={cn(
                          "w-11 h-6 rounded-full p-0.5 transition-all duration-300 relative shrink-0 cursor-pointer",
                          isPinEnabled ? "bg-[#004A8B]" : "bg-slate-300"
                        )}
                      >
                        <div className={cn("w-5 h-5 bg-white rounded-full shadow-xs transition-all duration-300", isPinEnabled ? "translate-x-5" : "translate-x-0")} />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-200/70 rounded-2xl">
                      {[
                        { id: 'ownerPin' as const, label: 'PIN Owner' },
                        { id: 'takeoverPin' as const, label: 'PIN Darurat' },
                        { id: 'cloudAuth' as const, label: 'Login Cloud' }
                      ].map(t => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setOpenSecuritySub(t.id)}
                          className={cn(
                            "py-2 px-1.5 rounded-xl text-[9.5px] font-black uppercase tracking-tight transition-all cursor-pointer",
                            openSecuritySub === t.id
                              ? "bg-[#004A8B] text-white shadow-xs"
                              : "text-slate-600 hover:bg-white/60"
                          )}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    {openSecuritySub === 'ownerPin' && (
                      <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-black uppercase tracking-wider text-slate-800">Ubah Password / PIN Owner</span>
                          <button
                            type="button"
                            onClick={() => setShowOwnerPin(v => !v)}
                            className="text-[10px] font-bold text-[#004A8B] flex items-center gap-1 cursor-pointer"
                          >
                            <i className={showOwnerPin ? 'fa-solid fa-eye' : 'fa-solid fa-eye-slash'}></i>
                            <span>{showOwnerPin ? 'Sembunyi' : 'Lihat'}</span>
                          </button>
                        </div>
                        <div className="space-y-2">
                          <input
                            type={showOwnerPin ? 'text' : 'password'}
                            maxLength={30}
                            value={ownerPinOld}
                            onChange={e => setOwnerPinOld(e.target.value)}
                            placeholder="Password / PIN Lama"
                            className="w-full bg-slate-50 border border-slate-200 focus:border-[#004A8B] rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 tracking-widest outline-none placeholder:font-normal placeholder:tracking-normal"
                          />
                          <input
                            type={showOwnerPin ? 'text' : 'password'}
                            maxLength={30}
                            value={ownerPinNew}
                            onChange={e => setOwnerPinNew(e.target.value)}
                            placeholder="Password / PIN Baru (min 4 karakter)"
                            className="w-full bg-slate-50 border border-slate-200 focus:border-[#004A8B] rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 tracking-widest outline-none placeholder:font-normal placeholder:tracking-normal"
                          />
                          <input
                            type={showOwnerPin ? 'text' : 'password'}
                            maxLength={30}
                            value={ownerPinConfirm}
                            onChange={e => setOwnerPinConfirm(e.target.value)}
                            placeholder="Ulangi Password / PIN Baru"
                            className="w-full bg-slate-50 border border-slate-200 focus:border-[#004A8B] rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 tracking-widest outline-none placeholder:font-normal placeholder:tracking-normal"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleSaveOwnerPin}
                          className="w-full bg-[#004A8B] hover:bg-[#003a6e] active:scale-[0.98] text-white font-black py-2.5 rounded-xl text-[10.5px] uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                        >
                          <i className="fa-solid fa-shield-halved"></i> Simpan Password Owner
                        </button>
                      </div>
                    )}

                    {openSecuritySub === 'takeoverPin' && (
                      <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs space-y-3">
                        <div>
                          <p className="text-[10px] font-black uppercase tracking-wider text-slate-800">PIN Darurat Ambil Alih Stok</p>
                          <p className="text-[9px] text-slate-500 font-medium mt-0.5">Dipakai kasir untuk otorisasi ambil alih stok darurat</p>
                        </div>
                        <div className="flex items-center justify-between bg-rose-50/60 rounded-xl px-3 py-2 border border-rose-200/70">
                          <div>
                            <p className="text-[8.5px] font-black text-slate-500 uppercase">PIN Aktif Saat Ini</p>
                            <p className="text-sm font-black text-rose-600 tracking-[0.25em] font-mono">
                              {showTakeoverPinField ? takeoverPinValue : '••••'}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setShowTakeoverPinField(v => !v)}
                            className="text-xs text-slate-500 hover:text-slate-800 p-1.5 cursor-pointer"
                          >
                            <i className={showTakeoverPinField ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye'}></i>
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type={showTakeoverPinField ? 'text' : 'password'}
                            inputMode="numeric"
                            maxLength={8}
                            value={takeoverPinInput}
                            onChange={e => setTakeoverPinInput(e.target.value.replace(/\D/g, ''))}
                            placeholder="PIN Baru (min 4)"
                            className="w-full bg-slate-50 border border-slate-200 focus:border-rose-400 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 tracking-widest outline-none placeholder:font-normal placeholder:tracking-normal"
                          />
                          <input
                            type={showTakeoverPinField ? 'text' : 'password'}
                            inputMode="numeric"
                            maxLength={8}
                            value={takeoverPinConfirmInput}
                            onChange={e => setTakeoverPinConfirmInput(e.target.value.replace(/\D/g, ''))}
                            placeholder="Konfirmasi PIN"
                            className="w-full bg-slate-50 border border-slate-200 focus:border-rose-400 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 tracking-widest outline-none placeholder:font-normal placeholder:tracking-normal"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (!takeoverPinInput || takeoverPinInput.length < 4) return showToast('PIN Darurat minimal 4 digit!')
                            if (takeoverPinInput !== takeoverPinConfirmInput) return showToast('Konfirmasi PIN tidak cocok!')
                            try {
                              localStorage.setItem(takeoverPinKey, takeoverPinInput)
                              setTakeoverPinValue(takeoverPinInput)
                              setTakeoverPinInput('')
                              setTakeoverPinConfirmInput('')
                              setTakeoverPinSaved(true)
                              showToast('PIN Darurat berhasil disimpan!')
                              setTimeout(() => setTakeoverPinSaved(false), 1500)
                            } catch { showToast('Gagal menyimpan PIN Darurat!') }
                          }}
                          className={cn(
                            "w-full font-black py-2.5 rounded-xl text-[10.5px] uppercase tracking-wider transition-all active:scale-[0.98] flex items-center justify-center gap-1.5 shadow-xs cursor-pointer",
                            takeoverPinSaved ? "bg-emerald-600 text-white" : "bg-rose-600 hover:bg-rose-700 text-white"
                          )}
                        >
                          <i className={takeoverPinSaved ? 'fa-solid fa-circle-check' : 'fa-solid fa-lock-open'}></i>
                          {takeoverPinSaved ? 'PIN Darurat Tersimpan!' : 'Simpan PIN Darurat'}
                        </button>
                      </div>
                    )}

                    {openSecuritySub === 'cloudAuth' && (
                      <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs space-y-3">
                        <p className="text-[10px] font-black uppercase tracking-wider text-slate-800">Kredensial Login Cloud</p>
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[8.5px] font-black text-slate-400 uppercase">Email Terdaftar</p>
                            <p className="text-xs font-bold text-slate-800 truncate mt-0.5">{googleEmail || 'Belum terdeteksi'}</p>
                          </div>
                          <span className="text-[8.5px] font-black uppercase px-2 py-0.5 rounded-full bg-blue-50 text-[#004A8B] border border-blue-200/60 shrink-0">
                            Terkunci
                          </span>
                        </div>
                        <div className="space-y-2">
                          <div className="relative">
                            <input
                              type={showCloudPass ? 'text' : 'password'}
                              value={cloudPasswordInput}
                              onChange={e => setCloudPasswordInput(e.target.value)}
                              placeholder="Password Baru (min 6 karakter)"
                              className="w-full bg-slate-50 border border-slate-200 focus:border-[#004A8B] rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 outline-none placeholder:font-normal"
                            />
                            <button
                              type="button"
                              onClick={() => setShowCloudPass(v => !v)}
                              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer text-xs"
                            >
                              <i className={showCloudPass ? 'fa-solid fa-eye-slash' : 'fa-solid fa-eye'}></i>
                            </button>
                          </div>
                          <input
                            type={showCloudPass ? 'text' : 'password'}
                            value={cloudPasswordConfirm}
                            onChange={e => setCloudPasswordConfirm(e.target.value)}
                            placeholder="Konfirmasi Password Baru"
                            className="w-full bg-slate-50 border border-slate-200 focus:border-[#004A8B] rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 outline-none placeholder:font-normal"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={handleSaveCloudAuth}
                          disabled={isSavingCloudAuth}
                          className="w-full bg-[#004A8B] hover:bg-[#003a6e] disabled:opacity-50 text-white font-black py-2.5 rounded-xl text-[10.5px] uppercase tracking-wider transition-all active:scale-[0.98] flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                        >
                          {isSavingCloudAuth ? <i className="fa-solid fa-circle-notch fa-spin"></i> : <i className="fa-solid fa-floppy-disk"></i>}
                          Simpan Password Cloud
                        </button>
                      </div>
                    )}
                  </>
                )}

                {/* 3. DASHBOARD & SUARA NOTIFIKASI */}
                {openCategory === 'dashboard_audio' && (
                  <>
                    <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                          <i className="fa-solid fa-filter text-xs"></i>
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11.5px] font-black text-slate-900 leading-tight">Filter Kasir di Beranda</p>
                          <p className="text-[9.5px] text-slate-500 font-medium truncate mt-0.5">Tampilkan tombol filter per kasir di Beranda</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={toggleFilterKasir}
                        className={cn(
                          "w-11 h-6 rounded-full p-0.5 transition-all duration-300 relative shrink-0 cursor-pointer",
                          showKasirFilter ? "bg-[#004A8B]" : "bg-slate-300"
                        )}
                      >
                        <div className={cn("w-5 h-5 bg-white rounded-full shadow-xs transition-all duration-300", showKasirFilter ? "translate-x-5" : "translate-x-0")} />
                      </button>
                    </div>

                    {audioStoresList.length > 0 && (
                      <div className="bg-white rounded-2xl p-3 border border-slate-200/80 shadow-xs space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[9.5px] font-black text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                            <i className="fa-solid fa-store text-[#004A8B]"></i> Nada Bel Toko:
                          </span>
                          {audioStoresList.find(s => s.id === selectedAudioStoreId) && (
                            <span className="text-[9px] font-bold text-[#004A8B] bg-blue-50 px-2 py-0.5 rounded-full">
                              {audioStoresList.find(s => s.id === selectedAudioStoreId)?.name}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 hide-scrollbar">
                          {audioStoresList.map(st => {
                            const isSel = st.id === selectedAudioStoreId
                            return (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => setSelectedAudioStoreId(st.id)}
                                className={cn(
                                  "px-3 py-1.5 rounded-xl text-[9.5px] font-black uppercase tracking-wide transition-all flex items-center gap-1.5 shrink-0 border cursor-pointer",
                                  isSel
                                    ? "bg-[#004A8B] text-white border-[#004A8B] shadow-xs"
                                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-blue-50/40"
                                )}
                              >
                                <span>{st.name}</span>
                                {isSel && <i className="fa-solid fa-check text-[8px]"></i>}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    {audioSaveToast && (
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-black flex items-center gap-2">
                        <i className="fa-solid fa-circle-check text-xs"></i>
                        <span>{audioSaveToast}</span>
                      </div>
                    )}

                    <div className="bg-white rounded-2xl p-3 border border-slate-200/80 shadow-xs space-y-2">
                      <p className="text-[9.5px] font-black text-slate-600 uppercase tracking-wide px-1">
                        Pilih Nada Notifikasi Transaksi
                      </p>
                      <div className="space-y-2">
                        {AUDIO_PRESETS.map((preset) => {
                          const isSelected = activeSoundPreset === preset.id
                          const isPlaying = isPlayingSoundId === preset.id
                          return (
                            <div
                              key={preset.id}
                              onClick={() => handleSelectSoundPreset(preset.id)}
                              className={cn(
                                "p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2.5",
                                isSelected
                                  ? "border-[#004A8B] bg-blue-50/50 ring-1 ring-blue-200"
                                  : "border-slate-200 bg-slate-50/50 hover:bg-slate-50"
                              )}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className={cn(
                                  "w-8 h-8 rounded-xl flex items-center justify-center shrink-0",
                                  isSelected ? "bg-[#004A8B] text-white" : "bg-white border border-slate-200 text-[#004A8B]"
                                )}>
                                  <i className={cn("fa-solid text-xs", preset.icon)}></i>
                                </div>
                                <div className="min-w-0">
                                  <p className={cn("text-[10.5px] font-black leading-tight uppercase truncate", isSelected ? "text-[#004A8B]" : "text-slate-800")}>
                                    {preset.name}
                                  </p>
                                  <p className="text-[9px] font-medium text-slate-500 leading-tight mt-0.5 truncate">
                                    {preset.description}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  title="Dengar suara ini"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setIsPlayingSoundId(preset.id)
                                    playPresetSound(preset.id)
                                    setTimeout(() => setIsPlayingSoundId(null), 1000)
                                  }}
                                  className={cn(
                                    "w-8 h-8 rounded-xl flex items-center justify-center border transition-all active:scale-90 cursor-pointer",
                                    isPlaying ? "bg-[#004A8B] text-white border-[#004A8B]" : "bg-white text-[#004A8B] border-slate-200"
                                  )}
                                >
                                  <i className={cn("fa-solid text-[10px]", isPlaying ? "fa-volume-high animate-pulse" : "fa-play")}></i>
                                </button>
                                {isSelected ? (
                                  <div className="w-5 h-5 rounded-full bg-[#004A8B] text-white flex items-center justify-center text-[9px]">
                                    <i className="fa-solid fa-check"></i>
                                  </div>
                                ) : (
                                  <div className="w-5 h-5 rounded-full border border-slate-300 bg-white"></div>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-[10px] font-black text-slate-800 uppercase">Upload Suara Custom</p>
                          <p className="text-[8.5px] text-slate-500 font-medium">Format .mp3 / .wav (maks 250KB)</p>
                        </div>
                        {activeSoundPreset === 'custom' && (
                          <span className="text-[8.5px] font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full uppercase">
                            Aktif
                          </span>
                        )}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => document.getElementById('settingCustomAudioInput')?.click()}
                          className="flex-1 bg-slate-50 border border-slate-200 text-slate-800 hover:bg-blue-50 rounded-xl py-2.5 text-[10px] font-black uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <i className="fa-solid fa-cloud-arrow-up text-[#004A8B]"></i>
                          <span>{activeCustomAudioUrl ? 'Ganti Audio' : 'Upload Audio'}</span>
                        </button>
                        <input id="settingCustomAudioInput" type="file" accept="audio/mp3,audio/wav,audio/*" className="hidden" onChange={handleUploadCustomSound} />
                        {activeCustomAudioUrl && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setIsPlayingSoundId('custom')
                                playPresetSound('custom', activeCustomAudioUrl)
                                setTimeout(() => setIsPlayingSoundId(null), 1200)
                              }}
                              className="px-3 bg-blue-50 text-[#004A8B] border border-blue-200 rounded-xl flex items-center gap-1 text-[10px] font-black cursor-pointer"
                            >
                              <i className={cn("fa-solid", isPlayingSoundId === 'custom' ? "fa-volume-high animate-pulse" : "fa-play")}></i>
                              <span>Tes</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleDeleteCustomSound}
                              className="w-10 bg-rose-50 text-rose-600 border border-rose-200 rounded-xl flex items-center justify-center cursor-pointer"
                            >
                              <i className="fa-solid fa-trash-can text-xs"></i>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </>
                )}

                {/* 4. SINKRONISASI & CLOUD */}
                {openCategory === 'cloud' && (
                  <>
                    <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={cn(
                          "w-3 h-3 rounded-full shrink-0",
                          dbStatus === 'connected' ? "bg-emerald-500 animate-pulse" : dbStatus === 'checking' ? "bg-amber-400 animate-spin" : "bg-rose-500"
                        )} />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-black text-slate-900 uppercase">
                              {dbStatus === 'connected' ? 'Server Online' : dbStatus === 'checking' ? 'Memeriksa...' : 'Offline'}
                            </span>
                            <span className={cn(
                              "text-[8px] font-black uppercase px-2 py-0.5 rounded-full",
                              dbStatus === 'connected' ? "bg-emerald-50 text-emerald-700 border border-emerald-200" : dbStatus === 'checking' ? "bg-amber-50 text-amber-700" : "bg-rose-50 text-rose-700"
                            )}>
                              {dbStatus === 'connected' ? 'Terkoneksi' : dbStatus === 'checking' ? 'Cek' : 'Putus'}
                            </span>
                          </div>
                          <p className="text-[9.5px] font-medium text-slate-500 mt-0.5 truncate">
                            {dbStatus === 'connected' && dbPingTime !== null ? `Respon server ${dbPingTime} ms` : 'Periksa koneksi internet Anda'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => checkDatabaseConnection(true)}
                        disabled={dbStatus === 'checking'}
                        className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 active:scale-95 text-[#004A8B] text-[9.5px] font-black uppercase rounded-xl border border-blue-200 transition-all flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <i className={cn("fa-solid text-[9px]", dbStatus === 'checking' ? "fa-circle-notch fa-spin text-amber-500" : "fa-bolt")}></i>
                        Cek
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 text-center">
                      <div className="p-3 bg-white border border-slate-200/80 rounded-2xl shadow-xs">
                        <span className="block text-[8.5px] font-black text-slate-400 uppercase">Status Sync</span>
                        <span className="text-[11px] font-black text-emerald-600 mt-0.5 block">Aktif</span>
                      </div>
                      <div className="p-3 bg-white border border-slate-200/80 rounded-2xl shadow-xs">
                        <span className="block text-[8.5px] font-black text-slate-400 uppercase">Terakhir Sinkron</span>
                        <span className="text-[11px] font-black text-[#004A8B] mt-0.5 block">
                          {lastSyncTime ? new Date(lastSyncTime).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : 'Belum'}
                        </span>
                      </div>
                    </div>

                    <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs space-y-2.5">
                      <button
                        type="button"
                        onClick={handleSyncAll}
                        disabled={isCloudLoading}
                        className="w-full bg-[#004A8B] hover:bg-[#003a6e] text-white py-3 rounded-xl font-black text-[10.5px] shadow-sm uppercase tracking-wider flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
                      >
                        <i className={isCloudLoading ? "fa-solid fa-circle-notch fa-spin" : "fa-solid fa-arrows-rotate"}></i>
                        {isCloudLoading ? 'Sedang Sinkronisasi...' : 'Update Sync Sekarang'}
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={handleUploadToCloud}
                          disabled={isCloudLoading}
                          className="bg-slate-50 border border-slate-200 text-slate-700 py-2.5 rounded-xl font-black text-[9.5px] uppercase flex items-center justify-center gap-1.5 active:scale-95 transition-all hover:bg-blue-50/40 disabled:opacity-50 cursor-pointer"
                        >
                          <i className="fa-solid fa-cloud-arrow-up text-[#004A8B]"></i>
                          Upload Lokal
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadFromCloud}
                          disabled={isCloudLoading}
                          className="bg-slate-50 border border-slate-200 text-slate-700 py-2.5 rounded-xl font-black text-[9.5px] uppercase flex items-center justify-center gap-1.5 active:scale-95 transition-all hover:bg-blue-50/40 disabled:opacity-50 cursor-pointer"
                        >
                          <i className="fa-solid fa-cloud-arrow-down text-[#004A8B]"></i>
                          Ambil Cloud
                        </button>
                      </div>
                    </div>
                  </>
                )}

                {/* 5. BACKUP, EKSPOR & RESET SISTEM */}
                {openCategory === 'backup' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs flex flex-col items-center justify-center text-center">
                      <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mb-2">
                        <i className="fa-solid fa-file-export text-sm"></i>
                      </div>
                      <h4 className="font-black text-slate-900 text-[10.5px] uppercase tracking-wide">Backup JSON</h4>
                      <p className="text-slate-400 text-[8.5px] font-bold mt-0.5 mb-3">Arsip seluruh data</p>
                      <button
                        type="button"
                        onClick={handleBackup}
                        className="w-full bg-slate-100 hover:bg-slate-200 text-slate-800 py-2.5 rounded-xl font-black text-[9.5px] uppercase tracking-wider active:scale-95 transition-all cursor-pointer"
                      >
                        Unduh JSON
                      </button>
                    </div>

                    <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs flex flex-col items-center justify-center text-center">
                      <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-2">
                        <i className="fa-solid fa-file-excel text-sm"></i>
                      </div>
                      <h4 className="font-black text-slate-900 text-[10.5px] uppercase tracking-wide">Ekspor CSV</h4>
                      <p className="text-slate-400 text-[8.5px] font-bold mt-0.5 mb-3">Buka di Excel</p>
                      <button
                        type="button"
                        onClick={handleExportCSV}
                        className="w-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 py-2.5 rounded-xl font-black text-[9.5px] uppercase tracking-wider active:scale-95 transition-all cursor-pointer"
                      >
                        Unduh CSV
                      </button>
                    </div>

                    <div className="bg-white border border-rose-200 rounded-2xl p-4 shadow-xs flex flex-col items-center justify-center text-center col-span-2">
                      <h4 className="font-black text-rose-600 text-[10.5px] uppercase tracking-wider">Reset Sistem Toko</h4>
                      <p className="text-slate-400 text-[9px] font-bold mt-0.5 mb-3">Hapus permanen data transaksi &amp; absensi toko ini</p>
                      <button
                        type="button"
                        onClick={handleReset}
                        disabled={resetStep === 2}
                        className={cn(
                          "w-full py-2.5 rounded-xl font-black text-[10px] uppercase tracking-wider active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer",
                          resetStep === 2 ? "bg-slate-100 text-slate-400 cursor-not-allowed" : "bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200"
                        )}
                      >
                        {resetStep === 2 ? (
                          <><i className="fa-solid fa-circle-notch fa-spin"></i> Memproses Reset...</>
                        ) : (
                          <><i className="fa-solid fa-trash-can"></i> Reset Data Toko</>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )
      })(), document.body)}
    </div>
  )
}

