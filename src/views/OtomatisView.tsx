import React, { useState, useEffect, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { GlobalHeader } from '../components/GlobalHeader';
import { cn, formatInputRupiah, parseNominal } from '../lib/utils'
import { supabase } from '../lib/supabase'
import {
  DEFAULT_CUSTOM_BUTTON_LABELS,
  DEFAULT_POPUP_LISTS,
  DEFAULT_WALLET_SLOTS,
  DEFAULT_TARIK_SLOTS,
  EXTRA_WALLET_IDS,
  MODE_LAYANAN_DEFS,
  STANDARD_ADMIN_KEY,
  mergePopupListWithDefaults,
  getStoredCustomLabels,
  getModeDisplayLabel,
  getChannelDisplayLabel,
  getConfiguredTransferChannels,
  getVisibleTransferChannels,
  getConfiguredTarikSources,
  getPopupListKeyForChannel,
  isChannelHidden,
  isChannelPpob,
  resolveSystemId,
  syncCustomLabelAliases,
  type PopupListItem,
  type TransferSystemId,
  type WalletSlotConfig,
  type WalletAppType,
  type ConfiguredTransferChannel,
  type TarikSourceId,
  type TarikSlotConfig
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

  type TombolEditModalState =
    | {
        kind: 'wallet'
        mode: 'edit' | 'add'
        id: TransferSystemId
        label: string
        type: WalletAppType
        icon: string
        hidden: boolean
        autoAdminEnabled: boolean
        isExtraSlot: boolean
        defaultLabel: string
      }
    | {
        kind: 'mode'
        id: typeof MODE_LAYANAN_DEFS[number]['id']
        label: string
        icon: string
        fungsiSummary: string
        defaultLabel: string
      }
    | {
        kind: 'tarik'
        id: TarikSourceId
        label: string
        icon: string
        hidden: boolean
        defaultLabel: string
      }

  const [tombolEditModal, setTombolEditModal] = useState<TombolEditModalState | null>(null)
  const [showIconDropdown, setShowIconDropdown] = useState(false)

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

  const persistCustomLabelsObj = async (rawLabels: Record<string, any>, toastMsg = 'Custom nama tombol berhasil disimpan & diterapkan ke kasir!') => {
    setIsSavingLabels(true)
    try {
      const syncedLabels = syncCustomLabelAliases(rawLabels)
      const storeKey = effectiveStoreId ? `alphaPro_${effectiveStoreId}_custom_labels` : 'alphaPro_custom_labels'
      setCustomLabels(syncedLabels)
      setTempLabels(syncedLabels)
      localStorage.setItem(storeKey, JSON.stringify(syncedLabels))

      window.dispatchEvent(new CustomEvent('alphaCustomLabelsUpdated', {
        detail: { labels: syncedLabels, storeId: effectiveStoreId }
      }))

      const visibleTransfer = getVisibleTransferChannels(syncedLabels).map(c => c.id)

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
      props.showToast(toastMsg)
    } catch (e) {
      props.showToast('Gagal menyimpan custom nama tombol!')
    } finally {
      setIsSavingLabels(false)
    }
  }

  const handleResetCustomLabels = () => {
    const doReset = () => {
      const resetSlots: Record<string, WalletSlotConfig> = {}
      Object.values(DEFAULT_WALLET_SLOTS).forEach(s => {
        resetSlots[s.id] = { ...s }
      })
      const resetTarikSlots: Record<string, TarikSlotConfig> = {}
      Object.values(DEFAULT_TARIK_SLOTS).forEach(s => {
        resetTarikSlots[s.id] = { ...s }
      })
      const resetObj: Record<string, any> = {
        ...DEFAULT_CUSTOM_BUTTON_LABELS,
        _WALLET_SLOTS_: resetSlots,
        _TARIK_SLOTS_: resetTarikSlots
      }
      resetObj['TRANSFER BANK'] = 'BANK'
      ;['BANK', 'ewallet', 'PPOB', 'BANK_2', 'PPOB_2', 'APP_6', 'APP_7', 'APP_8', 'APP_9', 'APP_10', 'DANA', 'ORDER KUOTA', 'FLIP', 'SINERGI PULSA', 'EDC / ATM', 'QRIS', 'TRANSFER BANK', 'TARIK_DANA', 'GOPAY', 'TARIK_EDC', 'TARIK_QRIS', 'TARIK_BANK', 'TARIK_GOPAY'].forEach(k => {
        resetObj['HIDE_' + k] = (k === 'PPOB_2' || k === 'SINERGI PULSA' || EXTRA_WALLET_IDS.includes(k as TransferSystemId))
      })
      setTempLabels(resetObj)
      void persistCustomLabelsObj(resetObj, 'Pengaturan tombol dikembalikan ke bawaan standar & diterapkan ke kasir!')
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
  const [activeFeeCategory, setActiveFeeCategory] = useState<string>('BANK')
  const [feeEditModal, setFeeEditModal] = useState<{ mode: 'add' | 'edit'; idx: number; name: string; fee: string } | null>(null)
  const [isSavingPopupLists, setIsSavingPopupLists] = useState(false)
  const [showAdminRuleModal, setShowAdminRuleModal] = useState(false)
  const [showPresetModal, setShowPresetModal] = useState(false)
  const [presetSearch, setPresetSearch] = useState('')
  const [presetFilterKat, setPresetFilterKat] = useState<string>('ALL')
  const [showFeeCatDropdown, setShowFeeCatDropdown] = useState(false)
  const [showAdminTargetDropdown, setShowAdminTargetDropdown] = useState(false)
  const [showPresetKatDropdown, setShowPresetKatDropdown] = useState(false)
  const [activeTombolGroupModal, setActiveTombolGroupModal] = useState<'wallet' | 'mode' | 'tarik' | null>(null)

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

  const handleSaveFeeModal = async () => {
    if (!feeEditModal || isSavingPopupLists) return
    const trimmed = feeEditModal.name.trim().toUpperCase()
    if (!trimmed) return props.showToast('Isi nama tujuan / item terlebih dahulu!')
    const currentList = [...(popupLists[activeFeeCategory] || [])]
    const isDup = currentList.some((it, i) =>
      i !== feeEditModal.idx &&
      ((it.name || '').toUpperCase() === trimmed || (it.id || '').toUpperCase() === trimmed)
    )
    if (isDup) {
      return props.showToast(`"${trimmed}" sudah ada di daftar ini!`)
    }
    const feeVal = activeFeeCategory === 'AKSESORIS' ? 0 : parseNominal(feeEditModal.fee)

    if (feeEditModal.mode === 'add') {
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
      currentList.push({ id: trimmed, name: trimmed, icon, color, fee: feeVal })
    } else if (currentList[feeEditModal.idx]) {
      currentList[feeEditModal.idx] = {
        ...currentList[feeEditModal.idx],
        name: trimmed,
        id: currentList[feeEditModal.idx].id || trimmed,
        fee: feeVal
      }
    }

    const msg = feeEditModal.mode === 'add'
      ? `"${trimmed}" ditambahkan & tersimpan!`
      : `"${trimmed}" diperbarui & tersimpan!`
    setFeeEditModal(null)
    await persistPopupLists({ ...popupLists, [activeFeeCategory]: currentList }, msg)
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
  const configuredChannels = useMemo(() => getConfiguredTransferChannels(customLabels), [customLabels])
  const enabledWalletChannels = useMemo(() => configuredChannels.filter(c => c.enabled), [configuredChannels])

  const isPpobPresetCategory = useCallback((kat: string) => {
    if (!kat) return false
    if (kat.toLowerCase() === 'order kuota' || kat.toLowerCase() === 'sinergi pulsa') return true
    const sysId = resolveSystemId(kat, customLabels)
    return isChannelPpob(sysId, customLabels)
  }, [customLabels])

  const presetCategoryOptions = useMemo(() => {
    const list: string[] = []
    enabledWalletChannels.forEach(ch => {
      const label = ch.id === 'PPOB' && (!customLabels?.PPOB && !customLabels?.['ORDER KUOTA'])
        ? 'Order Kuota'
        : ch.label
      if (label && !list.includes(label)) list.push(label)
    })
    if (!list.includes('Order Kuota')) list.unshift('Order Kuota')
    if (!list.includes('Tarik Tunai')) list.push('Tarik Tunai')
    return list
  }, [enabledWalletChannels, customLabels])

  const [adminRules, setLocalAdminRules] = useState<Record<string, AdminRule[]>>(
    props.adminRules || {
      [STANDARD_ADMIN_KEY]: [],
      'TARIK': []
    }
  )

  useEffect(() => {
    if (props.adminRules) {
      setLocalAdminRules(props.adminRules)
    }
  }, [props.adminRules])

  // State for Admin Form
  const [formAdminKategori, setFormAdminKategori] = useState<string>(STANDARD_ADMIN_KEY)
  const [formAdminMax, setFormAdminMax] = useState('')
  const [formAdminFee, setFormAdminFee] = useState('')
  const [editingAdminRule, setEditingAdminRule] = useState<{ kategori: string; oldMax: number } | null>(null)

  // Update via props when changed locally
  const updateAdminRules = (newRules: Record<string, any>) => {
    setLocalAdminRules(newRules)
    if (props.setAdminRules) {
      props.setAdminRules(newRules)
    }
  }

  const LEGACY_ADMIN_KEYS: Record<string, string[]> = useMemo(() => ({
    BANK: ['Transfer Bank', 'Bank UOB'],
    ewallet: ['DANA', 'Dana'],
    BANK_2: ['FLIP', 'Flip'],
    PPOB: ['Order Kuota'],
    PPOB_2: ['Sinergi Pulsa'],
    TARIK: ['Tarik Tunai']
  }), [])

  const getExplicitAdminEntry = useCallback((key: string): { rules: AdminRule[]; sourceKey: string } => {
    const direct = adminRules[key]
    if (Array.isArray(direct) && direct.length > 0) {
      return { rules: direct, sourceKey: key }
    }
    const ch = configuredChannels.find(c => c.id === key)
    const aliases = [
      ...(LEGACY_ADMIN_KEYS[key] || []),
      ...(ch ? [ch.label] : [])
    ]
    for (const alias of aliases) {
      const alt = adminRules[alias]
      if (Array.isArray(alt) && alt.length > 0) {
        return { rules: alt, sourceKey: alias }
      }
    }
    return { rules: [], sourceKey: key }
  }, [adminRules, configuredChannels, LEGACY_ADMIN_KEYS])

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
    if (!formKeterangan.trim()) {
      props.showToast('Keterangan tidak boleh kosong!')
      return false
    }

    let modalNum = 0;
    let jualNum = 0;

    if (isPpobPresetCategory(formKategori)) {
      modalNum = parseNominal(formModal)
      jualNum = parseNominal(formJual)
      if (modalNum <= 0) {
        props.showToast('Modal tidak valid!')
        return false
      }
      if (jualNum <= 0) {
        props.showToast('Jual tidak valid!')
        return false
      }
    }

    let newPresets = [...props.presets]
    if (editingId) {
      newPresets = newPresets.map(p => p.id === editingId ? {
        id: editingId,
        kategori: formKategori,
        keterangan: formKeterangan.trim(),
        modal: modalNum,
        jual: jualNum
      } : p)
      props.showToast('Preset Berhasil Diupdate!')
    } else {
      newPresets.push({
        id: Date.now().toString(),
        kategori: formKategori,
        keterangan: formKeterangan.trim(),
        modal: modalNum,
        jual: jualNum
      })
      props.showToast('Preset Baru Disimpan!')
    }
    props.setPresets(newPresets)
    resetForm()
    setShowPresetModal(false)
    return true
  }

  const handleEdit = (p: PresetOtomatis) => {
    setEditingId(p.id)
    setFormKategori(p.kategori || 'Order Kuota')
    setFormKeterangan(p.keterangan)
    setFormModal(p.modal ? p.modal.toLocaleString('id-ID').replace(/,/g, '.') : '')
    setFormJual(p.jual ? p.jual.toLocaleString('id-ID').replace(/,/g, '.') : '')
    setShowPresetModal(true)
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

    const newRules: Record<string, any> = { ...adminRules }
    const entry = getExplicitAdminEntry(formAdminKategori)
    let catRules = [...entry.rules]

    if (editingAdminRule && editingAdminRule.kategori === formAdminKategori) {
      catRules = catRules.filter(r => r.max !== editingAdminRule.oldMax)
    }

    const existingIdx = catRules.findIndex(r => r.max === maxNum)
    if (existingIdx >= 0) {
      catRules[existingIdx] = { max: maxNum, admin: adminNum }
    } else {
      catRules.push({ max: maxNum, admin: adminNum })
    }

    catRules.sort((a, b) => a.max - b.max)
    newRules[formAdminKategori] = catRules
    if (entry.sourceKey !== formAdminKategori) {
      delete newRules[entry.sourceKey]
    }

    updateAdminRules(newRules)

    setFormAdminMax('')
    setFormAdminFee('')
    setEditingAdminRule(null)
    setShowAdminRuleModal(false)
    props.showToast(editingAdminRule ? 'Aturan Admin Berhasil Direvisi!' : 'Aturan Admin Berhasil Disimpan!')
  }

  const handleEditAdminRule = (kat: string, r: AdminRule) => {
    setFormAdminKategori(kat)
    setFormAdminMax(r.max.toLocaleString('id-ID'))
    setFormAdminFee(r.admin.toLocaleString('id-ID'))
    setEditingAdminRule({ kategori: kat, oldMax: r.max })
    setShowAdminRuleModal(true)
  }

  const handleDeleteAdminRule = (kategori: string, max: number) => {
    const newRules: Record<string, any> = { ...adminRules }
    const entry = getExplicitAdminEntry(kategori)
    const catRules = entry.rules.filter(r => r.max !== max)
    newRules[kategori] = catRules
    if (entry.sourceKey !== kategori) {
      delete newRules[entry.sourceKey]
    }
    if (editingAdminRule && editingAdminRule.kategori === kategori && editingAdminRule.oldMax === max) {
      setEditingAdminRule(null)
      setFormAdminMax('')
      setFormAdminFee('')
    }
    updateAdminRules(newRules)
    props.showToast('Aturan Dihapus')
  }

  const handleToggleStandardFallback = (channelId: string) => {
    const flagKey = `__DISABLE_STANDARD_${channelId}`
    const nextRules: Record<string, any> = { ...adminRules }
    if (nextRules[flagKey]) {
      delete nextRules[flagKey]
      props.showToast('Aplikasi kini mengikuti Aturan Standar jika belum ada aturan khusus.')
    } else {
      nextRules[flagKey] = true
      props.showToast('Aturan Standar dinonaktifkan khusus untuk aplikasi ini.')
    }
    updateAdminRules(nextRules)
  }

  const handleQuickEnableAutoAdmin = async (channelId: TransferSystemId) => {
    const currentList = getConfiguredTransferChannels(customLabels)
    const nextSlots: Record<string, WalletSlotConfig> = {}
    currentList.forEach((slot, idx) => {
      nextSlots[slot.id] = {
        id: slot.id,
        label: slot.label,
        sub: slot.sub,
        type: slot.type,
        icon: slot.icon,
        hidden: slot.hidden,
        enabled: slot.enabled,
        order: idx,
        autoAdminEnabled: slot.id === channelId ? true : slot.autoAdminEnabled
      }
    })
    const nextLabels = { ...customLabels, _WALLET_SLOTS_: nextSlots }
    await persistCustomLabelsObj(nextLabels, `Admin bertingkat untuk ${getChannelDisplayLabel(channelId, nextLabels)} diaktifkan!`)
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

  const feeCategoryDefs = useMemo(() => {
    const list: { key: string; label: string; icon: string; sub: string }[] = enabledWalletChannels.map(ch => ({
      key: getPopupListKeyForChannel(ch.id),
      label: ch.label,
      icon: ch.icon || 'fa-wallet',
      sub: ch.type === 'PPOB' ? 'PPOB / Pulsa' : 'Transfer / Dompet'
    }))
    list.push({
      key: 'AKSESORIS',
      label: String(customLabels['AKSESORIS'] || 'Aksesoris'),
      icon: 'fa-headphones',
      sub: 'Non-Fee'
    })
    return list
  }, [enabledWalletChannels, customLabels])

  const renderFeeAplikasiSection = (isPcLayout: boolean) => {
    const activeItems = popupLists[activeFeeCategory] || []
    const activeCatMeta = feeCategoryDefs.find(c => c.key === activeFeeCategory) || feeCategoryDefs[0]
    const isAksesoris = activeFeeCategory === 'AKSESORIS'

    return (
      <div className={cn(isPcLayout ? "flex-grow overflow-y-auto p-8 animate-in fade-in duration-300 scrollbar-thin" : "px-1.5 pb-24 space-y-3 animate-in fade-in duration-300")}>
        <div className={cn(isPcLayout ? "max-w-3xl mx-auto space-y-4" : "space-y-3")}>
          {/* Bar Pemilih Aplikasi Dropdown Popup (Opsi 1A) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <i className="fa-solid fa-coins text-amber-500"></i> Pilih Aplikasi / Layanan
              </span>
              <span className="text-[9px] font-bold text-slate-400">{feeCategoryDefs.length} layanan</span>
            </div>

            <button
              type="button"
              onClick={() => setShowFeeCatDropdown(true)}
              className="w-full px-3 py-2.5 rounded-xl border border-amber-200 bg-amber-50/45 hover:bg-amber-50 text-left flex items-center justify-between gap-2 transition-all active:scale-[0.99] cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center text-xs shrink-0 shadow-2xs">
                  <i className={cn("fa-solid", activeCatMeta.icon)}></i>
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-black text-slate-800 block truncate uppercase">
                    {activeCatMeta.label}
                  </span>
                  <span className="text-[9px] font-bold text-slate-500 block truncate">
                    {activeCatMeta.sub}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-full bg-amber-500 text-white text-[9px] font-black">
                  {activeItems.length}
                </span>
                <i className="fa-solid fa-chevron-down text-xs text-amber-600"></i>
              </div>
            </button>
          </div>

          {/* Daftar Tujuan & Fee Minimalis */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-3.5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-[11px] font-black text-slate-800 uppercase tracking-wider truncate">
                  {activeCatMeta.label} ({activeItems.length})
                </h4>
                <p className="text-[8.5px] font-bold text-slate-400">
                  {isAksesoris ? 'Ketuk Edit untuk ubah nama item' : 'Ketuk Edit untuk ubah nama & fee aplikasi'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleResetFeeCategory}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-[9px] font-black uppercase tracking-wider cursor-pointer"
                  title="Reset ke bawaan"
                >
                  <i className="fa-solid fa-rotate-left"></i>
                </button>
                <button
                  type="button"
                  onClick={() => setFeeEditModal({ mode: 'add', idx: -1, name: '', fee: '' })}
                  className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs active:scale-95 cursor-pointer"
                >
                  <i className="fa-solid fa-plus text-[9px]"></i> Tambah
                </button>
              </div>
            </div>

            {activeItems.length === 0 ? (
              <div className="py-8 px-4 text-center">
                <i className="fa-solid fa-inbox text-slate-300 text-2xl mb-1.5"></i>
                <p className="text-[10.5px] font-black text-slate-500 uppercase">Belum ada tujuan di {activeCatMeta.label}</p>
                <p className="text-[9px] font-medium text-slate-400 mt-0.5">Tekan + Tambah di kanan atas untuk menambahkan</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {activeItems.map((item, idx) => (
                  <div key={`${item.id}-${idx}`} className="px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50/80 transition-colors">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div className="flex flex-col gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0 || isSavingPopupLists}
                          onClick={() => handleMoveFeeItem(idx, -1)}
                          className="w-5 h-4 rounded bg-slate-50 border border-slate-200 text-slate-500 hover:text-amber-600 disabled:opacity-25 flex items-center justify-center text-[7px] cursor-pointer"
                          title="Naikkan"
                        >
                          <i className="fa-solid fa-chevron-up"></i>
                        </button>
                        <button
                          type="button"
                          disabled={idx === activeItems.length - 1 || isSavingPopupLists}
                          onClick={() => handleMoveFeeItem(idx, 1)}
                          className="w-5 h-4 rounded bg-slate-50 border border-slate-200 text-slate-500 hover:text-amber-600 disabled:opacity-25 flex items-center justify-center text-[7px] cursor-pointer"
                          title="Turunkan"
                        >
                          <i className="fa-solid fa-chevron-down"></i>
                        </button>
                      </div>

                      <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200/80 flex items-center justify-center shrink-0">
                        <i className={cn("fa-solid text-xs", item.icon || activeCatMeta.icon, item.color || 'text-amber-600')}></i>
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-black text-slate-800 truncate">{item.name}</p>
                        {!isAksesoris ? (
                          <span className={cn(
                            "inline-block text-[9.5px] font-black mt-0.5 tabular-nums",
                            (item.fee || 0) > 0 ? "text-amber-700" : "text-emerald-600"
                          )}>
                            {(item.fee || 0) > 0 ? `Fee: Rp ${Number(item.fee).toLocaleString('id-ID')}` : 'Fee: Gratis (Rp 0)'}
                          </span>
                        ) : (
                          <span className="text-[8.5px] font-bold text-slate-400 block">Item Aksesoris</span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setFeeEditModal({
                        mode: 'edit',
                        idx,
                        name: item.name,
                        fee: item.fee ? Number(item.fee).toLocaleString('id-ID') : '0'
                      })}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-amber-500 text-slate-700 hover:text-white border border-slate-200 hover:border-amber-500 text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1 transition-all active:scale-95 shrink-0 cursor-pointer"
                    >
                      <i className="fa-solid fa-pen text-[8.5px]"></i>
                      <span>Edit</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Popup Dropdown Pilih Aplikasi Fee (Portal z-[9999]) */}
        {showFeeCatDropdown && createPortal(
          <div
            onClick={() => setShowFeeCatDropdown(false)}
            className="fixed inset-0 z-[9999] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="bg-white w-full max-w-md max-h-[84vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-slate-100 animate-in zoom-in-95 text-left"
            >
              <div className="bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wide">Pilih Aplikasi / Layanan</h3>
                  <p className="text-[10px] text-amber-100 font-bold mt-0.5">Lihat seluruh daftar aplikasi &amp; jumlah tujuan</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFeeCatDropdown(false)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <i className="fa-solid fa-xmark text-sm"></i>
                </button>
              </div>

              <div className="p-2.5 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
                {feeCategoryDefs.map(cat => {
                  const count = (popupLists[cat.key] || []).length
                  const active = activeFeeCategory === cat.key
                  return (
                    <button
                      key={cat.key}
                      type="button"
                      onClick={() => {
                        setActiveFeeCategory(cat.key)
                        setShowFeeCatDropdown(false)
                      }}
                      className={cn(
                        "w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer",
                        active ? "bg-amber-50 text-amber-950" : "hover:bg-slate-50 text-slate-800"
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={cn(
                          "w-8 h-8 rounded-xl border flex items-center justify-center text-xs shrink-0",
                          active ? "bg-amber-500 border-amber-500 text-white" : "bg-slate-50 border-slate-200 text-slate-500"
                        )}>
                          <i className={cn("fa-solid", cat.icon)}></i>
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-black block truncate uppercase">{cat.label}</span>
                          <span className="text-[9px] font-bold text-slate-400 block truncate">{cat.sub}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={cn(
                          "px-2 py-0.5 rounded-full text-[9.5px] font-black",
                          active ? "bg-amber-500 text-white" : "bg-slate-100 text-slate-600"
                        )}>
                          {count}
                        </span>
                        {active && <i className="fa-solid fa-circle-check text-amber-600 text-sm"></i>}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Popup Tambah / Edit Fee & Tujuan (Portal z-[9999]) */}
        {feeEditModal && createPortal(
          <div
            onClick={() => !isSavingPopupLists && setFeeEditModal(null)}
            className="fixed inset-0 z-[9999] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-slate-100 animate-in zoom-in-95 text-left"
            >
              <div className="bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-3.5 text-white flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[8.5px] font-black uppercase px-2 py-0.5 rounded-full bg-white/20 tracking-wider">
                    {activeCatMeta.label}
                  </span>
                  <h3 className="text-sm font-black uppercase tracking-wide mt-1 truncate">
                    {feeEditModal.mode === 'add' ? 'Tambah Tujuan & Fee' : 'Edit Tujuan & Fee'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setFeeEditModal(null)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <i className="fa-solid fa-xmark text-sm"></i>
                </button>
              </div>

              <div className="p-4 sm:p-5 space-y-3.5">
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                    {isAksesoris ? 'Nama Item Aksesoris' : 'Nama Tujuan / Bank / E-Wallet'}
                  </label>
                  <input
                    type="text"
                    autoFocus
                    placeholder={isAksesoris ? 'Contoh: KABEL TYPE-C' : 'Contoh: SEABANK / OVO'}
                    value={feeEditModal.name}
                    onChange={e => setFeeEditModal(prev => prev ? { ...prev, name: e.target.value.toUpperCase() } : null)}
                    onKeyDown={e => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        if (isAksesoris) void handleSaveFeeModal()
                        else document.getElementById('fee-modal-nominal')?.focus()
                      }
                    }}
                    className="w-full text-xs sm:text-sm font-black px-3 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-amber-500 text-slate-900 outline-none uppercase"
                  />
                </div>

                {!isAksesoris && (
                  <div>
                    <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                      Fee Aplikasi (Rp)
                    </label>
                    <input
                      id="fee-modal-nominal"
                      type="text"
                      inputMode="numeric"
                      placeholder="Contoh: 700 atau 0"
                      value={feeEditModal.fee}
                      onChange={e => setFeeEditModal(prev => prev ? { ...prev, fee: formatInputRupiah(e.target.value) } : null)}
                      onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void handleSaveFeeModal() } }}
                      onFocus={e => e.target.select()}
                      className="w-full text-sm font-black px-3 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-amber-500 text-slate-900 outline-none tabular-nums"
                    />
                  </div>
                )}
              </div>

              <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                {feeEditModal.mode === 'edit' ? (
                  <button
                    type="button"
                    disabled={isSavingPopupLists}
                    onClick={() => {
                      const idxToDel = feeEditModal.idx
                      setFeeEditModal(null)
                      handleDeleteFeeItem(idxToDel)
                    }}
                    className="px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-100 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                  >
                    <i className="fa-solid fa-trash-can"></i> Hapus
                  </button>
                ) : (
                  <div />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFeeEditModal(null)}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-200 cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={isSavingPopupLists}
                    onClick={handleSaveFeeModal}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black uppercase tracking-wider shadow-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    {isSavingPopupLists ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-check"></i>}
                    Simpan
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
    )
  }

  const SLOT_ICON_CHOICES = [
    'fa-building-columns',
    'fa-wallet',
    'fa-bolt',
    'fa-arrow-right-arrow-left',
    'fa-tower-cell',
    'fa-mobile-screen',
    'fa-coins',
    'fa-credit-card',
    'fa-qrcode'
  ]

  const renderCustomTombolSection = (isPcLayout: boolean) => {
    const tempChannels = getConfiguredTransferChannels(tempLabels)
    const enabledTempChannels = tempChannels.filter(c => c.enabled)
    const unusedExtraChannels = tempChannels.filter(c => c.isExtraSlot && !c.enabled)
    const visibleTempOrderIds = enabledTempChannels.filter(c => !c.hidden).map(c => c.id)

    const buildUpdatedWalletLabels = (
      sourceLabels: Record<string, any>,
      id: TransferSystemId,
      patch: Partial<WalletSlotConfig>,
      putAtEndIfNewlyEnabled = false
    ): Record<string, any> => {
      const configured = getConfiguredTransferChannels(sourceLabels)
      let ordered = configured
      if (putAtEndIfNewlyEnabled) {
        const target = configured.find(c => c.id === id)
        if (target) {
          const enabledOthers = configured.filter(c => c.enabled && c.id !== id)
          const disabledOthers = configured.filter(c => !c.enabled && c.id !== id)
          ordered = [...enabledOthers, target, ...disabledOthers]
        }
      }

      const map = {} as Record<TransferSystemId, WalletSlotConfig>
      ordered.forEach((ch, i) => {
        map[ch.id] = {
          id: ch.id,
          label: ch.label,
          sub: ch.sub,
          type: ch.type,
          icon: ch.icon,
          hidden: ch.hidden,
          enabled: ch.enabled,
          order: i,
          autoAdminEnabled: ch.autoAdminEnabled
        }
      })

      const cur = map[id]
      const nextSlot: WalletSlotConfig = { ...cur, ...patch }
      if (patch.enabled === false) nextSlot.hidden = true
      if (patch.type && !patch.sub) {
        nextSlot.sub = nextSlot.type === 'PPOB' ? 'PPOB' : 'Transfer'
      }
      map[id] = nextSlot

      const next: Record<string, any> = { ...sourceLabels, _WALLET_SLOTS_: map }
      if (patch.label !== undefined) {
        next[id] = patch.label
        if (id === 'ewallet') next['DANA'] = patch.label
        if (id === 'PPOB') next['ORDER KUOTA'] = patch.label
        if (id === 'BANK_2') next['FLIP'] = patch.label
        if (id === 'PPOB_2') next['SINERGI PULSA'] = patch.label
      }
      if (patch.hidden !== undefined || patch.enabled !== undefined) {
        const h = nextSlot.hidden
        next['HIDE_' + id] = h
        if (id === 'ewallet') next['HIDE_DANA'] = h
        if (id === 'PPOB') next['HIDE_ORDER KUOTA'] = h
        if (id === 'BANK_2') next['HIDE_FLIP'] = h
        if (id === 'PPOB_2') next['HIDE_SINERGI PULSA'] = h
      }
      return next
    }

    const moveSlotOrder = (id: TransferSystemId, dir: -1 | 1) => {
      const configured = getConfiguredTransferChannels(tempLabels)
      const enabled = configured.filter(c => c.enabled)
      const disabled = configured.filter(c => !c.enabled)
      const idx = enabled.findIndex(c => c.id === id)
      const targetIdx = idx + dir
      if (idx < 0 || targetIdx < 0 || targetIdx >= enabled.length) return
      const reordered = [...enabled]
      const [moved] = reordered.splice(idx, 1)
      reordered.splice(targetIdx, 0, moved)
      const combined = [...reordered, ...disabled]
      const map = {} as Record<TransferSystemId, WalletSlotConfig>
      combined.forEach((ch, i) => {
        map[ch.id] = {
          id: ch.id,
          label: ch.label,
          sub: ch.sub,
          type: ch.type,
          icon: ch.icon,
          hidden: ch.hidden,
          enabled: ch.enabled,
          order: i,
          autoAdminEnabled: ch.autoAdminEnabled
        }
      })
      const next = { ...tempLabels, _WALLET_SLOTS_: map }
      setTempLabels(next)
      void persistCustomLabelsObj(next, 'Urutan dompet diperbarui & diterapkan ke kasir!')
    }

    const tempTarikSources = getConfiguredTarikSources(tempLabels)

    const buildUpdatedTarikLabels = (
      sourceLabels: Record<string, any>,
      id: TarikSourceId,
      patch: Partial<TarikSlotConfig>
    ): Record<string, any> => {
      const list = getConfiguredTarikSources(sourceLabels)
      const map = {} as Record<TarikSourceId, TarikSlotConfig>
      list.forEach((s, i) => {
        map[s.id] = { ...s, order: i }
      })
      const nextSlot: TarikSlotConfig = { ...map[id], ...patch }
      map[id] = nextSlot
      const next: Record<string, any> = { ...sourceLabels, _TARIK_SLOTS_: map }
      if (patch.label !== undefined) {
        next[nextSlot.legacyKey] = patch.label
        next[id] = patch.label
      }
      if (patch.hidden !== undefined) {
        next[nextSlot.hideKey] = !!patch.hidden
        next[`HIDE_${id}`] = !!patch.hidden
      }
      return next
    }

    const moveTarikSlotOrder = (id: TarikSourceId, dir: -1 | 1) => {
      const list = getConfiguredTarikSources(tempLabels)
      const idx = list.findIndex(s => s.id === id)
      const targetIdx = idx + dir
      if (idx < 0 || targetIdx < 0 || targetIdx >= list.length) return
      const reordered = [...list]
      const [moved] = reordered.splice(idx, 1)
      reordered.splice(targetIdx, 0, moved)
      const map = {} as Record<TarikSourceId, TarikSlotConfig>
      reordered.forEach((s, i) => {
        map[s.id] = { ...s, order: i }
      })
      const next = { ...tempLabels, _TARIK_SLOTS_: map }
      setTempLabels(next)
      void persistCustomLabelsObj(next, 'Urutan sumber tarik tunai diperbarui!')
    }

    const handleOpenAddExtraWallet = () => {
      if (unusedExtraChannels.length === 0) return
      const nextSlot = unusedExtraChannels[0]
      setShowIconDropdown(false)
      setTombolEditModal({
        kind: 'wallet',
        mode: 'add',
        id: nextSlot.id,
        label: '',
        type: nextSlot.type,
        icon: nextSlot.icon || 'fa-wallet',
        hidden: false,
        autoAdminEnabled: nextSlot.type === 'TRANSFER',
        isExtraSlot: true,
        defaultLabel: DEFAULT_WALLET_SLOTS[nextSlot.id].label
      })
    }

    const handleSaveTombolModal = async () => {
      if (!tombolEditModal || isSavingLabels) return

      if (tombolEditModal.kind === 'wallet') {
        const cleanLabel = tombolEditModal.label.trim() || tombolEditModal.defaultLabel
        const nextLabels = buildUpdatedWalletLabels(
          tempLabels,
          tombolEditModal.id,
          {
            label: cleanLabel,
            type: tombolEditModal.type,
            sub: tombolEditModal.type === 'PPOB' ? 'PPOB' : 'Transfer',
            icon: tombolEditModal.icon,
            hidden: tombolEditModal.hidden,
            enabled: true,
            autoAdminEnabled: tombolEditModal.autoAdminEnabled
          },
          tombolEditModal.mode === 'add'
        )
        setTombolEditModal(null)
        setShowIconDropdown(false)
        await persistCustomLabelsObj(
          nextLabels,
          tombolEditModal.mode === 'add'
            ? `Dompet "${cleanLabel}" ditambahkan & diterapkan ke kasir!`
            : `Dompet "${cleanLabel}" disimpan & diterapkan ke kasir!`
        )
        return
      }

      if (tombolEditModal.kind === 'mode') {
        const cleanLabel = tombolEditModal.label.trim() || tombolEditModal.defaultLabel
        const nextLabels = { ...tempLabels, [tombolEditModal.id]: cleanLabel }
        setTombolEditModal(null)
        await persistCustomLabelsObj(nextLabels, `Mode "${cleanLabel}" disimpan & diterapkan ke kasir!`)
        return
      }

      if (tombolEditModal.kind === 'tarik') {
        const cleanLabel = tombolEditModal.label.trim() || tombolEditModal.defaultLabel
        const nextLabels = buildUpdatedTarikLabels(tempLabels, tombolEditModal.id, {
          label: cleanLabel,
          hidden: tombolEditModal.hidden
        })
        setTombolEditModal(null)
        await persistCustomLabelsObj(nextLabels, `Sumber "${cleanLabel}" disimpan & diterapkan ke kasir!`)
      }
    }

    const handleDeleteExtraWalletInModal = async () => {
      if (!tombolEditModal || tombolEditModal.kind !== 'wallet' || !tombolEditModal.isExtraSlot || isSavingLabels) return
      const nextLabels = buildUpdatedWalletLabels(tempLabels, tombolEditModal.id, {
        enabled: false,
        hidden: true
      })
      setTombolEditModal(null)
      setShowIconDropdown(false)
      await persistCustomLabelsObj(nextLabels, 'Dompet tambahan dinonaktifkan dari kasir!')
    }

    return (
      <div className={cn(isPcLayout ? "flex-grow overflow-y-auto p-8 animate-in fade-in duration-300 scrollbar-thin" : "px-1.5 pb-24 space-y-4 animate-in fade-in duration-300")}>
        <div className={cn(isPcLayout ? "max-w-3xl mx-auto space-y-4" : "space-y-3")}>
          {/* Info Banner Minimalis */}
          <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <i className="fa-solid fa-sliders text-xs"></i>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-black text-indigo-950 uppercase tracking-wider truncate">
                  Tombol &amp; Dompet Aplikasi
                </p>
                <p className="text-[9px] font-bold text-indigo-700 leading-snug">
                  Urutan #1–#4 tampil di depan form kasir; selebihnya masuk Lainnya. Ketuk Edit untuk ubah nama, ikon &amp; opsi.
                </p>
              </div>
            </div>
          </div>

          {/* 3 Pilihan Kategori (Klik Buka Popup) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs divide-y divide-slate-100 overflow-hidden">
            {/* 1. Dompet Aplikasi */}
            <button
              type="button"
              onClick={() => setActiveTombolGroupModal('wallet')}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-emerald-50/40 active:bg-emerald-50/70 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center text-sm shrink-0">
                  <i className="fa-solid fa-wallet"></i>
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-[13px] font-black text-slate-800 uppercase tracking-wide truncate">
                    Dompet Aplikasi ({enabledTempChannels.length}/10)
                  </h4>
                  <p className="text-[9.5px] text-slate-400 font-bold mt-0.5 truncate">
                    Geser ▲ ▼ untuk atur posisi #1–#4 Utama
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[9px] font-black">
                  {visibleTempOrderIds.length} Tampil
                </span>
                <i className="fa-solid fa-chevron-right text-xs text-slate-400"></i>
              </div>
            </button>

            {/* 2. Mode Layanan Utama */}
            <button
              type="button"
              onClick={() => setActiveTombolGroupModal('mode')}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-blue-50/40 active:bg-blue-50/70 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center text-sm shrink-0">
                  <i className="fa-solid fa-layer-group"></i>
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-[13px] font-black text-slate-800 uppercase tracking-wide truncate">
                    Mode Layanan Utama ({MODE_LAYANAN_DEFS.length} Mode)
                  </h4>
                  <p className="text-[9.5px] text-slate-400 font-bold mt-0.5 truncate">
                    Fungsi tetap
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[9px] font-black">
                  4 Mode
                </span>
                <i className="fa-solid fa-chevron-right text-xs text-slate-400"></i>
              </div>
            </button>

            {/* 3. Sumber Tarik Tunai */}
            <button
              type="button"
              onClick={() => setActiveTombolGroupModal('tarik')}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-purple-50/40 active:bg-purple-50/70 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-purple-50 border border-purple-200 text-purple-600 flex items-center justify-center text-sm shrink-0">
                  <i className="fa-solid fa-money-bill-transfer"></i>
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-[13px] font-black text-slate-800 uppercase tracking-wide truncate">
                    Sumber Tarik Tunai ({tempTarikSources.length} Sumber)
                  </h4>
                  <p className="text-[9.5px] text-slate-400 font-bold mt-0.5 truncate">
                    Urutan &amp; Tampil
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 text-[9px] font-black">
                  {tempTarikSources.filter(s => !s.hidden).length}/5 Tampil
                </span>
                <i className="fa-solid fa-chevron-right text-xs text-slate-400"></i>
              </div>
            </button>
          </div>

          {/* Footer Bar: Info Auto Sync & Reset Default di bawah 3 kartu */}
          <div className="bg-white px-3.5 py-3 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between gap-2.5 flex-wrap">
            <span className="text-[9.5px] font-bold text-slate-500 flex items-center gap-1.5">
              <i className="fa-solid fa-cloud-check text-emerald-600"></i>
              Semua perubahan langsung tersimpan &amp; sinkron ke kasir.
            </span>
            <button
              type="button"
              disabled={isSavingLabels}
              onClick={handleResetCustomLabels}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-[9.5px] font-black uppercase tracking-wider cursor-pointer transition-all shrink-0"
            >
              <i className="fa-solid fa-rotate-left mr-1"></i> Reset Default
            </button>
          </div>
        </div>

        {/* POPUP DAFTAR PER KATEGORI (PORTAL Z-9999) */}
        {activeTombolGroupModal && createPortal(
          <div
            onClick={() => setActiveTombolGroupModal(null)}
            className="fixed inset-0 z-[9999] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="bg-white w-full max-w-lg max-h-[88vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-slate-100 animate-in zoom-in-95 text-left"
            >
              {/* Header Popup Daftar */}
              <div className={cn(
                "px-5 py-3.5 text-white flex items-center justify-between gap-2 shrink-0",
                activeTombolGroupModal === 'wallet'
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600"
                  : activeTombolGroupModal === 'mode'
                    ? "bg-gradient-to-r from-blue-600 to-indigo-600"
                    : "bg-gradient-to-r from-purple-600 to-indigo-600"
              )}>
                <div className="min-w-0">
                  <h3 className="text-sm font-black uppercase tracking-wide truncate">
                    {activeTombolGroupModal === 'wallet'
                      ? `Dompet Aplikasi (${enabledTempChannels.length}/10)`
                      : activeTombolGroupModal === 'mode'
                        ? 'Mode Layanan Utama (4 Mode)'
                        : 'Sumber Tarik Tunai (5 Sumber)'}
                  </h3>
                  <p className="text-[10px] text-white/85 font-bold mt-0.5 truncate">
                    {activeTombolGroupModal === 'wallet'
                      ? 'Geser ▲ ▼ untuk atur posisi #1–#4 Utama'
                      : activeTombolGroupModal === 'mode'
                        ? 'Ketuk Edit untuk ubah nama tampilan'
                        : 'Geser ▲ ▼ atau ketuk Edit untuk ubah nama & tampil'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {activeTombolGroupModal === 'wallet' && unusedExtraChannels.length > 0 && (
                    <button
                      type="button"
                      onClick={handleOpenAddExtraWallet}
                      className="px-2.5 py-1.5 rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs cursor-pointer"
                    >
                      <i className="fa-solid fa-plus text-[9px]"></i>
                      <span>Tambah ({unusedExtraChannels.length})</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveTombolGroupModal(null)}
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
                  >
                    <i className="fa-solid fa-xmark text-sm"></i>
                  </button>
                </div>
              </div>

              {/* Body Popup Daftar */}
              <div className="flex-1 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
                {activeTombolGroupModal === 'wallet' && enabledTempChannels.map((slot, idx) => {
                  const visibleIdx = visibleTempOrderIds.indexOf(slot.id)
                  const isMainFront = visibleIdx >= 0 && visibleIdx < 4
                  const displayName = (tempLabels[slot.id] !== undefined && String(tempLabels[slot.id]).trim() !== '')
                    ? String(tempLabels[slot.id])
                    : slot.label

                  return (
                    <div
                      key={slot.id}
                      className={cn(
                        "px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors",
                        slot.hidden ? "bg-rose-50/35" : "hover:bg-slate-50/80"
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <div className="flex flex-col gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0 || isSavingLabels}
                            onClick={() => moveSlotOrder(slot.id, -1)}
                            className="w-5 h-4 rounded bg-slate-50 border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-25 flex items-center justify-center text-[7px] cursor-pointer"
                          >
                            <i className="fa-solid fa-chevron-up"></i>
                          </button>
                          <button
                            type="button"
                            disabled={idx === enabledTempChannels.length - 1 || isSavingLabels}
                            onClick={() => moveSlotOrder(slot.id, 1)}
                            className="w-5 h-4 rounded bg-slate-50 border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-25 flex items-center justify-center text-[7px] cursor-pointer"
                          >
                            <i className="fa-solid fa-chevron-down"></i>
                          </button>
                        </div>

                        <div
                          className={cn(
                            "w-8 h-8 rounded-xl border flex items-center justify-center text-xs shrink-0",
                            slot.hidden
                              ? "bg-rose-50 border-rose-200 text-rose-400"
                              : isMainFront
                                ? "bg-emerald-50 border-emerald-200 text-emerald-600"
                                : "bg-slate-100 border-slate-200 text-slate-600"
                          )}
                        >
                          <i className={cn("fa-solid", slot.icon || 'fa-wallet')}></i>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={cn("text-xs font-black truncate", slot.hidden ? "text-rose-500 line-through" : "text-slate-800")}>
                              {displayName}
                            </span>
                            {!slot.hidden ? (
                              <span
                                className={cn(
                                  "text-[7.5px] font-black uppercase px-1.5 py-0.2 rounded-full tracking-wider shrink-0",
                                  isMainFront ? "bg-emerald-100 text-emerald-700" : "bg-indigo-50 text-indigo-600"
                                )}
                              >
                                {isMainFront ? `Utama #${visibleIdx + 1}` : `Lainnya #${visibleIdx + 1}`}
                              </span>
                            ) : (
                              <span className="text-[7.5px] font-black uppercase px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-600 shrink-0">
                                Sembunyi
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 text-[8.5px] font-bold text-slate-400 mt-0.5 truncate">
                            <span>ID: {slot.id}</span>
                            <span>•</span>
                            <span>{slot.type === 'PPOB' ? 'PPOB' : 'Transfer'}</span>
                            {slot.autoAdminEnabled && (
                              <>
                                <span>•</span>
                                <span className="text-emerald-600">Admin Auto</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setShowIconDropdown(false)
                          setTombolEditModal({
                            kind: 'wallet',
                            mode: 'edit',
                            id: slot.id,
                            label: displayName,
                            type: slot.type,
                            icon: slot.icon || 'fa-wallet',
                            hidden: slot.hidden,
                            autoAdminEnabled: slot.autoAdminEnabled,
                            isExtraSlot: slot.isExtraSlot,
                            defaultLabel: DEFAULT_WALLET_SLOTS[slot.id].label
                          })
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-emerald-600 text-slate-700 hover:text-white border border-slate-200 hover:border-emerald-600 text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1 transition-all shrink-0 cursor-pointer"
                      >
                        <i className="fa-solid fa-pen text-[8.5px]"></i>
                        <span>Edit</span>
                      </button>
                    </div>
                  )
                })}

                {activeTombolGroupModal === 'mode' && MODE_LAYANAN_DEFS.map(item => {
                  const displayName = getModeDisplayLabel(item.id, tempLabels)
                  return (
                    <div key={item.id} className="px-4 py-3 flex items-center justify-between gap-2 hover:bg-slate-50/80 transition-colors">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="w-8 h-8 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center text-xs shrink-0">
                          <i className={cn("fa-solid", item.icon)}></i>
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-black text-slate-800 block truncate">{displayName}</span>
                          <span className="text-[8.5px] font-bold text-slate-400 block truncate">
                            ID: {item.id} • {item.fungsiSummary}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowIconDropdown(false)
                          setTombolEditModal({
                            kind: 'mode',
                            id: item.id,
                            label: displayName,
                            icon: item.icon,
                            fungsiSummary: item.fungsiSummary,
                            defaultLabel: item.defaultLabel
                          })
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-600 text-slate-700 hover:text-white border border-slate-200 hover:border-blue-600 text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1 transition-all shrink-0 cursor-pointer"
                      >
                        <i className="fa-solid fa-pen text-[8.5px]"></i>
                        <span>Edit</span>
                      </button>
                    </div>
                  )
                })}

                {activeTombolGroupModal === 'tarik' && tempTarikSources.map((slot, idx) => {
                  const displayName = (tempLabels[slot.legacyKey] !== undefined && String(tempLabels[slot.legacyKey]).trim() !== '')
                    ? String(tempLabels[slot.legacyKey])
                    : slot.label
                  return (
                    <div
                      key={slot.id}
                      className={cn(
                        "px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors",
                        slot.hidden ? "bg-rose-50/35" : "hover:bg-slate-50/80"
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <div className="flex flex-col gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0 || isSavingLabels}
                            onClick={() => moveTarikSlotOrder(slot.id, -1)}
                            className="w-5 h-4 rounded bg-slate-50 border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-25 flex items-center justify-center text-[7px] cursor-pointer"
                          >
                            <i className="fa-solid fa-chevron-up"></i>
                          </button>
                          <button
                            type="button"
                            disabled={idx === tempTarikSources.length - 1 || isSavingLabels}
                            onClick={() => moveTarikSlotOrder(slot.id, 1)}
                            className="w-5 h-4 rounded bg-slate-50 border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-25 flex items-center justify-center text-[7px] cursor-pointer"
                          >
                            <i className="fa-solid fa-chevron-down"></i>
                          </button>
                        </div>

                        <div className={cn(
                          "w-8 h-8 rounded-xl border flex items-center justify-center text-xs shrink-0",
                          slot.hidden ? "bg-rose-50 border-rose-200 text-rose-400" : "bg-purple-50 border-purple-200 text-purple-600"
                        )}>
                          <i className={cn("fa-solid", slot.icon)}></i>
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={cn("text-xs font-black truncate", slot.hidden ? "text-rose-500 line-through" : "text-slate-800")}>
                              {displayName}
                            </span>
                            {slot.hidden && (
                              <span className="text-[7.5px] font-black uppercase px-1.5 py-0.2 rounded-full bg-rose-100 text-rose-600">
                                Sembunyi
                              </span>
                            )}
                          </div>
                          <span className="text-[8.5px] font-bold text-slate-400 block truncate">
                            ID: {slot.id} • Bawaan: {DEFAULT_TARIK_SLOTS[slot.id].label}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setShowIconDropdown(false)
                          setTombolEditModal({
                            kind: 'tarik',
                            id: slot.id,
                            label: displayName,
                            icon: slot.icon,
                            hidden: slot.hidden,
                            defaultLabel: DEFAULT_TARIK_SLOTS[slot.id].label
                          })
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-purple-600 text-slate-700 hover:text-white border border-slate-200 hover:border-purple-600 text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1 transition-all shrink-0 cursor-pointer"
                      >
                        <i className="fa-solid fa-pen text-[8.5px]"></i>
                        <span>Edit</span>
                      </button>
                    </div>
                  )
                })}
              </div>

              <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTombolGroupModal(null)}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-black uppercase tracking-wider cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* POPUP EDIT / TAMBAH DOMPET & TOMBOL (PORTAL Z-10000 di atas Popup Daftar) */}
        {tombolEditModal && createPortal(
          <div
            onClick={() => {
              if (!isSavingLabels) {
                setTombolEditModal(null)
                setShowIconDropdown(false)
              }
            }}
            className="fixed inset-0 z-[10000] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="bg-white w-full max-w-md max-h-[88vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-slate-100 animate-in zoom-in-95 text-left"
            >
              {/* Header Modal */}
              <div className={cn(
                "px-5 py-3.5 text-white flex items-center justify-between gap-2 shrink-0",
                tombolEditModal.kind === 'wallet'
                  ? "bg-gradient-to-r from-emerald-600 to-teal-600"
                  : tombolEditModal.kind === 'mode'
                    ? "bg-gradient-to-r from-blue-600 to-indigo-600"
                    : "bg-gradient-to-r from-purple-600 to-indigo-600"
              )}>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[8.5px] font-black uppercase px-2 py-0.5 rounded-full bg-white/20 tracking-wider">
                      ID: {tombolEditModal.id}
                    </span>
                  </div>
                  <h3 className="text-sm font-black uppercase tracking-wide mt-1 truncate">
                    {tombolEditModal.kind === 'wallet'
                      ? (tombolEditModal.mode === 'add' ? 'Tambah Dompet Baru' : 'Edit Dompet Aplikasi')
                      : tombolEditModal.kind === 'mode'
                        ? 'Edit Mode Layanan'
                        : 'Edit Sumber Tarik Tunai'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTombolEditModal(null)
                    setShowIconDropdown(false)
                  }}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                >
                  <i className="fa-solid fa-xmark text-sm"></i>
                </button>
              </div>

              {/* Body Modal */}
              <div className="p-4 sm:p-5 space-y-4 overflow-y-auto custom-scrollbar">
                {/* Input Nama Tampilan + Dropdown Ikon (Opsi 1A) */}
                <div>
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1.5">
                    Nama Tampilan di Layar
                  </label>
                  <div className="flex items-center gap-2 relative">
                    {tombolEditModal.kind === 'wallet' ? (
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() => setShowIconDropdown(v => !v)}
                          className="h-10 px-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-indigo-600 flex items-center gap-1.5 cursor-pointer transition-all"
                          title="Pilih Ikon Dompet"
                        >
                          <i className={cn("fa-solid text-sm", tombolEditModal.icon)}></i>
                          <i className={cn("fa-solid fa-chevron-down text-[9px] text-slate-400 transition-transform", showIconDropdown && "rotate-180")}></i>
                        </button>

                        {showIconDropdown && (
                          <div className="absolute left-0 top-11 z-20 p-2 rounded-2xl bg-white border border-slate-200 shadow-xl grid grid-cols-5 gap-1.5 w-52 animate-in fade-in duration-100">
                            {SLOT_ICON_CHOICES.map(ic => (
                              <button
                                key={ic}
                                type="button"
                                onClick={() => {
                                  setTombolEditModal(prev => prev && prev.kind === 'wallet' ? { ...prev, icon: ic } : prev)
                                  setShowIconDropdown(false)
                                }}
                                className={cn(
                                  "w-8 h-8 rounded-xl border flex items-center justify-center text-xs cursor-pointer transition-all",
                                  tombolEditModal.icon === ic
                                    ? "bg-indigo-600 border-indigo-600 text-white shadow-xs"
                                    : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                                )}
                              >
                                <i className={cn("fa-solid", ic)}></i>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="w-10 h-10 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 flex items-center justify-center shrink-0">
                        <i className={cn("fa-solid text-sm", tombolEditModal.icon)}></i>
                      </div>
                    )}

                    <input
                      type="text"
                      autoFocus
                      value={tombolEditModal.label}
                      onChange={e => setTombolEditModal(prev => prev ? { ...prev, label: e.target.value } : null)}
                      placeholder={tombolEditModal.defaultLabel}
                      className="flex-1 min-w-0 h-10 text-xs sm:text-sm font-black px-3 rounded-xl border border-slate-200 bg-white focus:border-emerald-500 text-slate-900 outline-none"
                    />
                  </div>
                  <p className="text-[9px] font-bold text-slate-400 mt-1">
                    Nama bawaan: {tombolEditModal.defaultLabel}
                    {tombolEditModal.kind === 'mode' ? ` • Fungsi: ${tombolEditModal.fungsiSummary}` : ''}
                  </p>
                </div>

                {/* Opsi Khusus Dompet Aplikasi */}
                {tombolEditModal.kind === 'wallet' && (
                  <>
                    <div>
                      <label className="text-[10px] font-black text-slate-500 uppercase tracking-wider block mb-1.5">
                        Tipe Input Transaksi
                      </label>
                      <select
                        value={tombolEditModal.type}
                        onChange={e => {
                          const nextType = (e.target.value === 'PPOB' ? 'PPOB' : 'TRANSFER') as WalletAppType
                          setTombolEditModal(prev => prev && prev.kind === 'wallet' ? { ...prev, type: nextType } : prev)
                        }}
                        className="w-full text-xs font-black px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 outline-none focus:border-emerald-500"
                      >
                        <option value="TRANSFER">Transfer / E-Wallet (Nominal + Admin)</option>
                        <option value="PPOB">PPOB / Server Pulsa (Modal + Jual)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      {/* Toggle Admin Bertingkat */}
                      <button
                        type="button"
                        onClick={() => setTombolEditModal(prev => prev && prev.kind === 'wallet' ? { ...prev, autoAdminEnabled: !prev.autoAdminEnabled } : prev)}
                        className={cn(
                          "p-3 rounded-2xl border text-left transition-all cursor-pointer active:scale-98",
                          tombolEditModal.autoAdminEnabled
                            ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                            : "bg-slate-50 border-slate-200 text-slate-500"
                        )}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[9px] font-black uppercase tracking-wider">Admin Bertingkat</span>
                          <i className={cn("fa-solid text-sm", tombolEditModal.autoAdminEnabled ? "fa-toggle-on text-emerald-600" : "fa-toggle-off text-slate-400")}></i>
                        </div>
                        <span className="text-xs font-black block">
                          {tombolEditModal.autoAdminEnabled ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </button>

                      {/* Toggle Tampil / Sembunyi */}
                      <button
                        type="button"
                        onClick={() => setTombolEditModal(prev => prev && prev.kind === 'wallet' ? { ...prev, hidden: !prev.hidden } : prev)}
                        className={cn(
                          "p-3 rounded-2xl border text-left transition-all cursor-pointer active:scale-98",
                          !tombolEditModal.hidden
                            ? "bg-blue-50 border-blue-300 text-blue-800"
                            : "bg-rose-50 border-rose-300 text-rose-700"
                        )}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-[9px] font-black uppercase tracking-wider">Status Tampil</span>
                          <i className={cn("fa-solid text-xs", !tombolEditModal.hidden ? "fa-eye text-blue-600" : "fa-eye-slash text-rose-500")}></i>
                        </div>
                        <span className="text-xs font-black block">
                          {!tombolEditModal.hidden ? 'Ditampilkan' : 'Disembunyikan'}
                        </span>
                      </button>
                    </div>
                  </>
                )}

                {/* Opsi Tampil/Sembunyi Sumber Tarik Tunai */}
                {tombolEditModal.kind === 'tarik' && (
                  <button
                    type="button"
                    onClick={() => setTombolEditModal(prev => prev && prev.kind === 'tarik' ? { ...prev, hidden: !prev.hidden } : prev)}
                    className={cn(
                      "w-full p-3 rounded-2xl border flex items-center justify-between transition-all cursor-pointer",
                      !tombolEditModal.hidden
                        ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                        : "bg-rose-50 border-rose-300 text-rose-700"
                    )}
                  >
                    <div className="text-left">
                      <span className="text-[9px] font-black uppercase tracking-wider block">Status di Form Tarik Tunai</span>
                      <span className="text-xs font-black">
                        {!tombolEditModal.hidden ? 'Tampilkan di pilihan sumber' : 'Sembunyikan dari pilihan'}
                      </span>
                    </div>
                    <i className={cn("fa-solid text-base", !tombolEditModal.hidden ? "fa-eye text-emerald-600" : "fa-eye-slash text-rose-500")}></i>
                  </button>
                )}
              </div>

              {/* Footer Modal */}
              <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
                {tombolEditModal.kind === 'wallet' && tombolEditModal.mode === 'edit' && tombolEditModal.isExtraSlot ? (
                  <button
                    type="button"
                    disabled={isSavingLabels}
                    onClick={handleDeleteExtraWalletInModal}
                    className="px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-100 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 cursor-pointer transition-all"
                  >
                    <i className="fa-solid fa-trash-can"></i>
                    <span>Hapus</span>
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isSavingLabels}
                    onClick={() => {
                      setTombolEditModal(null)
                      setShowIconDropdown(false)
                    }}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-200 transition-all cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={isSavingLabels}
                    onClick={handleSaveTombolModal}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider shadow-sm flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                  >
                    {isSavingLabels ? (
                      <><i className="fa-solid fa-spinner fa-spin"></i> Menyimpan...</>
                    ) : (
                      <><i className="fa-solid fa-check"></i> {tombolEditModal.kind === 'wallet' && tombolEditModal.mode === 'add' ? 'Tambahkan' : 'Simpan'}</>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
    )
  }

  const renderAdminRulesSection = (isPcLayout: boolean) => {
    const standardEntry = getExplicitAdminEntry(STANDARD_ADMIN_KEY)
    const selectedChannel = enabledWalletChannels.find(c => c.id === formAdminKategori)
    const isSelectedDisabledStd = Boolean(selectedChannel && (adminRules as any)[`__DISABLE_STANDARD_${selectedChannel.id}`])

    const categoryOptions: {
      key: string
      label: string
      sub: string
      icon: string
      badgeText?: string
      muted?: boolean
    }[] = [
      {
        key: STANDARD_ADMIN_KEY,
        label: 'Aturan Standar',
        sub: 'Berlaku semua Transfer',
        icon: 'fa-globe',
        badgeText: standardEntry.rules.length > 0 ? `${standardEntry.rules.length}` : '0'
      },
      ...enabledWalletChannels.map(ch => {
        const entry = getExplicitAdminEntry(ch.id)
        const stdOff = Boolean((adminRules as any)[`__DISABLE_STANDARD_${ch.id}`])
        let badge = 'Standar'
        if (!ch.autoAdminEnabled) badge = 'Off'
        else if (entry.rules.length > 0) badge = `${entry.rules.length}`
        else if (stdOff) badge = '0'
        return {
          key: ch.id,
          label: ch.label,
          sub: ch.type === 'PPOB' ? 'PPOB / Pulsa' : 'Transfer / Dompet',
          icon: ch.icon || 'fa-wallet',
          badgeText: badge,
          muted: !ch.autoAdminEnabled
        }
      }),
      {
        key: 'TARIK',
        label: String(customLabels['TARIK'] || 'Tarik Tunai'),
        sub: 'Tarik Tunai',
        icon: 'fa-money-bill-transfer',
        badgeText: `${getExplicitAdminEntry('TARIK').rules.length}`
      }
    ]

    const activeTargetOpt = categoryOptions.find(o => o.key === formAdminKategori) || categoryOptions[0]
    const activeTargetRules = getExplicitAdminEntry(formAdminKategori).rules

    return (
      <div className={cn(isPcLayout ? "flex-grow overflow-y-auto p-8 animate-in fade-in duration-300 scrollbar-thin" : "px-1.5 pb-24 space-y-3 animate-in fade-in duration-300")}>
        <div className={cn(isPcLayout ? "max-w-3xl mx-auto space-y-4" : "space-y-3")}>
          {/* Bar Pilih Target Aturan Dropdown Popup (Opsi 1A) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <i className="fa-solid fa-percent text-emerald-600"></i> Target Biaya Admin
              </span>
              <span className="text-[9px] font-bold text-slate-400">Pilih untuk melihat / edit tingkatan</span>
            </div>

            <button
              type="button"
              onClick={() => setShowAdminTargetDropdown(true)}
              className="w-full px-3 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50/45 hover:bg-emerald-50 text-left flex items-center justify-between gap-2 transition-all active:scale-[0.99] cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center text-xs shrink-0 shadow-2xs">
                  <i className={cn("fa-solid", activeTargetOpt.icon)}></i>
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-black text-slate-800 block truncate uppercase">
                    {activeTargetOpt.label}
                  </span>
                  <span className="text-[9px] font-bold text-slate-500 block truncate">
                    {activeTargetOpt.sub}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-black">
                  {activeTargetOpt.badgeText}
                </span>
                <i className="fa-solid fa-chevron-down text-xs text-emerald-600"></i>
              </div>
            </button>

            {/* Strip Status Target Terpilih */}
            {formAdminKategori === STANDARD_ADMIN_KEY ? (
              <div className="px-3 py-2 rounded-xl bg-blue-50/80 border border-blue-200/80 text-[9.5px] font-bold text-blue-900 flex items-center gap-2">
                <i className="fa-solid fa-circle-info text-blue-600 shrink-0"></i>
                <span>Aturan Standar berlaku otomatis untuk semua dompet Transfer yang belum punya tarif khusus.</span>
              </div>
            ) : selectedChannel && !selectedChannel.autoAdminEnabled ? (
              <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[9.5px] font-bold text-amber-900">
                  Admin Bertingkat untuk <b>{selectedChannel.label}</b> sedang nonaktif.
                </span>
                <button
                  type="button"
                  onClick={() => handleQuickEnableAutoAdmin(selectedChannel.id)}
                  className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[9px] font-black uppercase tracking-wider cursor-pointer shrink-0"
                >
                  Aktifkan Sekarang
                </button>
              </div>
            ) : selectedChannel && selectedChannel.autoAdminEnabled ? (
              <label className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-[9.5px] font-bold text-slate-600">
                  Ikuti Aturan Standar jika belum ada tarif khusus
                </span>
                <input
                  type="checkbox"
                  checked={!isSelectedDisabledStd}
                  onChange={() => handleToggleStandardFallback(selectedChannel.id)}
                  className="w-4 h-4 accent-emerald-600 cursor-pointer shrink-0"
                />
              </label>
            ) : null}
          </div>

          {/* Daftar Tingkatan Target Terpilih (Opsi A) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-3.5 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h4 className="text-[11px] font-black text-slate-800 uppercase tracking-wider truncate">
                  Tarif {activeTargetOpt.label} ({activeTargetRules.length} Tingkat)
                </h4>
                <p className="text-[8.5px] font-bold text-slate-400">
                  {activeTargetRules.length > 0
                    ? 'Rentang nominal dan biaya admin otomatis'
                    : 'Belum ada tarif khusus untuk target ini'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingAdminRule(null)
                  setFormAdminMax('')
                  setFormAdminFee('')
                  setShowAdminRuleModal(true)
                }}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs active:scale-95 shrink-0 cursor-pointer"
              >
                <i className="fa-solid fa-plus text-[9px]"></i> Tambah
              </button>
            </div>

            {activeTargetRules.length === 0 ? (
              <div className="py-8 px-4 text-center">
                <i className="fa-solid fa-layer-group text-slate-300 text-2xl mb-1.5"></i>
                <p className="text-[10.5px] font-black text-slate-500 uppercase">Belum Ada Tingkatan Khusus</p>
                <p className="text-[9px] font-medium text-slate-400 mt-0.5">
                  {selectedChannel && selectedChannel.autoAdminEnabled && !isSelectedDisabledStd
                    ? 'Saat ini memakai Aturan Standar. Tekan + Tambah jika ingin tarif khusus.'
                    : 'Tekan + Tambah di kanan atas untuk membuat tingkatan baru.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {activeTargetRules.map((r, idx) => (
                  <div key={`${activeTargetOpt.key}_${r.max}`} className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50/80 transition-colors">
                    <div className="min-w-0 flex-1">
                      <span className="text-[9px] font-black text-slate-400 uppercase block">
                        Tingkat #{idx + 1}
                      </span>
                      <p className="text-xs font-black text-slate-800 tabular-nums">
                        {idx === 0 ? '0' : (activeTargetRules[idx - 1].max + 1).toLocaleString('id-ID')} – {r.max.toLocaleString('id-ID')}
                      </p>
                    </div>

                    <div className="text-right pr-1 shrink-0">
                      <span className="text-[8.5px] font-bold text-slate-400 block">Biaya Admin</span>
                      <span className="text-xs sm:text-sm font-black text-emerald-600 tabular-nums">
                        Rp {r.admin.toLocaleString('id-ID')}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditAdminRule(activeTargetOpt.key, r)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-600 text-slate-700 hover:text-white border border-slate-200 hover:border-blue-600 text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer"
                      >
                        <i className="fa-solid fa-pen text-[8.5px]"></i>
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAdminRule(activeTargetOpt.key, r.max)}
                        className="w-7 h-7 rounded-xl bg-slate-100 hover:bg-rose-100 text-slate-400 hover:text-rose-600 flex items-center justify-center transition-all cursor-pointer"
                        title="Hapus tingkatan"
                      >
                        <i className="fa-solid fa-xmark text-xs"></i>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Popup Dropdown Pilih Target Biaya Admin (Portal z-[9999]) */}
        {showAdminTargetDropdown && createPortal(
          <div
            onClick={() => setShowAdminTargetDropdown(false)}
            className="fixed inset-0 z-[9999] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="bg-white w-full max-w-md max-h-[84vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-slate-100 animate-in zoom-in-95 text-left"
            >
              <div className="bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wide">Pilih Target Biaya Admin</h3>
                  <p className="text-[10px] text-emerald-100 font-bold mt-0.5">Lihat seluruh target &amp; jumlah tingkatan admin</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdminTargetDropdown(false)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <i className="fa-solid fa-xmark text-sm"></i>
                </button>
              </div>

              <div className="p-2.5 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
                {categoryOptions.map(opt => {
                  const isSel = formAdminKategori === opt.key
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        setFormAdminKategori(opt.key)
                        setEditingAdminRule(null)
                        setShowAdminTargetDropdown(false)
                      }}
                      className={cn(
                        "w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer",
                        isSel ? "bg-emerald-50 text-emerald-950" : opt.muted ? "text-slate-400 hover:bg-slate-50" : "hover:bg-slate-50 text-slate-800"
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={cn(
                          "w-8 h-8 rounded-xl border flex items-center justify-center text-xs shrink-0",
                          isSel ? "bg-emerald-600 border-emerald-600 text-white" : "bg-slate-50 border-slate-200 text-slate-500"
                        )}>
                          <i className={cn("fa-solid", opt.icon)}></i>
                        </div>
                        <div className="min-w-0">
                          <span className="text-xs font-black block truncate uppercase">{opt.label}</span>
                          <span className="text-[9px] font-bold text-slate-400 block truncate">{opt.sub}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={cn(
                          "px-2 py-0.5 rounded-full text-[9.5px] font-black",
                          isSel ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"
                        )}>
                          {opt.badgeText}
                        </span>
                        {isSel && <i className="fa-solid fa-circle-check text-emerald-600 text-sm"></i>}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Popup Tambah / Edit Aturan Admin (Portal z-[9999]) */}
        {showAdminRuleModal && createPortal(
          <div
            onClick={() => setShowAdminRuleModal(false)}
            className="fixed inset-0 z-[9999] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-slate-100 animate-in zoom-in-95 text-left"
            >
              <div className="bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-3.5 text-white flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-[8.5px] font-black uppercase px-2 py-0.5 rounded-full bg-white/20 tracking-wider">
                    Target: {activeTargetOpt.label}
                  </span>
                  <h3 className="text-sm font-black uppercase tracking-wide mt-1 truncate">
                    {editingAdminRule ? 'Edit / Revisi Tingkat Admin' : 'Tambah Tingkat Admin'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAdminRuleModal(false)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <i className="fa-solid fa-xmark text-sm"></i>
                </button>
              </div>

              <div className="p-4 sm:p-5 space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-black text-slate-600 mb-1.5 uppercase tracking-wider">
                      Nominal Max (Rp)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      autoFocus
                      placeholder="Contoh: 50.000"
                      value={formAdminMax}
                      onChange={e => setFormAdminMax(formatInputRupiah(e.target.value))}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          document.getElementById('admin-modal-fee')?.focus()
                        }
                      }}
                      onFocus={e => e.target.select()}
                      className="w-full text-sm font-black px-3 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-emerald-500 text-slate-900 outline-none tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-600 mb-1.5 uppercase tracking-wider">
                      Biaya Admin (Rp)
                    </label>
                    <input
                      id="admin-modal-fee"
                      type="text"
                      inputMode="numeric"
                      placeholder="Contoh: 2.000"
                      value={formAdminFee}
                      onChange={e => setFormAdminFee(formatInputRupiah(e.target.value))}
                      onKeyDown={e => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleSimpanAdminRule()
                        }
                      }}
                      onFocus={e => e.target.select()}
                      className="w-full text-sm font-black px-3 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-emerald-500 text-slate-900 outline-none tabular-nums"
                    />
                  </div>
                </div>
                <p className="text-[9.5px] font-bold text-slate-400 leading-snug">
                  Transaksi s/d nominal max di atas otomatis dikenakan biaya admin tersebut.
                </p>
              </div>

              <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdminRuleModal(false)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-200 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSimpanAdminRule}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black uppercase tracking-wider shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <i className="fa-solid fa-check"></i> Simpan Aturan
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
    )
  }

  const renderTeksOtoSection = (isPcLayout: boolean) => {
    const cleanPresets = props.presets.filter(p => p && !p.id?.startsWith('_'))
    const allCategories = Array.from(new Set([
      ...presetCategoryOptions,
      ...cleanPresets.map(p => p.kategori || 'Order Kuota')
    ]))
    const q = presetSearch.trim().toLowerCase()

    const visibleCategories = allCategories.filter(kat => {
      if (presetFilterKat !== 'ALL' && kat !== presetFilterKat) return false
      const items = cleanPresets.filter(p =>
        (p.kategori || 'Order Kuota') === kat &&
        (!q || (p.keterangan || '').toLowerCase().includes(q) || kat.toLowerCase().includes(q))
      )
      return items.length > 0
    })

    const modalProfitPreview = parseNominal(formJual) - parseNominal(formModal)

    return (
      <div className={cn(isPcLayout ? "flex-grow overflow-y-auto p-8 animate-in fade-in duration-300 scrollbar-thin" : "px-1.5 pb-24 space-y-3 animate-in fade-in duration-300")}>
        <div className={cn(isPcLayout ? "max-w-3xl mx-auto space-y-4" : "space-y-3")}>
          {/* Bar Pencarian + Tambah Preset + Filter Kategori */}
          <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <i className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
                <input
                  type="text"
                  value={presetSearch}
                  onChange={e => setPresetSearch(e.target.value)}
                  placeholder="Cari preset kata kunci / produk..."
                  className="w-full pl-8 pr-7 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-bold text-slate-800 outline-none focus:border-purple-500 transition-all"
                />
                {presetSearch && (
                  <button
                    type="button"
                    onClick={() => setPresetSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                  >
                    <i className="fa-solid fa-xmark"></i>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleImportPresets}
                className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[9.5px] font-black uppercase tracking-wider shrink-0 cursor-pointer"
                title="Import 50+ preset bawaan"
              >
                <i className="fa-solid fa-download"></i>
              </button>

              <button
                type="button"
                onClick={() => {
                  resetForm()
                  if (presetFilterKat !== 'ALL') setFormKategori(presetFilterKat)
                  setShowPresetModal(true)
                }}
                className="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs active:scale-95 shrink-0 cursor-pointer"
              >
                <i className="fa-solid fa-plus text-[9px]"></i> Tambah
              </button>
            </div>

            {/* Dropdown Pilih Kategori Preset (Opsi 1A) */}
            <button
              type="button"
              onClick={() => setShowPresetKatDropdown(true)}
              className="w-full px-3 py-2 rounded-xl border border-purple-200 bg-purple-50/45 hover:bg-purple-50 text-left flex items-center justify-between gap-2 transition-all active:scale-[0.99] cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <i className="fa-solid fa-filter text-purple-600 text-xs shrink-0"></i>
                <span className="text-xs font-black text-slate-800 uppercase truncate">
                  {presetFilterKat === 'ALL' ? 'Semua Kategori Preset' : presetFilterKat}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white text-[9px] font-black">
                  {presetFilterKat === 'ALL'
                    ? cleanPresets.length
                    : cleanPresets.filter(p => (p.kategori || 'Order Kuota') === presetFilterKat).length}
                </span>
                <i className="fa-solid fa-chevron-down text-xs text-purple-600"></i>
              </div>
            </button>
          </div>

          {/* Daftar Preset Minimalis */}
          {visibleCategories.length === 0 ? (
            <div className="py-10 px-4 text-center bg-white rounded-2xl border border-dashed border-slate-200">
              <i className="fa-solid fa-box-open text-2xl text-slate-300 mb-2 block"></i>
              <p className="text-[10.5px] font-black text-slate-500 uppercase">
                {q ? 'Preset tidak ditemukan' : 'Belum ada preset terdaftar'}
              </p>
              <p className="text-[9px] font-medium text-slate-400 mt-0.5">
                {q ? 'Coba kata kunci lain' : 'Tekan + Tambah untuk membuat preset baru'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {visibleCategories.map(kat => {
                const filtered = cleanPresets.filter(p =>
                  (p.kategori || 'Order Kuota') === kat &&
                  (!q || (p.keterangan || '').toLowerCase().includes(q) || kat.toLowerCase().includes(q))
                )
                const isCollapsed = !!collapsedCategories[kat] && !q && presetFilterKat === 'ALL'
                const showPricing = isPpobPresetCategory(kat)

                return (
                  <div key={kat} className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleCategory(kat)}
                      className="w-full px-3.5 py-3 flex items-center justify-between text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-purple-600 shrink-0"></span>
                        <h4 className="text-[11px] font-black text-slate-800 uppercase tracking-wider truncate">{kat}</h4>
                        <span className="text-[8.5px] bg-purple-50 text-purple-700 px-2 py-0.5 rounded-full font-black shrink-0">
                          {filtered.length}
                        </span>
                      </div>
                      <i className={cn("fa-solid text-[10px] text-slate-400 transition-transform", isCollapsed ? "fa-chevron-right" : "fa-chevron-down")}></i>
                    </button>

                    {!isCollapsed && (
                      <div className="divide-y divide-slate-100 border-t border-slate-100">
                        {filtered.map(p => (
                          <div key={p.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50/70 transition-colors">
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-black text-slate-800 truncate">{p.keterangan}</p>
                              {showPricing && (
                                <div className="flex items-center gap-2 text-[9px] font-bold mt-0.5 flex-wrap tabular-nums">
                                  <span className="text-blue-600">Modal: Rp {p.modal.toLocaleString('id-ID')}</span>
                                  <span className="text-slate-300">•</span>
                                  <span className="text-emerald-600">Jual: Rp {p.jual.toLocaleString('id-ID')}</span>
                                  <span className="text-slate-300">•</span>
                                  <span className="text-purple-600">Laba: +Rp {(p.jual - p.modal).toLocaleString('id-ID')}</span>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleEdit(p)}
                                className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-purple-600 text-slate-700 hover:text-white border border-slate-200 hover:border-purple-600 text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1 transition-all cursor-pointer"
                              >
                                <i className="fa-solid fa-pen text-[8.5px]"></i>
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(p.id)}
                                className="w-7 h-7 rounded-xl bg-slate-100 hover:bg-rose-100 text-slate-400 hover:text-rose-600 flex items-center justify-center transition-all cursor-pointer"
                                title="Hapus preset"
                              >
                                <i className="fa-solid fa-xmark text-xs"></i>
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

        {/* Popup Dropdown Pilih Kategori Teks Oto (Portal z-[9999]) */}
        {showPresetKatDropdown && createPortal(
          <div
            onClick={() => setShowPresetKatDropdown(false)}
            className="fixed inset-0 z-[9999] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="bg-white w-full max-w-md max-h-[84vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-slate-100 animate-in zoom-in-95 text-left"
            >
              <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-5 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wide">Pilih Kategori Teks Otomatis</h3>
                  <p className="text-[10px] text-purple-100 font-bold mt-0.5">Lihat seluruh kategori &amp; jumlah preset</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPresetKatDropdown(false)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <i className="fa-solid fa-xmark text-sm"></i>
                </button>
              </div>

              <div className="p-2.5 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    setPresetFilterKat('ALL')
                    setShowPresetKatDropdown(false)
                  }}
                  className={cn(
                    "w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer",
                    presetFilterKat === 'ALL' ? "bg-purple-50 text-purple-950" : "hover:bg-slate-50 text-slate-800"
                  )}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={cn(
                      "w-8 h-8 rounded-xl border flex items-center justify-center text-xs shrink-0",
                      presetFilterKat === 'ALL' ? "bg-purple-600 border-purple-600 text-white" : "bg-slate-50 border-slate-200 text-slate-500"
                    )}>
                      <i className="fa-solid fa-layer-group"></i>
                    </div>
                    <span className="text-xs font-black uppercase">Semua Kategori</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={cn("px-2 py-0.5 rounded-full text-[9.5px] font-black", presetFilterKat === 'ALL' ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-600")}>
                      {cleanPresets.length}
                    </span>
                    {presetFilterKat === 'ALL' && <i className="fa-solid fa-circle-check text-purple-600 text-sm"></i>}
                  </div>
                </button>

                {allCategories.map(kat => {
                  const count = cleanPresets.filter(p => (p.kategori || 'Order Kuota') === kat).length
                  const isActive = presetFilterKat === kat
                  return (
                    <button
                      key={kat}
                      type="button"
                      onClick={() => {
                        setPresetFilterKat(kat)
                        setShowPresetKatDropdown(false)
                      }}
                      className={cn(
                        "w-full px-3 py-2.5 rounded-xl flex items-center justify-between gap-2.5 text-left transition-all cursor-pointer",
                        isActive ? "bg-purple-50 text-purple-950" : "hover:bg-slate-50 text-slate-800"
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className={cn(
                          "w-8 h-8 rounded-xl border flex items-center justify-center text-xs shrink-0",
                          isActive ? "bg-purple-600 border-purple-600 text-white" : "bg-slate-50 border-slate-200 text-slate-500"
                        )}>
                          <i className="fa-solid fa-bolt"></i>
                        </div>
                        <span className="text-xs font-black uppercase truncate">{kat}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={cn("px-2 py-0.5 rounded-full text-[9.5px] font-black", isActive ? "bg-purple-600 text-white" : "bg-slate-100 text-slate-600")}>
                          {count}
                        </span>
                        {isActive && <i className="fa-solid fa-circle-check text-purple-600 text-sm"></i>}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>,
          document.body
        )}

        {/* Popup Tambah / Edit Preset Teks Oto (Portal z-[9999]) */}
        {showPresetModal && createPortal(
          <div
            onClick={() => {
              setShowPresetModal(false)
              resetForm()
            }}
            className="fixed inset-0 z-[9999] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150"
          >
            <div
              onClick={e => e.stopPropagation()}
              className="bg-white w-full max-w-md max-h-[88vh] rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-slate-100 animate-in zoom-in-95 text-left"
            >
              <div className="bg-gradient-to-r from-purple-600 to-indigo-600 px-5 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wide">
                    {editingId ? 'Edit Preset Transaksi' : 'Tambah Preset Baru'}
                  </h3>
                  <p className="text-[10px] text-purple-100 font-bold mt-0.5">
                    Muncul otomatis saat kasir mengetik kata kunci
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowPresetModal(false)
                    resetForm()
                  }}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
                >
                  <i className="fa-solid fa-xmark text-sm"></i>
                </button>
              </div>

              <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto custom-scrollbar">
                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                    Kategori Transaksi
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {presetCategoryOptions.map(kat => (
                      <button
                        key={kat}
                        type="button"
                        onClick={() => setFormKategori(kat)}
                        className={cn(
                          "px-2.5 py-1.5 rounded-xl border text-[9.5px] font-black uppercase tracking-tight transition-all cursor-pointer",
                          formKategori === kat
                            ? "bg-purple-600 border-purple-600 text-white shadow-xs"
                            : "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100"
                        )}
                      >
                        {kat}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1.5">
                    Keterangan / Kata Kunci Produk
                  </label>
                  <input
                    type="text"
                    autoFocus
                    placeholder={isPpobPresetCategory(formKategori) ? 'Contoh: Token Listrik 20k' : 'Contoh: gopay'}
                    value={formKeterangan}
                    onChange={e => setFormKeterangan(e.target.value)}
                    className="w-full text-xs sm:text-sm font-black px-3 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-purple-500 text-slate-900 outline-none"
                  />
                </div>

                {isPpobPresetCategory(formKategori) && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">
                          Modal (Rp)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="0"
                          value={formModal}
                          onChange={e => setFormModal(formatInputRupiah(e.target.value))}
                          className="w-full text-sm font-black px-3 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-purple-500 text-slate-900 outline-none tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">
                          Jual (Rp)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="0"
                          value={formJual}
                          onChange={e => setFormJual(formatInputRupiah(e.target.value))}
                          className="w-full text-sm font-black px-3 py-2.5 rounded-xl border border-slate-200 bg-white focus:border-purple-500 text-slate-900 outline-none tabular-nums"
                        />
                      </div>
                    </div>
                    {(formModal || formJual) && (
                      <div className="px-3 py-1.5 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-between text-[10px] font-black">
                        <span className="text-purple-700 uppercase">Estimasi Laba:</span>
                        <span className={modalProfitPreview >= 0 ? "text-emerald-700" : "text-rose-600"}>
                          {modalProfitPreview >= 0 ? '+' : ''}Rp {modalProfitPreview.toLocaleString('id-ID')}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setShowPresetModal(false)
                    resetForm()
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-200 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSimpan}
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black uppercase tracking-wider shadow-sm flex items-center gap-1.5 cursor-pointer"
                >
                  <i className="fa-solid fa-check"></i> {editingId ? 'Simpan Perubahan' : 'Simpan Preset'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
    )
  }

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
        {activeOtoTab === 'teks' && renderTeksOtoSection(true)}

        {activeOtoTab === 'admin' && renderAdminRulesSection(true)}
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

      <div className={cn("px-2 grid gap-2 mb-4 -mt-3 relative z-20", isOwner ? "grid-cols-2" : "grid-cols-3")}>
        <button onClick={() => setActiveOtoTab('teks')} className={cn("py-2.5 px-2.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs", activeOtoTab === 'teks' ? "bg-[#004A8B] text-white shadow-md" : "bg-white text-slate-600 border border-slate-200")}>
          <i className="fa-solid fa-bolt"></i> Teks Oto
        </button>
        <button onClick={() => setActiveOtoTab('admin')} className={cn("py-2.5 px-2.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs", activeOtoTab === 'admin' ? "bg-[#004A8B] text-white shadow-md" : "bg-white text-slate-600 border border-slate-200")}>
          <i className="fa-solid fa-percent"></i> Biaya Admin
        </button>
        <button onClick={() => setActiveOtoTab('fee')} className={cn("py-2.5 px-2.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs", activeOtoTab === 'fee' ? "bg-[#004A8B] text-white shadow-md" : "bg-white text-slate-600 border border-slate-200")}>
          <i className="fa-solid fa-coins"></i> Fee Aplikasi
        </button>
        {isOwner && (
          <button onClick={() => setActiveOtoTab('tombol')} className={cn("py-2.5 px-2.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs", activeOtoTab === 'tombol' ? "bg-[#004A8B] text-white shadow-md" : "bg-white text-slate-600 border border-slate-200")}>
            <i className="fa-solid fa-sliders"></i> Nama Tombol
          </button>
        )}
      </div>

      {activeOtoTab === 'fee' && renderFeeAplikasiSection(false)}
      {activeOtoTab === 'tombol' && isOwner && renderCustomTombolSection(false)}
      {activeOtoTab === 'teks' && renderTeksOtoSection(false)}

      {activeOtoTab === 'admin' && renderAdminRulesSection(false)}
    </div>
  )
}

export default OtomatisView
