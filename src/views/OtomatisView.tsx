import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { GlobalHeader } from '../components/GlobalHeader';
import { cn, formatInputRupiah, parseNominal } from '../lib/utils'
import { supabase } from '../lib/supabase'
import {
  DEFAULT_CUSTOM_BUTTON_LABELS,
  DEFAULT_POPUP_LISTS,
  mergePopupListWithDefaults,
  getStoredCustomLabels,
  getChannelDisplayLabel,
  isChannelHidden,
  syncCustomLabelAliases,
  type PopupListItem,
  type TransferSystemId
} from '../lib/categoryHelper'
import type { PresetOtomatis } from '../types'
import generatedPresets from '../generated_presets.json'

export interface AdminRule {
  max: number;
  admin: number;
}

interface OtomatisViewProps {
  active: boolean
  setActiveView: (v: string) => void
  showToast: (m: string) => void
  presets: PresetOtomatis[]
  setPresets: (p: PresetOtomatis[]) => void
  storeName?: string
  storeSubtext?: string
  storePhoto?: string
  kasirName?: string
  kasirRole?: string
  setIsSidePanelOpen?: (v: boolean) => void
  onConfirm?: (title: string, message: string, onConfirm: () => void) => void
  isPc?: boolean
  activeStoreId?: string
  adminRules?: Record<string, AdminRule[]>
  setAdminRules?: (rules: Record<string, AdminRule[]>) => void
}

const OtomatisView: React.FC<OtomatisViewProps> = (props) => {
  const [currentTime, setCurrentTime] = useState(new Date())
  const [formKategori, setFormKategori] = useState('Order Kuota')
  const [formKeterangan, setFormKeterangan] = useState('')
  const [formModal, setFormModal] = useState('')
  const [formJual, setFormJual] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({})

  type OtoTab = 'teks' | 'admin' | 'fee' | 'tombol'
  const isOwner = props.kasirRole === 'owner'
  const normalizeOtoTab = useCallback((raw: string | null): OtoTab => {
    if (raw === 'admin' || raw === 'fee' || raw === 'teks') return raw
    if (raw === 'tombol') return isOwner ? 'tombol' : 'teks'
    return 'teks'
  }, [isOwner])

  const [activeOtoTab, setActiveOtoTab] = useState<OtoTab>(() => {
    const saved = sessionStorage.getItem('alphaPro_otomatis_tab')
    if (saved === 'admin' || saved === 'fee' || saved === 'teks') return saved
    if (saved === 'tombol' && props.kasirRole === 'owner') return 'tombol'
    return 'teks'
  })

  useEffect(() => {
    if (!isOwner && activeOtoTab === 'tombol') {
      setActiveOtoTab('teks')
    }
  }, [isOwner, activeOtoTab])

  useEffect(() => {
    const syncTabFromSession = () => {
      const targetTab = sessionStorage.getItem('alphaPro_otomatis_tab')
      if (targetTab) {
        setActiveOtoTab(normalizeOtoTab(targetTab))
        sessionStorage.removeItem('alphaPro_otomatis_tab')
      }
    }
    syncTabFromSession()
    const handleOpenTabEvent = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail
      if (detail) {
        setActiveOtoTab(normalizeOtoTab(detail))
        sessionStorage.removeItem('alphaPro_otomatis_tab')
      }
    }
    window.addEventListener('open-otomatis-tab', handleOpenTabEvent)
    return () => window.removeEventListener('open-otomatis-tab', handleOpenTabEvent)
  }, [props.active, normalizeOtoTab])

  const effectiveStoreId = useMemo(() => {
    if (props.activeStoreId && props.activeStoreId !== 'all') return props.activeStoreId
    const lsActive = localStorage.getItem('alphaPro_active_store_id')
    if (lsActive && lsActive !== 'all') return lsActive
    const lsPantau = localStorage.getItem('alphaPro_pantau_store_id')
    if (lsPantau && lsPantau !== 'all') return lsPantau
    return undefined
  }, [props.activeStoreId])

  // --- STATE TAB 4: CUSTOM NAMA APLIKASI & TOMBOL (KHUSUS OWNER) ---
  const [customLabels, setCustomLabels] = useState<Record<string, any>>(() => {
    try {
      const labelPreset = (props.presets as any[])?.find((p: any) => p && p.id === '_CUSTOM_LABELS_')
      if (labelPreset?.data) return { ...DEFAULT_CUSTOM_BUTTON_LABELS, ...labelPreset.data }
    } catch (e) {}
    return getStoredCustomLabels(effectiveStoreId)
  })
  const [tempLabels, setTempLabels] = useState<Record<string, any>>(() => customLabels)
  const [isSavingLabels, setIsSavingLabels] = useState(false)

  useEffect(() => {
    const labelPreset = (props.presets as any[])?.find((p: any) => p && p.id === '_CUSTOM_LABELS_')
    if (labelPreset?.data) {
      const merged = { ...DEFAULT_CUSTOM_BUTTON_LABELS, ...labelPreset.data }
      setCustomLabels(merged)
      setTempLabels(merged)
      return
    }
    const stored = getStoredCustomLabels(effectiveStoreId)
    setCustomLabels(stored)
    setTempLabels(stored)
  }, [props.presets, effectiveStoreId])

  useEffect(() => {
    if (!effectiveStoreId) return
    supabase.from('store_custom_labels').select('labels').eq('store_id', effectiveStoreId).maybeSingle()
      .then(({ data, error }) => {
        if (!error && data?.labels) {
          const merged = { ...DEFAULT_CUSTOM_BUTTON_LABELS, ...data.labels }
          setCustomLabels(merged)
          setTempLabels(merged)
          localStorage.setItem(`alphaPro_${effectiveStoreId}_custom_labels`, JSON.stringify(data.labels))
        }
      })
    const handleLabelsEvent = (e: any) => {
      const detail = e.detail
      const labels = detail?.labels || detail
      const sId = detail?.storeId
      if (labels && typeof labels === 'object' && (!sId || !effectiveStoreId || sId === effectiveStoreId)) {
        const merged = { ...DEFAULT_CUSTOM_BUTTON_LABELS, ...labels }
        setCustomLabels(merged)
        setTempLabels(merged)
      }
    }
    window.addEventListener('alphaCustomLabelsUpdated', handleLabelsEvent)
    return () => window.removeEventListener('alphaCustomLabelsUpdated', handleLabelsEvent)
  }, [effectiveStoreId])

  const handleSaveCustomLabels = async () => {
    setIsSavingLabels(true)
    try {
      const syncedLabels = syncCustomLabelAliases(tempLabels)
      const storeKey = effectiveStoreId ? `alphaPro_${effectiveStoreId}_custom_labels` : 'alphaPro_custom_labels'
      setCustomLabels(syncedLabels)
      setTempLabels(syncedLabels)
      localStorage.setItem(storeKey, JSON.stringify(syncedLabels))

      window.dispatchEvent(new CustomEvent('alphaCustomLabelsUpdated', {
        detail: { labels: syncedLabels, storeId: effectiveStoreId }
      }))

      const visibleTransfer = (['BANK', 'ewallet', 'PPOB', 'BANK_2', 'PPOB_2'] as TransferSystemId[])
        .filter(m => !isChannelHidden(m, syncedLabels))

      if (effectiveStoreId) {
        localStorage.setItem(`alphaPro_${effectiveStoreId}_transferMethods`, JSON.stringify(visibleTransfer))
        window.dispatchEvent(new CustomEvent('alphaUpdateTransferMethods', { detail: visibleTransfer }))
        window.dispatchEvent(new CustomEvent('alphaUpdateCustomLabels', {
          detail: { labels: syncedLabels, storeId: effectiveStoreId }
        }))
        try {
          await supabase.from('store_custom_labels').upsert({
            store_id: effectiveStoreId,
            labels: syncedLabels,
            updated_at: new Date().toISOString()
          })
        } catch (e) {}
        try {
          const { data: spRow } = await supabase.from('store_presets').select('presets').eq('store_id', effectiveStoreId).maybeSingle()
          const curPresets = Array.isArray(spRow?.presets) ? spRow.presets : []
          const filtered = curPresets.filter((p: any) => p && p.id !== '_CUSTOM_LABELS_')
          filtered.push({ id: '_CUSTOM_LABELS_', data: syncedLabels })
          await supabase.from('store_presets').upsert({
            store_id: effectiveStoreId,
            presets: filtered,
            updated_at: new Date().toISOString()
          }, { onConflict: 'store_id' })
        } catch (e) {}
      }
      props.showToast('Custom nama tombol berhasil disimpan & diterapkan ke kasir!')
    } catch (e) {
      props.showToast('Gagal menyimpan custom nama tombol!')
    } finally {
      setIsSavingLabels(false)
    }
  }

  const handleResetCustomLabels = () => {
    const doReset = () => {
      const resetObj: Record<string, any> = { ...DEFAULT_CUSTOM_BUTTON_LABELS }
      ;['BANK', 'ewallet', 'PPOB', 'BANK_2', 'PPOB_2', 'DANA', 'ORDER KUOTA', 'FLIP', 'SINERGI PULSA', 'EDC / ATM', 'QRIS', 'TRANSFER BANK', 'TARIK_DANA', 'GOPAY'].forEach(k => {
        resetObj['HIDE_' + k] = (k === 'PPOB_2' || k === 'SINERGI PULSA')
      })
      setTempLabels(resetObj)
      props.showToast('Nama tombol dikembalikan ke bawaan. Klik Simpan & Terapkan untuk menyinkronkan.')
    }
    if (props.onConfirm) {
      props.onConfirm('RESET NAMA TOMBOL', 'Kembalikan seluruh nama & tampilan tombol layanan ke bawaan standar?', doReset)
    } else {
      doReset()
    }
  }

  // --- STATE TAB 3: SETTING FEE APLIKASI & TUJUAN TRANSAKSI (OWNER & KASIR) ---
  const [popupLists, setPopupLists] = useState<Record<string, PopupListItem[]>>(() => {
    try {
      const popupPreset = (props.presets as any[])?.find((p: any) => p && p.id === '_POPUP_LISTS_')
      if (popupPreset?.data) return mergePopupListWithDefaults(popupPreset.data)
    } catch (e) {}
    const storeKey = effectiveStoreId ? `alphaPro_${effectiveStoreId}_popup_lists` : 'alphaPro_popup_lists'
    const saved = localStorage.getItem(storeKey) || localStorage.getItem('alphaPro_popup_lists')
    if (saved) {
      try { return mergePopupListWithDefaults(JSON.parse(saved)) } catch (e) {}
    }
    return mergePopupListWithDefaults(null)
  })
  const [activeFeeCategory, setActiveFeeCategory] = useState<'BANK' | 'DANA' | 'ORDER_KUOTA' | 'FLIP' | 'SINERGI_PULSA' | 'AKSESORIS'>('BANK')
  const [newTujuanName, setNewTujuanName] = useState('')
  const [newTujuanFee, setNewTujuanFee] = useState('')
  const [isSavingPopupLists, setIsSavingPopupLists] = useState(false)

  useEffect(() => {
    const popupPreset = (props.presets as any[])?.find((p: any) => p && p.id === '_POPUP_LISTS_')
    if (popupPreset?.data) {
      const merged = mergePopupListWithDefaults(popupPreset.data)
      setPopupLists(merged)
      if (effectiveStoreId) localStorage.setItem(`alphaPro_${effectiveStoreId}_popup_lists`, JSON.stringify(merged))
      return
    }
    if (effectiveStoreId) {
      const saved = localStorage.getItem(`alphaPro_${effectiveStoreId}_popup_lists`)
      if (saved) {
        try { setPopupLists(mergePopupListWithDefaults(JSON.parse(saved))) } catch (e) {}
      }
    }
  }, [props.presets, effectiveStoreId])

  useEffect(() => {
    if (effectiveStoreId) {
      supabase.from('store_popup_lists').select('lists').eq('store_id', effectiveStoreId).maybeSingle()
        .then(({ data, error }) => {
          if (!error && data?.lists) {
            const merged = mergePopupListWithDefaults(data.lists)
            setPopupLists(merged)
            localStorage.setItem(`alphaPro_${effectiveStoreId}_popup_lists`, JSON.stringify(merged))
          }
        })
    }
    const handlePopupChanged = (e: any) => {
      const detail = e.detail
      if (detail?.lists && (!detail.storeId || !effectiveStoreId || detail.storeId === effectiveStoreId)) {
        setPopupLists(mergePopupListWithDefaults(detail.lists))
      }
    }
    window.addEventListener('alphaPopupListsChanged', handlePopupChanged)
    return () => window.removeEventListener('alphaPopupListsChanged', handlePopupChanged)
  }, [effectiveStoreId])

  const persistPopupLists = async (nextLists: Record<string, PopupListItem[]>, toastMessage?: string) => {
    setPopupLists(nextLists)
    setIsSavingPopupLists(true)
    try {
      if (effectiveStoreId) {
        localStorage.setItem(`alphaPro_${effectiveStoreId}_popup_lists`, JSON.stringify(nextLists))
      }
      localStorage.setItem('alphaPro_popup_lists', JSON.stringify(nextLists))
      window.dispatchEvent(new CustomEvent('alphaUpdatePopupLists', {
        detail: { lists: nextLists, storeId: effectiveStoreId }
      }))
      if (effectiveStoreId) {
        await supabase.from('store_popup_lists').upsert({
          store_id: effectiveStoreId,
          lists: nextLists,
          updated_at: new Date().toISOString()
        }, { onConflict: 'store_id' })
      }
      if (toastMessage) props.showToast(toastMessage)
    } catch (e) {
      props.showToast('Perubahan tersimpan lokal, gagal sinkron cloud.')
    } finally {
      setIsSavingPopupLists(false)
    }
  }

  const handleAddFeeTujuanItem = async () => {
    const trimmed = newTujuanName.trim().toUpperCase()
    if (!trimmed) return props.showToast('Isi nama tujuan / item terlebih dahulu!')
    const currentList = popupLists[activeFeeCategory] || []
    if (currentList.some(it => (it.name || '').toUpperCase() === trimmed || (it.id || '').toUpperCase() === trimmed)) {
      return props.showToast(`"${trimmed}" sudah ada di daftar ini!`)
    }
    const feeVal = activeFeeCategory === 'AKSESORIS' ? 0 : parseNominal(newTujuanFee)
    const icon = activeFeeCategory === 'AKSESORIS'
      ? 'fa-headset'
      : activeFeeCategory === 'BANK'
        ? 'fa-building-columns'
        : activeFeeCategory === 'SINERGI_PULSA'
          ? 'fa-tower-cell'
          : 'fa-wallet'
    const color = activeFeeCategory === 'AKSESORIS'
      ? 'text-purple-500'
      : activeFeeCategory === 'SINERGI_PULSA'
        ? 'text-teal-500'
        : 'text-blue-500'
    const nextLists = {
      ...popupLists,
      [activeFeeCategory]: [...currentList, { id: trimmed, name: trimmed, icon, color, fee: feeVal }]
    }
    setNewTujuanName('')
    setNewTujuanFee('')
    await persistPopupLists(nextLists, `"${trimmed}" ditambahkan & tersimpan!`)
  }

  const handleMoveFeeItem = async (idx: number, dir: -1 | 1) => {
    const list = [...(popupLists[activeFeeCategory] || [])]
    const targetIdx = idx + dir
    if (targetIdx < 0 || targetIdx >= list.length) return
    const [moved] = list.splice(idx, 1)
    list.splice(targetIdx, 0, moved)
    await persistPopupLists({ ...popupLists, [activeFeeCategory]: list })
  }

  const handleDeleteFeeItem = (idx: number) => {
    const list = popupLists[activeFeeCategory] || []
    const item = list[idx]
    if (!item) return
    const doDelete = () => {
      const nextList = list.filter((_, i) => i !== idx)
      persistPopupLists({ ...popupLists, [activeFeeCategory]: nextList }, `"${item.name}" dihapus dari daftar!`)
    }
    if (props.onConfirm) {
      props.onConfirm('HAPUS TUJUAN', `Hapus "${item.name}" dari daftar pilihan tujuan?`, doDelete)
    } else {
      doDelete()
    }
  }

  const handleResetFeeCategory = () => {
    const doReset = () => {
      const def = (DEFAULT_POPUP_LISTS[activeFeeCategory] || []).map(x => ({ ...x }))
      persistPopupLists({ ...popupLists, [activeFeeCategory]: def }, 'Daftar tujuan kategori ini dikembalikan ke default!')
    }
    if (props.onConfirm) {
      props.onConfirm('RESET DAFTAR TUJUAN', 'Kembalikan daftar tujuan & fee kategori ini ke bawaan awal?', doReset)
    } else {
      doReset()
    }
  }
  const [adminRules, setLocalAdminRules] = useState<Record<string, AdminRule[]>>(
    props.adminRules || {
      'Transfer Bank': [],
      'DANA': [],
      'FLIP': [],
      'Tarik Tunai': []
    }
  )

  useEffect(() => {
    if (props.adminRules) {
      setLocalAdminRules(props.adminRules)
    }
  }, [props.adminRules])

  // State for Admin Form
  const [formAdminKategori, setFormAdminKategori] = useState('Transfer Bank')
  const [formAdminMax, setFormAdminMax] = useState('')
  const [formAdminFee, setFormAdminFee] = useState('')

  // Update via props when changed locally
  const updateAdminRules = (newRules: Record<string, AdminRule[]>) => {
    setLocalAdminRules(newRules)
    if (props.setAdminRules) {
      props.setAdminRules(newRules)
    }
  }

  const toggleCategory = (kat: string) => {
    setCollapsedCategories(prev => ({
      ...prev,
      [kat]: !prev[kat]
    }))
  }

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const dayName = currentTime.toLocaleDateString('id-ID', { weekday: 'long' })
  const fullDate = currentTime.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
  const clockStr = currentTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

  const handleSimpan = () => {
    if (!formKeterangan) return props.showToast('Keterangan tidak boleh kosong!')

    let modalNum = 0;
    let jualNum = 0;

    if (formKategori === 'Order Kuota') {
      modalNum = parseNominal(formModal)
      jualNum = parseNominal(formJual)
      if (modalNum <= 0) return props.showToast('Modal tidak valid!')
      if (jualNum <= 0) return props.showToast('Jual tidak valid!')
    }

    let newPresets = [...props.presets]
    if (editingId) {
      newPresets = newPresets.map(p => p.id === editingId ? {
        id: editingId,
        kategori: formKategori,
        keterangan: formKeterangan,
        modal: modalNum,
        jual: jualNum
      } : p)
      props.showToast('Preset Berhasil Diupdate!')
    } else {
      newPresets.push({
        id: Date.now().toString(),
        kategori: formKategori,
        keterangan: formKeterangan,
        modal: modalNum,
        jual: jualNum
      })
      props.showToast('Preset Baru Disimpan!')
    }
    props.setPresets(newPresets)
    resetForm()
  }

  const handleEdit = (p: PresetOtomatis) => {
    setEditingId(p.id)
    setFormKategori(p.kategori || 'Order Kuota')
    setFormKeterangan(p.keterangan)
    setFormModal(p.modal.toLocaleString('id-ID').replace(/,/g, '.'))
    setFormJual(p.jual.toLocaleString('id-ID').replace(/,/g, '.'))
  }

  const handleDelete = (id: string) => {
    if (props.onConfirm) {
      props.onConfirm(
        "HAPUS PRESET",
        "Apakah Anda yakin ingin menghapus preset teks otomatis ini?",
        () => {
          props.setPresets(props.presets.filter(p => p.id !== id))
          props.showToast('Preset dihapus!')
        }
      )
    } else {
      if (confirm('Hapus preset ini?')) {
        props.setPresets(props.presets.filter(p => p.id !== id))
        props.showToast('Preset dihapus!')
      }
    }
  }

  const resetForm = () => {
    setEditingId(null)
    setFormKategori('Order Kuota')
    setFormKeterangan('')
    setFormModal('')
    setFormJual('')
  }

  const handleSimpanAdminRule = () => {
    const maxNum = parseNominal(formAdminMax)
    const adminNum = parseNominal(formAdminFee)

    if (maxNum <= 0 || adminNum <= 0) {
      return props.showToast('Nominal maksimal dan biaya admin harus lebih dari 0!')
    }

    const newRules = { ...adminRules }
    const catRules = newRules[formAdminKategori] ? [...newRules[formAdminKategori]] : []
    // Check if max already exists
    const existingIdx = catRules.findIndex(r => r.max === maxNum)
    if (existingIdx >= 0) {
      catRules[existingIdx].admin = adminNum
    } else {
      catRules.push({ max: maxNum, admin: adminNum })
    }
    
    // Sort ascending by max
    catRules.sort((a, b) => a.max - b.max)
    
    newRules[formAdminKategori] = catRules
    
    updateAdminRules(newRules)

    setFormAdminMax('')
    setFormAdminFee('')
    props.showToast('Aturan Admin Berhasil Disimpan!')
  }

  const handleDeleteAdminRule = (kategori: string, max: number) => {
    const newRules = { ...adminRules }
    const catRules = newRules[kategori].filter(r => r.max !== max)
    newRules[kategori] = catRules
    updateAdminRules(newRules)
    props.showToast('Aturan Dihapus')
  }

  const handleImportPresets = () => {
    if (props.onConfirm) {
      props.onConfirm(
        "IMPORT PRESET",
        "Tindakan ini akan menimpa preset Anda saat ini dengan default 50+ preset. Lanjutkan?",
        () => {
          props.setPresets(generatedPresets as PresetOtomatis[]);
          props.showToast('Berhasil import 50+ preset & otomatis tersinkron ke semua HP!');
        }
      )
    } else {
      if (confirm('Tindakan ini akan menimpa preset Anda saat ini dengan default 50+ preset. Lanjutkan?')) {
        props.setPresets(generatedPresets as PresetOtomatis[]);
        props.showToast('Berhasil import 50+ preset & otomatis tersinkron ke semua HP!');
      }
    }
  }

  const feeCategoryDefs: { key: 'BANK' | 'DANA' | 'ORDER_KUOTA' | 'FLIP' | 'SINERGI_PULSA' | 'AKSESORIS'; label: string; icon: string; sub: string }[] = [
    { key: 'BANK', label: getChannelDisplayLabel('BANK', customLabels), icon: 'fa-building-columns', sub: 'Transfer Bank' },
    { key: 'DANA', label: getChannelDisplayLabel('ewallet', customLabels), icon: 'fa-wallet', sub: 'E-Wallet' },
    { key: 'ORDER_KUOTA', label: getChannelDisplayLabel('PPOB', customLabels), icon: 'fa-bolt', sub: 'PPOB' },
    { key: 'FLIP', label: getChannelDisplayLabel('BANK_2', customLabels), icon: 'fa-arrow-right-arrow-left', sub: 'Transfer Sekunder' },
    { key: 'SINERGI_PULSA', label: getChannelDisplayLabel('PPOB_2', customLabels), icon: 'fa-tower-cell', sub: 'Server Alternatif' },
    { key: 'AKSESORIS', label: String(customLabels['AKSESORIS'] || 'Aksesoris'), icon: 'fa-headphones', sub: 'Non-Fee' }
  ]

  const renderFeeAplikasiSection = (isPcLayout: boolean) => {
    const activeItems = popupLists[activeFeeCategory] || []
    const activeCatMeta = feeCategoryDefs.find(c => c.key === activeFeeCategory) || feeCategoryDefs[0]
    const isAksesoris = activeFeeCategory === 'AKSESORIS'

    return (
      <div className={cn(isPcLayout ? "flex-grow flex overflow-hidden p-8 gap-8 animate-in fade-in duration-300" : "px-1.5 pb-24 space-y-4 animate-in fade-in duration-300")}>
        {/* Pilih Kategori & Form Tambah Tujuan */}
        <div className={cn(isPcLayout ? "w-[400px] shrink-0 h-full flex flex-col gap-5 overflow-y-auto pr-2 scrollbar-thin" : "space-y-4")}>
          <div className={cn(isPcLayout ? "bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm space-y-4" : "p-4 shadow-sm border border-gray-200 rounded-2xl bg-white space-y-3.5")}>
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-700 pb-2.5">
              <div>
                <h4 className="text-[11px] font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
                  <i className="fa-solid fa-layer-group text-amber-500"></i> Pilih Aplikasi / Layanan
                </h4>
                <p className="text-[9.5px] font-bold text-slate-400 mt-0.5">Klik aplikasi untuk mengatur daftar tujuan &amp; fee</p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {feeCategoryDefs.map(cat => {
                const count = (popupLists[cat.key] || []).length
                const active = activeFeeCategory === cat.key
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setActiveFeeCategory(cat.key)}
                    className={cn(
                      "p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1",
                      active
                        ? "bg-amber-50 border-amber-400 ring-2 ring-amber-200/70 text-amber-950 shadow-xs"
                        : "bg-slate-50/70 border-slate-200/80 text-slate-700 hover:bg-slate-100"
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <i className={cn("fa-solid text-xs", cat.icon, active ? "text-amber-600" : "text-slate-400")}></i>
                      <span className={cn("text-[8px] font-black px-1.5 py-0.5 rounded-full", active ? "bg-amber-500 text-white" : "bg-white text-slate-500 border border-slate-200")}>
                        {count}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10.5px] font-black leading-tight truncate">{cat.label}</p>
                      <p className="text-[8px] font-bold text-slate-400 truncate">{cat.sub}</p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className={cn(isPcLayout ? "bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm space-y-4" : "p-4 shadow-sm border border-gray-200 rounded-2xl bg-white space-y-3")}>
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-700">
              <h4 className="text-[11px] font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider flex items-center gap-2">
                <i className="fa-solid fa-plus-circle text-amber-500"></i> Tambah Tujuan ({activeCatMeta.label})
              </h4>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[9px] font-black text-slate-500 uppercase tracking-wider mb-1 ml-1">
                  {isAksesoris ? 'Nama Aksesoris Baru' : 'Nama Tujuan / Bank'}
                </label>
                <input
                  type="text"
                  placeholder={isAksesoris ? 'Contoh: KABEL TYPE-C' : 'Contoh: SEABANK / OVO'}
                  value={newTujuanName}
                  onChange={e => setNewTujuanName(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddFeeTujuanItem() } }}
                  className="form-input-modern w-full text-xs font-black px-3 py-2.5 uppercase"
                />
              </div>
              {!isAksesoris && (
                <div>
                  <label className="block text-[9px] font-black text-slate-500 uppercase tracking-wider mb-1 ml-1">
                    Fee Aplikasi (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="Contoh: 700 atau 0"
                    value={newTujuanFee}
                    onChange={e => setNewTujuanFee(formatInputRupiah(e.target.value))}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddFeeTujuanItem() } }}
                    className="form-input-modern w-full text-xs font-black px-3 py-2.5"
                  />
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={isSavingPopupLists}
              onClick={handleAddFeeTujuanItem}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-black uppercase tracking-widest shadow-sm active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <i className="fa-solid fa-plus"></i> Tambah ke {activeCatMeta.label}
            </button>
          </div>
        </div>

        {/* Daftar Tujuan & Edit Fee Langsung */}
        <div className={cn(isPcLayout ? "flex-1 flex flex-col bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 shadow-sm overflow-hidden" : "p-4 shadow-sm border border-gray-200 rounded-2xl bg-white space-y-3")}>
          <div className={cn(isPcLayout ? "px-6 py-4 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between gap-3 shrink-0" : "flex items-center justify-between gap-2 pb-2 border-b border-slate-100")}>
            <div className="min-w-0">
              <h4 className="text-[11px] font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider truncate">
                Daftar Tujuan &amp; Fee — {activeCatMeta.label}
              </h4>
              <p className="text-[9px] font-bold text-slate-400 mt-0.5">
                {isAksesoris ? 'Atur nama & urutan daftar aksesoris' : 'Ubah nominal Fee Aplikasi langsung di tiap baris lalu klik Simpan'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleResetFeeCategory}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[9px] font-black uppercase tracking-wider shrink-0 cursor-pointer"
              title="Kembalikan daftar kategori ini ke bawaan"
            >
              <i className="fa-solid fa-rotate-left mr-1"></i> Reset
            </button>
          </div>

          <div className={cn(isPcLayout ? "flex-1 overflow-y-auto p-6 space-y-2.5 scrollbar-thin" : "space-y-2")}>
            {activeItems.length === 0 ? (
              <div className="text-center py-8 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                <i className="fa-solid fa-inbox text-slate-300 text-2xl mb-2"></i>
                <p className="text-[10px] font-black text-slate-500 uppercase">Belum ada pilihan tujuan di {activeCatMeta.label}</p>
                <p className="text-[9px] font-medium text-slate-400 mt-0.5">Tambahkan tujuan baru di form atas jika diperlukan</p>
              </div>
            ) : (
              activeItems.map((item, idx) => (
                <div
                  key={`${item.id}-${idx}`}
                  className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-200/90 flex items-center gap-2 transition-all"
                >
                  <div className="flex flex-col gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveFeeItem(idx, -1)}
                      className="w-6 h-5 rounded bg-white border border-slate-200 text-slate-500 hover:text-blue-600 disabled:opacity-30 flex items-center justify-center text-[8px] cursor-pointer"
                      title="Naikkan urutan"
                    >
                      <i className="fa-solid fa-chevron-up"></i>
                    </button>
                    <button
                      type="button"
                      disabled={idx === activeItems.length - 1}
                      onClick={() => handleMoveFeeItem(idx, 1)}
                      className="w-6 h-5 rounded bg-white border border-slate-200 text-slate-500 hover:text-blue-600 disabled:opacity-30 flex items-center justify-center text-[8px] cursor-pointer"
                      title="Turunkan urutan"
                    >
                      <i className="fa-solid fa-chevron-down"></i>
                    </button>
                  </div>

                  <div className="w-8 h-8 rounded-lg bg-white border border-slate-200/80 flex items-center justify-center shrink-0">
                    <i className={cn("fa-solid text-xs", item.icon || activeCatMeta.icon, item.color || 'text-blue-600')}></i>
                  </div>

                  <div className="flex-1 min-w-0">
                    <input
                      type="text"
                      value={item.name}
                      onChange={e => {
                        const val = e.target.value.toUpperCase()
                        setPopupLists(prev => {
                          const list = [...(prev[activeFeeCategory] || [])]
                          if (list[idx]) list[idx] = { ...list[idx], name: val, id: list[idx].id || val }
                          return { ...prev, [activeFeeCategory]: list }
                        })
                      }}
                      className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px] font-black text-slate-900 outline-none focus:border-amber-500"
                    />
                  </div>

                  {!isAksesoris && (
                    <div className="w-28 shrink-0">
                      <div className="relative">
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[9px] font-black text-amber-700">Rp</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={item.fee ? Number(item.fee).toLocaleString('id-ID') : '0'}
                          onChange={e => {
                            const num = parseNominal(e.target.value)
                            setPopupLists(prev => {
                              const list = [...(prev[activeFeeCategory] || [])]
                              if (list[idx]) list[idx] = { ...list[idx], fee: num }
                              return { ...prev, [activeFeeCategory]: list }
                            })
                          }}
                          onFocus={e => e.target.select()}
                          className="w-full bg-amber-50/70 border border-amber-200 rounded-lg pl-7 pr-2 py-1.5 text-[11px] font-black text-amber-900 text-right tabular-nums outline-none focus:border-amber-500 focus:bg-white"
                          title="Fee Aplikasi"
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDeleteFeeItem(idx)}
                    className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    title="Hapus tujuan ini"
                  >
                    <i className="fa-solid fa-trash-can text-[11px]"></i>
                  </button>
                </div>
              ))
            )}
          </div>

          <div className={cn(isPcLayout ? "px-6 py-4 bg-slate-50 border-t border-slate-100 flex justify-end shrink-0" : "pt-2")}>
            <button
              type="button"
              disabled={isSavingPopupLists}
              onClick={() => persistPopupLists(popupLists, `Fee Aplikasi & daftar ${activeCatMeta.label} berhasil disimpan!`)}
              className={cn(
                isPcLayout ? "px-6 py-2.5" : "w-full py-3",
                "rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-[0.98] text-white text-[10.5px] font-black uppercase tracking-wider shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all"
              )}
            >
              {isSavingPopupLists ? <i className="fa-solid fa-circle-notch fa-spin"></i> : <i className="fa-solid fa-floppy-disk"></i>}
              Simpan Fee Aplikasi &amp; Tujuan
            </button>
          </div>
        </div>
      </div>
    )
  }

  const renderCustomTombolSection = (isPcLayout: boolean) => (
    <div className={cn(isPcLayout ? "flex-grow overflow-y-auto p-8 animate-in fade-in duration-300 scrollbar-thin" : "px-1.5 pb-24 space-y-4 animate-in fade-in duration-300")}>
      <div className={cn(isPcLayout ? "max-w-4xl mx-auto space-y-5" : "space-y-3.5")}>
        <div className="p-3.5 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <i className="fa-solid fa-sliders text-sm"></i>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-black text-indigo-950 uppercase tracking-wider">Kustomisasi Nama Tombol (Khusus Owner)</p>
            <p className="text-[9.5px] font-bold text-indigo-700 mt-0.5">Ubah nama tombol Form Transaksi &amp; tampil/sembunyikan tombol untuk seluruh HP Kasir</p>
          </div>
        </div>

        {/* Grup 1: Mode Layanan Utama */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-blue-600"></span>
            <h4 className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Baris 1: Mode Layanan Utama</h4>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {[
              { key: 'DIGITAL', label: 'Transfer' },
              { key: 'TARIK', label: 'Tarik Tunai' },
              { key: 'AKSESORIS', label: 'Aksesoris' },
              { key: 'VOUCHER', label: 'Voucher' }
            ].map(item => (
              <div key={item.key}>
                <label className="text-[9px] font-bold text-slate-500 uppercase block mb-1">{item.label}</label>
                <input
                  type="text"
                  value={tempLabels[item.key] ?? ''}
                  onChange={e => setTempLabels(prev => ({ ...prev, [item.key]: e.target.value }))}
                  placeholder={item.label}
                  className="w-full text-xs font-bold px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Grup 2: Pilihan Sumber Transfer */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
              <h4 className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Pilihan Sumber Transfer / Aplikasi</h4>
            </div>
            <span className="text-[8.5px] text-slate-400 font-bold">Nama &amp; Tampil/Sembunyi</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {[
              { key: 'BANK', systemId: 'BANK' as TransferSystemId, defaultName: 'Bank UOB', sub: 'Bank', icon: 'fa-building-columns' },
              { key: 'ewallet', systemId: 'ewallet' as TransferSystemId, defaultName: 'DANA', sub: 'E-Wallet', icon: 'fa-wallet' },
              { key: 'PPOB', systemId: 'PPOB' as TransferSystemId, defaultName: 'Order Kuota', sub: 'PPOB', icon: 'fa-bolt' },
              { key: 'BANK_2', systemId: 'BANK_2' as TransferSystemId, defaultName: 'Flip', sub: 'Transfer', icon: 'fa-arrow-right-arrow-left' },
              { key: 'PPOB_2', systemId: 'PPOB_2' as TransferSystemId, defaultName: 'Sinergi Pulsa', sub: 'PPOB', icon: 'fa-tower-cell' }
            ].map(({ key, systemId, defaultName, sub, icon }) => {
              const isHidden = isChannelHidden(systemId, tempLabels)
              const currentVal = (tempLabels[key] || (key === 'ewallet' ? tempLabels['DANA'] : key === 'PPOB' ? tempLabels['ORDER KUOTA'] : key === 'BANK_2' ? tempLabels['FLIP'] : key === 'PPOB_2' ? tempLabels['SINERGI PULSA'] : '') || '') as string
              return (
                <div key={key} className={cn("p-3 rounded-xl border transition-all flex flex-col justify-between", isHidden ? "bg-red-50/50 border-red-200" : "bg-slate-50/60 border-slate-200")}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <i className={cn("fa-solid text-[11px]", icon, isHidden ? "text-red-400" : "text-emerald-600")}></i>
                      <div className="min-w-0">
                        <span className={cn("text-[9.5px] font-black uppercase block truncate", isHidden ? "text-red-500 line-through" : "text-slate-800")}>{defaultName}</span>
                        <span className="text-[7.5px] font-bold text-slate-400 block leading-none">{sub}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setTempLabels(prev => {
                          const nextHidden = !isChannelHidden(systemId, prev)
                          const next = { ...prev, ['HIDE_' + key]: nextHidden }
                          if (key === 'ewallet') next['HIDE_DANA'] = nextHidden
                          if (key === 'PPOB') next['HIDE_ORDER KUOTA'] = nextHidden
                          if (key === 'BANK_2') next['HIDE_FLIP'] = nextHidden
                          if (key === 'PPOB_2') next['HIDE_SINERGI PULSA'] = nextHidden
                          return next
                        })
                      }}
                      className={cn("px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0", isHidden ? "bg-red-500 text-white" : "bg-emerald-50 text-emerald-700 border border-emerald-200")}
                    >
                      <i className={cn("fa-solid text-[7.5px]", isHidden ? "fa-eye-slash" : "fa-eye")}></i>
                      {isHidden ? 'Sembunyi' : 'Tampil'}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={currentVal}
                    onChange={e => {
                      const val = e.target.value
                      setTempLabels(prev => {
                        const next = { ...prev, [key]: val }
                        if (key === 'ewallet') next['DANA'] = val
                        if (key === 'PPOB') next['ORDER KUOTA'] = val
                        if (key === 'BANK_2') next['FLIP'] = val
                        if (key === 'PPOB_2') next['SINERGI PULSA'] = val
                        return next
                      })
                    }}
                    placeholder={defaultName}
                    disabled={isHidden}
                    className={cn("w-full text-xs font-bold px-2.5 py-1.5 rounded-lg border outline-none", isHidden ? "bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed italic" : "bg-white border-slate-200 focus:border-emerald-500 text-slate-900")}
                  />
                </div>
              )
            })}
          </div>
        </div>

        {/* Grup 3: Pilihan Sumber Tarik Tunai */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-purple-600"></span>
              <h4 className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Pilihan Sumber Tarik Tunai</h4>
            </div>
            <span className="text-[8.5px] text-slate-400 font-bold">Nama &amp; Tampil/Sembunyi</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {[
              { key: 'EDC / ATM', defaultName: 'EDC/ATM', icon: 'fa-credit-card' },
              { key: 'QRIS', defaultName: 'QRIS', icon: 'fa-qrcode' },
              { key: 'TRANSFER BANK', defaultName: 'TRANSFER', icon: 'fa-building-columns' },
              { key: 'TARIK_DANA', defaultName: 'DANA', icon: 'fa-wallet' },
              { key: 'GOPAY', defaultName: 'GOPAY', icon: 'fa-wallet' }
            ].map(({ key, defaultName, icon }) => {
              const isHidden = !!tempLabels['HIDE_' + key]
              return (
                <div key={key} className={cn("p-3 rounded-xl border transition-all flex flex-col justify-between", isHidden ? "bg-red-50/50 border-red-200" : "bg-slate-50/60 border-slate-200")}>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <i className={cn("fa-solid text-[11px]", icon, isHidden ? "text-red-400" : "text-purple-600")}></i>
                      <span className={cn("text-[9.5px] font-black uppercase truncate", isHidden ? "text-red-500 line-through" : "text-slate-800")}>{defaultName}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTempLabels(prev => ({ ...prev, ['HIDE_' + key]: !prev['HIDE_' + key] }))}
                      className={cn("px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer shrink-0", isHidden ? "bg-red-500 text-white" : "bg-emerald-50 text-emerald-700 border border-emerald-200")}
                    >
                      <i className={cn("fa-solid text-[7.5px]", isHidden ? "fa-eye-slash" : "fa-eye")}></i>
                      {isHidden ? 'Sembunyi' : 'Tampil'}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={tempLabels[key] ?? ''}
                    onChange={e => setTempLabels(prev => ({ ...prev, [key]: e.target.value }))}
                    placeholder={defaultName}
                    disabled={isHidden}
                    className={cn("w-full text-xs font-bold px-2.5 py-1.5 rounded-lg border outline-none", isHidden ? "bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed italic" : "bg-white border-slate-200 focus:border-purple-500 text-slate-900")}
                  />
                </div>
              )
            })}
          </div>
        </div>

        {/* Tombol Simpan & Reset */}
        <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={handleResetCustomLabels}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-[10px] font-black uppercase tracking-wider cursor-pointer transition-all"
          >
            <i className="fa-solid fa-rotate-left mr-1.5"></i> Reset Default
          </button>
          <button
            type="button"
            disabled={isSavingLabels}
            onClick={handleSaveCustomLabels}
            className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-[10.5px] font-black uppercase tracking-wider shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all"
          >
            {isSavingLabels ? <i className="fa-solid fa-circle-notch fa-spin"></i> : <i className="fa-solid fa-check"></i>}
            Simpan &amp; Terapkan ke Kasir
          </button>
        </div>
      </div>
    </div>
  )

  if (props.activeStoreId === 'all') {
    const warningContent = (
      <div className="flex-grow h-full flex items-center justify-center p-6">
        <div className="p-6 text-center bg-amber-50 border border-amber-100 rounded-2xl max-w-md">
          <i className="fa-solid fa-store-slash text-amber-500 text-3xl mb-3"></i>
          <p className="text-xs font-black text-amber-800 uppercase tracking-widest">PILIH TOKO TERLEBIH DAHULU</p>
          <p className="text-[10px] text-amber-600/80 font-bold uppercase mt-1">Silakan pilih salah satu toko di Beranda untuk mengelola Teks Otomatis.</p>
        </div>
      </div>
    );
    if (props.isPc) {
      return (
        <div className={cn("flex-grow h-full flex flex-col bg-slate-50 dark:bg-slate-900 overflow-hidden", props.active ? "flex" : "hidden")}>
          {warningContent}
        </div>
      );
    }
    return (
      <div className={cn("page-view hide-scrollbar bg-gray-50/50", props.active && "active")}>
        <div className="px-4 pt-12 pb-4 border-b flex justify-center items-center bg-blue-600 text-white shadow-lg">
          <h2 className="font-black text-xs uppercase tracking-widest leading-none">TEKS OTOMATIS</h2>
        </div>
        {warningContent}
      </div>
    );
  }

  if (props.isPc) {
    return (
      <div className={cn("flex-grow h-full flex flex-col bg-slate-50 dark:bg-slate-900 overflow-hidden", props.active ? "flex" : "hidden")}>
        {/* Header Breadcrumb */}
        <div className="flex items-center justify-between px-8 py-6 bg-white dark:bg-slate-800 border-b border-slate-100 dark:border-slate-700 shadow-sm flex-shrink-0">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => {
                const returnView = sessionStorage.getItem('alphaPro_otomatis_return_view');
                if (returnView) {
                  sessionStorage.removeItem('alphaPro_otomatis_return_view');
                  props.setActiveView(returnView);
                } else {
                  props.setActiveView('view-akun');
                }
              }}
              className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 transition-all flex items-center justify-center active:scale-95 shadow-xs"
              title="Kembali"
            >
              <i className="fa-solid fa-arrow-left text-sm"></i>
            </button>
            <div className="flex-1">
              <h1 className="text-base font-black text-slate-800 dark:text-slate-100 tracking-wide uppercase">
                {activeOtoTab === 'teks'
                  ? 'Teks Otomatis & Preset Transaksi'
                  : activeOtoTab === 'admin'
                    ? 'Biaya Admin Otomatis'
                    : activeOtoTab === 'fee'
                      ? 'Setting Fee Aplikasi & Tujuan'
                      : 'Custom Nama Aplikasi & Tombol'}
              </h1>
              <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase mt-0.5">
                {activeOtoTab === 'teks'
                  ? 'Kelola preset teks dan harga untuk mempermudah input transaksi kasir'
                  : activeOtoTab === 'admin'
                    ? 'Atur rentang nominal dan biaya admin secara otomatis'
                    : activeOtoTab === 'fee'
                      ? 'Atur daftar pilihan tujuan transaksi dan biaya potongan fee aplikasi'
                      : 'Kustomisasi nama tombol layanan dan tampil/sembunyikan tombol kasir'}
              </p>
            </div>
          </div>
          <div className="flex gap-2 flex-wrap justify-end">
            <button onClick={() => setActiveOtoTab('teks')} className={cn("px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer", activeOtoTab === 'teks' ? "bg-indigo-600 text-white shadow-lg shadow-indigo-500/30" : "bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700")}>
              <i className="fa-solid fa-bolt mr-1.5"></i> Teks Otomatis
            </button>
            <button onClick={() => setActiveOtoTab('admin')} className={cn("px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer", activeOtoTab === 'admin' ? "bg-emerald-600 text-white shadow-lg shadow-emerald-500/30" : "bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700")}>
              <i className="fa-solid fa-percent mr-1.5"></i> Biaya Admin
            </button>
            <button onClick={() => setActiveOtoTab('fee')} className={cn("px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer", activeOtoTab === 'fee' ? "bg-amber-500 text-white shadow-lg shadow-amber-500/30" : "bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700")}>
              <i className="fa-solid fa-coins mr-1.5"></i> Fee Aplikasi
            </button>
            {isOwner && (
              <button onClick={() => setActiveOtoTab('tombol')} className={cn("px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer", activeOtoTab === 'tombol' ? "bg-purple-600 text-white shadow-lg shadow-purple-500/30" : "bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700")}>
                <i className="fa-solid fa-sliders mr-1.5"></i> Nama Tombol
              </button>
            )}
          </div>
        </div>

        {/* Content Pane */}
        {activeOtoTab === 'fee' && renderFeeAplikasiSection(true)}
        {activeOtoTab === 'tombol' && isOwner && renderCustomTombolSection(true)}
        {activeOtoTab === 'teks' && (
        <div className="flex-grow flex overflow-hidden p-8 gap-8 animate-in fade-in duration-300">
          {/* Left Column: Form */}
          <div className="w-[380px] shrink-0 h-full flex flex-col gap-6 overflow-y-auto pr-2 scrollbar-thin">
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm space-y-5">
              <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-700">
                <h4 className="text-[10px] font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest">
                  {editingId ? "Edit Preset Transaksi" : "Tambah Preset Baru"}
                </h4>
                <div className="flex items-center gap-3">
                  {!editingId && (
                    <button onClick={handleImportPresets} className="text-[9px] font-black text-indigo-500 hover:underline uppercase tracking-wider">
                      Import 50+ Default Preset
                    </button>
                  )}
                  {editingId && (
                    <button onClick={resetForm} className="text-[9px] font-black text-rose-500 hover:underline uppercase tracking-wider">
                      Batal Edit
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2 ml-1">Kategori Transaksi</label>
                  <div className="flex flex-wrap gap-1.5">
                    {['Transfer Bank', 'DANA', 'FLIP', 'Order Kuota', 'Tarik Tunai'].map((kat) => (
                      <button
                        key={kat}
                        onClick={() => setFormKategori(kat)}
                        className={cn(
                          "py-2 px-3 rounded-xl border text-[9px] font-black uppercase tracking-tight transition-all outline-none",
                          formKategori === kat
                            ? "bg-purple-600 border-purple-600 text-white shadow-md"
                            : "bg-slate-50 border-slate-200 text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300"
                        )}
                        style={formKategori === kat ? { color: '#ffffff' } : undefined}
                      >
                        {kat}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2 ml-1">Keterangan / Nama Produk</label>
                  <input
                    type="text"
                    placeholder={formKategori === 'Order Kuota' ? "Contoh: Token Listrik" : "Contoh: gopay"}
                    value={formKeterangan}
                    onChange={(e) => setFormKeterangan(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-bold text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800/20"
                  />
                  <p className="text-[8px] font-bold text-slate-400 dark:text-slate-500 mt-1 ml-1 leading-tight">
                    Ketika kasir mengetik kata kunci ini di Keterangan Opsional, pilihan preset otomatis akan langsung muncul.
                  </p>
                </div>

                {formKategori === 'Order Kuota' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2 ml-1">Modal</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={formModal}
                        onChange={(e) => setFormModal(formatInputRupiah(e.target.value))}
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-black text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800/20 tracking-wider"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2 ml-1">Jual</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={formJual}
                        onChange={(e) => setFormJual(formatInputRupiah(e.target.value))}
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-black text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800/20 tracking-wider"
                      />
                    </div>
                  </div>
                )}

                <button
                  onClick={handleSimpan}
                  className="w-full bg-purple-600 hover:bg-purple-700 text-white text-[10px] font-black py-4 rounded-xl shadow-md transition-all active:scale-95 uppercase tracking-widest flex items-center justify-center gap-2"
                  style={{ color: '#ffffff' }}
                >
                  <i className="fa-solid fa-save"></i>
                  {editingId ? "Simpan Perubahan Preset" : "Simpan Preset"}
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: List */}
          <div className="flex-grow h-full flex flex-col gap-6 overflow-hidden">
            <div className="flex-1 overflow-y-auto scrollbar-thin pr-1 pb-6 space-y-4">
              {props.presets.length === 0 ? (
                <div className="text-center py-24 text-slate-400 dark:text-slate-600 bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-3xl">
                  <i className="fa-solid fa-box-open text-4xl text-slate-200 dark:text-slate-700 mb-4"></i>
                  <p className="text-xs font-black uppercase tracking-wider">Belum ada preset terdaftar</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {['Order Kuota', 'Transfer Bank', 'DANA', 'FLIP', 'Tarik Tunai'].map(kat => {
                    const filtered = props.presets.filter(p => p && !p.id?.startsWith('_') && (p.kategori || 'Order Kuota') === kat);
                    if (filtered.length === 0) return null;

                    const isCollapsed = !!collapsedCategories[kat];

                    return (
                      <div key={kat} className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-100 dark:border-slate-700 shadow-sm transition-all duration-300">
                        {/* Category Header */}
                        <button
                          onClick={() => toggleCategory(kat)}
                          className="w-full flex items-center justify-between text-left outline-none cursor-pointer group"
                        >
                          <h4 className="text-[10px] font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest flex items-center gap-2.5">
                            <span className="w-2 h-2 rounded-full bg-purple-500"></span>
                            {kat}
                            <span className="text-[8px] bg-purple-50 dark:bg-purple-950/30 text-purple-600 dark:text-purple-400 px-2 py-0.5 rounded-lg font-black uppercase tracking-widest">
                              {filtered.length} Preset
                            </span>
                          </h4>
                          <div className="flex items-center gap-2 text-slate-400 dark:text-slate-500 group-hover:text-purple-600 transition-colors">
                            <span className="text-[9px] font-black uppercase tracking-widest">
                              {isCollapsed ? 'Tampilkan' : 'Sembunyikan'}
                            </span>
                            <i className={cn(
                              "fa-solid text-[10px] transition-transform duration-200",
                              isCollapsed ? "fa-chevron-right" : "fa-chevron-down"
                            )}></i>
                          </div>
                        </button>

                        {/* Presets List */}
                        {!isCollapsed && (
                          <div className={cn(
                            "pt-4 border-t border-slate-100 dark:border-slate-700/50 mt-4",
                            kat === 'Order Kuota' ? "flex flex-col gap-2.5" : "grid grid-cols-1 xl:grid-cols-2 gap-3"
                          )}>
                            {filtered.map(p => (
                              <div key={p.id} className="bg-slate-50 dark:bg-slate-900 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 shadow-sm">
                                <div className="flex-1 min-w-0 flex flex-col justify-center">
                                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{p.keterangan}</h4>
                                  {kat === 'Order Kuota' && (
                                    <div className="flex items-center gap-2 text-[9px] font-black tracking-widest uppercase mt-1">
                                      <span className="text-blue-600 dark:text-blue-400">Modal: {p.modal.toLocaleString('id-ID')}</span>
                                      <span className="text-slate-300 dark:text-slate-600">|</span>
                                      <span className="text-emerald-600 dark:text-emerald-400">Jual: {p.jual.toLocaleString('id-ID')}</span>
                                      <span className="text-slate-300 dark:text-slate-600">|</span>
                                      <span className="text-purple-600 dark:text-purple-400">Laba: {(p.jual - p.modal).toLocaleString('id-ID')}</span>
                                    </div>
                                  )}
                                </div>
                                <div className="flex gap-1 shrink-0">
                                  <button onClick={() => handleEdit(p)} className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/20 active:scale-90 transition-all border border-transparent hover:border-blue-100 dark:hover:border-blue-900/30">
                                    <i className="fa-solid fa-pen text-xs"></i>
                                  </button>
                                  <button onClick={() => handleDelete(p.id)} className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 active:scale-90 transition-all border border-transparent hover:border-rose-100 dark:hover:border-rose-900/30">
                                    <i className="fa-solid fa-xmark text-sm"></i>
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
        )}

        {activeOtoTab === 'admin' && (
          <div className="flex-grow flex overflow-hidden p-8 gap-8 animate-in fade-in duration-300">
            <div className="w-[380px] shrink-0 h-full flex flex-col gap-6 overflow-y-auto pr-2 scrollbar-thin">
              <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 border border-slate-100 dark:border-slate-700 shadow-sm space-y-5">
                <div className="flex justify-between items-center pb-2 border-b border-slate-100 dark:border-slate-700">
                  <h4 className="text-[10px] font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest">
                    <i className="fa-solid fa-percent text-emerald-600 mr-2"></i> Atur Admin Otomatis
                  </h4>
                </div>
                
                <div className="space-y-4">
                  <div>
                    <label className="block text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2 ml-1">Kategori Transaksi</label>
                    <div className="flex flex-wrap gap-1.5">
                      {['Transfer Bank', 'DANA', 'FLIP', 'Tarik Tunai'].map((kat) => (
                        <button
                          key={kat}
                          onClick={() => setFormAdminKategori(kat)}
                          className={cn(
                            "py-2 px-3 rounded-xl border text-[9px] font-black uppercase tracking-tight transition-all outline-none",
                            formAdminKategori === kat
                              ? "bg-emerald-600 border-emerald-600 text-white shadow-md"
                              : "bg-slate-50 border-slate-200 text-slate-700 dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300"
                          )}
                          style={formAdminKategori === kat ? { color: '#ffffff' } : undefined}
                        >
                          {kat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2 ml-1">Nominal (Max)</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="Contoh: 50.000"
                        value={formAdminMax}
                        onChange={(e) => setFormAdminMax(formatInputRupiah(e.target.value))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const next = e.currentTarget.parentElement?.nextElementSibling?.querySelector('input');
                            next?.focus();
                          }
                        }}
                        onFocus={(e) => e.target.select()}
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-black text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800/20 tracking-wider"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-2 ml-1">Biaya Admin</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="Contoh: 2.000"
                        value={formAdminFee}
                        onChange={(e) => setFormAdminFee(formatInputRupiah(e.target.value))}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSimpanAdminRule();
                          }
                        }}
                        onFocus={(e) => e.target.select()}
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 text-xs font-black text-slate-900 dark:text-white outline-none focus:ring-4 focus:ring-slate-100 dark:focus:ring-slate-800/20 tracking-wider"
                      />
                    </div>
                  </div>

                  <button
                    onClick={handleSimpanAdminRule}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black py-4 rounded-xl shadow-md transition-all active:scale-95 uppercase tracking-widest flex items-center justify-center gap-2"
                    style={{ color: '#ffffff' }}
                  >
                    <i className="fa-solid fa-save"></i>
                    Simpan Aturan Admin
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: List */}
            <div className="flex-grow h-full flex flex-col gap-6 overflow-hidden">
              <div className="flex-1 overflow-y-auto scrollbar-thin pr-1 pb-6 space-y-4">
                <div className="space-y-4">
                  {['Transfer Bank', 'DANA', 'FLIP', 'Tarik Tunai'].map(kat => {
                    const rules = adminRules[kat] || [];
                    if (rules.length === 0) return null;
                    const isCollapsed = !!collapsedCategories[`pc_admin_${kat}`];
                    
                    return (
                      <div key={`pc_admin_${kat}`} className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-100 dark:border-slate-700 shadow-sm transition-all duration-300">
                        <button
                          onClick={() => toggleCategory(`pc_admin_${kat}`)}
                          className="w-full flex items-center justify-between text-left outline-none cursor-pointer group"
                        >
                          <h4 className="text-[10px] font-black text-slate-800 dark:text-slate-200 uppercase tracking-widest flex items-center gap-2.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                            {kat}
                            <span className="text-[8px] bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded-lg font-black uppercase tracking-widest">
                              {rules.length} Aturan
                            </span>
                          </h4>
                          <div className="flex items-center gap-2 text-slate-400 dark:text-slate-500 group-hover:text-emerald-600 transition-colors">
                            <i className={cn("fa-solid text-[10px] transition-transform duration-200", isCollapsed ? "fa-chevron-right" : "fa-chevron-down")}></i>
                          </div>
                        </button>

                        {!isCollapsed && (
                          <div className="pt-4 border-t border-slate-100 dark:border-slate-700/50 mt-4 grid grid-cols-1 xl:grid-cols-2 gap-3">
                            {rules.map((r, idx) => (
                              <div key={idx} className="bg-slate-50 dark:bg-slate-900 px-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 shadow-sm">
                                <div className="flex-1 min-w-0 flex flex-col justify-center">
                                  <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400">
                                    {idx === 0 ? "0" : (rules[idx-1].max + 1).toLocaleString('id-ID')} - {r.max.toLocaleString('id-ID')}
                                  </h4>
                                </div>
                                <div className="flex-1 text-right pr-2">
                                  <p className="text-[12px] font-black text-emerald-600 dark:text-emerald-400">Rp {r.admin.toLocaleString('id-ID')}</p>
                                </div>
                                <div className="shrink-0">
                                  <button onClick={() => handleDeleteAdminRule(kat, r.max)} className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/20 active:scale-90 transition-all border border-transparent hover:border-rose-100 dark:hover:border-rose-900/30">
                                    <i className="fa-solid fa-xmark text-sm"></i>
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <div className={cn("page-view hide-scrollbar bg-gray-50/50", props.active && "active")}>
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
      />

      <div className="mx-1.5 mb-5 mt-[-1.25rem] relative z-[40]">
        <div className="bg-gradient-to-r from-[#004A8B] to-[#0069BA] rounded-t-[1.5rem] rounded-b-[2rem] shadow-lg border-[2px] border-white p-3.5 overflow-hidden relative">
          <div className="flex items-center gap-3">
             <div className="w-10 h-10 rounded-full border border-white/40 bg-white/10 flex items-center justify-center shrink-0">
               <i className="fa-solid fa-wand-magic-sparkles text-lg text-white"></i>
             </div>
             <div className="flex-1 min-w-0">
               <p className="text-[10px] font-bold text-white mb-0.5 truncate">
                 {activeOtoTab === 'admin'
                   ? 'Atur tarif admin bertingkat per nominal'
                   : activeOtoTab === 'fee'
                     ? 'Biaya admin aplikasi / potongan fee bank'
                     : activeOtoTab === 'tombol'
                       ? 'Terapkan nama tombol ke seluruh HP kasir'
                       : 'Setting keterangan otomatis'}
               </p>
               <h2 className="text-base font-black text-white leading-none truncate">
                 {activeOtoTab === 'admin'
                   ? 'Biaya Admin Otomatis'
                   : activeOtoTab === 'fee'
                     ? 'Setting Fee Aplikasi'
                     : activeOtoTab === 'tombol'
                       ? 'Custom Nama Aplikasi'
                       : 'Teks Otomatis'}
               </h2>
             </div>
             <button onClick={() => {
                const returnView = sessionStorage.getItem('alphaPro_otomatis_return_view');
                if (returnView) {
                  sessionStorage.removeItem('alphaPro_otomatis_return_view');
                  props.setActiveView(returnView);
                } else {
                  props.setActiveView('view-akun');
                }
              }} className="w-8 h-8 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center text-white hover:bg-white/30 transition-all active:scale-95 shrink-0">
               <i className="fa-solid fa-arrow-left text-xs"></i>
             </button>
          </div>
        </div>
      </div>

      <div className={cn("px-2.5 grid gap-1.5 mb-4 -mt-3 relative z-20", isOwner ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3")}>
        <button onClick={() => setActiveOtoTab('teks')} className={cn("py-2.5 px-2 rounded-xl text-[9.5px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer", activeOtoTab === 'teks' ? "bg-indigo-600 text-white shadow-md shadow-indigo-500/25" : "bg-white text-gray-500 border border-gray-200")}>
          <i className="fa-solid fa-bolt"></i> Teks Oto
        </button>
        <button onClick={() => setActiveOtoTab('admin')} className={cn("py-2.5 px-2 rounded-xl text-[9.5px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer", activeOtoTab === 'admin' ? "bg-emerald-600 text-white shadow-md shadow-emerald-500/25" : "bg-white text-gray-500 border border-gray-200")}>
          <i className="fa-solid fa-percent"></i> Biaya Admin
        </button>
        <button onClick={() => setActiveOtoTab('fee')} className={cn("py-2.5 px-2 rounded-xl text-[9.5px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer", activeOtoTab === 'fee' ? "bg-amber-500 text-white shadow-md shadow-amber-500/25" : "bg-white text-gray-500 border border-gray-200")}>
          <i className="fa-solid fa-coins"></i> Fee Aplikasi
        </button>
        {isOwner && (
          <button onClick={() => setActiveOtoTab('tombol')} className={cn("py-2.5 px-2 rounded-xl text-[9.5px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer", activeOtoTab === 'tombol' ? "bg-purple-600 text-white shadow-md shadow-purple-500/25" : "bg-white text-gray-500 border border-gray-200")}>
            <i className="fa-solid fa-sliders"></i> Nama Tombol
          </button>
        )}
      </div>

      {activeOtoTab === 'fee' && renderFeeAplikasiSection(false)}
      {activeOtoTab === 'tombol' && isOwner && renderCustomTombolSection(false)}
      {activeOtoTab === 'teks' && (
        <div className="px-1.5 pb-8 space-y-5 animate-in slide-in-from-left-4 duration-300">
          <div className="p-4 shadow-sm border border-gray-200 rounded-xl bg-white space-y-3">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-black text-black text-[11px] flex items-center gap-2 uppercase tracking-tighter">
                <i className="fa-solid fa-bolt text-purple-600"></i> {editingId ? 'EDIT PRESET' : 'TAMBAH PRESET BARU'}
              </h3>
              {!editingId && (
                <button onClick={handleImportPresets} className="text-[8px] font-black text-indigo-600 bg-indigo-50 px-2 py-1 rounded-md uppercase tracking-wider">
                  <i className="fa-solid fa-download"></i> IMPORT
                </button>
              )}
            </div>

            <div className="mb-2">
              <label className="block text-[9px] font-black text-gray-900 mb-1.5 uppercase tracking-widest ml-1">Kategori Transaksi</label>
              <div className="flex flex-wrap gap-1">
                {['Transfer Bank', 'DANA', 'FLIP', 'Order Kuota', 'Tarik Tunai'].map((kat) => (
                  <button
                    key={kat}
                    onClick={() => setFormKategori(kat)}
                    className={cn(
                      "py-1.5 px-2 rounded-xl border text-[9px] font-black uppercase tracking-tight transition-all outline-none",
                      formKategori === kat ? "bg-purple-600 border-purple-600 text-white shadow-md" : "bg-white border-gray-200 text-black"
                    )}
                  >
                    {kat}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[9px] font-black text-gray-900 mb-0.5 uppercase tracking-widest ml-1">Keterangan / Nama Produk</label>
              <input
                type="text"
                placeholder={formKategori === 'Order Kuota' ? "Contoh: Token Listrik" : "Contoh: gopay"}
                value={formKeterangan}
                onChange={(e) => setFormKeterangan(e.target.value)}
                className="form-input-modern w-full text-[13px] font-black px-3 h-10"
              />
              <p className="text-[8px] font-bold text-gray-400 mt-1 ml-1 leading-tight">Saat Kasir mengetik ini di "Keterangan Opsional", pilihan otomatis akan muncul.</p>
            </div>

            {formKategori === 'Order Kuota' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[9px] font-black text-gray-900 mb-0.5 uppercase tracking-tighter ml-1">MODAL</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={formModal}
                    onChange={(e) => setFormModal(formatInputRupiah(e.target.value))}
                    className="form-input-modern w-full text-[13px] font-black h-10 px-3"
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-black text-gray-900 mb-0.5 uppercase tracking-tighter ml-1">JUAL</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    value={formJual}
                    onChange={(e) => setFormJual(formatInputRupiah(e.target.value))}
                    className="form-input-modern w-full text-[13px] font-black h-10 px-3"
                  />
                </div>
              </div>
            )}

            <div className="flex gap-2 mt-2 pt-2">
              {editingId && (
                <button
                  onClick={resetForm}
                  className="flex-1 bg-gray-100 text-gray-600 text-[10px] font-black py-3 rounded-lg hover:bg-gray-200 transition-all active:scale-95 uppercase tracking-widest"
                >
                  BATAL
                </button>
              )}
              <button
                onClick={handleSimpan}
                className="flex-[2] bg-purple-600 text-white text-[10px] font-black py-3 rounded-lg hover:bg-purple-700 shadow-md transition-all active:scale-95 uppercase tracking-widest flex items-center justify-center gap-2"
              >
                <i className="fa-solid fa-save"></i> SIMPAN PRESET
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="font-black text-gray-800 text-[11px] mb-2 flex items-center gap-2 uppercase tracking-tighter ml-1">
              <i className="fa-solid fa-list-ul text-blue-600"></i> DAFTAR PRESET OTOMATIS
            </h3>

            {props.presets.length === 0 ? (
              <div className="text-center py-6 bg-white rounded-xl border border-dashed border-gray-200">
                <i className="fa-solid fa-box-open text-2xl text-gray-300 mb-2 block"></i>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Belum ada preset.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {['Order Kuota', 'Transfer Bank', 'DANA', 'FLIP', 'Tarik Tunai'].map(kat => {
                  const filtered = props.presets.filter(p => p && !p.id?.startsWith('_') && (p.kategori || 'Order Kuota') === kat);
                  if (filtered.length === 0) return null;

                  const isCollapsed = !!collapsedCategories[kat];

                  return (
                    <div key={kat} className="space-y-2 bg-white p-3.5 rounded-2xl border border-gray-100 shadow-sm transition-all duration-300">
                      {/* Category Header (Clickable Toggle) */}
                      <button
                        onClick={() => toggleCategory(kat)}
                        className="w-full flex items-center justify-between text-left outline-none cursor-pointer group"
                      >
                        <h4 className="text-[10px] font-black text-gray-800 uppercase tracking-widest flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-purple-500"></span>
                          {kat}
                          <span className="text-[8px] bg-purple-50 text-purple-600 px-1.5 py-0.5 rounded-md font-bold">
                            {filtered.length} preset
                          </span>
                        </h4>
                        <div className="flex items-center gap-1.5 text-gray-400 group-hover:text-purple-600 transition-colors">
                          <span className="text-[8px] font-bold uppercase tracking-tighter">
                            {isCollapsed ? 'Tampilkan' : 'Sembunyikan'}
                          </span>
                          <i className={cn(
                            "fa-solid text-[9px] transition-transform duration-200",
                            isCollapsed ? "fa-chevron-right" : "fa-chevron-down"
                          )}></i>
                        </div>
                      </button>

                      {/* Presets List (Conditionally rendered/hidden) */}
                      {!isCollapsed && (
                        <div className={cn(
                          "pt-2.5 border-t border-gray-100/60 animate-in fade-in duration-200",
                          kat === 'Order Kuota' ? "flex flex-col gap-1.5" : "grid grid-cols-2 gap-1.5"
                        )}>
                          {filtered.map(p => (
                            <div key={p.id} className="bg-gray-50/50 p-2.5 rounded-xl border border-gray-200 flex items-center justify-between gap-1 shadow-sm">
                              <div className="flex-1 min-w-0 flex flex-col justify-center">
                                <h4 className="text-[10px] font-bold text-gray-800 truncate leading-tight">{p.keterangan}</h4>
                                {kat === 'Order Kuota' && (
                                  <div className="flex items-center gap-1.5 text-[8px] font-bold tracking-widest uppercase mt-0.5">
                                    <span className="text-blue-600">M:{p.modal / 1000}k</span>
                                    <span className="text-gray-300">|</span>
                                    <span className="text-emerald-600">J:{p.jual / 1000}k</span>
                                  </div>
                                )}
                              </div>
                              <div className="flex gap-0.5 shrink-0">
                                <button onClick={() => handleEdit(p)} className="w-6 h-6 rounded flex items-center justify-center text-gray-400 hover:text-blue-600 hover:bg-blue-50 active:scale-90 transition-all">
                                  <i className="fa-solid fa-pen text-[9px]"></i>
                                </button>
                                <button onClick={() => handleDelete(p.id)} className="w-6 h-6 rounded flex items-center justify-center text-gray-400 hover:text-rose-600 hover:bg-rose-50 active:scale-90 transition-all">
                                  <i className="fa-solid fa-xmark text-[10px]"></i>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {activeOtoTab === 'admin' && (
        <div className="px-1.5 pb-8 space-y-5 animate-in slide-in-from-right-4 duration-300">
          <div className="p-4 shadow-sm border border-gray-200 rounded-xl bg-white space-y-3">
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-black text-black text-[11px] flex items-center gap-2 uppercase tracking-tighter">
                <i className="fa-solid fa-percent text-emerald-600"></i> ATUR ADMIN OTOMATIS
              </h3>
            </div>
            
            <div className="mb-2">
              <label className="block text-[9px] font-black text-gray-900 mb-1.5 uppercase tracking-widest ml-1">Kategori Transaksi</label>
              <div className="flex flex-wrap gap-1">
                {['Transfer Bank', 'DANA', 'FLIP', 'Tarik Tunai'].map((kat) => (
                  <button
                    key={kat}
                    onClick={() => setFormAdminKategori(kat)}
                    className={cn(
                      "py-1.5 px-2 rounded-xl border text-[9px] font-black uppercase tracking-tight transition-all outline-none",
                      formAdminKategori === kat ? "bg-emerald-600 border-emerald-600 text-white shadow-md" : "bg-white border-gray-200 text-black"
                    )}
                  >
                    {kat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[9px] font-black text-gray-900 mb-0.5 uppercase tracking-tighter ml-1">NOMINAL (MAX)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Contoh: 50.000"
                  value={formAdminMax}
                  onChange={(e) => setFormAdminMax(formatInputRupiah(e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const next = e.currentTarget.parentElement?.nextElementSibling?.querySelector('input');
                      next?.focus();
                    }
                  }}
                  onFocus={(e) => e.target.select()}
                  className="form-input-modern w-full text-[13px] font-black h-10 px-3"
                />
              </div>
              <div>
                <label className="block text-[9px] font-black text-gray-900 mb-0.5 uppercase tracking-tighter ml-1">BIAYA ADMIN</label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Contoh: 2.000"
                  value={formAdminFee}
                  onChange={(e) => setFormAdminFee(formatInputRupiah(e.target.value))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSimpanAdminRule();
                    }
                  }}
                  onFocus={(e) => e.target.select()}
                  className="form-input-modern w-full text-[13px] font-black h-10 px-3"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                onClick={handleSimpanAdminRule}
                className="w-full bg-emerald-600 text-white text-[10px] font-black py-3 rounded-lg hover:bg-emerald-700 shadow-md transition-all active:scale-95 uppercase tracking-widest flex items-center justify-center gap-2"
              >
                <i className="fa-solid fa-save"></i> SIMPAN ATURAN
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <h3 className="font-black text-gray-800 text-[11px] mb-2 flex items-center gap-2 uppercase tracking-tighter ml-1">
              <i className="fa-solid fa-list-ol text-blue-600"></i> DAFTAR ATURAN ADMIN
            </h3>
            
            <div className="space-y-3">
              {['Transfer Bank', 'DANA', 'FLIP', 'Tarik Tunai'].map(kat => {
                const rules = adminRules[kat] || [];
                if (rules.length === 0) return null;
                const isCollapsed = !!collapsedCategories[`admin_${kat}`];
                
                return (
                  <div key={`admin_${kat}`} className="space-y-2 bg-white p-3.5 rounded-2xl border border-gray-100 shadow-sm transition-all duration-300">
                    <button
                      onClick={() => toggleCategory(`admin_${kat}`)}
                      className="w-full flex items-center justify-between text-left outline-none cursor-pointer group"
                    >
                      <h4 className="text-[10px] font-black text-gray-800 uppercase tracking-widest flex items-center gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                        {kat}
                        <span className="text-[8px] bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded-md font-bold">
                          {rules.length} Aturan
                        </span>
                      </h4>
                      <div className="flex items-center gap-1.5 text-gray-400 group-hover:text-emerald-600 transition-colors">
                        <i className={cn("fa-solid text-[9px] transition-transform duration-200", isCollapsed ? "fa-chevron-right" : "fa-chevron-down")}></i>
                      </div>
                    </button>

                    {!isCollapsed && (
                      <div className="pt-2.5 border-t border-gray-100/60 flex flex-col gap-1.5 animate-in fade-in duration-200">
                        {rules.map((r, idx) => (
                          <div key={idx} className="bg-gray-50/50 p-2 rounded-xl border border-gray-200 flex items-center justify-between gap-1 shadow-sm px-3">
                            <div className="flex-1">
                              <p className="text-[9px] font-bold text-gray-500 uppercase tracking-widest">
                                {idx === 0 ? "0" : (rules[idx-1].max + 1).toLocaleString('id-ID')} - {r.max.toLocaleString('id-ID')}
                              </p>
                            </div>
                            <div className="flex-1 text-center">
                              <p className="text-[11px] font-black text-emerald-600">Rp {r.admin.toLocaleString('id-ID')}</p>
                            </div>
                            <div className="shrink-0">
                              <button onClick={() => handleDeleteAdminRule(kat, r.max)} className="w-6 h-6 rounded flex items-center justify-center text-gray-400 hover:text-rose-600 hover:bg-rose-50 active:scale-90 transition-all">
                                <i className="fa-solid fa-xmark text-[10px]"></i>
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default OtomatisView
