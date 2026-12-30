import React, { useRef, useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { formatInputRupiah, formatRupiah, cn } from '../lib/utils'
import { supabase } from '../lib/supabase'
import { 
  TRANSFER_CHANNELS, 
  ALL_TRANSFER_CHANNEL_IDS,
  DEFAULT_CUSTOM_BUTTON_LABELS, 
  DEFAULT_POPUP_ITEMS,
  DEFAULT_POPUP_LISTS,
  DEFAULT_WALLET_SLOTS,
  DEFAULT_TARIK_SLOTS,
  EXTRA_WALLET_IDS,
  MODE_LAYANAN_DEFS,
  mergePopupListWithDefaults,
  getChannelDisplayLabel, 
  getConfiguredTransferChannels,
  getVisibleTransferChannels,
  getConfiguredTarikSources,
  getVisibleTarikSources,
  getPopupListKeyForChannel,
  isChannelHidden, 
  isChannelPpob,
  getTransactionSystemId, 
  isPpobTx, 
  resolveSystemId,
  resolveTarikSourceId,
  resolveAdminRulesForChannel,
  syncCustomLabelAliases,
  type TransferSystemId,
  type WalletSlotConfig,
  type TarikSlotConfig,
  parseTransactionDetails 
} from '../lib/categoryHelper'

const SUMBER_APLIKASI_BANK = TRANSFER_CHANNELS.map(c => ({
  id: c.id,
  label: c.defaultLabel,
  sub: c.defaultSub,
  icon: c.icon,
  hideKey: c.hideKey
}));

const SUBCATEGORIES = [
  { id: 'TRANSFER_BANK', label: 'TRANSFER\nBANK', icon: 'fa-building-columns', color: 'bg-blue-100 text-blue-600', active: 'bg-[#0066ff] text-white', glow: 'shadow-[0_0_15px_rgba(0,102,255,0.4)]' },
  { id: 'TOPUP_EWALLET', label: 'TOPUP\nEWALLET', icon: 'fa-wallet', color: 'bg-emerald-100 text-emerald-600', active: 'bg-emerald-500 text-white', glow: 'shadow-[0_0_15px_rgba(16,185,129,0.4)]' },
  { id: 'PPOB', label: 'PPOB', icon: 'fa-bolt', color: 'bg-amber-100 text-amber-600', active: 'bg-amber-500 text-white', glow: 'shadow-[0_0_15px_rgba(245,158,11,0.4)]' },
];

const ITEMS = DEFAULT_POPUP_ITEMS;

interface TransactionFormProps {
  onSave: (data: { kategori: string, nominal: string, admin: string, keterangan: string }, options?: { activeTab: string, subTab: string, isAdminNonTunai: boolean, isSplit?: boolean, nonTunaiAmount?: number, tunaiAmount?: number }) => void
  isSaving?: boolean
  presets?: any[]
  onOpenVoucherJualCepat?: () => void
  activeStoreId?: string
  adminRules?: Record<string, any>
  initialMode?: 'DIGITAL' | 'TARIK' | 'AKSESORIS' | 'VOUCHER'
  onModeChange?: (mode: string) => void
  hideModeTabs?: boolean
  hideHeader?: boolean
  lastTx?: any
  onOpenRiwayatDetail?: (tx: any) => void
  isOwner?: boolean
  onOpenTeksOtomatis?: () => void
  walletMode?: boolean
  walletBalances?: Record<string, number>
  onOpenWalletModal?: () => void
  onOpenClosingModal?: () => void
}

const TransactionForm: React.FC<TransactionFormProps> = ({
  onSave, isSaving, presets = [], onOpenVoucherJualCepat, activeStoreId, adminRules, initialMode, onModeChange, hideModeTabs, hideHeader, lastTx, onOpenRiwayatDetail, isOwner, onOpenTeksOtomatis, walletMode = false, walletBalances, onOpenWalletModal, onOpenClosingModal
}) => {
  const userRole = isOwner !== undefined 
    ? (isOwner ? 'owner' : 'kasir') 
    : (localStorage.getItem('alphaPro_role') || 'kasir');
  const isActualOwner = userRole === 'owner';

  const [customLabels, setCustomLabels] = useState<Record<string, any>>(() => {
    try {
      const storeKey = activeStoreId ? `alphaPro_${activeStoreId}_custom_labels` : 'alphaPro_custom_labels';
      const saved = localStorage.getItem(storeKey);
      if (saved) {
        return { ...DEFAULT_CUSTOM_BUTTON_LABELS, ...JSON.parse(saved) };
      }
    } catch (e) {}
    return DEFAULT_CUSTOM_BUTTON_LABELS;
  });

  const [isEditLabelsModalOpen, setIsEditLabelsModalOpen] = useState(false);
  const [tempLabels, setTempLabels] = useState<Record<string, any>>(customLabels);
  const [isSavingLabels, setIsSavingLabels] = useState(false);

  // Sync customLabels dari Presets, Supabase & Realtime per-toko
  useEffect(() => {
    if (!activeStoreId || activeStoreId === 'all') return;

    const storeKey = `alphaPro_${activeStoreId}_custom_labels`;

    // 1. Cek dari presets prop (_CUSTOM_LABELS_) jika tersedia
    const labelPreset = presets?.find((p: any) => p && p.id === '_CUSTOM_LABELS_');
    if (labelPreset && labelPreset.data && typeof labelPreset.data === 'object') {
      const merged = { ...DEFAULT_CUSTOM_BUTTON_LABELS, ...labelPreset.data };
      setCustomLabels(merged);
      setTempLabels(merged);
      localStorage.setItem(storeKey, JSON.stringify(labelPreset.data));
    } else {
      const saved = localStorage.getItem(storeKey);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          const merged = { ...DEFAULT_CUSTOM_BUTTON_LABELS, ...parsed };
          setCustomLabels(merged);
          setTempLabels(merged);
        } catch (e) {}
      }
    }

    // 2. Fetch dari cloud Supabase (tabel khusus store_custom_labels)
    const fetchLabels = async () => {
      try {
        const { data, error } = await supabase
          .from('store_custom_labels')
          .select('labels')
          .eq('store_id', activeStoreId)
          .maybeSingle();

        if (data && data.labels && typeof data.labels === 'object') {
          const merged = { ...DEFAULT_CUSTOM_BUTTON_LABELS, ...data.labels };
          setCustomLabels(merged);
          setTempLabels(merged);
          localStorage.setItem(storeKey, JSON.stringify(data.labels));
        }
      } catch (e) {
        // Abaikan jika tabel belum dibuat di schema Supabase (tetap pakai presets / local)
      }
    };

    fetchLabels();

    // 3. Realtime listener per store_id: saat Owner simpan, seluruh HP kasir langsung ter-update seketika
    let channel: any = null;
    try {
      const channelName = `rt_custom_labels_${activeStoreId}_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      channel = supabase
        .channel(channelName)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'store_custom_labels',
            filter: `store_id=eq.${activeStoreId}`
          },
          (payload: any) => {
            if (payload.new && payload.new.labels && typeof payload.new.labels === 'object') {
              const merged = { ...DEFAULT_CUSTOM_BUTTON_LABELS, ...payload.new.labels };
              setCustomLabels(merged);
              setTempLabels(merged);
              localStorage.setItem(storeKey, JSON.stringify(payload.new.labels));
            }
          }
        )
        .subscribe();
    } catch (e) {
      console.warn('Custom labels realtime subscribe warning:', e);
    }

    return () => {
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch (e) {}
      }
    };
  }, [activeStoreId, presets]);

  // Listener event update customLabels lokal & realtime lintas komponen
  useEffect(() => {
    const handleLabelsEvent = (e: any) => {
      const detail = e.detail;
      const labels = detail?.labels || detail;
      const storeId = detail?.storeId;
      if (labels && typeof labels === 'object') {
        if (!storeId || !activeStoreId || storeId === activeStoreId) {
          const merged = { ...DEFAULT_CUSTOM_BUTTON_LABELS, ...labels };
          setCustomLabels(merged);
          setTempLabels(merged);
        }
      }
    };
    window.addEventListener('alphaCustomLabelsUpdated', handleLabelsEvent);
    return () => window.removeEventListener('alphaCustomLabelsUpdated', handleLabelsEvent);
  }, [activeStoreId]);

  const handleSaveCustomLabels = async () => {
    setIsSavingLabels(true);
    try {
      const effectiveStoreId = (activeStoreId && activeStoreId !== 'all')
        ? activeStoreId
        : (localStorage.getItem('alphaPro_pantau_store_id') && localStorage.getItem('alphaPro_pantau_store_id') !== 'all')
          ? localStorage.getItem('alphaPro_pantau_store_id')!
          : (localStorage.getItem('alphaPro_active_store_id') && localStorage.getItem('alphaPro_active_store_id') !== 'all')
            ? localStorage.getItem('alphaPro_active_store_id')!
            : undefined;

      // Pastikan sync dua arah antara System ID, _WALLET_SLOTS_, dan legacy keys
      const syncedLabels = syncCustomLabelAliases(tempLabels);

      const storeKey = effectiveStoreId ? `alphaPro_${effectiveStoreId}_custom_labels` : 'alphaPro_custom_labels';
      setCustomLabels(syncedLabels);
      setTempLabels(syncedLabels);
      localStorage.setItem(storeKey, JSON.stringify(syncedLabels));

      window.dispatchEvent(new CustomEvent('alphaCustomLabelsUpdated', { 
        detail: { labels: syncedLabels, storeId: effectiveStoreId } 
      }));

      const visibleTransfer = getVisibleTransferChannels(syncedLabels).map(c => c.id);
      if (visibleTransfer.length > 0) {
        setActiveTransferMethods(visibleTransfer);
        if (isChannelHidden(sumberAplikasi as any, syncedLabels)) {
          setSumberAplikasi(visibleTransfer[0]);
          setKategori(getKategoriForSumber(visibleTransfer[0]));
        }
      }

      if (effectiveStoreId) {
        localStorage.setItem(`alphaPro_${effectiveStoreId}_transferMethods`, JSON.stringify(visibleTransfer));
        window.dispatchEvent(new CustomEvent('alphaUpdateTransferMethods', { detail: visibleTransfer }));

        // Simpan juga ke App.tsx agar tersimpan ke cloud Supabase
        window.dispatchEvent(new CustomEvent('alphaUpdateCustomLabels', { 
          detail: { labels: syncedLabels, storeId: effectiveStoreId } 
        }));

        // 1. Simpan ke store_custom_labels
        try {
          await supabase
            .from('store_custom_labels')
            .upsert({
              store_id: effectiveStoreId,
              labels: syncedLabels,
              updated_at: new Date().toISOString()
            });
        } catch (e) {}

        // 2. Simpan ke store_presets (Cadangan kuat & anti-timpa)
        try {
          const { data: spRow } = await supabase
            .from('store_presets')
            .select('presets')
            .eq('store_id', effectiveStoreId)
            .maybeSingle();

          const curPresets = Array.isArray(spRow?.presets) ? spRow.presets : [];
          const filtered = curPresets.filter((p: any) => p && p.id !== '_CUSTOM_LABELS_');
          filtered.push({ id: '_CUSTOM_LABELS_', data: syncedLabels });
          await supabase
            .from('store_presets')
            .upsert({
              store_id: effectiveStoreId,
              presets: filtered,
              updated_at: new Date().toISOString()
            }, { onConflict: 'store_id' });
        } catch (e) {}
      }

      setIsEditLabelsModalOpen(false);
    } catch (e) {
      console.error('Gagal simpan custom labels ke cloud:', e);
      setIsEditLabelsModalOpen(false);
    } finally {
      setIsSavingLabels(false);
    }
  };

  const handleResetCustomLabels = () => {
    const resetSlots: Record<string, WalletSlotConfig> = {};
    Object.values(DEFAULT_WALLET_SLOTS).forEach(s => {
      resetSlots[s.id] = { ...s };
    });
    const resetTarikSlots: Record<string, TarikSlotConfig> = {};
    Object.values(DEFAULT_TARIK_SLOTS).forEach(s => {
      resetTarikSlots[s.id] = { ...s };
    });
    const resetObj: Record<string, any> = {
      ...DEFAULT_CUSTOM_BUTTON_LABELS,
      _WALLET_SLOTS_: resetSlots,
      _TARIK_SLOTS_: resetTarikSlots
    };
    resetObj['TRANSFER BANK'] = 'BANK';
    ['BANK', 'ewallet', 'PPOB', 'BANK_2', 'PPOB_2', 'APP_6', 'APP_7', 'APP_8', 'APP_9', 'APP_10', 'DANA', 'ORDER KUOTA', 'FLIP', 'SINERGI PULSA', 'EDC / ATM', 'QRIS', 'TRANSFER BANK', 'TARIK_DANA', 'GOPAY', 'TARIK_EDC', 'TARIK_QRIS', 'TARIK_BANK', 'TARIK_GOPAY'].forEach(k => {
      resetObj['HIDE_' + k] = (k === 'PPOB_2' || k === 'SINERGI PULSA' || EXTRA_WALLET_IDS.includes(k as TransferSystemId));
    });
    setTempLabels(resetObj);
  };

  const [kategori, setKategori] = useState('')
  const [nominal, setNominal] = useState('')
  const [admin, setAdmin] = useState('')
  const [keterangan, setKeterangan] = useState('')

  const [activeMode, setActiveModeState] = useState<'DIGITAL' | 'TARIK' | 'AKSESORIS' | 'VOUCHER' | ''>(initialMode || '')
  const setActiveMode = (mode: 'DIGITAL' | 'TARIK' | 'AKSESORIS' | 'VOUCHER' | '') => {
    setActiveModeState(mode)
    if (mode === 'TARIK') {
      setSelectedTujuanFee(0)
      setSelectedTujuan('')
      setIsAdminNonTunai(true)
    } else if (mode === 'AKSESORIS' || mode === 'VOUCHER') {
      setSelectedTujuanFee(0)
      setSelectedTujuan('')
      setIsAdminNonTunai(false)
    } else if (mode === 'DIGITAL') {
      setIsAdminNonTunai(false)
    }
    if (onModeChange && mode) onModeChange(mode)
  }
  const [subMode, setSubMode] = useState<'NORMAL' | 'KHUSUS' | 'NON_TUNAI'>('NORMAL')
  const [isAdminNonTunai, setIsAdminNonTunai] = useState(() => initialMode === 'TARIK')
  const [aksesorisPayMode, setAksesorisPayMode] = useState<'TUNAI' | 'QRIS'>('TUNAI')
  const [isKetAuto, setIsKetAuto] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [selectedBank, setSelectedBank] = useState('BRI')
  const [selectedSumber, setSelectedSumber] = useState('QRIS')
  const [tarikMasukAppId, setTarikMasukAppId] = useState<'OWNER' | TransferSystemId>('OWNER')
  const [sumberAplikasi, setSumberAplikasi] = useState('')
  const [classicPopupMode, setClassicPopupMode] = useState<string | null>(null)
  const [isMoreAppsPopupOpen, setIsMoreAppsPopupOpen] = useState(false)
  const configuredChannels = React.useMemo(() => getConfiguredTransferChannels(customLabels), [customLabels]);
  const visibleChannels = React.useMemo(() => configuredChannels.filter(c => c.enabled && !c.hidden), [configuredChannels]);
  const frontFourChannels = React.useMemo(() => visibleChannels.slice(0, 4), [visibleChannels]);
  const extraPopupChannels = React.useMemo(() => visibleChannels.slice(4), [visibleChannels]);
  const visibleTarikSources = React.useMemo(() => getVisibleTarikSources(customLabels), [customLabels]);
  const [selectedTujuan, setSelectedTujuan] = useState('')
  const [selectedTujuanFee, setSelectedTujuanFee] = useState(0)
  const [tujuanMasuk, setTujuanMasuk] = useState('TUNAI LACI KASIR')
  const [activeSubCategory, setActiveSubCategory] = useState<string>('')
  const [nominalCashSplit, setNominalCashSplit] = useState('')
  const [nominalNonTunaiSplit, setNominalNonTunaiSplit] = useState('')
  const [isSumberModalOpen, setIsSumberModalOpen] = useState(false)
  const [isTujuanModalOpen, setIsTujuanModalOpen] = useState(false)
  const [isThemeMenuOpen, setIsThemeMenuOpen] = useState(false)
  const [showMultiPayInfo, setShowMultiPayInfo] = useState(false)
  const [showTarikMasukInfo, setShowTarikMasukInfo] = useState(false)
  const [orderKuotaMode, setOrderKuotaMode] = useState<'MODAL_JUAL' | 'NOMINAL_ADMIN'>(() => {
    const username = localStorage.getItem('alphaPro_username') || 'unknown';
    const isExplicit = localStorage.getItem(`app_order_kuota_explicit_${username}`) === 'true';
    if (!isExplicit) {
      return 'NOMINAL_ADMIN';
    }
    const saved = localStorage.getItem(`app_order_kuota_mode_${username}`);
    return (saved === 'MODAL_JUAL' || saved === 'NOMINAL_ADMIN') ? saved : 'NOMINAL_ADMIN';
  })

  const [activeTheme, setActiveTheme] = useState(() => {
    const username = localStorage.getItem('alphaPro_username') || 'unknown';
    const saved = localStorage.getItem(`app_active_theme_${username}`);
    return saved ? saved : 'TEMA_2';
  });

  // Helper: Cek apakah saat ini menggunakan sistem Nominal & Admin
  // Tema 2 (Utama) SELALU menggunakan sistem Nominal & Admin saja
  // Tema 1 (Classic) default-nya Nominal & Admin, namun kasir dapat memilih Jual & Modal
  const isCurrentNominalAdmin = activeTheme === 'TEMA_2' || orderKuotaMode === 'NOMINAL_ADMIN';

  // Ambil data dari Supabase saat pertama kali load
  useEffect(() => {
    const username = localStorage.getItem('alphaPro_username');
    if (!username || username === 'unknown') return;

    supabase.from('cashier_settings').select('preferences').eq('username', username).maybeSingle()
      .then(({ data, error }) => {
        if (error) {
          console.error("Gagal load setting kasir dari Supabase", error);
          return;
        }
        if (data && data.preferences) {
           const prefs = data.preferences as any;
           if (prefs.orderKuotaMode && prefs.orderKuotaModeExplicit) {
              setOrderKuotaMode(prefs.orderKuotaMode);
              localStorage.setItem(`app_order_kuota_mode_${username}`, prefs.orderKuotaMode);
              localStorage.setItem(`app_order_kuota_explicit_${username}`, 'true');
           }
           if (prefs.activeTheme) {
              setActiveTheme(prefs.activeTheme);
              localStorage.setItem(`app_active_theme_${username}`, prefs.activeTheme);
           }
        }
      });
  }, []);

  // Simpan ke Supabase jika ada perubahan (supaya sync online)
  const isSettingsFirstRender = useRef(true);
  useEffect(() => {
    if (isSettingsFirstRender.current) {
      isSettingsFirstRender.current = false;
      return;
    }
    const username = localStorage.getItem('alphaPro_username');
    if (!username || username === 'unknown') return;

    localStorage.setItem(`app_order_kuota_mode_${username}`, orderKuotaMode);
    localStorage.setItem(`app_active_theme_${username}`, activeTheme);

    const isExplicit = localStorage.getItem(`app_order_kuota_explicit_${username}`) === 'true';
    const preferences = { orderKuotaMode, activeTheme, orderKuotaModeExplicit: isExplicit };
    supabase.from('cashier_settings').upsert({ username, preferences }, { onConflict: 'username' })
      .then(({ error }) => {
        if (error) console.error("Gagal simpan setting kasir ke Supabase", error);
        else console.log('Cashier settings tersimpan di online database.');
      });
  }, [orderKuotaMode, activeTheme]);
  const [isTema3SheetOpen, setIsTema3SheetOpen] = useState(false)
  const [tema3Step, setTema3Step] = useState<'MAIN' | 'DIGITAL' | 'TARIK' | 'BANK_SELECTION'>('MAIN')
  const [activeTransferMethods, setActiveTransferMethods] = useState<string[]>(['BANK', 'ewallet', 'PPOB', 'BANK_2', 'PPOB_2'])

  const effectiveStoreId = (activeStoreId && activeStoreId !== 'all') 
    ? activeStoreId 
    : (localStorage.getItem('alphaPro_active_store_id') && localStorage.getItem('alphaPro_active_store_id') !== 'all'
        ? localStorage.getItem('alphaPro_active_store_id')
        : (localStorage.getItem('alphaPro_pantau_store_id') || null));

  const [popupLists, setPopupLists] = useState<Record<string, any[]>>(() => {
    try {
      const popupPreset = presets?.find((p: any) => p && p.id === '_POPUP_LISTS_');
      if (popupPreset && popupPreset.data) {
        return mergePopupListWithDefaults(popupPreset.data);
      }
    } catch(e) {}
    
    const storeKey = effectiveStoreId ? `alphaPro_${effectiveStoreId}_popup_lists` : 'alphaPro_popup_lists';
    const saved = localStorage.getItem(storeKey) || localStorage.getItem('alphaPro_popup_lists');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return mergePopupListWithDefaults(parsed);
      } catch (e) {}
    }
    return DEFAULT_POPUP_LISTS;
  });

  // Sync popupLists saat presets atau effectiveStoreId berubah
  React.useEffect(() => {
    const popupPreset = presets?.find((p: any) => p && p.id === '_POPUP_LISTS_');
    if (popupPreset && popupPreset.data) {
      const merged = mergePopupListWithDefaults(popupPreset.data);
      setPopupLists(merged);
      if (effectiveStoreId) {
        localStorage.setItem(`alphaPro_${effectiveStoreId}_popup_lists`, JSON.stringify(merged));
      }
      return;
    }

    if (effectiveStoreId) {
      const saved = localStorage.getItem(`alphaPro_${effectiveStoreId}_popup_lists`);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          setPopupLists(mergePopupListWithDefaults(parsed));
          return;
        } catch (e) {}
      }
    }
  }, [presets, effectiveStoreId, mergePopupListWithDefaults]);

  // Sinkronisasi Online Database Supabase (store_popup_lists) & Realtime
  React.useEffect(() => {
    const sId = effectiveStoreId;
    if (!sId) return;

    // 1. Fetch langsung dari tabel online store_popup_lists
    const fetchOnlineLists = async () => {
      try {
        const { data, error } = await supabase.from('store_popup_lists').select('lists').eq('store_id', sId).maybeSingle();
        if (!error && data?.lists) {
          const merged = mergePopupListWithDefaults(data.lists);
          setPopupLists(merged);
          localStorage.setItem(`alphaPro_${sId}_popup_lists`, JSON.stringify(merged));
        }
      } catch (e) {}
    };
    fetchOnlineLists();

    // 2. Realtime listener Postgres Changes dengan nama channel unik & aman
    let channel: any = null;
    try {
      const channelName = `rt_popup_lists_${sId}_${Date.now()}_${Math.random().toString(36).substring(7)}`;
      channel = supabase.channel(channelName)
        .on('postgres_changes', {
          event: '*',
          schema: 'public',
          table: 'store_popup_lists',
          filter: `store_id=eq.${sId}`
        }, (payload: any) => {
          if (payload.new && payload.new.lists) {
            const merged = mergePopupListWithDefaults(payload.new.lists);
            setPopupLists(merged);
            localStorage.setItem(`alphaPro_${sId}_popup_lists`, JSON.stringify(merged));
          }
        })
        .subscribe();
    } catch (e) {
      console.warn('Realtime channel subscribe warning:', e);
    }

    return () => {
      if (channel) {
        try {
          supabase.removeChannel(channel);
        } catch (e) {}
      }
    };
  }, [effectiveStoreId, mergePopupListWithDefaults]);

  // Realtime update listener dari App.tsx untuk popupLists per toko
  React.useEffect(() => {
    const handlePopupChanged = (e: any) => {
      const detail = e.detail;
      if (detail && detail.lists) {
        if (!detail.storeId || !effectiveStoreId || detail.storeId === effectiveStoreId) {
          setPopupLists(prev => ({
            ...prev,
            ...detail.lists,
            AKSESORIS: detail.lists.AKSESORIS || prev.AKSESORIS || ITEMS['AKSESORIS']
          }));
        }
      }
    };
    window.addEventListener('alphaPopupListsChanged', handlePopupChanged);
    return () => window.removeEventListener('alphaPopupListsChanged', handlePopupChanged);
  }, [effectiveStoreId]);
  
  const [isEditingPopup, setIsEditingPopup] = useState(false);
  const [draggedPopupIndex, setDraggedPopupIndex] = useState<number | null>(null);
  const [dragOverPopupIndex, setDragOverPopupIndex] = useState<number | null>(null);
  const [showPopupSavedToast, setShowPopupSavedToast] = useState(false);
  const hasDraggedPopupRef = useRef(false);
  const popupTouchStartRef = useRef<{ x: number; y: number; index: number } | null>(null);
  const popupTouchOverIndexRef = useRef<number | null>(null);

  const handleReorderPopupList = (fromIndex: number, toIndex: number) => {
    if (!classicPopupMode || fromIndex === toIndex || fromIndex < 0 || toIndex < 0) return;
    const currentList = popupLists[classicPopupMode] || [];
    if (fromIndex >= currentList.length || toIndex >= currentList.length) return;

    const newList = [...currentList];
    const [movedItem] = newList.splice(fromIndex, 1);
    newList.splice(toIndex, 0, movedItem);

    handleUpdatePopupList(classicPopupMode, newList);
    setShowPopupSavedToast(true);
    setTimeout(() => setShowPopupSavedToast(false), 2200);
  };

  const handleUpdatePopupList = async (mode: string, newList: any[]) => {
    const updated = { ...popupLists, [mode]: newList };
    setPopupLists(updated);
    
    const sId = effectiveStoreId;
    // Simpan terisolasi per toko di localStorage
    if (sId) {
      localStorage.setItem(`alphaPro_${sId}_popup_lists`, JSON.stringify(updated));
    }
    localStorage.setItem('alphaPro_popup_lists', JSON.stringify(updated));
    
    // Dispatch ke App.tsx dengan menyertakan storeId aktif agar disinkronkan ke Supabase per-toko
    window.dispatchEvent(new CustomEvent('alphaUpdatePopupLists', { 
      detail: { lists: updated, storeId: sId } 
    }));

    // Simpan langsung ke Supabase store_popup_lists (Online Database)
    if (sId) {
      try {
        await supabase.from('store_popup_lists').upsert({
          store_id: sId,
          lists: updated,
          updated_at: new Date().toISOString()
        }, { onConflict: 'store_id' });
      } catch (e) {
        console.error('Gagal simpan ke store_popup_lists:', e);
      }
    }
  };

  const normalizeChannelKey = (raw: string): TransferSystemId | null => {
    if (!raw) return null;
    if ((ALL_TRANSFER_CHANNEL_IDS as string[]).includes(raw)) return raw as TransferSystemId;
    if (raw === 'DANA' || raw === 'Dana') return 'ewallet';
    if (raw === 'ORDER KUOTA' || raw === 'ORDER_KUOTA' || raw === 'Order Kuota') return 'PPOB';
    if (raw === 'FLIP' || raw === 'Flip') return 'BANK_2';
    if (raw === 'SINERGI PULSA' || raw === 'SINERGI_PULSA' || raw === 'Sinergi Pulsa') return 'PPOB_2';
    const resolved = resolveSystemId(raw, customLabels);
    return (ALL_TRANSFER_CHANNEL_IDS as string[]).includes(resolved)
      ? (resolved as TransferSystemId)
      : null;
  };

  const getKategoriForSumber = (src: string): string => {
    const sysId = normalizeChannelKey(src);
    if (sysId) return getChannelDisplayLabel(sysId, customLabels);
    return src || 'Transfer Bank';
  };

  const getPopupMode = (categoryKey: string): string | null => {
    if (categoryKey === 'AKSESORIS') return 'AKSESORIS';
    const sysId = normalizeChannelKey(categoryKey);
    if (sysId) return getPopupListKeyForChannel(sysId);
    return null;
  };

  const handleTransferCategoryClick = (categoryKey: string, isExplicitDoubleClick: boolean = false) => {
    const sysKey = normalizeChannelKey(categoryKey) || categoryKey;

    const mode = getPopupMode(sysKey);
    const isAlreadyActive = (sumberAplikasi === sysKey);

    if (sysKey !== sumberAplikasi) {
      setSelectedTujuan('');
      setSelectedTujuanFee(0);
      setSelectedBank('');
    }

    setActiveMode('DIGITAL');
    setSumberAplikasi(sysKey);
    setKategori(getKategoriForSumber(sysKey));
    setIsKetAuto(true);
    setIsAdminManuallyEdited(false);
    setActiveSubCategory('');
    setErrorMsg(null);

    if (!mode) return;

    const subList = popupLists[mode] || [];
    const hasSubList = subList.length > 0;

    if (hasSubList) {
      // 1. Jika ADA sub pilihan:
      // Cukup 1x klik -> LANGSUNG muncul popup sub-tujuannya!
      setClassicPopupMode(mode);
    } else {
      // 2. Jika TIDAK ADA sub pilihan (kosong):
      if (isAlreadyActive || isExplicitDoubleClick) {
        // Klik 2x (atau klik sekali lagi saat tombol sudah aktif) -> Buka popup sub-tujuan!
        setClassicPopupMode(mode);
      } else {
        // Klik 1x biasa saat tombol belum aktif:
        // Karena tidak ada sub pilihan, langsung siap isi nominal tanpa wajib isi keterangan!
        setClassicPopupMode(null);
        setTimeout(() => {
          nominalRef.current?.focus();
          nominalRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 100);
      }
    }
  };

  const handleAddNewPopupItem = () => {
    if (!classicPopupMode) return;
    const name = window.prompt(classicPopupMode === 'AKSESORIS' ? "Masukkan nama aksesoris baru:" : "Masukkan nama pilihan tujuan transaksi baru:");
    if (name && name.trim()) {
      const trimmedName = name.trim().toUpperCase();
      let fee = 0;
      if (classicPopupMode !== 'AKSESORIS') {
        const feeStr = window.prompt(`Atur Fee Aplikasi untuk "${trimmedName}":\n(Isi nominal angka fee, atau isi 0 jika tidak ada fee)`, "0");
        if (feeStr !== null) {
          const cleanDigits = feeStr.trim().replace(/[^0-9]/g, '');
          fee = cleanDigits === '' ? 0 : parseInt(cleanDigits, 10);
        }
      }
      const icon = classicPopupMode === 'AKSESORIS' ? 'fa-headset' : (classicPopupMode === 'BANK' ? 'fa-building-columns' : (classicPopupMode === 'SINERGI_PULSA' ? 'fa-tower-cell' : 'fa-wallet'));
      const color = classicPopupMode === 'AKSESORIS' ? 'text-purple-500' : (classicPopupMode === 'SINERGI_PULSA' ? 'text-teal-500' : 'text-blue-500');
      const newItem = { id: trimmedName, name: trimmedName, icon, color, fee };
      const currentList = popupLists[classicPopupMode] || [];
      handleUpdatePopupList(classicPopupMode, [...currentList, newItem]);
    }
  };

  const isLainnyaItem = (name?: string, id?: string) => {
    const n = (name || '').toUpperCase().trim();
    const i = (id || '').toUpperCase().trim();
    return (
      n === 'LAINNYA' ||
      n === 'LAIN NYA' ||
      n === 'TAGIHAN LAIN' ||
      n === 'BANK LAINNYA' ||
      n.includes('LAINNYA') ||
      n.includes('TAGIHAN LAIN') ||
      i.includes('LAINNYA') ||
      i.includes('TAGIHAN LAIN')
    );
  };

  const isLainnyaActive = React.useMemo(() => {
    if (activeMode === 'DIGITAL') {
      if (sumberAplikasi === 'BANK') {
        return isLainnyaItem(selectedBank);
      }
      return isLainnyaItem(selectedTujuan);
    }
    if (activeMode === 'AKSESORIS') {
      return isLainnyaItem(keterangan) || isLainnyaItem(selectedTujuan);
    }
    return false;
  }, [activeMode, sumberAplikasi, selectedBank, selectedTujuan, keterangan]);

  // Sync initialMode when it changes externally
  React.useEffect(() => {
    if (initialMode) {
      setActiveModeState(initialMode)
      const modeToKategori: Record<string, string> = { DIGITAL: 'Transfer Bank', TARIK: 'Tarik Tunai', AKSESORIS: 'Aksesoris', VOUCHER: 'Voucher' }
      setKategori(modeToKategori[initialMode] || '')
    }
  }, [initialMode])

  React.useEffect(() => {
    const handleUpdate = () => {
      try {
        const transferPreset = presets?.find((p: any) => p.id === '_TRANSFER_METHODS_');
        let methods: string[] = ['BANK', 'ewallet', 'PPOB', 'BANK_2', 'PPOB_2'];
        if (transferPreset && transferPreset.data && Array.isArray(transferPreset.data) && transferPreset.data.length > 0) {
          methods = transferPreset.data;
        } else {
          const storeKey = activeStoreId && activeStoreId !== 'all' ? `alphaPro_${activeStoreId}_transferMethods` : 'alphaPro_transferMethods';
          const saved = localStorage.getItem(storeKey) || localStorage.getItem('alphaPro_transferMethods');
          if (saved) {
            try {
              const parsed = JSON.parse(saved);
              if (Array.isArray(parsed) && parsed.length > 0) methods = parsed;
            } catch (e) {}
          }
        }

        const visible = getVisibleTransferChannels(customLabels).map(c => c.id);
        const finalMethods = visible.length > 0 ? visible : [...ALL_TRANSFER_CHANNEL_IDS];
        setActiveTransferMethods(finalMethods);
        setSumberAplikasi(prev => {
          const normPrev = normalizeChannelKey(prev) || prev;
          return finalMethods.includes(normPrev as TransferSystemId) ? normPrev : (finalMethods[0] || 'BANK');
        });
      } catch (e) {
        const fallback = getVisibleTransferChannels(customLabels).map(c => c.id);
        setActiveTransferMethods(fallback.length > 0 ? fallback : [...ALL_TRANSFER_CHANNEL_IDS]);
      }
    };
    handleUpdate();
    window.addEventListener('alphaSyncUpdate', handleUpdate);
    return () => window.removeEventListener('alphaSyncUpdate', handleUpdate);
  }, [activeStoreId, presets, customLabels]);

  const handleSelectTarikMasukApp = (nextVal: string) => {
    const val = (nextVal || 'OWNER') as 'OWNER' | TransferSystemId;
    setTarikMasukAppId(val);
    setSelectedTujuanFee(0);
    setIsKetAuto(true);
    if (val !== 'OWNER') {
      setSelectedSumber('');
      setTujuanMasuk(getChannelDisplayLabel(val, customLabels));
    } else if (!selectedSumber && visibleTarikSources.length > 0) {
      const first = visibleTarikSources[0];
      setSelectedSumber(first.valueToken);
      setTujuanMasuk(first.valueToken);
    }
  };

  React.useEffect(() => {
    if (tarikMasukAppId !== 'OWNER') return;
    const curTarikId = resolveTarikSourceId(selectedSumber, customLabels);
    const isCurrentTarikHidden = curTarikId
      ? !visibleTarikSources.some(s => s.id === curTarikId)
      : false;
    if (isCurrentTarikHidden && visibleTarikSources.length > 0) {
      const first = visibleTarikSources[0];
      setSelectedSumber(first.valueToken);
      setTujuanMasuk(first.valueToken);
    }
  }, [visibleTarikSources, customLabels, selectedSumber, tarikMasukAppId]);

  React.useEffect(() => {
    if (tarikMasukAppId !== 'OWNER' && !visibleChannels.some(c => c.id === tarikMasukAppId)) {
      setTarikMasukAppId('OWNER');
    }
  }, [visibleChannels, tarikMasukAppId]);
  // --- KALKULATOR STATE ---
  const [showCalc, setShowCalc] = useState(false)
  const [calcDisplay, setCalcDisplay] = useState('0')
  const [calcExpression, setCalcExpression] = useState('')
  const [calcPrev, setCalcPrev] = useState<number | null>(null)
  const [calcOperator, setCalcOperator] = useState<string | null>(null)
  const [calcNewInput, setCalcNewInput] = useState(true)

  // Effect untuk auto-focus saat ganti layar di Tema 3
  React.useEffect(() => {
    if (isTema3SheetOpen) {
      const timer = setTimeout(() => {
        const activeSlide = document.querySelector('#tema3-bottom-sheet .translate-x-0');
        if (activeSlide) {
           const focusBtn = activeSlide.querySelector('button[data-autofocus="true"]') as HTMLElement;
           if (focusBtn) focusBtn.focus();
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [tema3Step, isTema3SheetOpen]);

  const BANK_LIST = ['BRI','BNI','BCA','MANDIRI','LAINNYA']
  const SUMBER_LIST = ['BANK','GoPay','QRIS','DANA','ATM/EDC']

  // Global Keyboard Shortcuts (berlaku di mana saja di halaman beranda)
  React.useEffect(() => {
    const handleWindowKeyDown = (e: KeyboardEvent) => {
      if (isSumberModalOpen || isTujuanModalOpen) return;
      
      const active = document.activeElement;
      const isTyping = active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;

      if (!isTyping && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (e.key === 'Escape') {
          if (isTema3SheetOpen) setIsTema3SheetOpen(false);
        }
        if (e.key === 'q' || e.key === 'Q') { 
          e.preventDefault(); 
          if (activeTheme === 'TEMA_3') {
            if (isTema3SheetOpen) setIsTema3SheetOpen(false);
            else { setTema3Step('MAIN'); setIsTema3SheetOpen(true); }
          } else {
            setActiveMode('DIGITAL'); setKategori(getKategoriForSumber(sumberAplikasi)); setIsAdminManuallyEdited(false);
          }
          return;
        }
        if (e.key === 'w' || e.key === 'W') { e.preventDefault(); setActiveMode('TARIK'); setKategori('Tarik Tunai'); setSelectedTujuanFee(0); setIsAdminManuallyEdited(false); return; }
        if (e.key === 'e' || e.key === 'E') { e.preventDefault(); setActiveMode('AKSESORIS'); setKategori('Aksesoris'); setIsAdminManuallyEdited(false); setClassicPopupMode('AKSESORIS'); return; }
        if (e.key === 'r' || e.key === 'R') { e.preventDefault(); if (onOpenVoucherJualCepat) onOpenVoucherJualCepat(); return; }
        if (e.key === 'a' || e.key === 'A') { e.preventDefault(); setIsSumberModalOpen(true); return; }
        if (e.key === 's' || e.key === 'S') { e.preventDefault(); setIsTujuanModalOpen(true); return; }
        if (['1','2','3','4','5'].includes(e.key)) {
          const idx = parseInt(e.key) - 1;
          if (activeMode === 'DIGITAL' && sumberAplikasi === 'BANK') { 
            const bName = BANK_LIST[idx] || 'BRI';
            if (isLainnyaItem(bName)) {
              setSelectedBank('LAINNYA');
              setIsKetAuto(true);
              setKeterangan('');
              setTimeout(() => {
                keteranganRef.current?.focus();
                keteranganRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              }, 150);
            } else {
              setSelectedBank(bName); 
              setIsAdminManuallyEdited(false); 
            }
          }
          else if (activeMode === 'TARIK') setSelectedSumber(SUMBER_LIST[idx] || 'QRIS');
          return;
        }
      }
    };

    window.addEventListener('keydown', handleWindowKeyDown);
    return () => window.removeEventListener('keydown', handleWindowKeyDown);
  }, [
    isSumberModalOpen, isTujuanModalOpen, isTema3SheetOpen, activeTheme, 
    activeMode, sumberAplikasi, onOpenVoucherJualCepat
  ]);

  // Sync sumberAplikasi → kategori
  React.useEffect(() => {
    if (activeMode === 'DIGITAL') setKategori(getKategoriForSumber(sumberAplikasi))
  }, [sumberAplikasi, activeMode, customLabels])

  // Sync tujuanMasuk → subMode
  React.useEffect(() => {
    setSubMode(tujuanMasuk === 'NON TUNAI' ? 'NON_TUNAI' : 'NORMAL')
  }, [tujuanMasuk])
  
  // Auto Keterangan Logic (Prefix calculation)
  const autoTextPrefix = React.useMemo(() => {
    if (!isKetAuto) return '';
    
    // Level 1: Mengikuti nama tombol aktif di baris pertama
    let level1 = '';
    if (activeMode === 'DIGITAL') {
      level1 = (customLabels['DIGITAL'] || 'TRANSFER').toString().trim();
    } else if (activeMode === 'TARIK') {
      level1 = (customLabels['TARIK'] || 'TARIK TUNAI').toString().trim();
    } else if (activeMode === 'AKSESORIS') {
      level1 = (customLabels['AKSESORIS'] || 'AKSESORIS').toString().trim();
    } else if (activeMode === 'VOUCHER') {
      level1 = (customLabels['VOUCHER'] || 'VOUCHER').toString().trim();
    } else {
      level1 = (customLabels[activeMode] || activeMode || kategori || 'TRANSFER').toString().trim();
    }

    // Mode DIGITAL (Transfer Bank, E-Wallet, PPOB/Order Kuota, Flip, Sinergi Pulsa)
    if (activeMode === 'DIGITAL') {
      // Level 2: Mengikuti nama display sumber/aplikasi (misal Bank UOB, DANA, Order Kuota, Flip)
      const level2 = getChannelDisplayLabel(sumberAplikasi as any, customLabels).trim();
      const popupMode = getPopupMode(sumberAplikasi);
      const subList = popupMode ? (popupLists[popupMode] || []) : [];
      const hasSubList = subList.length > 0;

      // Level 3: Nama tombol tujuan persis yang diklik kasir
      let level3 = '';
      if (sumberAplikasi === 'BANK') {
        level3 = (selectedBank || '').trim();
      } else {
        level3 = (selectedTujuan || '').trim();
      }

      // Jika channel memiliki sub-pilihan dan kasir sudah memilih sub-tujuan (termasuk LAINNYA)
      if (hasSubList && level3) {
        return `${level1} > ${level2} > ${level3}`.toUpperCase();
      }

      // Jika channel TIDAK memiliki sub-pilihan (misal DANA kosong), atau kasir belum memilih
      return `${level1} > ${level2}`.toUpperCase();
    }

    // Mode TARIK TUNAI
    if (activeMode === 'TARIK') {
      if (tarikMasukAppId !== 'OWNER') {
        const appDisplay = getChannelDisplayLabel(tarikMasukAppId, customLabels).trim();
        return `${level1} > ${appDisplay}`.toUpperCase();
      }
      const matchedTarik = getConfiguredTarikSources(customLabels).find(
        s => s.id === resolveTarikSourceId(selectedSumber, customLabels)
      );
      const tarikSubLabel = matchedTarik?.label || selectedSumber;
      
      if (selectedSumber) {
        return `${level1} > ${tarikSubLabel}`.toUpperCase();
      }
      return level1.toUpperCase();
    }

    // Mode AKSESORIS
    if (activeMode === 'AKSESORIS') {
      const aksItem = selectedTujuan?.trim() || (keterangan && !keterangan.includes('\n') ? keterangan.trim() : '');
      if (aksItem && aksItem !== 'LAINNYA') {
        return `${level1} > ${aksItem}`.toUpperCase();
      } else if (aksItem === 'LAINNYA' || isLainnyaActive) {
        return `${level1} > LAINNYA`.toUpperCase();
      }
      return level1.toUpperCase();
    }

    return level1.toUpperCase();
  }, [
    isKetAuto, 
    activeMode, 
    sumberAplikasi, 
    selectedBank, 
    selectedTujuan, 
    selectedSumber, 
    tarikMasukAppId,
    popupLists, 
    customLabels, 
    isLainnyaActive, 
    kategori, 
    keterangan
  ]);
  
  // Split Payment Logic
  const handleNominalCashChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value.replace(/\D/g, '')
    const numVal = parseInt(rawVal || '0', 10)
    setNominalCashSplit(formatInputRupiah(rawVal))
    const tot = parseInt(nominal.replace(/\D/g, '') || '0', 10)
    const remain = Math.max(0, tot - numVal)
    setNominalNonTunaiSplit(formatInputRupiah(remain.toString()))
  }
  const handleNominalNonTunaiChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value.replace(/\D/g, '')
    const numVal = parseInt(rawVal || '0', 10)
    setNominalNonTunaiSplit(formatInputRupiah(rawVal))
    const tot = parseInt(nominal.replace(/\D/g, '') || '0', 10)
    const remain = Math.max(0, tot - numVal)
    setNominalCashSplit(formatInputRupiah(remain.toString()))
  }

  // Real-time Preview: Total Jual / Transaksi & Laba Bersih (setelah dipotong Fee Aplikasi)
  // Berlaku untuk SEMUA Kategori (Order Kuota, Flip, Dana, Bank, Tarik Tunai, dll) dan SEMUA Tema Transaksi
  const renderRealtimeProfitPreview = (containerClassName = "-mt-1 mb-2 px-4 animate-in fade-in duration-200") => {
    const m = parseInt(nominal.replace(/[^0-9]/g, '')) || 0;
    const a = parseInt(admin.replace(/[^0-9]/g, '')) || 0;

    // Untuk Aksesoris (admin tidak dipakai)
    if (activeMode === 'AKSESORIS') {
      if (m > 0) {
        return (
          <div className={containerClassName}>
            <div className="bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center justify-between shadow-xs">
              <span className="text-[10px] font-black text-emerald-800 uppercase tracking-wide">
                Total Bayar: Rp {m.toLocaleString('id-ID')}
              </span>
              <span className="text-[10px] font-black text-emerald-600 uppercase tracking-wide">
                Aksesoris ✓
              </span>
            </div>
          </div>
        );
      }
      return null;
    }

    const activeChannelSysId: TransferSystemId | null = (() => {
      if (activeMode !== 'DIGITAL') return null;
      return normalizeChannelKey(sumberAplikasi);
    })();

    const renderWalletLiveBadge = () => {
      if (!walletMode || !walletBalances) return null;
      if (activeMode === 'TARIK') {
        if (tarikMasukAppId === 'OWNER') {
          const curDompetOwner = walletBalances['OWNER_NON_TUNAI'] ?? 0;
          const pokokMasuk = m > 0 ? Math.max(0, isAdminNonTunai ? m - a : m) : 0;
          return (
            <div className="bg-slate-50 border border-slate-200 px-3 py-1 rounded-xl flex items-center justify-between gap-2">
              <span className="text-[9.5px] font-bold text-slate-600 truncate">
                Masuk: <b className="text-slate-800">Dompet Owner (Non Tunai)</b>
              </span>
              {m > 0 && (
                <span className="text-[9px] font-black text-emerald-700 whitespace-nowrap shrink-0 tabular-nums">
                  +{formatRupiah(pokokMasuk + (isAdminNonTunai ? a : 0))} (Saldo: {formatRupiah(curDompetOwner + pokokMasuk + (isAdminNonTunai ? a : 0))})
                </span>
              )}
            </div>
          );
        }
        const curSaldo = walletBalances[tarikMasukAppId] ?? 0;
        const appLabel = getChannelDisplayLabel(tarikMasukAppId, customLabels);
        const masukKeApp = m;
        return (
          <div className="bg-emerald-50/80 border border-emerald-200 px-3 py-1 rounded-xl flex items-center justify-between gap-2">
            <span className="text-[9.5px] font-bold text-emerald-900 truncate">
              Masuk {appLabel}: <b className="text-emerald-950">{formatRupiah(curSaldo)}</b>
            </span>
            {m > 0 && (
              <span className="text-[9px] font-black text-emerald-700 whitespace-nowrap shrink-0 tabular-nums">
                +{formatRupiah(masukKeApp)} → {formatRupiah(curSaldo + masukKeApp)}
              </span>
            )}
          </div>
        );
      }
      if (activeMode !== 'DIGITAL' || !activeChannelSysId) return null;
      const sisaSaldo = walletBalances[activeChannelSysId] ?? 0;
      const appLabel = getChannelDisplayLabel(activeChannelSysId, customLabels);
      const modalKeluar = m > 0 ? m + (selectedTujuanFee || 0) : 0;
      const sisaSetelah = sisaSaldo - modalKeluar;
      const isKurang = m > 0 && modalKeluar > sisaSaldo;

      if (isKurang) {
        return (
          <div className="bg-amber-50 border border-amber-300 px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 shadow-xs">
            <div className="min-w-0 flex items-center gap-1.5">
              <i className="fa-solid fa-triangle-exclamation text-amber-600 text-[11px] shrink-0"></i>
              <span className="text-[9.5px] font-black text-amber-900 truncate">
                Saldo {appLabel}: {formatRupiah(sisaSaldo)}
              </span>
            </div>
            <span className="text-[9px] font-black text-amber-700 whitespace-nowrap shrink-0">
              Kurang {formatRupiah(modalKeluar - sisaSaldo)} (Bisa Simpan)
            </span>
          </div>
        );
      }

      if (m > 0) {
        return (
          <div className="bg-slate-50 border border-slate-200 px-3 py-1 rounded-xl flex items-center justify-between gap-2">
            <span className="text-[9.5px] font-bold text-slate-600 truncate">
              Saldo {appLabel}: <b className="text-slate-800">{formatRupiah(sisaSaldo)}</b>
            </span>
            <span className="text-[9px] font-black text-blue-700 whitespace-nowrap shrink-0 tabular-nums">
              Sisa Nanti: {formatRupiah(sisaSetelah)}
            </span>
          </div>
        );
      }

      return (
        <div className="bg-blue-50/70 border border-blue-200/80 px-3 py-1 rounded-xl flex items-center justify-between gap-2">
          <span className="text-[9.5px] font-black text-blue-800 uppercase tracking-wide truncate">
            Sisa Saldo {appLabel}
          </span>
          <span className={cn("text-[10px] font-black tabular-nums shrink-0", sisaSaldo < 0 ? "text-rose-600" : "text-blue-700")}>
            {formatRupiah(sisaSaldo)}
          </span>
        </div>
      );
    };

    const walletLiveNode = renderWalletLiveBadge();

    if (m <= 0 || a <= 0) {
      if (!walletLiveNode) return null;
      return <div className={containerClassName}>{walletLiveNode}</div>;
    }

    let totalJual = 0;
    let labaBersih = 0;

    const isTarikAdminDalam = activeMode === 'TARIK' && isAdminNonTunai;

    // Mode MODAL_JUAL khusus Order Kuota pada Tema 1 (jika kasir memilih Jual & Modal)
    if (kategori === 'Order Kuota' && !isCurrentNominalAdmin) {
      totalJual = a; // Harga Jual
      const modalRiil = m + selectedTujuanFee; // Modal Dasar + Fee Aplikasi
      labaBersih = a - modalRiil;
    } else if (isTarikAdminDalam) {
      // KHUSUS TARIK TUNAI POTONG DALAM (NON TUNAI):
      // Total transaksi masuk adalah m (misal Rp 505.000)
      // Kasir menyerahkan uang tunai ke customer m - a (misal Rp 500.000)
      // Laba toko adalah a (misal Rp 5.000)
      totalJual = m;
      labaBersih = a;
    } else {
      // Sistem Nominal & Admin (Flip, Transfer Bank, DANA, Order Kuota, Tarik Tunai Admin Cash, dll)
      totalJual = m + a;
      labaBersih = a - (activeMode === 'TARIK' ? 0 : selectedTujuanFee);
    }

    const labelTotal = activeMode === 'TARIK' ? 'Total Transaksi' : 'Total Jual';

    let profitCard: React.ReactNode;
    if (labaBersih <= 0) {
      profitCard = (
        <div className="bg-red-50 border border-red-200 px-3 py-1.5 rounded-xl flex items-center justify-between shadow-xs">
          <span className="text-[10px] font-black text-red-800 uppercase tracking-wide">
            {labelTotal}: Rp {totalJual.toLocaleString('id-ID')}
          </span>
          <span className="text-[10px] font-black text-red-600 uppercase tracking-wide">
            {labaBersih < 0 ? `Rugi: Rp ${Math.abs(labaBersih).toLocaleString('id-ID')} ⚠️` : `Laba: Rp 0 ⚠️`}
          </span>
        </div>
      );
    } else if (isAdminNonTunai) {
      profitCard = (
        <div className="bg-purple-50 border border-purple-200 px-3 py-1.5 rounded-xl flex items-center justify-between shadow-xs">
          {isTarikAdminDalam ? (
            <div className="flex items-center gap-1 min-w-0">
              <span className="text-[9px] sm:text-[10px] font-black text-purple-800 uppercase tracking-tight truncate">
                TOTAL: Rp {totalJual.toLocaleString('id-ID')}
              </span>
              <span className="text-[7.5px] sm:text-[8px] font-bold text-purple-600/90 whitespace-nowrap">
                (Kasih Tunai: Rp {Math.max(0, m - a).toLocaleString('id-ID')})
              </span>
            </div>
          ) : (
            <span className="text-[10px] font-black text-purple-800 uppercase tracking-wide">
              {labelTotal}: Rp {totalJual.toLocaleString('id-ID')}
            </span>
          )}
          <span className="text-[9px] sm:text-[10px] font-black text-purple-600 uppercase tracking-tight shrink-0 ml-1">
            LABA: Rp {labaBersih.toLocaleString('id-ID')} ✓
          </span>
        </div>
      );
    } else {
      profitCard = (
        <div className="bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl flex items-center justify-between shadow-xs">
          <span className="text-[10px] font-black text-emerald-800 uppercase tracking-wide">
            {labelTotal}: Rp {totalJual.toLocaleString('id-ID')}
          </span>
          <span className="text-[10px] font-black text-emerald-600 uppercase tracking-wide">
            Laba: Rp {labaBersih.toLocaleString('id-ID')} ✓
          </span>
        </div>
      );
    }

    return (
      <div className={cn(containerClassName, "space-y-1.5")}>
        {profitCard}
        {walletLiveNode}
      </div>
    );
  };

  // Preview terpadu Tema 1 & Tema 2: 1 kotak ringkasan di dalam kartu utama (Total Jual | Laba | Pot. Bank + Estimasi Sisa)
  const renderUnifiedProfitAndWalletPreview = () => {
    const m = parseInt(nominal.replace(/[^0-9]/g, '')) || 0;
    const a = parseInt(admin.replace(/[^0-9]/g, '')) || 0;

    if (activeMode === 'AKSESORIS') {
      if (m <= 0) return null;
      return (
        <div className="pt-0.5 animate-in fade-in duration-200">
          <div className="bg-emerald-50/90 border border-emerald-200/80 px-2.5 py-1 rounded-xl flex items-center justify-between">
            <span className="text-[10px] font-black text-emerald-800 tracking-tight tabular-nums">
              Total Bayar: Rp {m.toLocaleString('id-ID')}
            </span>
            <span className="text-[9.5px] font-black text-emerald-600">
              Aksesoris ✓
            </span>
          </div>
        </div>
      );
    }

    const activeChannelSysId: TransferSystemId | null = (() => {
      if (activeMode !== 'DIGITAL') return null;
      const raw = (sumberAplikasi || '').trim();
      if (raw === 'BANK' || raw === 'ewallet' || raw === 'BANK_2' || raw === 'PPOB' || raw === 'PPOB_2') {
        return raw;
      }
      const upper = raw.toUpperCase();
      if (upper === 'DANA') return 'ewallet';
      if (upper === 'FLIP') return 'BANK_2';
      if (upper === 'ORDER KUOTA') return 'PPOB';
      if (upper === 'SINERGI PULSA') return 'PPOB_2';
      return null;
    })();

    const renderUnifiedWalletRow = (embedded: boolean) => {
      if (!walletMode || activeMode !== 'DIGITAL' || !activeChannelSysId || !walletBalances) return null;
      const sisaSaldo = walletBalances[activeChannelSysId] ?? 0;
      const appLabel = getChannelDisplayLabel(activeChannelSysId, customLabels);
      const modalKeluar = m > 0 ? m + (selectedTujuanFee || 0) : 0;
      const sisaSetelah = sisaSaldo - modalKeluar;
      const isKurang = m > 0 && modalKeluar > sisaSaldo;

      if (isKurang) {
        return (
          <div className={cn(
            "bg-amber-50/90 px-2.5 py-1 flex items-center justify-between gap-2",
            embedded ? "border-t border-amber-200/80" : "rounded-xl border border-amber-200/90"
          )}>
            <div className="min-w-0 flex items-center gap-1">
              <i className="fa-solid fa-triangle-exclamation text-amber-500 text-[9.5px] shrink-0"></i>
              <span className="text-[9.5px] font-black text-amber-950 truncate tabular-nums">
                Saldo {appLabel}: {formatRupiah(sisaSaldo)}
              </span>
            </div>
            <div className="w-px h-3 bg-amber-300/80 shrink-0"></div>
            <span className="text-[9.5px] font-black text-amber-700 whitespace-nowrap shrink-0 tabular-nums">
              Kurang {formatRupiah(modalKeluar - sisaSaldo)}
            </span>
          </div>
        );
      }

      if (m > 0) {
        return (
          <div className={cn(
            "bg-white px-2.5 py-1 flex items-center justify-between gap-2",
            embedded ? "border-t border-slate-200/80" : "rounded-xl border border-slate-200/90"
          )}>
            <span className="text-[9.5px] font-bold text-slate-600 truncate tabular-nums">
              Saldo {appLabel}: <b className="text-slate-800">{formatRupiah(sisaSaldo)}</b>
            </span>
            <div className="w-px h-3 bg-slate-200 shrink-0"></div>
            <span className="text-[9.5px] font-black text-blue-700 whitespace-nowrap shrink-0 tabular-nums">
              Estimasi sisa: {formatRupiah(sisaSetelah)}
            </span>
          </div>
        );
      }

      return (
        <div className="bg-white/90 border border-blue-200/80 px-2.5 py-1 rounded-xl flex items-center justify-between gap-2">
          <span className="text-[9.5px] font-black text-blue-800 uppercase tracking-wide truncate">
            Sisa Saldo {appLabel}
          </span>
          <span className={cn("text-[10px] font-black tabular-nums shrink-0", sisaSaldo < 0 ? "text-rose-600" : "text-blue-700")}>
            {formatRupiah(sisaSaldo)}
          </span>
        </div>
      );
    };

    if (m <= 0 || a <= 0) {
      const standaloneWallet = renderUnifiedWalletRow(false);
      if (!standaloneWallet) return null;
      return <div className="pt-0.5 animate-in fade-in duration-200">{standaloneWallet}</div>;
    }

    const isTarikAdminDalam = activeMode === 'TARIK' && isAdminNonTunai;
    let totalJual = 0;
    let labaBersih = 0;

    if (kategori === 'Order Kuota' && !isCurrentNominalAdmin) {
      totalJual = a;
      labaBersih = a - (m + selectedTujuanFee);
    } else if (isTarikAdminDalam) {
      totalJual = m;
      labaBersih = a;
    } else {
      totalJual = m + a;
      labaBersih = a - (activeMode === 'TARIK' ? 0 : selectedTujuanFee);
    }

    const labelTotal = activeMode === 'TARIK' ? 'Total Transaksi' : 'Total Jual';
    const isLoss = labaBersih <= 0;
    const isPurple = !isLoss && isAdminNonTunai;

    return (
      <div className="relative pt-1.5 animate-in fade-in duration-200">
        <span className="absolute top-[1.5px] left-2.5 z-10 bg-[#eef5ff] px-1.5 rounded-full text-[8.5px] font-black text-[#0066ff] tracking-wide leading-none">
          Ringkasan Transaksi Ini
        </span>
        <div className="rounded-xl border border-blue-200/90 bg-white overflow-hidden">
          <div className="flex items-stretch divide-x divide-slate-200/80">
            {/* Kolom 1: Total Jual */}
            <div className="flex-1 min-w-0 px-2 pt-2.5 pb-1.5 flex flex-col justify-center leading-tight bg-blue-50/45">
              <div className="flex items-center gap-1 mb-0.5 min-w-0">
                <i className="fa-solid fa-sack-dollar text-[8.5px] text-[#0066ff] shrink-0"></i>
                <span className="text-[8.5px] font-bold text-slate-500 truncate">{labelTotal}</span>
              </div>
              <span className="text-[11.5px] sm:text-[12px] font-black text-[#0057e7] tabular-nums whitespace-nowrap">
                Rp {totalJual.toLocaleString('id-ID')}
              </span>
            </div>

            {/* Kolom 2: Laba */}
            <div className={cn(
              "flex-1 min-w-0 px-2 pt-2.5 pb-1.5 flex flex-col justify-center leading-tight",
              isLoss ? "bg-red-50/70" : isPurple ? "bg-purple-50/70" : "bg-emerald-50/55"
            )}>
              <div className="flex items-center gap-1 mb-0.5 min-w-0">
                <i className={cn(
                  "fa-solid text-[8.5px] shrink-0",
                  isLoss
                    ? "fa-triangle-exclamation text-red-600"
                    : isPurple
                      ? "fa-arrow-trend-up text-purple-600"
                      : "fa-arrow-trend-up text-emerald-600"
                )}></i>
                <span className="text-[8.5px] font-bold text-slate-500 truncate">
                  {labaBersih < 0 ? 'Rugi' : 'Laba'}
                </span>
              </div>
              <span className={cn(
                "text-[11.5px] sm:text-[12px] font-black tabular-nums whitespace-nowrap",
                isLoss ? "text-red-600" : isPurple ? "text-purple-700" : "text-emerald-700"
              )}>
                Rp {Math.abs(labaBersih).toLocaleString('id-ID')}
              </span>
              {isTarikAdminDalam && (
                <span className="text-[7.5px] font-bold text-purple-600/90 whitespace-nowrap truncate">
                  Kasih Tunai: Rp {Math.max(0, m - a).toLocaleString('id-ID')}
                </span>
              )}
            </div>

            {/* Kolom 3: Pot. Bank (editable langsung -> selectedTujuanFee) */}
            {activeMode === 'DIGITAL' && (
              <div className="shrink-0 px-2 pt-2 pb-1 flex flex-col justify-center items-end gap-0.5 bg-amber-50/45">
                <div className="flex items-center gap-1 leading-none">
                  <span className="text-[8px] font-black text-amber-800 whitespace-nowrap">Pot. Bank</span>
                  {selectedTujuanFee > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedTujuanFee(0);
                        setErrorMsg(null);
                      }}
                      title="Hapus Pot. Bank"
                      className="w-3 h-3 rounded-full bg-amber-200/90 hover:bg-amber-300 text-amber-900 flex items-center justify-center transition-colors"
                    >
                      <i className="fa-solid fa-xmark text-[7px]"></i>
                    </button>
                  )}
                </div>
                <div className="flex items-center bg-white border border-amber-300/90 focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-200/60 rounded-md px-1 h-[21px] w-[66px] sm:w-[74px] transition-all">
                  <span className="text-[8.5px] font-black text-amber-800 select-none shrink-0">-Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="0"
                    aria-label="Potongan Bank"
                    value={selectedTujuanFee > 0 ? selectedTujuanFee.toLocaleString('id-ID') : ''}
                    onFocus={(e) => {
                      handleInputFocus(e);
                      e.target.select();
                    }}
                    onChange={(e) => {
                      const cleanDigits = e.target.value.replace(/[^0-9]/g, '');
                      setSelectedTujuanFee(cleanDigits === '' ? 0 : parseInt(cleanDigits, 10));
                      setErrorMsg(null);
                    }}
                    className="w-full min-w-0 bg-transparent outline-none text-[10px] font-black text-amber-950 tabular-nums text-right placeholder:text-amber-400"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Baris 2 (menyatu di bawah): Saldo & Estimasi sisa / Kurang */}
          {renderUnifiedWalletRow(true)}
        </div>
      </div>
    );
  };

  // Auto Admin Logic
  const [isAdminManuallyEdited, setIsAdminManuallyEdited] = useState(false);

  React.useEffect(() => {
    if ((activeMode && activeMode !== 'DIGITAL' && activeMode !== 'TARIK') || !kategori || !activeStoreId) return;
    if (isAdminManuallyEdited) return; // Prevent overwriting if user typed manually
    
    try {
      if (adminRules) {
        const sysId = getTransactionSystemId({ kategori }, customLabels);
        const channelKeyForAdmin = activeMode === 'TARIK'
          ? 'TARIK'
          : (normalizeChannelKey(sumberAplikasi) || sysId || kategori);
        const catRules = resolveAdminRulesForChannel(adminRules, channelKeyForAdmin, customLabels);
        if (!catRules || catRules.length === 0) return;

        const numNominal = parseInt(nominal.replace(/[^0-9]/g, '')) || 0;
        let foundAdmin = 0;
        for (const rule of catRules) {
          if (numNominal <= rule.max) {
            foundAdmin = rule.admin;
            break;
          }
        }
        
        if (foundAdmin > 0) {
          setAdmin(formatInputRupiah(foundAdmin.toString()));
        } else if (numNominal > 0 && catRules.length > 0) {
           // If it exceeds all max, use the last rule's admin
           const lastRule = catRules[catRules.length - 1];
           if (numNominal > lastRule.max) {
             setAdmin(formatInputRupiah(lastRule.admin.toString()));
           }
        }
      }
    } catch (e) {
      console.error('Failed to parse admin rules', e);
    }
  }, [nominal, kategori, activeMode, sumberAplikasi, customLabels, activeStoreId, isAdminManuallyEdited, setAdmin, adminRules]);
  
  // --- KALKULATOR LOGIC ---
  const handleCalcBtn = (btn: string) => {
    if (btn === 'C') {
      setCalcDisplay('0'); setCalcExpression(''); setCalcPrev(null); setCalcOperator(null); setCalcNewInput(true); return;
    }
    if (btn === '⌫') {
      setCalcDisplay(prev => prev.length > 1 ? prev.slice(0, -1) : '0'); return;
    }
    if (btn === '±') {
      setCalcDisplay(prev => prev.startsWith('-') ? prev.slice(1) : '-' + prev); return;
    }
    if (['+', '−', '×', '÷'].includes(btn)) {
      const opMap: Record<string,string> = {'−':'-','×':'*','÷':'/'}
      const op = opMap[btn] || btn
      const cur = parseFloat(calcDisplay.replace(/\./g,'').replace(',','.')) || 0
      if (calcPrev !== null && calcOperator && !calcNewInput) {
        const res = calcOperator === '+' ? calcPrev + cur : calcOperator === '-' ? calcPrev - cur : calcOperator === '*' ? calcPrev * cur : calcPrev / cur
        setCalcDisplay(res % 1 === 0 ? res.toLocaleString('id-ID') : res.toLocaleString('id-ID', {maximumFractionDigits: 2}))
        setCalcPrev(res)
      } else {
        setCalcPrev(cur)
      }
      setCalcOperator(op); setCalcNewInput(true)
      setCalcExpression(calcDisplay + ' ' + btn)
      return;
    }
    if (btn === '=') {
      if (calcPrev === null || calcOperator === null) return
      const cur = parseFloat(calcDisplay.replace(/\./g,'').replace(',','.')) || 0
      const res = calcOperator === '+' ? calcPrev + cur : calcOperator === '-' ? calcPrev - cur : calcOperator === '*' ? calcPrev * cur : calcOperator === '/' && cur !== 0 ? calcPrev / cur : 0
      const formatted = res % 1 === 0 ? res.toLocaleString('id-ID') : res.toLocaleString('id-ID', {maximumFractionDigits: 2})
      setCalcExpression(calcExpression + ' ' + calcDisplay + ' =')
      setCalcDisplay(formatted)
      setCalcPrev(null); setCalcOperator(null); setCalcNewInput(true)
      return;
    }
    if (btn === ',') {
      if (calcDisplay.includes(',')) return
      setCalcDisplay(prev => calcNewInput ? '0,' : prev + ',')
      setCalcNewInput(false); return;
    }
    // Angka
    const digit = btn
    if (calcNewInput) {
      setCalcDisplay(digit === '0' ? '0' : digit)
      setCalcNewInput(false)
    } else {
      const raw = calcDisplay.replace(/\./g, '') // hapus separator ribuan
      if (raw === '0') { setCalcDisplay(digit) }
      else {
        const newRaw = raw + digit
        const num = parseInt(newRaw)
        setCalcDisplay(num.toLocaleString('id-ID'))
      }
    }
  }

  const applyCalcToNominal = () => {
    const rawNum = calcDisplay.replace(/\./g, '').replace(',', '.')
    const num = parseFloat(rawNum)
    if (isNaN(num) || num <= 0) return
    const formatted = Math.floor(num).toLocaleString('id-ID')
    setNominal(formatted)
    setIsAdminManuallyEdited(false)
    setShowCalc(false)
    setTimeout(() => nominalRef.current?.focus(), 100)
  }

  // Refs for navigation
  const btnDigitalRef = useRef<HTMLButtonElement>(null)
  const btnTarikRef = useRef<HTMLButtonElement>(null)
  const btnAksesorisRef = useRef<HTMLButtonElement>(null)
  const btnVoucherRef = useRef<HTMLButtonElement>(null)
  const catRefs = useRef<(HTMLButtonElement | null)[]>([])
  const nominalRef = useRef<HTMLInputElement>(null)
  const adminRef = useRef<HTMLInputElement>(null)
  const keteranganRef = useRef<HTMLTextAreaElement>(null)
  const optTunaiRef = useRef<HTMLSelectElement>(null)
  const sumberRef = useRef<HTMLSelectElement>(null)
  const btnSimpanRef = useRef<HTMLButtonElement>(null)
  const btnTema3MainRef = useRef<HTMLButtonElement>(null)

  const handleGlobalKeyDown = (e: React.KeyboardEvent) => {
    // Intercept when modals are open
    if (isSumberModalOpen) {
      const arr = activeTransferMethods;
      const idx = arr.indexOf(sumberAplikasi);
      if (e.key === 'ArrowDown') { e.preventDefault(); if (idx < arr.length - 1) setSumberAplikasi(arr[idx + 1]); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (idx > 0) setSumberAplikasi(arr[idx - 1]); }
      else if (e.key === 'Enter') { 
        e.preventDefault(); 
        setIsKetAuto(true); setIsAdminManuallyEdited(false); setIsSumberModalOpen(false); 
        optTunaiRef.current?.focus();
      }
      else if (e.key === 'Escape') { e.preventDefault(); setIsSumberModalOpen(false); }
      return;
    }

    if (isTujuanModalOpen) {
      const arr = ['TUNAI LACI KASIR', 'NON TUNAI', '2X BAYAR (TUNAI & NON TUNAI)'];
      const idx = arr.indexOf(tujuanMasuk);
      if (e.key === 'ArrowDown') { e.preventDefault(); if (idx < arr.length - 1) setTujuanMasuk(arr[idx + 1]); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (idx > 0) setTujuanMasuk(arr[idx - 1]); }
      else if (e.key === 'Enter') { 
        e.preventDefault(); setIsTujuanModalOpen(false); keteranganRef.current?.focus();
      }
      else if (e.key === 'Escape') { e.preventDefault(); setIsTujuanModalOpen(false); }
      return;
    }

    const active = document.activeElement

    // Arrow Keys Navigation
    if (e.key === 'ArrowRight') {
      if (active === nominalRef.current) adminRef.current?.focus()
      else if (activeTheme !== 'TEMA_3') {
        if (active === btnDigitalRef.current) btnTarikRef.current?.focus()
        else if (active === btnTarikRef.current) btnAksesorisRef.current?.focus()
        else if (active === btnAksesorisRef.current) btnVoucherRef.current?.focus()
      }
    } else if (e.key === 'ArrowLeft') {
      if (active === adminRef.current) nominalRef.current?.focus()
      else if (activeTheme !== 'TEMA_3') {
        if (active === btnTarikRef.current) btnDigitalRef.current?.focus()
        else if (active === btnAksesorisRef.current) btnTarikRef.current?.focus()
        else if (active === btnVoucherRef.current) btnAksesorisRef.current?.focus()
      }
    } else if (e.key === 'ArrowDown') {
      if (activeTheme === 'TEMA_3') {
         if (active === btnTema3MainRef.current) keteranganRef.current?.focus()
         else if (active === keteranganRef.current) nominalRef.current?.focus()
         else if (active === nominalRef.current || active === adminRef.current) btnSimpanRef.current?.focus()
      } else {
         if ([btnDigitalRef,btnTarikRef,btnAksesorisRef,btnVoucherRef].some(r=>active===r.current)) sumberRef.current?.focus()
         else if (active === sumberRef.current) optTunaiRef.current?.focus()
         else if (active === optTunaiRef.current) keteranganRef.current?.focus()
         else if (active === keteranganRef.current) nominalRef.current?.focus()
         else if (active === nominalRef.current || active === adminRef.current) btnSimpanRef.current?.focus()
      }
    } else if (e.key === 'ArrowUp') {
      if (activeTheme === 'TEMA_3') {
         if (active === btnSimpanRef.current) nominalRef.current?.focus()
         else if (active === nominalRef.current || active === adminRef.current) keteranganRef.current?.focus()
         else if (active === keteranganRef.current) btnTema3MainRef.current?.focus()
      } else {
         if (active === sumberRef.current) btnDigitalRef.current?.focus()
         else if (active === optTunaiRef.current) sumberRef.current?.focus()
         else if (active === keteranganRef.current) optTunaiRef.current?.focus()
         else if (active === nominalRef.current || active === adminRef.current) keteranganRef.current?.focus()
         else if (active === btnSimpanRef.current) nominalRef.current?.focus()
      }
    }

    if (e.key === 'Enter') {
      if (active === keteranganRef.current) { e.preventDefault(); nominalRef.current?.focus() }
      else if (active === nominalRef.current) { e.preventDefault(); adminRef.current?.focus() }
      else if (active === adminRef.current) { e.preventDefault(); btnSimpanRef.current?.focus() }
      else if (active === btnSimpanRef.current) { e.preventDefault(); onSaveInternal() }
    }
  }

  const handleInputFocus = (e: React.FocusEvent<HTMLElement>) => {
    const target = e.target;
    setTimeout(() => {
      target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 150);
  };

  const handleSlideKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      setIsTema3SheetOpen(false);
      e.preventDefault();
      e.stopPropagation();
      return;
    }

    if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Backspace'].includes(e.key)) {
      e.stopPropagation(); // Mencegah bentrok dengan global handler
    } else {
      return;
    }

    const activeSlide = document.querySelector('#tema3-bottom-sheet .translate-x-0') as HTMLElement;
    if (!activeSlide) return;

    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const buttons = Array.from(activeSlide.querySelectorAll('button')) as HTMLElement[];
      let current = document.activeElement as HTMLElement;
      
      if (current && current.tagName !== 'BUTTON') {
         const closest = current.closest('button');
         if (closest) current = closest;
      }
      
      let index = buttons.indexOf(current);
      if (index === -1 && buttons.length > 0) {
        buttons[0].focus();
        return;
      }
      
      if (e.key === 'ArrowDown') {
        const next = index >= 0 && index < buttons.length - 1 ? buttons[index + 1] : buttons[0];
        if (next) next.focus();
      } else if (e.key === 'ArrowUp') {
        const prev = index > 0 ? buttons[index - 1] : buttons[buttons.length - 1];
        if (prev) prev.focus();
      }
    } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') {
      e.preventDefault();
      if (tema3Step === 'DIGITAL' || tema3Step === 'TARIK') setTema3Step('MAIN');
      else if (tema3Step === 'BANK_SELECTION') setTema3Step(activeMode === 'DIGITAL' ? 'DIGITAL' : 'TARIK');
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const current = document.activeElement as HTMLElement;
      const btn = current.tagName === 'BUTTON' ? current : current.closest('button');
      if (btn) btn.click();
    }
  };

  // Handler pemilihan preset otomatis:
  // Jika preset memiliki harga (Modal & Jual > 0, seperti Token Listrik / Pulsa di Order Kuota),
  // fee aplikasi tombol otomatis ditiadakan (di-nol-kan) agar tidak dobel fee,
  // dan nominal/admin diisi dari preset. Jika preset hanya teks keterangan (tanpa harga),
  // fee aplikasi tombol tetap dipertahankan.
  const handleSelectPresetItem = (p: any) => {
    if (!p) return;
    const pCat = p.kategori || 'Order Kuota';
    const safeKat = kategori || '';
    const cleanPKet = (p.keterangan || '').replace(new RegExp(`^${safeKat}\\s*(=|:|>)\\s*`, 'i'), '').trim();
    const upper = cleanPKet.toUpperCase();
    const pModal = Number(p.modal) || 0;
    const pJual = Number(p.jual) || 0;
    const pSysId = resolveSystemId(pCat, customLabels);
    const isOrderKuota = isChannelPpob(pSysId, customLabels) || pCat.toLowerCase() === 'order kuota' || pCat.toLowerCase() === 'sinergi pulsa';
    const hasPresetPricing = pModal > 0 && pJual > 0;

    // 1. Sinkronkan nama tujuan transaksi sesuai produk preset otomatis
    let matchedTujuan = selectedTujuan;
    if (upper.includes('PULSA')) matchedTujuan = 'PULSA';
    else if (upper.includes('TOKEN') || upper.includes('PLN') || upper.includes('LISTRIK')) matchedTujuan = 'TOKEN LISTRIK';
    else if (upper.includes('DANA')) matchedTujuan = 'DANA';
    else if (upper.includes('GOPAY')) matchedTujuan = 'GOPAY';
    else if (upper.includes('OVO')) matchedTujuan = 'OVO';
    else if (upper.includes('SHOPEE')) matchedTujuan = 'SHOPEEPAY';
    else if (upper.includes('LINKAJA')) matchedTujuan = 'LINKAJA';
    else if (upper.includes('MAXIM')) matchedTujuan = 'MAXIM';
    else if (upper.includes('PDAM')) matchedTujuan = 'PDAM';
    else if (!matchedTujuan) {
      matchedTujuan = cleanPKet.toUpperCase();
    }
    setSelectedTujuan(matchedTujuan);

    if (!selectedBank && (sumberAplikasi === 'BANK' || safeKat.toLowerCase().includes('bank'))) {
      if (upper.includes('BRI')) setSelectedBank('BANK BRI');
      else if (upper.includes('BCA')) setSelectedBank('BANK BCA');
      else if (upper.includes('BNI')) setSelectedBank('BANK BNI');
      else if (upper.includes('MANDIRI')) setSelectedBank('BANK MANDIRI');
    }

    // 2. KUNCI UTAMA: Tiadakan (nol-kan) fee aplikasi jika memilih preset yang memiliki harga!
    // Jika preset hanya teks keterangan (pModal === 0 && pJual === 0), pertahankan fee aplikasi yang dipilih.
    if (hasPresetPricing || (isOrderKuota && pModal > 0)) {
      setSelectedTujuanFee(0);
    }

    // 3. Set Keterangan produk: Simpan nama preset apa adanya (misal MAXIM ISI 40 / TOKEN LISTRIK 20K)
    setKeterangan(cleanPKet.toUpperCase());
    setIsKetAuto(true);

    // 4. Set Nominal & Admin (Modal & Jual)
    if (hasPresetPricing) {
      setIsAdminManuallyEdited(true);
      if (isOrderKuota && !isCurrentNominalAdmin) {
        setNominal(pModal.toLocaleString('id-ID').replace(/,/g, '.'));
        setAdmin(pJual.toLocaleString('id-ID').replace(/,/g, '.'));
        setTimeout(() => adminRef.current?.focus(), 50);
      } else {
        setNominal(pModal.toLocaleString('id-ID').replace(/,/g, '.'));
        const calculatedAdmin = Math.max(0, pJual - pModal);
        setAdmin(calculatedAdmin.toLocaleString('id-ID').replace(/,/g, '.'));
        setTimeout(() => adminRef.current?.focus(), 50);
      }
    } else if (pModal > 0) {
      setNominal(pModal.toLocaleString('id-ID').replace(/,/g, '.'));
      setTimeout(() => nominalRef.current?.focus(), 50);
    } else {
      setTimeout(() => nominalRef.current?.focus(), 50);
    }
  };

  const onSaveInternal = () => {
    setErrorMsg(null)

    // Validasi Wajib Keterangan jika subteks tidak dipilih pada mode DIGITAL
    if (activeMode === 'DIGITAL') {
      const mode = getPopupMode(sumberAplikasi);
      const subList = mode ? (popupLists[mode] || []) : [];
      const hasSubList = subList.length > 0;

      // Jika channel ada sub-pilihan: valid jika sudah ada sub-tujuan (selectedBank / selectedTujuan) ATAU kasir isi keterangan manual
      // Jika channel TIDAK ada sub-pilihan (misal DANA kosong): sudah valid otomatis!
      const hasSubteks = !hasSubList || 
                         (sumberAplikasi === 'BANK' ? Boolean(selectedBank && selectedBank.trim()) : Boolean(selectedTujuan && selectedTujuan.trim()));

      if (!hasSubteks && !keterangan.trim()) {
        setErrorMsg('Pilih sub-kategori/tujuan atau isi keterangan transaksi!');
        keteranganRef.current?.focus();
        return;
      }
    }

    // Validasi Wajib Keterangan jika pilihan LAINNYA / TAGIHAN LAIN dipilih
    if (isLainnyaActive) {
      const cleanKet = keterangan.replace(/^TARIK_TUNAI\|/i, '').trim();
      if (!cleanKet || isLainnyaItem(cleanKet)) {
        setErrorMsg('Pilihan LAINNYA wajib menulis nama bank / layanan / produk pada kolom keterangan!');
        keteranganRef.current?.focus();
        keteranganRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }
    
    // Combine manual keterangan with auto prefix (Format 2 Baris: Opsi A)
    let finalKeteranganBase = '';
    const isMasukDompetApp = activeMode === 'TARIK' && tarikMasukAppId !== 'OWNER';
    const selectedTarikSlot = (activeMode === 'TARIK' && !isMasukDompetApp)
      ? getConfiguredTarikSources(customLabels).find(s => s.id === resolveTarikSourceId(selectedSumber, customLabels))
      : undefined;
    if (activeMode === 'TARIK') {
      const tarikLevel1 = (customLabels['TARIK'] || 'TARIK TUNAI').toString().trim();
      const tarikSubLabel = isMasukDompetApp
        ? getChannelDisplayLabel(tarikMasukAppId, customLabels).trim()
        : (selectedTarikSlot?.label || selectedSumber || 'QRIS');
      const tarikPrefix = `${tarikLevel1} > ${tarikSubLabel}`.toUpperCase();
      const cleanManualKet = keterangan.replace(/^TARIK_TUNAI\|/i, '').trim();
      finalKeteranganBase = cleanManualKet ? `${tarikPrefix}\n${cleanManualKet}` : tarikPrefix;
    } else {
      finalKeteranganBase = (isKetAuto && autoTextPrefix) 
        ? (keterangan.trim() ? `${autoTextPrefix}\n${keterangan.trim()}` : autoTextPrefix)
        : (keterangan.trim() ? keterangan.trim() : (autoTextPrefix || kategori));
    }

    if (activeMode === 'DIGITAL' && selectedTujuanFee > 0 && !finalKeteranganBase.includes('[FEE_APP:')) {
      finalKeteranganBase += ` [FEE_APP:${selectedTujuanFee}]`;
    }

    if (activeMode === 'AKSESORIS') {
      const cleanNominal = parseInt(nominal.replace(/[^0-9]/g, '')) || 0
      if (cleanNominal <= 0) {
        setErrorMsg('Harga wajib diisi!')
        return
      }
      setAdmin('0')
      const isNonTunai = aksesorisPayMode === 'QRIS'
      let ketAksesoris = finalKeteranganBase
      if (isNonTunai && !ketAksesoris.toUpperCase().includes('[NON_TUNAI]')) {
        ketAksesoris += ' [NON_TUNAI]'
      }
      if (!ketAksesoris.toUpperCase().includes('[SYS:')) {
        ketAksesoris = `${ketAksesoris} [SYS:AKSESORIS]`.trim();
      }
      onSave(
        { kategori, nominal, admin: '0', keterangan: ketAksesoris }, 
        { activeTab: isNonTunai ? 'LAIN' : 'BARU', subTab: isNonTunai ? 'NON_TUNAI' : 'NORMAL', isAdminNonTunai: false }
      )
      setIsKetAuto(true)
      return
    }
    
    // Validasi Khusus Transfer & Tarik Tunai
    if (activeMode === 'DIGITAL' || activeMode === 'TARIK') {
      let cleanNominal = parseInt(nominal.replace(/[^0-9]/g, '')) || 0
      let cleanAdmin = parseInt(admin.replace(/[^0-9]/g, '')) || 0
      
      let saveNominal = nominal;
      let saveAdmin = admin;

      const isPpob = isPpobTx({ kategori }, customLabels);
      if (isPpob) {
        if (isCurrentNominalAdmin) {
          const calculatedModal = cleanNominal + selectedTujuanFee;
          const calculatedJual = cleanNominal + cleanAdmin;
          
          cleanNominal = calculatedModal;
          cleanAdmin = calculatedJual;
          saveNominal = formatInputRupiah(calculatedModal.toString());
          saveAdmin = formatInputRupiah(calculatedJual.toString());
        } else {
          // Mode MODAL_JUAL: jika ada fee aplikasi, tambahkan ke modal riil
          if (selectedTujuanFee > 0) {
            const calculatedModal = cleanNominal + selectedTujuanFee;
            cleanNominal = calculatedModal;
            saveNominal = formatInputRupiah(calculatedModal.toString());
            // saveAdmin tetap cleanAdmin (Harga Jual)
          }
        }
      }
      
      if (cleanNominal <= 0 || cleanAdmin <= 0) {
        setErrorMsg('Nominal & Admin Wajib diisi!')
        return
      }

      // Validasi khusus PPOB / Order Kuota: Jual HARUS lebih besar dari Modal
      if (isPpob) {
        if (cleanAdmin <= cleanNominal) {
          setErrorMsg(`Harga JUAL (${saveAdmin}) harus lebih besar dari MODAL (${saveNominal})!`)
          adminRef.current?.focus()
          return
        }
      } else {
        // Untuk kategori lain (Bank UOB, DANA, Flip, Tarik Tunai): Admin harus lebih kecil dari Nominal
        if (cleanAdmin >= cleanNominal) {
          setErrorMsg('⚠️ Perhatian: ADMIN biasanya lebih kecil dari NOMINAL. Pastikan tidak terbalik!')
          return
        }

        // METODE 2 (Seragam dengan Order Kuota):
        // Untuk semua transaksi DIGITAL non-PPOB yang memiliki Fee Aplikasi (Bank UOB, DANA, Flip):
        // - nominal disimpan sebagai Modal Riil (Nominal Pokok + Fee Aplikasi) -> Aset Bank & Uang Masuk akurat 100%
        // - admin_fee disimpan sebagai Laba Bersih (Admin Kasir - Fee Aplikasi) -> Laba sinkron di semua halaman & SQL
        if (activeMode === 'DIGITAL' && selectedTujuanFee > 0) {
          if (cleanAdmin <= selectedTujuanFee) {
            setErrorMsg(`Admin (${saveAdmin}) harus lebih besar dari Fee Aplikasi (${selectedTujuanFee.toLocaleString('id-ID')})!`)
            adminRef.current?.focus()
            return
          }
          const calculatedModal = cleanNominal + selectedTujuanFee;
          const calculatedNetAdmin = cleanAdmin - selectedTujuanFee;
          saveNominal = formatInputRupiah(calculatedModal.toString());
          saveAdmin = formatInputRupiah(calculatedNetAdmin.toString());
          if (!finalKeteranganBase.includes('[FEE_NET]')) {
            finalKeteranganBase += ' [FEE_NET]';
          }
        }
      }
      
      // Lanjutkan dengan saveNominal dan saveAdmin
      const activeTab = subMode === 'NORMAL' ? 'BARU' : 'LAIN'
      const subTab = subMode === 'NORMAL' ? 'KHUSUS' : subMode

      let withSysKet = finalKeteranganBase;
      if (activeMode === 'DIGITAL' && sumberAplikasi && !withSysKet.includes('[SYS:')) {
        withSysKet = `${withSysKet} [SYS:${sumberAplikasi}]`.trim();
      }
      if (activeMode === 'TARIK') {
        if (!withSysKet.includes('[SYS:')) {
          withSysKet = `${withSysKet} [SYS:TARIK]`.trim();
        }
        if (selectedTarikSlot && !withSysKet.includes('[TARIK_ID:')) {
          withSysKet = `${withSysKet} [TARIK_ID:${selectedTarikSlot.id}]`.trim();
        }
        if (tarikMasukAppId !== 'OWNER' && !withSysKet.includes('[MASUK_APP:')) {
          withSysKet = `${withSysKet} [MASUK_APP:${tarikMasukAppId}]`.trim();
        }
      }
      
      if (tujuanMasuk === '2X BAYAR (TUNAI & NON TUNAI)') {
        const nonTunaiAmount = parseInt(nominalNonTunaiSplit.replace(/\D/g, '') || '0', 10)
        const tunaiAmount = parseInt(nominalCashSplit.replace(/\D/g, '') || '0', 10)
        const totNominal = parseInt(nominal.replace(/\D/g, '') || '0', 10)
        
        if (tunaiAmount + nonTunaiAmount !== totNominal) {
          setErrorMsg('Total Tunai + Non Tunai harus sama dengan Nominal!')
          return
        }
        
        const splitKeterangan = `${withSysKet} [SPLIT: Tunai ${tunaiAmount.toLocaleString('id-ID')}, NonTunai ${nonTunaiAmount.toLocaleString('id-ID')}]`
        onSave({ kategori, nominal: saveNominal, admin: saveAdmin, keterangan: splitKeterangan }, { activeTab, subTab: subMode === 'NORMAL' ? 'KHUSUS' : (subTab as any), isAdminNonTunai, isSplit: true, nonTunaiAmount, tunaiAmount })
      } else {
        onSave({ kategori, nominal: saveNominal, admin: saveAdmin, keterangan: withSysKet }, { activeTab, subTab: subMode === 'NORMAL' ? 'KHUSUS' : (subTab as any), isAdminNonTunai })
      }
      setIsKetAuto(true)
      return;
    }

    const activeTab = subMode === 'NORMAL' ? 'BARU' : 'LAIN'
    const subTab = subMode === 'NORMAL' ? 'KHUSUS' : subMode
    
    if (tujuanMasuk === '2X BAYAR (TUNAI & NON TUNAI)') {
      const nonTunaiAmount = parseInt(nominalNonTunaiSplit.replace(/\D/g, '') || '0', 10)
      const tunaiAmount = parseInt(nominalCashSplit.replace(/\D/g, '') || '0', 10)
      const totNominal = parseInt(nominal.replace(/\D/g, '') || '0', 10)
      
      if (tunaiAmount + nonTunaiAmount !== totNominal) {
        setErrorMsg('Total Tunai + Non Tunai harus sama dengan Nominal!')
        return
      }
      
      const splitKeterangan = `${finalKeteranganBase} [SPLIT: Tunai ${tunaiAmount.toLocaleString('id-ID')}, NonTunai ${nonTunaiAmount.toLocaleString('id-ID')}]`
      onSave({ kategori, nominal, admin, keterangan: splitKeterangan }, { activeTab, subTab: subMode === 'NORMAL' ? 'KHUSUS' : (subTab as any), isAdminNonTunai, isSplit: true, nonTunaiAmount, tunaiAmount })
    } else {
      onSave({ kategori, nominal, admin, keterangan: finalKeteranganBase }, { activeTab, subTab: subMode === 'NORMAL' ? 'KHUSUS' : (subTab as any), isAdminNonTunai })
    }
    setIsKetAuto(true)
  }

  const [prevSaving, setPrevSaving] = useState(isSaving)
  React.useEffect(() => {
    if (prevSaving && !isSaving) {
      setNominal('')
      setAdmin('')
      setKeterangan('')
      setNominalCashSplit('')
      setNominalNonTunaiSplit('')
      setSelectedTujuanFee(0)
      setTarikMasukAppId('OWNER')
      if (!selectedSumber && visibleTarikSources.length > 0) {
        setSelectedSumber(visibleTarikSources[0].valueToken)
      }
    }
    setPrevSaving(isSaving)
  }, [isSaving, prevSaving, selectedSumber, visibleTarikSources])

  return (
    <div className={cn("relative w-full outline-none font-sans rounded-3xl overflow-hidden", activeTheme !== 'TEMA_3' ? "pb-3 pt-2.5" : "pb-4 pt-3")} onKeyDown={handleGlobalKeyDown} tabIndex={0}>
      <div className="absolute inset-0 overflow-hidden pointer-events-none -z-10" style={{background: activeTheme !== 'TEMA_3' ? '#f4f7fb' : '#ffffff'}}>
      </div>
      
      {/* HEADER ACTION BUTTONS */}
      <div className={cn("flex items-center gap-1.5 sm:gap-2 mb-3 px-2.5 sm:px-3", hideHeader ? "justify-end" : "justify-between")}>
        {!hideHeader && (
          <div className="flex flex-col min-w-0 flex-1">
            <h2 className="text-[16px] sm:text-[21px] font-black text-[#1a1a1a] leading-none tracking-tight truncate">Form Transaksi</h2>
            <p className="text-[10px] sm:text-[12px] font-bold text-[#666666] leading-tight mt-0.5 truncate">Kategori Layanan</p>
          </div>
        )}
        <div className="flex items-start gap-1 sm:gap-1.5 px-1.5 py-1 bg-white border border-gray-200 rounded-2xl shadow-sm shrink-0">
          <button
            type="button"
            onClick={() => {
              if (isActualOwner) {
                setTempLabels({ ...customLabels });
                setIsEditLabelsModalOpen(true);
              } else {
                onOpenTeksOtomatis?.();
              }
            }}
            className="flex flex-col items-center gap-0.5 cursor-pointer active:scale-95 transition-transform"
            title={isActualOwner ? "Kustomisasi Nama Tombol & Teks Otomatis" : "Setting Keterangan Otomatis"}
          >
            <span className="w-6 h-6 sm:w-8 sm:h-8 rounded-[8px] sm:rounded-[10px] bg-amber-500 hover:bg-amber-600 text-white flex items-center justify-center shadow-sm">
              <i className="fa-solid fa-pencil text-[10px] sm:text-[13px]"></i>
            </span>
            <span className="text-[7px] sm:text-[8px] font-black text-slate-600 leading-none truncate max-w-[30px] sm:max-w-[38px]">
              {isActualOwner ? 'Edit' : 'Teks'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => { setShowCalc(v => !v); setIsThemeMenuOpen(false); }}
            className="flex flex-col items-center gap-0.5 cursor-pointer active:scale-95 transition-transform"
            title="Kalkulator"
          >
            <span className="w-6 h-6 sm:w-8 sm:h-8 rounded-[8px] sm:rounded-[10px] bg-[#0066ff] hover:bg-blue-700 text-white flex items-center justify-center shadow-sm">
              <i className="fa-solid fa-calculator text-[10px] sm:text-[13px]"></i>
            </span>
            <span className="text-[7px] sm:text-[8px] font-black text-slate-600 leading-none truncate max-w-[30px] sm:max-w-[38px]">
              Hitung
            </span>
          </button>

          <div className="relative z-50">
            <button 
              type="button"
              onClick={() => setIsThemeMenuOpen(!isThemeMenuOpen)}
              className="flex flex-col items-center gap-0.5 cursor-pointer active:scale-95 transition-transform"
              title="Pilih Tema"
            >
            <span className="w-6 h-6 sm:w-8 sm:h-8 rounded-[8px] sm:rounded-[10px] bg-[#0066ff] hover:bg-blue-700 text-white flex items-center justify-center shadow-sm">
                <i className="fa-solid fa-palette text-[10px] sm:text-[13px]"></i>
              </span>
              <span className="text-[7px] sm:text-[8px] font-black text-slate-600 leading-none truncate max-w-[30px] sm:max-w-[38px]">
                Tema
              </span>
            </button>
          
            {isThemeMenuOpen && (
              <div className="absolute right-0 top-11 w-40 bg-white rounded-xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.1)] border border-gray-100 py-1.5 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                <p className="px-3 pb-1.5 text-[9px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-50 mb-1">Pilih Tema</p>
                <button onClick={() => { setActiveTheme('TEMA_1'); setIsThemeMenuOpen(false); }} className={cn("w-full text-left px-3 py-2 text-[11px] font-bold transition-colors", activeTheme === 'TEMA_1' ? "text-blue-600 bg-blue-50" : "text-slate-700 hover:bg-blue-50 hover:text-blue-600")}>Tema 1 (Classic)</button>
                <button onClick={() => { setActiveTheme('TEMA_2'); setIsThemeMenuOpen(false); }} className={cn("w-full text-left px-3 py-2 text-[11px] font-bold transition-colors", activeTheme === 'TEMA_2' ? "text-blue-600 bg-blue-50" : "text-slate-700 hover:bg-blue-50 hover:text-blue-600")}>Tema 2 (Utama)</button>
                <button onClick={() => { setActiveTheme('TEMA_3'); setIsThemeMenuOpen(false); }} className={cn("w-full text-left px-3 py-2 text-[11px] font-bold transition-colors", activeTheme === 'TEMA_3' ? "text-blue-600 bg-blue-50" : "text-slate-700 hover:bg-blue-50 hover:text-blue-600")}>Tema 3 (Sidebar)</button>
              </div>
            )}
          </div>

          {onOpenWalletModal && (
            <button
              type="button"
              onClick={() => {
                setIsThemeMenuOpen(false);
                onOpenWalletModal();
              }}
              className="flex flex-col items-center gap-0.5 cursor-pointer active:scale-95 transition-transform"
              title={walletMode ? "Rincian Dompet Aset Bank (+ Tambah / Pindah Saldo)" : "Buka Pengaturan Isi Saldo"}
            >
              <span className="w-6 h-6 sm:w-8 sm:h-8 rounded-[8px] sm:rounded-[10px] bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center shadow-sm">
                <i className="fa-solid fa-wallet text-[10px] sm:text-[13px]"></i>
              </span>
              <span className="text-[7px] sm:text-[8px] font-black text-slate-600 leading-none truncate max-w-[30px] sm:max-w-[38px]">
                Dompet
              </span>
            </button>
          )}

          {onOpenClosingModal && (
            <button
              type="button"
              onClick={() => {
                setIsThemeMenuOpen(false);
                onOpenClosingModal();
              }}
              className="flex flex-col items-center gap-0.5 cursor-pointer active:scale-95 transition-transform"
              title="Buka Update Saldo Closing"
            >
              <span className="w-6 h-6 sm:w-8 sm:h-8 rounded-[8px] sm:rounded-[10px] bg-purple-600 hover:bg-purple-700 text-white flex items-center justify-center shadow-sm">
                <i className="fa-solid fa-scale-balanced text-[10px] sm:text-[13px]"></i>
              </span>
              <span className="text-[7px] sm:text-[8px] font-black text-slate-600 leading-none truncate max-w-[30px] sm:max-w-[38px]">
                Closing
              </span>
            </button>
          )}
        </div>
      </div>

      {/* ===== PANEL KALKULATOR ===== */}
      {showCalc && (
        <div className="mb-4 animate-in fade-in slide-in-from-top-3 duration-300">
          <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-2xl p-4 shadow-[0_8px_30px_-8px_rgba(0,0,0,0.4)] border border-slate-700">
            {/* Layar kalkulator */}
            <div className="bg-slate-950/80 rounded-xl px-4 py-3 mb-3 min-h-[68px] flex flex-col justify-end items-end border border-slate-700/50">
              <p className="text-slate-500 text-[10px] font-mono leading-none min-h-[14px] truncate w-full text-right">{calcExpression || '\u00a0'}</p>
              <p className="text-white text-2xl font-black font-mono leading-tight tracking-wider mt-1 truncate max-w-full">{calcDisplay}</p>
            </div>
            {/* Grid tombol */}
            {([
              ['C', '±', '⌫', '÷'],
              ['7', '8', '9', '×'],
              ['4', '5', '6', '−'],
              ['1', '2', '3', '+'],
              ['0', ',', '=', '='],
            ] as const).map((row, ri) => (
              <div key={ri} className="grid grid-cols-4 gap-1.5 mb-1.5">
                {row.map((btn, bi) => {
                  if (ri === 4 && bi === 2) return null
                  const isOp = ['+', '−', '×', '÷'].includes(btn)
                  const isEq = btn === '='
                  const isClear = btn === 'C'
                  const opToInternal: Record<string,string> = {'÷':'/','×':'*','−':'-','+':'+'}
                  const isActiveOp = calcOperator === (opToInternal[btn] || '') && calcNewInput
                  return (
                    <button
                      key={`${ri}-${bi}`}
                      onClick={() => handleCalcBtn(btn)}
                      className={cn(
                        'h-12 rounded-xl font-black text-[15px] transition-all active:scale-95 select-none',
                        ri === 4 && bi === 3 ? 'col-span-2' : '',
                        isClear ? 'bg-rose-500 text-white hover:bg-rose-400 shadow-sm'
                          : isEq ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm hover:from-amber-300'
                          : isOp ? cn('hover:bg-slate-600', isActiveOp ? 'bg-slate-500 text-amber-400' : 'bg-slate-700 text-amber-400')
                          : btn === '±' || btn === '⌫' ? 'bg-slate-600 text-slate-200 hover:bg-slate-500'
                          : 'bg-slate-700 text-white hover:bg-slate-600'
                      )}
                    >
                      {btn}
                    </button>
                  )
                })}
              </div>
            ))}
            {/* Tombol Pakai */}
            <button
              onClick={applyCalcToNominal}
              className="w-full mt-2 h-12 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-black text-[12px] uppercase tracking-widest flex items-center justify-center gap-2 hover:from-emerald-400 transition-all shadow-md active:scale-[0.98]"
            >
              <i className="fa-solid fa-check-double text-sm"></i>
              Pakai sebagai Nominal
            </button>
          </div>
        </div>
      )}

      {activeTheme === 'TEMA_1' ? (
      <>
      <div className="grid grid-cols-4 gap-1.5 mb-1.5 px-3">
        {([
          { id: 'DIGITAL', label: customLabels['DIGITAL'] || 'Transfer', icon: 'fa-paper-plane', key: 'Q', ref: btnDigitalRef, active: 'from-blue-500 to-blue-700 shadow-blue-500/40', ic: 'text-blue-500', hov: 'hover:bg-blue-50 hover:border-blue-200' },
          { id: 'TARIK', label: customLabels['TARIK'] || 'Tarik Tunai', icon: 'fa-money-bill-transfer', key: 'W', ref: btnTarikRef, active: 'from-red-500 to-red-700 shadow-red-500/40', ic: 'text-red-500', hov: 'hover:bg-red-50 hover:border-red-200' },
          { id: 'AKSESORIS', label: customLabels['AKSESORIS'] || 'Aksesoris', icon: 'fa-headset', key: 'E', ref: btnAksesorisRef, active: 'from-emerald-500 to-emerald-700 shadow-emerald-500/40', ic: 'text-emerald-500', hov: 'hover:bg-emerald-50 hover:border-emerald-200' },
          { id: 'VOUCHER', label: (customLabels['VOUCHER'] && customLabels['VOUCHER'].toLowerCase() !== 'voucher' ? customLabels['VOUCHER'] : 'Paket Data'), icon: 'fa-box-open', key: 'R', ref: btnVoucherRef, active: 'from-orange-500 to-orange-700 shadow-orange-500/40', ic: 'text-orange-500', hov: 'hover:bg-orange-50 hover:border-orange-200' },
        ] as const).map((mode) => {
          const isAct = activeMode === mode.id
          return (
            <button
              key={mode.id}
              ref={mode.ref as any}
              onClick={() => {
                if (mode.id === 'VOUCHER') { if (onOpenVoucherJualCepat) onOpenVoucherJualCepat(); return }
                if (activeMode === mode.id) {
                  setActiveMode('');
                  return;
                }
                setActiveMode(mode.id as any); setIsAdminManuallyEdited(false)
                if (mode.id === 'TARIK') {
                  setKategori('Tarik Tunai')
                  setSelectedTujuanFee(0)
                } else if (mode.id === 'AKSESORIS') {
                  setKategori('Aksesoris')
                  setClassicPopupMode('AKSESORIS')
                } else {
                  setKategori('')
                  setSumberAplikasi('')
                  setActiveSubCategory('')
                }
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.click()}
              className={cn(
                'relative flex flex-col items-center justify-center py-2 px-1 rounded-xl border-2 transition-all duration-300 gap-1 outline-none overflow-hidden min-w-0',
                isAct ? `bg-gradient-to-br ${mode.active} border-transparent text-white shadow-sm scale-[1.02] z-10` : cn('bg-white border-gray-100 text-gray-600', mode.hov)
              )}
            >
              {/* Shortcut Badge */}
              <span className={cn('absolute top-1 left-1.5 text-[7.5px] font-black leading-none px-1 py-0.5 rounded', isAct ? 'bg-white/25 text-white' : 'bg-gray-100 text-gray-400')}>{mode.key}</span>
              <div className={cn('w-7 h-7 rounded-full flex items-center justify-center', isAct ? 'bg-white/20 shadow-inner' : 'bg-gray-50')}>
                <i className={cn('fa-solid', mode.icon, 'text-[12px]', isAct ? 'text-white' : mode.ic)}></i>
              </div>
              <span className={cn('text-[8.5px] font-black uppercase tracking-tight text-center leading-none', isAct ? 'text-white' : 'text-gray-700')}>{mode.label}</span>
            </button>
          )
        })}
      </div>

      <div className="space-y-1">
        {/* === WIZARD TRANSFER (DIGITAL) === */}
        {activeMode === 'DIGITAL' && (
          <div className="bg-white rounded-2xl border border-gray-100 pt-1.5 px-2 pb-1 shadow-sm mb-1 animate-in fade-in slide-in-from-top-2">
            {/* KOLOM 1: SUMBER UANG KELUAR */}
            <div className="mb-0">
              <div className="flex items-center justify-between mb-1">
                <h3 className="text-[10px] font-black text-[#0c1f44] flex items-center gap-1.5 uppercase tracking-wider">
                  <div className="w-1.5 h-3 bg-[#0066ff] rounded-full"></div>
                  PILIH SUMBER APLIKASI BANK
                </h3>
                <button 
                  type="button"
                  onClick={() => setIsTujuanModalOpen(true)}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-xl border-2 text-[10px] font-black uppercase transition-all shadow-xs cursor-pointer group shrink-0",
                    tujuanMasuk === 'NON TUNAI'
                      ? "bg-purple-50 hover:bg-purple-100 text-purple-950 border-purple-300 shadow-purple-50"
                      : tujuanMasuk === '2X BAYAR (TUNAI & NON TUNAI)'
                      ? "bg-blue-50 hover:bg-blue-100 text-blue-950 border-blue-300 shadow-blue-50"
                      : "bg-emerald-50 hover:bg-emerald-100 text-emerald-950 border-emerald-300 shadow-emerald-50"
                  )}
                  title="Pilih Sumber Uang Masuk"
                >
                  <div className={cn(
                    "w-2 h-2 rounded-full shrink-0 shadow-xs",
                    tujuanMasuk === 'NON TUNAI'
                      ? "bg-purple-600"
                      : tujuanMasuk === '2X BAYAR (TUNAI & NON TUNAI)'
                      ? "bg-blue-600"
                      : "bg-emerald-500 animate-pulse"
                  )}></div>
                  <span className="font-extrabold text-[8.5px] opacity-75">MASUK:</span>
                  <span className="font-black text-[10px] tracking-tight">
                    {tujuanMasuk}
                  </span>
                  <i className="fa-solid fa-chevron-down text-[8px] opacity-70 ml-0.5 group-hover:translate-y-0.5 transition-transform"></i>
                </button>
              </div>
              <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.max(1, frontFourChannels.length + (extraPopupChannels.length > 0 ? 1 : 0))}, minmax(0, 1fr))` }}>
                {frontFourChannels.map(src => {
                  const normSumber = normalizeChannelKey(sumberAplikasi);
                  const isSel = normSumber === src.id || sumberAplikasi === src.id;
                  return (
                    <button
                      key={src.id}
                      onClick={() => handleTransferCategoryClick(src.id, false)}
                      onDoubleClick={() => handleTransferCategoryClick(src.id, true)}
                      className={cn(
                        "relative flex flex-col items-center justify-center py-1.5 px-0.5 rounded-xl border-2 transition-all duration-300 min-w-0",
                        isSel ? "border-[#0c1f44] shadow-sm scale-[1.02]" : "border-gray-100 hover:border-gray-300"
                      )}
                    >
                      {isSel && (
                         <div className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 text-white flex items-center justify-center border border-white shadow-sm z-10">
                           <i className="fa-solid fa-check text-[6.5px]"></i>
                         </div>
                      )}
                      <div className={cn("w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center mb-0.5 shrink-0", isSel ? "bg-[#0c1f44] text-white" : "bg-blue-50 text-[#0066ff]")}>
                        <i className={cn("fa-solid text-[10px] sm:text-xs", src.icon)}></i>
                      </div>
                      <span className={cn("text-[7.5px] sm:text-[8.5px] font-black leading-tight text-center truncate w-full px-0.5", isSel ? "text-[#0c1f44]" : "text-gray-700")}>{src.label}</span>
                      <span className="text-[6px] sm:text-[6.5px] font-bold text-gray-400 leading-none truncate">{src.sub}</span>
                    </button>
                  )
                })}
                {extraPopupChannels.length > 0 && (() => {
                  const normSumber = normalizeChannelKey(sumberAplikasi);
                  const activeExtra = extraPopupChannels.find(c => c.id === normSumber);
                  const isSel = Boolean(activeExtra);
                  return (
                    <button
                      type="button"
                      onClick={() => setIsMoreAppsPopupOpen(true)}
                      className={cn(
                        "relative flex flex-col items-center justify-center py-1.5 px-0.5 rounded-xl border-2 transition-all duration-300 min-w-0 cursor-pointer",
                        isSel ? "border-[#0c1f44] bg-blue-50/40 shadow-sm scale-[1.02]" : "border-dashed border-slate-300 hover:border-blue-400 bg-slate-50/70"
                      )}
                    >
                      {isSel && (
                        <div className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 text-white flex items-center justify-center border border-white shadow-sm z-10">
                          <i className="fa-solid fa-check text-[6.5px]"></i>
                        </div>
                      )}
                      <div className={cn("w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center mb-0.5 shrink-0", isSel ? "bg-[#0c1f44] text-white" : "bg-slate-200 text-slate-600")}>
                        <i className={cn("fa-solid text-[10px] sm:text-xs", activeExtra ? activeExtra.icon : "fa-grip")}></i>
                      </div>
                      <span className={cn("text-[7.5px] sm:text-[8.5px] font-black leading-tight text-center truncate w-full px-0.5", isSel ? "text-[#0c1f44]" : "text-slate-700")}>
                        {activeExtra ? activeExtra.label : 'Lainnya'}
                      </span>
                      <span className="text-[6px] sm:text-[6.5px] font-bold text-slate-400 leading-none truncate">
                        +{extraPopupChannels.length} App
                      </span>
                    </button>
                  );
                })()}
              </div>
            </div>
          </div>
        )}

        {/* Quick Picker - Sumber (Tarik Tunai) */}
        {activeMode === 'TARIK' && (
          <div className="animate-in fade-in slide-in-from-top-2 duration-300 bg-gray-50/80 rounded-2xl border border-gray-100 p-2">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <p className="text-[9px] font-black text-gray-600 uppercase tracking-widest flex items-center gap-1 shrink-0">
                <i className="fa-solid fa-credit-card text-emerald-500"></i> Pilih Sumber Masuk:
              </p>
              <div className="flex items-center gap-1.5 min-w-0">
                <select
                  value={tarikMasukAppId}
                  onChange={e => handleSelectTarikMasukApp(e.target.value)}
                  className={cn(
                    "text-[9.5px] font-black rounded-xl border px-2 py-1 outline-none transition-all cursor-pointer max-w-[165px] truncate",
                    tarikMasukAppId === 'OWNER'
                      ? "bg-white border-gray-200 text-slate-700"
                      : "bg-emerald-50 border-emerald-400 text-emerald-800"
                  )}
                  title="Pilih tujuan dompet aplikasi untuk uang non-tunai masuk"
                >
                  <option value="OWNER">Dompet Owner (Default)</option>
                  {visibleChannels.map(ch => (
                    <option key={ch.id} value={ch.id}>
                      Masuk: {ch.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowTarikMasukInfo(true);
                  }}
                  title="Info Tujuan Uang Masuk Tarik Tunai"
                  aria-label="Penjelasan Tujuan Uang Masuk Tarik Tunai"
                  className="w-5 h-5 rounded-full bg-slate-200 hover:bg-blue-100 text-slate-700 hover:text-[#0066ff] flex items-center justify-center text-[10px] font-black leading-none transition-colors shrink-0 cursor-pointer"
                >
                  !
                </button>
              </div>
            </div>
            <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, visibleTarikSources.length)}, minmax(0, 1fr))` }}>
              {visibleTarikSources.map((item) => {
                const isSelected = tarikMasukAppId === 'OWNER' && resolveTarikSourceId(selectedSumber, customLabels) === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => { 
                      setTarikMasukAppId('OWNER');
                      setSelectedSumber(item.valueToken); 
                      setSelectedTujuanFee(0);
                      setIsKetAuto(true);
                      setSumberAplikasi('TUNAI LACI KASIR');
                      setTujuanMasuk(item.valueToken);
                      setTimeout(() => keteranganRef.current?.focus(), 100);
                    }}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1 p-2 rounded-xl border-2 transition-all duration-300 relative bg-white overflow-hidden",
                      isSelected ? "border-emerald-500 shadow-[0_4px_12px_-4px_rgba(16,185,129,0.4)] scale-[1.03]" : "border-gray-100 hover:border-emerald-200 hover:bg-emerald-50/50"
                    )}
                  >
                    {isSelected && (
                      <div className="absolute top-0 right-0 w-8 h-8 bg-emerald-500 rotate-45 translate-x-4 -translate-y-4">
                        <i className="fa-solid fa-check text-white text-[8px] absolute bottom-1 left-3.5 -rotate-45"></i>
                      </div>
                    )}
                    <div className={cn(
                      "w-7 h-7 rounded-full flex items-center justify-center transition-all",
                      isSelected ? "bg-emerald-500 text-white" : "bg-gray-50 text-gray-400"
                    )}>
                      <i className={cn("fa-solid text-[11px]", item.icon, isSelected ? "text-white" : item.color)}></i>
                    </div>
                    <span className={cn(
                      "text-[8px] font-black uppercase text-center leading-tight",
                      isSelected ? "text-[#0c1f44]" : "text-gray-500"
                    )}>{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Quick Picker / Selector - Aksesoris */}
        {activeMode === 'AKSESORIS' && (
          <div className="animate-in fade-in slide-in-from-top-2 duration-300 bg-emerald-50/80 rounded-2xl border border-emerald-100 p-2 mb-1.5">
            <div className="flex items-center justify-between mb-1">
              <p className="text-[9px] font-black text-emerald-800 uppercase tracking-widest flex items-center gap-1">
                <i className="fa-solid fa-headset text-emerald-600"></i> Pilihan Aksesoris:
              </p>
              <button
                type="button"
                onClick={() => setClassicPopupMode('AKSESORIS')}
                className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[8px] font-black uppercase tracking-wider shadow-xs flex items-center gap-1 transition-all"
              >
                <i className="fa-solid fa-grid-2 text-[7px]"></i>
                <span>PILIH / UBAH</span>
              </button>
            </div>
            <div 
              onClick={() => setClassicPopupMode('AKSESORIS')}
              className="flex items-center justify-between bg-white px-2.5 py-1.5 rounded-xl border border-emerald-200 cursor-pointer hover:border-emerald-400 transition-colors"
            >
              <span className="text-[11px] font-black text-slate-800">
                {keterangan || <span className="text-slate-400 italic">Klik untuk memilih jenis aksesoris</span>}
              </span>
              <span className="text-[9px] font-bold text-emerald-600">
                Pilih
              </span>
            </div>
          </div>
        )}

        {/* KARTU UTAMA TEMA 1: KETERANGAN + NOMINAL/ADMIN + MULTI PAY + SIMPAN + RINGKASAN */}
        <div className="mx-1.5 sm:mx-2 mb-2 bg-[#eef5ff] rounded-[24px] border-[1.5px] border-blue-200/90 shadow-[0_3px_14px_-4px_rgba(0,102,255,0.14)] px-2.5 py-2.5 space-y-2">
        <div className="relative group">
          <div className="rounded-xl px-0.5">
            <div className="flex justify-between items-center mb-1.5">
              <label className="text-[11px] font-black text-[#0c1f44] flex items-center gap-1.5">
                <div className="w-4 h-4 rounded-full bg-[#0066ff] flex items-center justify-center shadow-xs">
                  <i className="fa-solid fa-file-lines text-white text-[8px]"></i>
                </div>
                <span>Keterangan Transaksi</span>
                {isLainnyaActive && (
                  <span className="text-[8px] font-black text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded uppercase">
                    Wajib Diisi
                  </span>
                )}
              </label>
              <label className="flex items-center gap-1 cursor-pointer bg-[#0066ff] px-2 py-0.5 rounded-md shadow-xs hover:bg-blue-700 transition-colors">
                <input type="checkbox" checked={isKetAuto} onChange={(e) => setIsKetAuto(e.target.checked)} className="w-2.5 h-2.5 accent-white rounded-sm cursor-pointer" />
                <span className="text-[8.5px] font-bold text-white uppercase tracking-wider">OTOMATIS</span>
              </label>
            </div>
            <div className={cn(
              "bg-white rounded-xl border px-2.5 py-1.5 transition-all flex flex-col",
              isLainnyaActive && !keterangan.trim()
                ? "border-amber-400 ring-2 ring-amber-200/60 bg-amber-50/20"
                : "border-blue-200/80 focus-within:ring-2 focus-within:ring-blue-100 focus-within:border-[#0066ff]"
            )}>
              {isKetAuto && autoTextPrefix && (
                <div className="text-[10.5px] font-black text-[#0066ff] mb-1 pb-1 border-b border-slate-100">
                  {autoTextPrefix}
                </div>
              )}
              <textarea 
                ref={keteranganRef}
                onFocus={handleInputFocus}
                rows={isKetAuto ? 1 : 2} 
                placeholder={isLainnyaActive ? "Wajib tulis nama layanan / bank / produk disini..." : "Keterangan tambahan (opsional)..."} 
                value={activeMode === 'TARIK' && keterangan.startsWith('TARIK_TUNAI|') ? keterangan.substring(12) : keterangan}
                onChange={(e) => {
                  const val = e.target.value ? e.target.value.charAt(0).toUpperCase() + e.target.value.slice(1) : '';
                  setKeterangan(val);
                  setErrorMsg(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setTimeout(() => {
                      nominalRef.current?.focus();
                      nominalRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }, 10);
                  }
                }}
                className="w-full resize-none text-[11px] font-bold text-gray-700 bg-transparent outline-none p-0 min-h-[20px]"
              ></textarea>
            </div>
          </div>

          {/* Autocomplete Suggestions */}
          {presets && presets.length > 0 && (activeMode === 'DIGITAL' || activeMode === 'TARIK') && (
            <div className="mt-1 flex flex-wrap gap-1">
              {(() => {
                const safeKet = keterangan || selectedTujuan || selectedBank || '';
                const safeKat = kategori || '';
                const cleanQuery = safeKet.toUpperCase()
                  .replace(safeKat.toUpperCase(), '')
                  .replace(/=/g, '')
                  .replace(/-/g, '')
                  .replace(/>/g, '')
                  .trim()
                  .toLowerCase();
                const searchWords = cleanQuery.split(/\s+/).filter(Boolean);
                
                // Only show if user has typed something and there's a match
                if (searchWords.length === 0) return null;
                
                const safeKatSysId = resolveSystemId(safeKat, customLabels);
                const filtered = presets.filter(p => {
                  if (!p || p.id?.startsWith?.('_') || typeof p.keterangan !== 'string' || !p.keterangan.trim()) return false;
                  const pCat = p.kategori || 'Order Kuota';
                  const pKetLower = p.keterangan.toLowerCase();
                  const pSysId = resolveSystemId(pCat, customLabels);
                  const catMatch = pCat.toLowerCase() === safeKat.toLowerCase() || (pSysId !== 'OTHER' && pSysId === safeKatSysId);
                  return catMatch && searchWords.every(w => pKetLower.includes(w));
                });
                
                if (filtered.length === 0) return null;
                
                return filtered.map(p => {
                  const pCat = p.kategori || 'Order Kuota';
                  const pKet = p.keterangan || '';
                  const pModal = Number(p.modal) || 0;
                  const pJual = Number(p.jual) || 0;
                  const pSysId = resolveSystemId(pCat, customLabels);
                  const isOrderKuota = isChannelPpob(pSysId, customLabels) || pCat.toLowerCase() === 'order kuota' || pCat.toLowerCase() === 'sinergi pulsa';
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPresetItem(p)}
                      className="bg-purple-100 hover:bg-purple-200 text-purple-700 text-[9px] font-black uppercase tracking-tighter px-2 py-1 rounded-md transition-all text-left cursor-pointer"
                    >
                      {isOrderKuota
                        ? (orderKuotaMode === 'NOMINAL_ADMIN' 
                            ? `${pKet} (Nom:${pModal / 1000}k Adm:${Math.max(0, pJual - pModal) / 1000}k)` 
                            : `${pKet} (M:${pModal / 1000}k J:${pJual / 1000}k)`)
                        : pKet}
                    </button>
                  );
                })
              })()}
            </div>
          )}
        </div>

        {/* PAYMENT MODE TOGGLE FOR AKSESORIS */}
        {activeMode === 'AKSESORIS' && (
          <div className="flex gap-2 animate-in fade-in slide-in-from-top-2 duration-300">
            <button
              onClick={() => setAksesorisPayMode('TUNAI')}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 py-2 rounded-xl border-2 font-black text-[10px] uppercase tracking-widest transition-all',
                aksesorisPayMode === 'TUNAI'
                  ? 'bg-emerald-500 border-emerald-500 text-white shadow-[0_4px_12px_-4px_rgba(16,185,129,0.5)]'
                  : 'bg-white border-gray-200 text-gray-500 hover:border-emerald-300'
              )}
            >
              <i className="fa-solid fa-cash-register text-[11px]"></i>
              <span>CASH / LACI</span>
              {aksesorisPayMode === 'TUNAI' && <i className="fa-solid fa-check text-[10px]"></i>}
            </button>
            <button
              onClick={() => setAksesorisPayMode('QRIS')}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 py-2 rounded-xl border-2 font-black text-[10px] uppercase tracking-widest transition-all',
                aksesorisPayMode === 'QRIS'
                  ? 'bg-blue-500 border-blue-500 text-white shadow-[0_4px_12px_-4px_rgba(59,130,246,0.5)]'
                  : 'bg-white border-gray-200 text-gray-500 hover:border-blue-300'
              )}
            >
              <i className="fa-solid fa-qrcode text-[11px]"></i>
              <span>NON TUNAI / QRIS</span>
              {aksesorisPayMode === 'QRIS' && <i className="fa-solid fa-check text-[10px]"></i>}
            </button>
          </div>
        )}

        {/* INPUT MODE TOGGLE (ORDER KUOTA ONLY) */}
        {kategori === 'Order Kuota' && (
          <div className="flex items-center justify-between bg-white/90 rounded-xl px-2.5 py-1.5 border border-blue-200/80">
             <span className="text-[9.5px] font-black text-blue-800 uppercase tracking-wider">Mode Input:</span>
             <div className="flex gap-1 bg-slate-100/80 rounded-lg p-0.5 border border-blue-100">
                <button 
                  onClick={() => { 
                    setOrderKuotaMode('NOMINAL_ADMIN'); 
                    const username = localStorage.getItem('alphaPro_username') || 'unknown';
                    localStorage.setItem(`app_order_kuota_explicit_${username}`, 'true');
                    setNominal(''); 
                    setAdmin(''); 
                  }}
                  className={cn("px-2.5 py-1 rounded-md text-[9px] font-black uppercase transition-all", orderKuotaMode === 'NOMINAL_ADMIN' ? "bg-[#0066ff] text-white shadow-xs" : "text-gray-500 hover:bg-white")}
                >Nominal & Admin</button>
                <button 
                  onClick={() => { 
                    setOrderKuotaMode('MODAL_JUAL'); 
                    const username = localStorage.getItem('alphaPro_username') || 'unknown';
                    localStorage.setItem(`app_order_kuota_explicit_${username}`, 'true');
                    setNominal(''); 
                    setAdmin(''); 
                  }}
                  className={cn("px-2.5 py-1 rounded-md text-[9px] font-black uppercase transition-all", orderKuotaMode === 'MODAL_JUAL' ? "bg-[#0066ff] text-white shadow-xs" : "text-gray-500 hover:bg-white")}
                >Jual & Modal</button>
             </div>
          </div>
        )}

        <div className="flex gap-2 flex-nowrap">
          <div className="relative group flex-1 min-w-0">
            <div className="flex justify-between items-center mb-1 px-0.5 gap-1">
              <label className="flex items-center text-[10px] font-black text-gray-700 uppercase tracking-wider gap-1 whitespace-nowrap">
                <i className={cn("fa-solid", kategori === 'Order Kuota' ? "fa-box text-[#0066ff]" : "fa-coins text-[#0066ff]")}></i>
                {kategori === 'Order Kuota' ? (orderKuotaMode === 'NOMINAL_ADMIN' ? 'Nominal' : 'Modal') : 'Nominal'}
              </label>
              <div className="flex items-center gap-1 ml-auto shrink-0">
                <label
                  className={cn(
                    "flex items-center gap-1 cursor-pointer px-1.5 py-0.5 rounded-md shadow-xs transition-colors",
                    tujuanMasuk === '2X BAYAR (TUNAI & NON TUNAI)' ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-[#0066ff] hover:bg-blue-700'
                  )}
                  onClick={e => e.stopPropagation()}
                >
                  <input type="checkbox" checked={tujuanMasuk === '2X BAYAR (TUNAI & NON TUNAI)'} onChange={e => {
                    e.stopPropagation();
                    if (e.target.checked) setTujuanMasuk('2X BAYAR (TUNAI & NON TUNAI)')
                    else setTujuanMasuk('TUNAI LACI KASIR')
                  }} className="w-2.5 h-2.5 accent-white rounded-sm" />
                  <span className="text-[9px] font-bold text-white whitespace-nowrap">Multi Pay</span>
                </label>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowMultiPayInfo(true);
                  }}
                  title="Apa itu Multi Pay?"
                  aria-label="Penjelasan Multi Pay"
                  className="w-4 h-4 rounded-full bg-slate-200 hover:bg-blue-100 text-slate-600 hover:text-[#0066ff] flex items-center justify-center text-[9px] font-black leading-none transition-colors shrink-0"
                >
                  !
                </button>
              </div>
            </div>
            <div className="relative">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs pointer-events-none">Rp</div>
              <input 
                ref={nominalRef}
                type="text" 
                inputMode="numeric" 
                placeholder="0" 
                value={nominal}
                onFocus={handleInputFocus}
                onChange={(e) => { setNominal(formatInputRupiah(e.target.value)); setErrorMsg(null); setIsAdminManuallyEdited(false); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setTimeout(() => {
                      if (activeMode === 'AKSESORIS') btnSimpanRef.current?.click();
                      else if (kategori === 'Order Kuota' && orderKuotaMode !== 'NOMINAL_ADMIN') btnSimpanRef.current?.click();
                      else {
                        adminRef.current?.focus();
                        adminRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }
                    }, 10);
                  }
                }}
                className="w-full text-[15px] font-black h-[40px] pl-9 pr-3 rounded-xl border border-blue-200/80 bg-white focus:bg-white focus:border-yellow-400 focus:ring-3 focus:ring-yellow-50 outline-none transition-all tabular-nums"
              />
            </div>
          </div>

          {activeMode !== 'AKSESORIS' && (
          <div className="relative group flex-1 min-w-0">
            <div className="flex items-center gap-1.5 mb-1 px-0.5">
              <label className="flex items-center text-[10px] font-black text-gray-700 uppercase tracking-wider gap-1 whitespace-nowrap">
                <i className={cn("fa-solid text-[10px]", kategori === 'Order Kuota' ? "fa-tag text-[#0066ff]" : "fa-hand-holding-dollar text-[#0066ff]")}></i>
                {kategori === 'Order Kuota' ? (orderKuotaMode === 'NOMINAL_ADMIN' ? 'Admin Kasir' : 'Jual') : 'Admin'}
              </label>
              <label className={`flex items-center gap-1 cursor-pointer px-1.5 py-0.5 rounded-md shadow-xs transition-colors ml-auto shrink-0 ${isAdminNonTunai ? 'bg-purple-600 hover:bg-purple-700' : 'bg-[#0066ff] hover:bg-blue-700'}`}>
                <input
                  type="checkbox"
                  checked={isAdminNonTunai}
                  onChange={(e) => setIsAdminNonTunai(e.target.checked)}
                  className="w-2.5 h-2.5 accent-white rounded-sm"
                />
                <span className="text-[9px] font-bold text-white whitespace-nowrap">Non Tunai</span>
              </label>
            </div>
            <div className="relative">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs pointer-events-none">Rp</div>
              <input 
                ref={adminRef}
                type="text" 
                inputMode="numeric" 
                placeholder="0" 
                value={admin}
                onFocus={(e) => {
                  handleInputFocus(e);
                  e.target.select();
                }}
                onChange={(e) => { setAdmin(formatInputRupiah(e.target.value)); setErrorMsg(null); setIsAdminManuallyEdited(true); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setTimeout(() => btnSimpanRef.current?.click(), 10);
                  }
                }}
                className={cn(
                  "w-full text-[15px] font-black h-[40px] pl-9 pr-9 rounded-xl border outline-none transition-all focus:ring-3 tabular-nums",
                  (() => {
                    const m = parseInt(nominal.replace(/[^0-9]/g, '')) || 0;
                    const a = parseInt(admin.replace(/[^0-9]/g, '')) || 0;
                    if (m <= 0 || a <= 0) {
                      return isAdminNonTunai 
                        ? "bg-purple-50 text-purple-700 border-purple-300 focus:border-purple-400 focus:ring-purple-100" 
                        : "bg-white border-blue-200/80 text-gray-900 focus:bg-white focus:border-blue-400 focus:ring-blue-50";
                    }
                    const laba = (kategori === 'Order Kuota' && !isCurrentNominalAdmin)
                      ? a - (m + selectedTujuanFee)
                      : a - (activeMode === 'TARIK' ? 0 : selectedTujuanFee);
                    return laba <= 0
                      ? "bg-red-50 text-red-700 border-red-300 focus:border-red-400 focus:ring-red-100"
                      : (isAdminNonTunai
                          ? "bg-purple-50 text-purple-700 border-purple-300 focus:border-purple-400 focus:ring-purple-100"
                          : "bg-emerald-50 text-emerald-800 border-emerald-300 focus:border-emerald-400 focus:ring-emerald-100");
                  })()
                )}
              />
              {/* Indikator real-time untuk SEMUA Kategori */}
              {(() => {
                const m = parseInt(nominal.replace(/[^0-9]/g, '')) || 0;
                const a = parseInt(admin.replace(/[^0-9]/g, '')) || 0;
                if (m <= 0 || a <= 0) return null;
                const laba = (kategori === 'Order Kuota' && !isCurrentNominalAdmin)
                  ? a - (m + selectedTujuanFee)
                  : a - selectedTujuanFee;
                if (laba > 0) {
                  return (
                    <div className={cn("absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center shadow-xs", isAdminNonTunai ? "bg-purple-600" : "bg-emerald-500")}>
                      <i className="fa-solid fa-check text-white text-[9.5px]"></i>
                    </div>
                  );
                } else {
                  return (
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-red-500 flex items-center justify-center shadow-xs animate-pulse">
                      <i className="fa-solid fa-xmark text-white text-[9.5px]"></i>
                    </div>
                  );
                }
              })()}
            </div>
          </div>
          )}
        </div>

        {tujuanMasuk === '2X BAYAR (TUNAI & NON TUNAI)' && (
          <div className="flex gap-2 w-full animate-in fade-in slide-in-from-top-2">
            <div className="relative flex-1">
              <input 
                type="text" inputMode="numeric"
                placeholder="Tunai"
                value={nominalCashSplit}
                onChange={handleNominalCashChange}
                className="w-full text-[13px] font-black h-[36px] px-3 rounded-xl border border-emerald-200 bg-emerald-50 focus:border-emerald-500 outline-none appearance-none transition-all text-emerald-900 placeholder:text-emerald-400 tabular-nums"
              />
            </div>
            <div className="relative flex-1">
              <input 
                type="text" inputMode="numeric"
                placeholder="Non Tunai"
                value={nominalNonTunaiSplit}
                onChange={handleNominalNonTunaiChange}
                className="w-full text-[13px] font-black h-[36px] px-3 rounded-xl border border-blue-200 bg-blue-50 focus:border-[#0066ff] outline-none appearance-none transition-all text-[#0066ff] placeholder:text-blue-400 tabular-nums"
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="bg-red-50/90 border border-red-200 p-2 rounded-xl animate-in fade-in slide-in-from-bottom-2 duration-300">
            <p className="text-[10.5px] font-black text-red-600 uppercase text-center flex items-center justify-center gap-1.5">
              <i className="fa-solid fa-triangle-exclamation text-red-500"></i> {errorMsg}
            </p>
          </div>
        )}

        <button 
          ref={btnSimpanRef}
          onClick={onSaveInternal} 
          disabled={isSaving || (activeMode === 'DIGITAL' && !kategori)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.click()}
          className="group relative w-full overflow-hidden bg-[#0066ff] hover:bg-blue-700 text-white text-[12.5px] font-black py-2.5 rounded-full shadow-[0_6px_16px_-6px_rgba(0,102,255,0.55)] transition-all duration-200 active:scale-[0.985] focus:ring-4 focus:ring-blue-200 outline-none uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <div className="absolute inset-0 bg-white/15 translate-y-[-100%] group-hover:translate-y-[100%] transition-transform duration-700 ease-in-out"></div>
          {isSaving ? (
            <i className="fa-solid fa-circle-notch fa-spin text-sm"></i>
          ) : (
            <i className="fa-solid fa-paper-plane text-[13px]"></i>
          )}
          {isSaving ? 'MEMPROSES...' : `SIMPAN TRANSAKSI${(() => {
            const n = parseInt(nominal.replace(/[^0-9]/g,'')) || 0;
            if (activeMode === 'AKSESORIS') {
              return n > 0 ? ` (Rp ${n.toLocaleString('id-ID')})` : '';
            }
            if (kategori === 'Order Kuota' && !isCurrentNominalAdmin) {
              const j = parseInt(admin.replace(/[^0-9]/g,'')) || 0;
              return j > 0 ? ` (Rp ${j.toLocaleString('id-ID')})` : '';
            }
            if (activeMode === 'TARIK' && isAdminNonTunai) {
              return n > 0 ? ` (Rp ${n.toLocaleString('id-ID')})` : '';
            }
            const a = parseInt(admin.replace(/[^0-9]/g,'')) || 0;
            return (n + a) > 0 ? ` (Rp ${(n + a).toLocaleString('id-ID')})` : (n > 0 ? ` (Rp ${n.toLocaleString('id-ID')})` : '');
          })()}`}
        </button>

        {/* Real-time Preview Tema 1: Ringkasan Transaksi Ini menyatu di bawah tombol Simpan */}
        {renderUnifiedProfitAndWalletPreview()}
        </div>
      </div>
      </>
      ) : activeTheme === 'TEMA_2' ? (
      <>
        {/* 4 TOMBOL LAYANAN */}
        <div className="grid grid-cols-4 gap-1.5 mb-1.5 px-3">
          {([
            { id: 'DIGITAL',   label: (customLabels['DIGITAL'] || 'TRANSFER').toUpperCase(),     icon: 'fa-paper-plane',        iconBg: '#0066ff' },
            { id: 'TARIK',     label: (customLabels['TARIK'] || 'TARIK TUNAI').toUpperCase(),  icon: 'fa-money-bill-transfer', iconBg: '#10b981' },
            { id: 'AKSESORIS', label: (customLabels['AKSESORIS'] || 'AKSESORIS').toUpperCase(),    icon: 'fa-headset',             iconBg: '#7c3aed' },
            { id: 'VOUCHER',   label: (customLabels['VOUCHER'] && customLabels['VOUCHER'].toLowerCase() !== 'voucher' ? customLabels['VOUCHER'] : 'PAKET DATA').toUpperCase(), icon: 'fa-box-open', iconBg: '#f97316' },
          ] as const).map((mode) => {
            const isAct = activeMode === mode.id;
            return (
              <button
                key={mode.id}
                onClick={() => {
                  setErrorMsg(null);
                  if (mode.id === 'VOUCHER') { if (onOpenVoucherJualCepat) onOpenVoucherJualCepat(); return; }
                  if (activeMode === mode.id) {
                    setActiveMode('');
                    return;
                  }
                  setActiveMode(mode.id as any);
                  setIsAdminManuallyEdited(false);
                  if (mode.id === 'TARIK') setKategori('Tarik Tunai');
                  else if (mode.id === 'AKSESORIS') {
                    setKategori('Aksesoris');
                    setClassicPopupMode('AKSESORIS');
                  }
                  else setKategori(getKategoriForSumber(sumberAplikasi));
                }}
                className={cn(
                  "flex flex-col items-center justify-center py-2 px-1 rounded-2xl border-2 bg-white transition-all duration-200 outline-none shadow-[0_2px_8px_-3px_rgba(15,23,42,0.08)]",
                  isAct 
                    ? "border-[#0066ff] bg-[#f8fbff] shadow-[0_3px_10px_-3px_rgba(0,102,255,0.28)] scale-[1.01]" 
                    : "border-white hover:border-blue-100"
                )}
              >
                <div 
                  className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center mb-1 transition-transform"
                  style={{backgroundColor: mode.iconBg}}
                >
                  <i className={cn("fa-solid text-white text-[12px]", mode.icon)}></i>
                </div>
                <span className={cn("text-[8.5px] font-black uppercase tracking-tight text-center leading-tight", isAct ? "text-[#0040cc]" : "text-[#374151]")}>{mode.label}</span>
              </button>
            )
          })}
        </div>

        {/* SUMBER / METODE */}
        {activeMode === 'DIGITAL' && (
          <div className="mb-1.5 px-3">
            <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, frontFourChannels.length + (extraPopupChannels.length > 0 ? 1 : 0))}, minmax(0, 1fr))` }}>
              {frontFourChannels.map(src => {
                const normSumber = normalizeChannelKey(sumberAplikasi);
                const isSel = normSumber === src.id || sumberAplikasi === src.id;
                const iconColors: Record<string, string> = {
                  'BANK': 'bg-[#0066ff]',
                  'ewallet': 'bg-blue-500',
                  'PPOB': 'bg-amber-500',
                  'BANK_2': 'bg-orange-500',
                  'PPOB_2': 'bg-teal-500',
                  'APP_6': 'bg-purple-600',
                  'APP_7': 'bg-indigo-600',
                  'APP_8': 'bg-cyan-600',
                  'APP_9': 'bg-rose-600',
                  'APP_10': 'bg-emerald-600'
                };
                return (
                  <button
                    key={src.id}
                    onClick={() => handleTransferCategoryClick(src.id, false)}
                    onDoubleClick={() => handleTransferCategoryClick(src.id, true)}
                    className={cn(
                      "relative flex flex-col items-center justify-center gap-0.5 sm:gap-1 py-1.5 px-0.5 rounded-2xl border-2 transition-all duration-200 bg-white overflow-hidden min-w-0 shadow-[0_2px_8px_-3px_rgba(15,23,42,0.08)]",
                      isSel ? "border-emerald-500 shadow-[0_3px_10px_-3px_rgba(16,185,129,0.3)] scale-[1.01]" : "border-white hover:border-emerald-200 hover:bg-emerald-50/40"
                    )}
                  >
                    {isSel && (
                      <div className="absolute top-0 right-0 w-7 h-7 bg-emerald-500 rotate-45 translate-x-3.5 -translate-y-3.5 z-10">
                        <i className="fa-solid fa-check text-white text-[7px] absolute bottom-0.5 left-3 -rotate-45"></i>
                      </div>
                    )}
                    <div className={cn(
                      "w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all shrink-0",
                      isSel ? (iconColors[src.id] || "bg-emerald-500 text-white") : 'bg-slate-100 text-slate-400'
                    )}>
                      <i className={cn("fa-solid text-[10px] sm:text-[11px]", src.icon, isSel ? "text-white" : "text-slate-500")}></i>
                    </div>
                    <span className={cn("text-[7.5px] sm:text-[8px] font-black uppercase tracking-tight text-center leading-tight truncate w-full px-0.5", isSel ? "text-[#0c1f44]" : "text-gray-600")}>{src.label}</span>
                  </button>
                )
              })}
              {extraPopupChannels.length > 0 && (() => {
                const normSumber = normalizeChannelKey(sumberAplikasi);
                const activeExtra = extraPopupChannels.find(c => c.id === normSumber);
                const isSel = Boolean(activeExtra);
                return (
                  <button
                    type="button"
                    onClick={() => setIsMoreAppsPopupOpen(true)}
                    className={cn(
                      "relative flex flex-col items-center justify-center gap-0.5 sm:gap-1 py-1.5 px-0.5 rounded-2xl border-2 transition-all duration-200 overflow-hidden min-w-0 shadow-[0_2px_8px_-3px_rgba(15,23,42,0.08)] cursor-pointer",
                      isSel ? "bg-emerald-50/50 border-emerald-500 shadow-[0_3px_10px_-3px_rgba(16,185,129,0.3)] scale-[1.01]" : "bg-slate-50 border-dashed border-slate-300 hover:border-blue-300 hover:bg-blue-50/40"
                    )}
                  >
                    {isSel && (
                      <div className="absolute top-0 right-0 w-7 h-7 bg-emerald-500 rotate-45 translate-x-3.5 -translate-y-3.5 z-10">
                        <i className="fa-solid fa-check text-white text-[7px] absolute bottom-0.5 left-3 -rotate-45"></i>
                      </div>
                    )}
                    <div className={cn(
                      "w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center transition-all shrink-0",
                      isSel ? "bg-[#004A8B] text-white" : "bg-slate-200 text-slate-600"
                    )}>
                      <i className={cn("fa-solid text-[10px] sm:text-[11px]", activeExtra ? activeExtra.icon : "fa-grip")}></i>
                    </div>
                    <span className={cn("text-[7.5px] sm:text-[8px] font-black uppercase tracking-tight text-center leading-tight truncate w-full px-0.5", isSel ? "text-[#0c1f44]" : "text-slate-700")}>
                      {activeExtra ? activeExtra.label : `Lainnya (${extraPopupChannels.length})`}
                    </span>
                  </button>
                )
              })()}
            </div>
          </div>
        )}
        {activeMode === 'TARIK' && (
          <div className="mb-2 px-3">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <p className="text-[9px] font-black text-emerald-600 uppercase tracking-widest flex items-center gap-1 shrink-0">
                <i className="fa-solid fa-credit-card text-emerald-500"></i> Pilih Sumber Masuk:
              </p>
              <div className="flex items-center gap-1.5 min-w-0">
                <select
                  value={tarikMasukAppId}
                  onChange={e => handleSelectTarikMasukApp(e.target.value)}
                  className={cn(
                    "text-[9.5px] font-black rounded-xl border px-2 py-1 outline-none transition-all cursor-pointer max-w-[165px] truncate",
                    tarikMasukAppId === 'OWNER'
                      ? "bg-white border-slate-200 text-slate-700"
                      : "bg-emerald-50 border-emerald-400 text-emerald-800"
                  )}
                  title="Pilih tujuan dompet aplikasi untuk uang non-tunai masuk"
                >
                  <option value="OWNER">Dompet Owner (Default)</option>
                  {visibleChannels.map(ch => (
                    <option key={ch.id} value={ch.id}>
                      Masuk: {ch.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowTarikMasukInfo(true);
                  }}
                  title="Info Tujuan Uang Masuk Tarik Tunai"
                  aria-label="Penjelasan Tujuan Uang Masuk Tarik Tunai"
                  className="w-5 h-5 rounded-full bg-slate-200 hover:bg-blue-100 text-slate-700 hover:text-[#0066ff] flex items-center justify-center text-[10px] font-black leading-none transition-colors shrink-0 cursor-pointer"
                >
                  !
                </button>
              </div>
            </div>
            <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, visibleTarikSources.length)}, minmax(0, 1fr))` }}>
              {visibleTarikSources.map((item) => {
                const isSelected = tarikMasukAppId === 'OWNER' && resolveTarikSourceId(selectedSumber, customLabels) === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => { 
                      setTarikMasukAppId('OWNER');
                      setSelectedSumber(item.valueToken); 
                      setSelectedTujuanFee(0);
                      setIsKetAuto(true);
                      setSumberAplikasi('TUNAI LACI KASIR');
                      setTujuanMasuk(item.valueToken);
                    }}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1 p-2 rounded-xl border-2 transition-all duration-300 relative bg-white overflow-hidden",
                      isSelected ? "border-emerald-500 shadow-[0_4px_12px_-4px_rgba(16,185,129,0.4)] scale-[1.03]" : "border-gray-100 hover:border-emerald-200 hover:bg-emerald-50/50"
                    )}
                  >
                    {isSelected && (
                      <div className="absolute top-0 right-0 w-8 h-8 bg-emerald-500 rotate-45 translate-x-4 -translate-y-4">
                        <i className="fa-solid fa-check text-white text-[8px] absolute bottom-1 left-3.5 -rotate-45"></i>
                      </div>
                    )}
                    <div className={cn(
                      "w-7 h-7 rounded-full flex items-center justify-center transition-all",
                      isSelected ? "bg-emerald-500 text-white" : "bg-gray-50 text-gray-400"
                    )}>
                      <i className={cn("fa-solid text-[11px]", item.icon, isSelected ? "text-white" : item.color)}></i>
                    </div>
                    <span className={cn(
                      "text-[8px] font-black uppercase text-center leading-tight",
                      isSelected ? "text-[#0c1f44]" : "text-gray-500"
                    )}>{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* SUMBER KELUAR & MASUK ROW */}
        {activeMode === 'DIGITAL' && (
          <div className="px-3 grid grid-cols-2 gap-2 mb-2">
            {/* KOLOM 1: UANG KELUAR */}
            <div 
              className="flex items-center gap-2 bg-white rounded-full px-1.5 py-1 pr-2.5 shadow-[0_2px_8px_-3px_rgba(15,23,42,0.1)] border border-slate-100 cursor-pointer hover:border-red-300 transition-all"
              onClick={() => setIsSumberModalOpen(true)}
            >
              <div className="w-6 h-6 rounded-full bg-red-500 text-white flex items-center justify-center shrink-0">
                <i className="fa-solid fa-arrow-up text-[10px]"></i>
              </div>
              <div className="flex-1 min-w-0 flex items-center justify-between gap-1">
                <span className="text-[10px] font-black text-[#0c1f44] uppercase leading-tight truncate">
                  {(() => {
                    const raw = (sumberAplikasi || selectedSumber || '').trim();
                    if (!raw) return 'Pilih Keluar';
                    if (raw === 'BANK' || raw === 'ewallet' || raw === 'PPOB' || raw === 'BANK_2' || raw === 'PPOB_2') {
                      return getChannelDisplayLabel(raw, customLabels);
                    }
                    const sysId = resolveSystemId(raw, customLabels);
                    if (sysId === 'BANK' || sysId === 'ewallet' || sysId === 'PPOB' || sysId === 'BANK_2' || sysId === 'PPOB_2') {
                      return getChannelDisplayLabel(sysId, customLabels);
                    }
                    return raw;
                  })()}
                </span>
                <i className="fa-solid fa-chevron-down text-[8.5px] text-red-400 shrink-0"></i>
              </div>
            </div>

            {/* KOLOM 2: UANG MASUK */}
            <div 
              className="flex items-center gap-2 bg-white rounded-full px-1.5 py-1 pr-2.5 shadow-[0_2px_8px_-3px_rgba(15,23,42,0.1)] border border-slate-100 cursor-pointer hover:border-emerald-300 transition-all"
              onClick={() => setIsTujuanModalOpen(true)}
            >
              <div className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                <i className="fa-solid fa-arrow-down text-[10px]"></i>
              </div>
              <div className="flex-1 min-w-0 flex items-center justify-between gap-1">
                <span className="text-[10px] font-black text-[#0c1f44] uppercase leading-tight truncate">
                  {tujuanMasuk || 'Pilih Masuk'}
                </span>
                <i className="fa-solid fa-chevron-down text-[8.5px] text-emerald-500 shrink-0"></i>
              </div>
            </div>
          </div>
        )}

        {/* Banner Aksesoris Tema 2 */}
        {activeMode === 'AKSESORIS' && (
          <div className="mb-2 px-3 animate-in fade-in slide-in-from-top-2">
            <div 
              onClick={() => setClassicPopupMode('AKSESORIS')}
              className="flex items-center justify-between bg-gradient-to-r from-purple-50 to-indigo-50 border border-purple-200 rounded-2xl px-3 py-1.5 cursor-pointer hover:border-purple-400 hover:shadow-sm transition-all"
            >
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-purple-600 text-white flex items-center justify-center shadow-xs">
                  <i className="fa-solid fa-headset text-xs"></i>
                </div>
                <div>
                  <span className="text-[7.5px] font-bold text-purple-700 uppercase tracking-wider block">Jenis Aksesoris Terpilih:</span>
                  <span className="text-[11px] font-black text-slate-800">
                    {keterangan || <span className="text-slate-400 font-medium">Klik untuk memilih aksesoris</span>}
                  </span>
                </div>
              </div>
              <span className="px-2 py-1 bg-white border border-purple-200 text-purple-700 rounded-lg text-[8px] font-black uppercase tracking-wider shadow-xs flex items-center gap-1">
                <i className="fa-solid fa-pen-to-square text-[8px]"></i>
                <span>PILIH</span>
              </span>
            </div>
          </div>
        )}

        {/* KARTU UTAMA TERPADU: KETERANGAN + NOMINAL/ADMIN + MULTI PAY + SIMPAN */}
        <div className="mx-1.5 sm:mx-2 mb-2 bg-[#eef5ff] rounded-[24px] border-[1.5px] border-blue-200/90 shadow-[0_3px_14px_-4px_rgba(0,102,255,0.14)] px-2.5 py-2.5 space-y-2">
        {/* KETERANGAN */}
        <div>
          <div className="flex justify-between items-center mb-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <label className="text-[11.5px] font-black text-[#0c1f44] shrink-0">Keterangan</label>
              {isLainnyaActive && (
                <span className="text-[8px] font-black text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded uppercase shrink-0">
                  Wajib Diisi
                </span>
              )}
              {activeMode === 'DIGITAL' && (
                <button
                  type="button"
                  onClick={() => {
                    const mode = getPopupMode(sumberAplikasi) || 'BANK';
                    setClassicPopupMode(mode);
                  }}
                  className="bg-white text-[#0066ff] px-2 py-0.5 rounded-lg text-[8.5px] font-black hover:bg-blue-50 transition-colors flex items-center gap-1 border border-blue-200/90 shadow-xs shrink-0"
                >
                  <i className="fa-solid fa-list text-[7.5px]"></i> PILIH TUJUAN
                </button>
              )}
              {activeMode === 'AKSESORIS' && (
                <button
                  type="button"
                  onClick={() => setClassicPopupMode('AKSESORIS')}
                  className="bg-white text-purple-700 px-2 py-0.5 rounded-lg text-[8.5px] font-black hover:bg-purple-50 transition-colors flex items-center gap-1 border border-purple-200 shadow-xs shrink-0"
                >
                  <i className="fa-solid fa-list text-[7.5px]"></i> PILIH AKSESORIS
                </button>
              )}
            </div>
            <label className="flex items-center gap-1 cursor-pointer bg-[#0066ff] px-2 py-0.5 rounded-md shadow-xs hover:bg-blue-700 transition-colors shrink-0">
              <input type="checkbox" checked={isKetAuto} onChange={e => setIsKetAuto(e.target.checked)} className="w-2.5 h-2.5 accent-white rounded-sm" />
              <span className="text-[8.5px] font-bold text-white uppercase tracking-wider">OTOMATIS</span>
            </label>
          </div>
          <div className={cn(
            "bg-white rounded-xl border px-2.5 py-1.5 transition-all flex flex-col",
            isLainnyaActive && !keterangan.trim()
              ? "border-amber-400 ring-2 ring-amber-200/60 bg-amber-50/20"
              : "border-slate-200/90 focus-within:ring-2 focus-within:ring-blue-100 focus-within:border-[#0066ff]"
          )}>
            {isKetAuto && autoTextPrefix && (
              <div className="text-[10.5px] font-black text-[#0066ff] mb-1 pb-1 border-b border-slate-100">
                {autoTextPrefix}
              </div>
            )}
            <textarea 
              ref={keteranganRef}
              onFocus={handleInputFocus}
              rows={1}
              placeholder={isLainnyaActive ? "Wajib tulis nama layanan / bank / produk disini..." : "Keterangan tambahan (opsional)..."}
              value={activeMode === 'TARIK' && keterangan.startsWith('TARIK_TUNAI|') ? keterangan.substring(12) : keterangan}
              onChange={(e) => {
                const val = e.target.value ? e.target.value.charAt(0).toUpperCase() + e.target.value.slice(1) : '';
                setKeterangan(val);
                setErrorMsg(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setTimeout(() => {
                    nominalRef.current?.focus();
                    nominalRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }, 10);
                }
              }}
              className="w-full resize-none text-[11px] font-bold text-gray-700 bg-transparent outline-none p-0 min-h-[18px]"
            ></textarea>
          </div>

          {/* Autocomplete Suggestions */}
          {presets && presets.length > 0 && (activeMode === 'DIGITAL' || activeMode === 'TARIK') && (() => {
            const safeKet = keterangan || selectedTujuan || selectedBank || '';
            const safeKat = kategori || '';
            const cleanQuery = safeKet.toUpperCase()
              .replace(safeKat.toUpperCase(), '')
              .replace(/=/g, '')
              .replace(/-/g, '')
              .replace(/>/g, '')
              .trim()
              .toLowerCase();
            const searchWords = cleanQuery.split(/\s+/).filter(Boolean);
            if (searchWords.length === 0) return null;
            const safeKatSysId = resolveSystemId(safeKat, customLabels);
            const filtered = presets.filter(p => {
              if (!p || p.id?.startsWith?.('_') || typeof p.keterangan !== 'string' || !p.keterangan.trim()) return false;
              const pCat = p.kategori || 'Order Kuota';
              const pKetLower = p.keterangan.toLowerCase();
              const pSysId = resolveSystemId(pCat, customLabels);
              const catMatch = pCat.toLowerCase() === safeKat.toLowerCase() || (pSysId !== 'OTHER' && pSysId === safeKatSysId);
              return catMatch && searchWords.every(w => pKetLower.includes(w));
            });
            if (filtered.length === 0) return null;
            
            return (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {filtered.map(p => {
                  const pCat = p.kategori || 'Order Kuota';
                  const pKet = p.keterangan || '';
                  const pModal = Number(p.modal) || 0;
                  const pJual = Number(p.jual) || 0;
                  const pSysId = resolveSystemId(pCat, customLabels);
                  const isOrderKuota = isChannelPpob(pSysId, customLabels) || pCat.toLowerCase() === 'order kuota' || pCat.toLowerCase() === 'sinergi pulsa';
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPresetItem(p)}
                      className="bg-[#faf5ff] hover:bg-purple-100 border border-purple-100 text-purple-700 text-[10px] font-black uppercase tracking-wide px-2.5 py-1 rounded-xl transition-all text-left shadow-xs cursor-pointer"
                    >
                      {isOrderKuota
                        ? `${pKet} (Nom:${pModal / 1000}k Adm:${Math.max(0, pJual - pModal) / 1000}k)` 
                        : pKet}
                    </button>
                  );
                })}
              </div>
            );
          })()}
        </div>

        {/* AKSESORIS PAY MODE */}
        {activeMode === 'AKSESORIS' && (
          <div className="flex gap-2 animate-in fade-in slide-in-from-top-2 duration-300">
            <button
              onClick={() => setAksesorisPayMode('TUNAI')}
              className={cn(
                'flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border-2 font-black text-[10px] uppercase tracking-widest transition-all',
                aksesorisPayMode === 'TUNAI'
                  ? 'bg-emerald-500 border-emerald-500 text-white'
                  : 'bg-white border-gray-200 text-gray-500 hover:border-emerald-300'
              )}
            >
              <i className="fa-solid fa-cash-register text-[10px]"></i>
              <span>CASH / LACI</span>
            </button>
            <button
              onClick={() => setAksesorisPayMode('QRIS')}
              className={cn(
                'flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl border-2 font-black text-[10px] uppercase tracking-widest transition-all',
                aksesorisPayMode === 'QRIS'
                  ? 'bg-[#0066ff] border-[#0066ff] text-white'
                  : 'bg-white border-gray-200 text-gray-500 hover:border-blue-300'
              )}
            >
              <i className="fa-solid fa-qrcode text-[10px]"></i>
              <span>NON TUNAI / QRIS</span>
            </button>
          </div>
        )}

        {/* NOMINAL & ADMIN */}
        <div className="flex gap-2 flex-nowrap">
          <div className="relative group flex-1 min-w-0">
            <div className="flex justify-between items-center mb-1 px-0.5 gap-1">
              <label className="flex items-center text-[10px] font-black text-gray-700 uppercase tracking-wider gap-1 whitespace-nowrap">
                <i className="fa-solid fa-coins text-[#0066ff]"></i>
                Nominal
              </label>
              <div className="flex items-center gap-1 ml-auto shrink-0">
                <label
                  className={cn(
                    "flex items-center gap-1 cursor-pointer px-1.5 py-0.5 rounded-md shadow-xs transition-colors",
                    tujuanMasuk === '2X BAYAR (TUNAI & NON TUNAI)' ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-[#0066ff] hover:bg-blue-700'
                  )}
                  onClick={e => e.stopPropagation()}
                >
                  <input
                    type="checkbox"
                    checked={tujuanMasuk === '2X BAYAR (TUNAI & NON TUNAI)'}
                    onChange={e => {
                      e.stopPropagation();
                      setTujuanMasuk(e.target.checked ? '2X BAYAR (TUNAI & NON TUNAI)' : 'TUNAI LACI KASIR');
                    }}
                    className="w-2.5 h-2.5 accent-white rounded-sm"
                  />
                  <span className="text-[9px] font-bold text-white whitespace-nowrap">Multi Pay</span>
                </label>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowMultiPayInfo(true);
                  }}
                  title="Apa itu Multi Pay?"
                  aria-label="Penjelasan Multi Pay"
                  className="w-4 h-4 rounded-full bg-slate-200 hover:bg-blue-100 text-slate-600 hover:text-[#0066ff] flex items-center justify-center text-[9px] font-black leading-none transition-colors shrink-0"
                >
                  !
                </button>
              </div>
            </div>
            <div className="relative">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs pointer-events-none">Rp</div>
              <input 
                ref={nominalRef}
                type="text" 
                inputMode="numeric" 
                placeholder="0" 
                value={nominal}
                onFocus={handleInputFocus}
                onChange={(e) => { setNominal(formatInputRupiah(e.target.value)); setErrorMsg(null); setIsAdminManuallyEdited(false); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setTimeout(() => {
                      if (activeMode === 'AKSESORIS') btnSimpanRef.current?.click();
                      else {
                        adminRef.current?.focus();
                        adminRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                      }
                    }, 10);
                  }
                }}
                className="w-full text-[15px] font-black h-[40px] pl-9 pr-3 rounded-xl border border-blue-200/80 bg-white focus:bg-white focus:border-yellow-400 focus:ring-3 focus:ring-yellow-50 outline-none transition-all tabular-nums"
              />
            </div>
          </div>
          {activeMode !== 'AKSESORIS' && (
          <div className="relative group flex-1 min-w-0">
            <div className="flex items-center gap-1.5 mb-1 px-0.5">
              <label className="flex items-center text-[10px] font-black text-gray-700 uppercase tracking-wider gap-1 whitespace-nowrap">
                <i className="fa-solid fa-hand-holding-dollar text-[#0066ff] text-[10px]"></i>
                Admin
              </label>
              <label className={`flex items-center gap-1 cursor-pointer px-1.5 py-0.5 rounded-md shadow-xs transition-colors ml-auto shrink-0 ${isAdminNonTunai ? 'bg-purple-600 hover:bg-purple-700' : 'bg-[#0066ff] hover:bg-blue-700'}`}>
                <input
                  type="checkbox"
                  checked={isAdminNonTunai}
                  onChange={(e) => setIsAdminNonTunai(e.target.checked)}
                  className="w-2.5 h-2.5 accent-white rounded-sm"
                />
                <span className="text-[9px] font-bold text-white whitespace-nowrap">Non Tunai</span>
              </label>
            </div>
            <div className="relative">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs pointer-events-none">Rp</div>
              <input 
                ref={adminRef}
                type="text" 
                inputMode="numeric" 
                placeholder="0" 
                value={admin}
                onFocus={(e) => {
                  handleInputFocus(e);
                  e.target.select();
                }}
                onChange={(e) => { setAdmin(formatInputRupiah(e.target.value)); setErrorMsg(null); setIsAdminManuallyEdited(true); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setTimeout(() => btnSimpanRef.current?.click(), 10);
                  }
                }}
                className={cn(
                  "w-full text-[15px] font-black h-[40px] pl-9 pr-9 rounded-xl border outline-none transition-all focus:ring-3 tabular-nums",
                  (() => {
                    const m = parseInt(nominal.replace(/[^0-9]/g, '')) || 0;
                    const a = parseInt(admin.replace(/[^0-9]/g, '')) || 0;
                    if (m <= 0 || a <= 0) {
                      return isAdminNonTunai 
                        ? "bg-purple-50 text-purple-700 border-purple-300 focus:border-purple-400 focus:ring-purple-100" 
                        : "bg-white border-blue-200/80 text-gray-900 focus:bg-white focus:border-purple-400 focus:ring-purple-50";
                    }
                    const laba = a - (activeMode === 'TARIK' ? 0 : selectedTujuanFee);
                    return laba <= 0
                      ? "bg-red-50 text-red-700 border-red-300 focus:border-red-400 focus:ring-red-100"
                      : (isAdminNonTunai
                          ? "bg-purple-50 text-purple-700 border-purple-300 focus:border-purple-400 focus:ring-purple-100"
                          : "bg-emerald-50 text-emerald-800 border-emerald-300 focus:border-emerald-400 focus:ring-emerald-100");
                  })()
                )}
              />
              {/* Indikator real-time laba admin untuk SEMUA Kategori di Tema 2 */}
              {(() => {
                const m = parseInt(nominal.replace(/[^0-9]/g, '')) || 0;
                const a = parseInt(admin.replace(/[^0-9]/g, '')) || 0;
                if (m <= 0 || a <= 0) return null;
                const laba = a - (activeMode === 'TARIK' ? 0 : selectedTujuanFee);
                if (laba > 0) {
                  return (
                    <div className={cn("absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full flex items-center justify-center shadow-xs", isAdminNonTunai ? "bg-purple-600" : "bg-emerald-500")}>
                      <i className="fa-solid fa-check text-white text-[9.5px]"></i>
                    </div>
                  );
                } else {
                  return (
                    <div className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-red-500 flex items-center justify-center shadow-xs animate-pulse">
                      <i className="fa-solid fa-xmark text-white text-[9.5px]"></i>
                    </div>
                  );
                }
              })()}
            </div>
          </div>
          )}
        </div>

        {/* Input Split Multi Pay */}
        {tujuanMasuk === '2X BAYAR (TUNAI & NON TUNAI)' && (
          <div className="flex gap-2 w-full animate-in fade-in slide-in-from-top-2">
            <div className="relative flex-1">
              <input 
                type="text" inputMode="numeric"
                placeholder="Tunai"
                value={nominalCashSplit}
                onChange={handleNominalCashChange}
                className="w-full text-[13px] font-black h-[36px] px-3 rounded-xl border border-emerald-200 bg-emerald-50 focus:border-emerald-500 outline-none appearance-none transition-all text-emerald-900 placeholder:text-emerald-400 tabular-nums"
              />
            </div>
            <div className="relative flex-1">
              <input 
                type="text" inputMode="numeric"
                placeholder="Non Tunai"
                value={nominalNonTunaiSplit}
                onChange={handleNominalNonTunaiChange}
                className="w-full text-[13px] font-black h-[36px] px-3 rounded-xl border border-blue-200 bg-blue-50 focus:border-[#0066ff] outline-none appearance-none transition-all text-[#0066ff] placeholder:text-blue-400 tabular-nums"
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="bg-red-50 border border-red-200 p-2 rounded-xl">
            <p className="text-[10.5px] font-black text-red-600 uppercase text-center flex items-center justify-center gap-1.5">
              <i className="fa-solid fa-triangle-exclamation"></i> {errorMsg}
            </p>
          </div>
        )}

        <button 
          ref={btnSimpanRef}
          onClick={onSaveInternal} 
          disabled={isSaving || (activeMode === 'DIGITAL' && !kategori)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.click()}
          className="group relative w-full overflow-hidden bg-[#0066ff] hover:bg-blue-700 text-white text-[12.5px] font-black py-2.5 rounded-full shadow-[0_6px_16px_-6px_rgba(0,102,255,0.55)] transition-all duration-200 active:scale-[0.985] focus:ring-4 focus:ring-blue-200 outline-none uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <div className="absolute inset-0 bg-white/15 translate-y-[-100%] group-hover:translate-y-[100%] transition-transform duration-700 ease-in-out"></div>
          {isSaving ? (
            <i className="fa-solid fa-circle-notch fa-spin text-sm"></i>
          ) : (
            <i className="fa-solid fa-paper-plane text-[13px]"></i>
          )}
          {isSaving ? 'MEMPROSES...' : `SIMPAN TRANSAKSI${(() => {
            const n = parseInt(nominal.replace(/[^0-9]/g,'')) || 0;
            if (activeMode === 'AKSESORIS') {
              return n > 0 ? ` (Rp ${n.toLocaleString('id-ID')})` : '';
            }
            if (activeMode === 'TARIK' && isAdminNonTunai) {
              return n > 0 ? ` (Rp ${n.toLocaleString('id-ID')})` : '';
            }
            const a = parseInt(admin.replace(/[^0-9]/g,'')) || 0;
            return (n + a) > 0 ? ` (Rp ${(n + a).toLocaleString('id-ID')})` : (n > 0 ? ` (Rp ${n.toLocaleString('id-ID')})` : '');
          })()}`}
        </button>
        {/* Real-time Preview Tema 2: 1 kotak ringkas menyatu di dalam kartu utama */}
        {renderUnifiedProfitAndWalletPreview()}
        </div>
      </>
      ) : (
      <>
        {/* TEMA 3 LAYOUT (KOMPAK & SIDEBAR) */}
        <div className="px-4">
        <button 
          ref={btnTema3MainRef}
          onClick={() => { 
            setTema3Step('MAIN'); 
            setIsTema3SheetOpen(true); 
            setActiveMode('');
            setSumberAplikasi('');
            setActiveSubCategory('');
            setSelectedSumber('');
            setKategori('');
            setKeterangan('');
          }}
          className="w-full bg-white border-2 border-gray-100 rounded-[24px] p-3 flex items-center justify-between mb-1 shadow-sm active:scale-[0.98] transition-all group hover:border-blue-300"
        >
           <div className="flex items-center gap-4">
             <div className="relative w-14 h-14 rounded-[18px] bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/30 group-hover:shadow-lg group-hover:scale-105 transition-all">
               <i className="fa-solid fa-bars text-2xl"></i>
               <span className="absolute top-1.5 right-1.5 text-[9px] font-black text-white bg-white/20 px-1.5 py-0.5 rounded backdrop-blur-sm">Q</span>
             </div>
             <div className="flex flex-col items-start gap-1">
               <span className="text-[10px] font-black text-[#64748b] tracking-widest uppercase">Mode Layanan Aktif</span>
               <span className="text-[15px] font-black text-[#1e293b] uppercase tracking-wider leading-none">
                 {activeMode === 'DIGITAL' && sumberAplikasi ? `TRANSFER - ${sumberAplikasi}` : 
                  activeMode === 'DIGITAL' ? 'BANK' :
                  activeMode === 'TARIK' && selectedSumber ? `TARIK TUNAI - ${selectedSumber}` : 
                  activeMode === 'TARIK' ? 'TARIK TUNAI' :
                  activeMode === 'AKSESORIS' ? 'AKSESORIS' : 
                  activeMode === 'VOUCHER' ? 'JUAL PAKET DATA (QRIS)' : 'PILIH LAYANAN'}
               </span>
             </div>
           </div>
           <div className="w-10 h-10 rounded-full bg-gray-50 flex items-center justify-center mr-1">
             <i className="fa-solid fa-chevron-right text-[#64748b] text-[12px]"></i>
           </div>
        </button>
        </div>

        {/* SUMBER KELUAR & MASUK ROW - TEMA 3 */}
        {activeMode === 'DIGITAL' && (
          <div className="mb-4 px-5 animate-in fade-in slide-in-from-top-2">
            <div className="grid grid-cols-2 gap-2">
              {/* KOLOM 1: UANG KELUAR */}
              <div 
                className="flex flex-col justify-between bg-white rounded-xl px-3 py-2.5 shadow-sm border border-gray-200 cursor-pointer hover:border-[#0066ff] hover:ring-2 hover:ring-blue-50 transition-all"
                onClick={() => setIsSumberModalOpen(true)}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[8px] font-bold text-[#64748b] leading-none uppercase tracking-wider">Sumber Aplikasi Uang Keluar</span>
                  <div className="w-5 h-5 rounded-full bg-red-50 flex items-center justify-center shrink-0">
                    <i className="fa-solid fa-chevron-down text-[8px] text-red-500"></i>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-[8px] bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                    <i className="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
                  </div>
                  <span className="text-[11px] font-black text-[#0c1f44] uppercase leading-tight truncate">
                    {sumberAplikasi || selectedSumber || 'Pilih Keluar'}
                  </span>
                </div>
              </div>

              {/* KOLOM 2: UANG MASUK */}
              <div 
                className="flex flex-col justify-between bg-white rounded-xl px-3 py-2.5 shadow-sm border border-gray-200 cursor-pointer hover:border-[#0066ff] hover:ring-2 hover:ring-blue-50 transition-all"
                onClick={() => setIsTujuanModalOpen(true)}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[8px] font-bold text-[#64748b] leading-none uppercase tracking-wider">Sumber Uang Masuk</span>
                  <div className="w-5 h-5 rounded-full bg-emerald-50 flex items-center justify-center shrink-0">
                    <i className="fa-solid fa-chevron-down text-[8px] text-emerald-500"></i>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-[8px] bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                    <i className="fa-solid fa-arrow-down-left-from-square text-[10px]"></i>
                  </div>
                  <span className="text-[11px] font-black text-[#0c1f44] uppercase leading-tight truncate">
                    {tujuanMasuk || 'Pilih Masuk'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Banner Aksesoris Tema 3 */}
        {activeMode === 'AKSESORIS' && (
          <div className="mb-3 px-5 animate-in fade-in slide-in-from-top-2">
            <div 
              onClick={() => setClassicPopupMode('AKSESORIS')}
              className="flex items-center justify-between bg-purple-50/60 border border-purple-200 rounded-xl px-3 py-2.5 cursor-pointer hover:border-purple-400 transition-all shadow-sm"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-sm">
                  <i className="fa-solid fa-headset text-sm"></i>
                </div>
                <div>
                  <span className="text-[8px] font-bold text-purple-700 uppercase tracking-wider block">Sub-Kategori Aksesoris</span>
                  <span className="text-[12px] font-black text-slate-800">
                    {keterangan || <span className="text-slate-400 font-normal">Pilih Aksesoris (Charger, Headset, dll)</span>}
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-1 bg-white border border-purple-200 text-purple-700 rounded-lg text-[9px] font-black uppercase tracking-wider shadow-xs">
                PILIH
              </span>
            </div>
          </div>
        )}

        {/* KETERANGAN ROW */}
        <div className="mb-4 px-5">
          <div className="flex justify-between items-center mb-2 px-1">
            <label className="text-[10px] font-black text-[#334155] tracking-widest flex items-center gap-1.5">
              <i className="fa-solid fa-align-left text-gray-400"></i> KETERANGAN
              {isLainnyaActive && (
                <span className="text-[8px] font-black text-amber-600 bg-amber-50 border border-amber-200 px-1.5 py-0.2 rounded uppercase">
                  Wajib Diisi
                </span>
              )}
            </label>
            <label className="flex items-center gap-1 cursor-pointer bg-[#0066ff] px-1.5 py-0.5 rounded-md shadow-sm hover:bg-blue-700 transition-colors">
              <input type="checkbox" checked={isKetAuto} onChange={e => setIsKetAuto(e.target.checked)} className="w-3 h-3 accent-white rounded-sm" />
              <span className="text-[9px] font-bold text-white uppercase tracking-widest">OTOMATIS</span>
            </label>
          </div>
          <div className={cn(
            "bg-white rounded-lg border p-2 transition-all flex flex-col shadow-sm",
            isLainnyaActive && !keterangan.trim()
              ? "border-amber-400 ring-2 ring-amber-200/60 bg-amber-50/20"
              : "border-gray-200 focus-within:ring-2 focus-within:ring-blue-100"
          )}>
            {isKetAuto && autoTextPrefix && (
              <div className="text-[12px] font-bold text-[#0066ff] mb-1.5 pb-1.5 border-b border-gray-100">
                {autoTextPrefix}
              </div>
            )}
            <textarea 
              ref={keteranganRef}
              onFocus={handleInputFocus}
              rows={isKetAuto ? 1 : 2}
              placeholder={isLainnyaActive ? "Wajib tulis nama layanan / bank / produk disini..." : "Keterangan tambahan (opsional)..."} 
              value={activeMode === 'TARIK' && keterangan.startsWith('TARIK_TUNAI|') ? keterangan.substring(12) : keterangan}
              onChange={(e) => {
                const val = e.target.value ? e.target.value.charAt(0).toUpperCase() + e.target.value.slice(1) : '';
                setKeterangan(val);
                setErrorMsg(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setTimeout(() => {
                    nominalRef.current?.focus();
                    nominalRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }, 10);
                }
              }}
              className="w-full resize-none text-[11px] font-bold text-gray-700 bg-transparent outline-none p-0 min-h-[24px]"
            ></textarea>
          </div>
          {/* Autocomplete Suggestions */}
          {presets && presets.length > 0 && (activeMode === 'DIGITAL' || activeMode === 'TARIK') && (
            <div className="mt-1.5 flex flex-wrap gap-1.5 px-1">
              {(() => {
                const safeKet = keterangan || selectedTujuan || selectedBank || '';
                const safeKat = kategori || '';
                const cleanQuery = safeKet.toUpperCase()
                  .replace(safeKat.toUpperCase(), '')
                  .replace(/=/g, '')
                  .replace(/-/g, '')
                  .replace(/>/g, '')
                  .trim()
                  .toLowerCase();
                const searchWords = cleanQuery.split(/\s+/).filter(Boolean);
                if (searchWords.length === 0) return null;
                const safeKatSysId = resolveSystemId(safeKat, customLabels);
                const filtered = presets.filter(p => {
                  if (!p || p.id?.startsWith?.('_') || typeof p.keterangan !== 'string' || !p.keterangan.trim()) return false;
                  const pCat = p.kategori || 'Order Kuota';
                  const pKetLower = p.keterangan.toLowerCase();
                  const pSysId = resolveSystemId(pCat, customLabels);
                  const catMatch = pCat.toLowerCase() === safeKat.toLowerCase() || (pSysId !== 'OTHER' && pSysId === safeKatSysId);
                  return catMatch && searchWords.every(w => pKetLower.includes(w));
                });
                if (filtered.length === 0) return null;
                return filtered.map(p => {
                  const pCat = p.kategori || 'Order Kuota';
                  const pKet = p.keterangan || '';
                  const pModal = Number(p.modal) || 0;
                  const pJual = Number(p.jual) || 0;
                  const pSysId = resolveSystemId(pCat, customLabels);
                  const isOrderKuota = isChannelPpob(pSysId, customLabels) || pCat.toLowerCase() === 'order kuota' || pCat.toLowerCase() === 'sinergi pulsa';
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPresetItem(p)}
                      className="bg-[#faf5ff] hover:bg-purple-100 border border-purple-100 text-purple-700 text-[9px] font-black uppercase tracking-wide px-2.5 py-1.5 rounded-xl transition-all text-left shadow-sm cursor-pointer"
                    >
                      {isOrderKuota 
                        ? (isCurrentNominalAdmin 
                            ? `${pKet} (Nom:${pModal / 1000}k Adm:${Math.max(0, pJual - pModal) / 1000}k)` 
                            : `${pKet} (M:${pModal / 1000}k J:${pJual / 1000}k)`)
                        : pKet}
                    </button>
                  );
                })
              })()}
            </div>
          )}
        </div>

        {/* PAYMENT MODE TOGGLE FOR AKSESORIS - TEMA 3 */}
        {activeMode === 'AKSESORIS' && (
          <div className="flex gap-2 mb-3 px-5 animate-in fade-in slide-in-from-top-2 duration-300">
            <button
              onClick={() => setAksesorisPayMode('TUNAI')}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-2xl border-2 font-black text-[10px] uppercase tracking-widest transition-all',
                aksesorisPayMode === 'TUNAI'
                  ? 'bg-emerald-500 border-emerald-500 text-white shadow-[0_4px_12px_-4px_rgba(16,185,129,0.5)]'
                  : 'bg-white border-gray-200 text-gray-500 hover:border-emerald-300'
              )}
            >
              <i className="fa-solid fa-cash-register text-[11px]"></i>
              <span>CASH / LACI</span>
              {aksesorisPayMode === 'TUNAI' && <i className="fa-solid fa-check text-[10px]"></i>}
            </button>
            <button
              onClick={() => setAksesorisPayMode('QRIS')}
              className={cn(
                'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-2xl border-2 font-black text-[10px] uppercase tracking-widest transition-all',
                aksesorisPayMode === 'QRIS'
                  ? 'bg-blue-500 border-blue-500 text-white shadow-[0_4px_12px_-4px_rgba(59,130,246,0.5)]'
                  : 'bg-white border-gray-200 text-gray-500 hover:border-blue-300'
              )}
            >
              <i className="fa-solid fa-qrcode text-[11px]"></i>
              <span>NON TUNAI / QRIS</span>
              {aksesorisPayMode === 'QRIS' && <i className="fa-solid fa-check text-[10px]"></i>}
            </button>
          </div>
        )}

        {/* NOMINAL & ADMIN ROW */}
        <div className="flex gap-2 mb-3 px-5 w-full">
          <div className="relative group flex-1 min-w-0">
            <div className="flex justify-between items-center mb-1.5 px-1">
              <label className="flex items-center text-[10px] font-black text-gray-700 uppercase tracking-widest gap-1.5 whitespace-nowrap">
                <i className={cn("fa-solid", kategori === 'Order Kuota' ? (isCurrentNominalAdmin ? "fa-coins text-blue-500" : "fa-box text-blue-500") : "fa-coins text-blue-500")}></i>
                {kategori === 'Order Kuota' ? (isCurrentNominalAdmin ? 'Nominal' : 'Modal') : 'Nominal'}
              </label>
              {true && (
                <label
                  className={`flex items-center gap-1 cursor-pointer px-1.5 py-0.5 rounded-md shadow-sm transition-colors ml-auto ${tujuanMasuk === '2X BAYAR (TUNAI & NON TUNAI)' ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-[#0066ff] hover:bg-blue-700'}`}
                  onClick={e => e.stopPropagation()}
                >
                  <input type="checkbox" checked={tujuanMasuk === '2X BAYAR (TUNAI & NON TUNAI)'} onChange={e => {
                    e.stopPropagation();
                    if (e.target.checked) setTujuanMasuk('2X BAYAR (TUNAI & NON TUNAI)');
                    else setTujuanMasuk('TUNAI LACI KASIR');
                  }} className="w-3 h-3 accent-white rounded-sm" />
                  <span className="text-[9px] font-bold text-white whitespace-nowrap">2x Pay</span>
                </label>
              )}
            </div>
            <div className="relative">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-xs pointer-events-none">Rp</div>
              <input 
                ref={nominalRef}
                type="text" 
                inputMode="numeric" 
                placeholder="0" 
                value={nominal}
                onFocus={handleInputFocus}
                onChange={(e) => { setNominal(formatInputRupiah(e.target.value)); setErrorMsg(null); setIsAdminManuallyEdited(false); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    setTimeout(() => {
                      if (activeMode === 'AKSESORIS') btnSimpanRef.current?.click();
                      else if (kategori === 'Order Kuota' && !isCurrentNominalAdmin) btnSimpanRef.current?.click();
                      else adminRef.current?.focus();
                    }, 10);
                  }
                }}
                className="w-full text-[14px] font-black h-[36px] pl-9 pr-3 rounded-xl border border-gray-200 bg-gray-50/50 focus:bg-white focus:border-yellow-400 focus:ring-4 focus:ring-yellow-50 outline-none transition-all shadow-sm"
              />
            </div>
          </div>

          {activeMode !== 'AKSESORIS' && (
            <div className="relative group flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1.5 px-1">
                <label className="flex items-center text-[10px] font-black text-gray-700 uppercase tracking-widest gap-1.5 whitespace-nowrap">
                  <i className={cn("fa-solid text-[10px]", kategori === 'Order Kuota' ? (isCurrentNominalAdmin ? "fa-hand-holding-dollar text-blue-500" : "fa-tag text-blue-500") : "fa-hand-holding-dollar text-blue-500")}></i>
                  {kategori === 'Order Kuota' ? (isCurrentNominalAdmin ? 'Admin' : 'Jual') : 'Admin'}
                </label>
                <label className={`flex items-center gap-1 cursor-pointer px-1.5 py-0.5 rounded-md shadow-sm transition-colors ml-auto ${isAdminNonTunai ? 'bg-purple-600 hover:bg-purple-700' : 'bg-[#0066ff] hover:bg-blue-700'}`}>
                  <input
                    type="checkbox"
                    checked={isAdminNonTunai}
                    onChange={(e) => setIsAdminNonTunai(e.target.checked)}
                    className="w-3 h-3 accent-white rounded-sm"
                  />
                  <span className="text-[9px] font-bold text-white whitespace-nowrap">Non Tunai</span>
                </label>
              </div>
              <div className="relative">
                <div className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-xs pointer-events-none">Rp</div>
                <input 
                  ref={adminRef}
                  type="text" 
                  inputMode="numeric" 
                  placeholder="0" 
                  value={admin}
                  onFocus={(e) => {
                    handleInputFocus(e);
                    e.target.select();
                  }}
                  onChange={(e) => { setAdmin(formatInputRupiah(e.target.value)); setErrorMsg(null); setIsAdminManuallyEdited(true); }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      setTimeout(() => btnSimpanRef.current?.click(), 10);
                    }
                  }}
                  className={cn(
                    "w-full text-[14px] font-black h-[36px] pl-9 pr-3 rounded-xl border outline-none transition-all shadow-sm focus:ring-4",
                    (() => {
                      const m = parseInt(nominal.replace(/[^0-9]/g, '')) || 0;
                      const a = parseInt(admin.replace(/[^0-9]/g, '')) || 0;
                      if (m <= 0 || a <= 0) {
                        return isAdminNonTunai 
                          ? "bg-purple-50/80 text-purple-700 border-purple-300 focus:border-purple-400 focus:ring-purple-100" 
                          : "bg-gray-50/50 border-gray-200 text-gray-900 focus:bg-white focus:border-purple-400 focus:ring-purple-50";
                      }
                      const laba = (kategori === 'Order Kuota' && !isCurrentNominalAdmin)
                        ? a - (m + selectedTujuanFee)
                        : a - (activeMode === 'TARIK' ? 0 : selectedTujuanFee);
                      return laba <= 0
                        ? "bg-red-50 text-red-700 border-red-300 focus:border-red-400 focus:ring-red-100"
                        : (isAdminNonTunai
                            ? "bg-purple-50 text-purple-700 border-purple-300 focus:border-purple-400 focus:ring-purple-100"
                            : "bg-emerald-50 text-emerald-700 border-emerald-300 focus:border-emerald-400 focus:ring-emerald-100");
                    })()
                  )}
                />
                {(() => {
                  const m = parseInt(nominal.replace(/[^0-9]/g, '')) || 0;
                  const a = parseInt(admin.replace(/[^0-9]/g, '')) || 0;
                  if (m <= 0 || a <= 0) return null;
                  const laba = (kategori === 'Order Kuota' && !isCurrentNominalAdmin)
                    ? a - (m + selectedTujuanFee)
                    : a - (activeMode === 'TARIK' ? 0 : selectedTujuanFee);
                  if (laba > 0) {
                    return (
                      <div className={cn("absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center shadow", isAdminNonTunai ? "bg-purple-600" : "bg-emerald-500")}>
                        <i className="fa-solid fa-check text-white text-[10px]"></i>
                      </div>
                    );
                  } else {
                    return (
                      <div className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-red-500 flex items-center justify-center shadow animate-pulse">
                        <i className="fa-solid fa-xmark text-white text-[10px]"></i>
                      </div>
                    );
                  }
                })()}
              </div>
            </div>
          )}
        </div>

        {/* Real-time Preview: Total Jual & Laba Bersih untuk SEMUA Kategori di Tema 3 */}
        {renderRealtimeProfitPreview("-mt-1 mb-3 px-5 animate-in fade-in duration-200")}

        {/* 2X BAYAR SPLIT (MOVED BELOW NOMINAL ROW) */}
        {tujuanMasuk === '2X BAYAR (TUNAI & NON TUNAI)' && (
          <div className="flex gap-2 w-full mb-3 px-5 animate-in fade-in slide-in-from-top-2">
            <div className="relative flex-1">
              <input 
                type="text" inputMode="numeric"
                placeholder="Tunai"
                value={nominalCashSplit}
                onChange={handleNominalCashChange}
                className="w-full text-[13px] font-black h-[38px] px-3 rounded-xl border border-emerald-200 bg-emerald-50 focus:border-emerald-500 outline-none appearance-none transition-all text-emerald-900 placeholder:text-emerald-300"
              />
            </div>
            <div className="relative flex-1">
              <input 
                type="text" inputMode="numeric"
                placeholder="Non Tunai"
                value={nominalNonTunaiSplit}
                onChange={handleNominalNonTunaiChange}
                className="w-full text-[13px] font-black h-[38px] px-3 rounded-xl border border-blue-200 bg-blue-50 focus:border-[#0066ff] outline-none appearance-none transition-all text-[#0066ff] placeholder:text-blue-300"
              />
            </div>
          </div>
        )}

        {/* ERROR MESSAGES & ALERTS */}
        {errorMsg && (
          <div className="mb-4 bg-red-50/80 border border-red-200 p-3 rounded-xl">
            <p className="text-[10px] font-black text-red-600 uppercase text-center tracking-widest flex items-center justify-center gap-2">
              <i className="fa-solid fa-triangle-exclamation text-base"></i> {errorMsg}
            </p>
          </div>
        )}

        <button 
          ref={btnSimpanRef}
          onClick={onSaveInternal} 
          disabled={isSaving || (activeMode === 'DIGITAL' && !kategori)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.click()}
          className="group relative w-full overflow-hidden bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white text-[13px] font-black py-3 rounded-2xl shadow-[0_8px_20px_-6px_rgba(79,70,229,0.5)] transition-all duration-300 hover:shadow-[0_12px_25px_-6px_rgba(79,70,229,0.6)] active:scale-[0.98] focus:ring-4 focus:ring-indigo-300 outline-none uppercase tracking-widest flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <div className="absolute inset-0 bg-white/20 translate-y-[-100%] group-hover:translate-y-[100%] transition-transform duration-700 ease-in-out"></div>
          {isSaving ? (
            <i className="fa-solid fa-circle-notch fa-spin text-lg"></i>
          ) : (
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center backdrop-blur-sm group-hover:scale-110 transition-transform">
              <i className="fa-solid fa-paper-plane text-sm"></i>
            </div>
          )}
          {isSaving ? 'MEMPROSES...' : `SIMPAN TRANSAKSI${(() => {
            const n = parseInt(nominal.replace(/[^0-9]/g,'')) || 0;
            if (activeMode === 'AKSESORIS') {
              return n > 0 ? ` (Rp ${n.toLocaleString('id-ID')})` : '';
            }
            if (kategori === 'Order Kuota' && !isCurrentNominalAdmin) {
              const j = parseInt(admin.replace(/[^0-9]/g,'')) || 0;
              return j > 0 ? ` (Rp ${j.toLocaleString('id-ID')})` : '';
            }
            if (activeMode === 'TARIK' && isAdminNonTunai) {
              return n > 0 ? ` (Rp ${n.toLocaleString('id-ID')})` : '';
            }
            const a = parseInt(admin.replace(/[^0-9]/g,'')) || 0;
            return (n + a) > 0 ? ` (Rp ${(n + a).toLocaleString('id-ID')})` : (n > 0 ? ` (Rp ${n.toLocaleString('id-ID')})` : '');
          })()}`}
        </button>
      </>
      )}

      {lastTx && (
        <div className={cn(
          "bg-white relative overflow-hidden animate-in slide-in-from-bottom-4 fade-in",
          activeTheme !== 'TEMA_3'
            ? "mx-1.5 sm:mx-2 mt-2.5 border border-slate-200/90 rounded-2xl p-2.5 px-3 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.06)]"
            : "mt-4 border border-gray-200 rounded-[1.25rem] p-3 shadow-sm"
        )}>
          <div className={cn("flex items-center justify-between", activeTheme !== 'TEMA_3' ? "mb-1.5" : "mb-2")}>
            <div className="flex items-center gap-2">
              <div className={cn(
                "rounded-full bg-blue-600 flex items-center justify-center text-white shrink-0 shadow-inner",
                activeTheme !== 'TEMA_3' ? "w-5 h-5" : "w-6 h-6"
              )}>
                <i className={cn("fa-solid fa-bolt", activeTheme !== 'TEMA_3' ? "text-[9px]" : "text-[10px]")}></i>
              </div>
              <p className="text-[10px] text-slate-800 font-black uppercase tracking-tight">TERAKHIR</p>
            </div>
            {onOpenRiwayatDetail && (
              <button 
                onClick={() => onOpenRiwayatDetail(lastTx)}
                className="text-[10px] text-[#0066ff] font-black uppercase tracking-tight hover:underline"
              >
                Detail Riwayat <i className="fa-solid fa-chevron-right text-[8px] ml-0.5"></i>
              </button>
            )}
          </div>
          <div className={cn("w-full h-px bg-slate-100", activeTheme !== 'TEMA_3' ? "mb-1.5" : "mb-2")}></div>
          <div className="flex justify-between items-start">
            <div className="min-w-0 pr-2">
              {(() => {
                const lastParsed = parseTransactionDetails(lastTx, customLabels);
                return (
                  <>
                    <h3 className="text-[13px] font-black text-black uppercase leading-none tracking-tight truncate">
                      {lastParsed.baris1Judul}
                    </h3>
                    <div className="mt-1 flex flex-col gap-0.5">
                      {lastParsed.baris2Sub && (
                        <p className="text-[11px] font-bold text-blue-700 leading-tight truncate">
                          {lastParsed.baris2Sub}
                        </p>
                      )}
                      {lastParsed.baris3Catatan && (
                        <p className="text-[10px] font-medium text-slate-600 leading-tight truncate">
                          {lastParsed.baris3Catatan}
                        </p>
                      )}
                    </div>
                  </>
                );
              })()}
              <p className="text-[10px] text-gray-500 font-bold mt-1.5">{new Date(lastTx.timestamp).toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })} • {new Date(lastTx.timestamp).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }).replace(':', '.')}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[14px] font-black text-black leading-none">{(lastTx.nominal || 0).toLocaleString('id-ID')}</p>
              {(lastTx.adminFee || 0) > 0 && (
                <p className="text-[10px] font-black text-teal-600 mt-1 uppercase tracking-tighter">
                  {(lastTx.keterangan || '').toUpperCase().includes('[ADMIN_DALAM]') ? 'POTONG DALAM:' : 'ADMIN (TUNAI):'} {(lastTx.adminFee || 0).toLocaleString('id-ID')}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Sumber Aplikasi */}
      {isSumberModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200" onClick={() => setIsSumberModalOpen(false)}>
          <div className="bg-white w-[85%] max-w-[280px] rounded-[20px] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
            <div className="flex flex-col py-2">
              {visibleChannels.map((src, idx, arr) => (
                <button 
                  key={src.id}
                  onClick={() => {
                    setIsSumberModalOpen(false);
                    handleTransferCategoryClick(src.id, false);
                  }}
                  onDoubleClick={() => {
                    setIsSumberModalOpen(false);
                    handleTransferCategoryClick(src.id, true);
                  }}
                  className={cn(
                    "flex items-center justify-between p-3.5 text-left transition-colors hover:bg-gray-50",
                    idx !== arr.length - 1 && "border-b border-gray-100"
                  )}
                >
                  <span className="text-[15px] font-black text-slate-800">{src.label}</span>
                  {(normalizeChannelKey(sumberAplikasi) === src.id || sumberAplikasi === src.id) ? (
                    <div className="flex items-center justify-center w-[22px] h-[22px] rounded-full border-[3px] border-[#293659]">
                      <div className="w-[10px] h-[10px] rounded-full bg-[#293659]"></div>
                    </div>
                  ) : (
                    <div className="w-[22px] h-[22px] rounded-full border-2 border-gray-400"></div>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Tujuan Masuk */}
      {isTujuanModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200" onClick={() => setIsTujuanModalOpen(false)}>
          <div className="bg-white w-[90%] max-w-[340px] rounded-[24px] overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200 border border-slate-100" onClick={(e) => e.stopPropagation()}>
            <div className="bg-slate-50 border-b border-gray-100 px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-emerald-500 text-white flex items-center justify-center text-[10px] shadow-sm">
                  <i className="fa-solid fa-arrow-down-left"></i>
                </div>
                <div>
                  <h4 className="text-[11.5px] font-black uppercase text-slate-800 tracking-wider">Sumber Uang Masuk</h4>
                  <p className="text-[8.5px] font-bold text-slate-400">Pilih kemana uang pembayaran customer masuk</p>
                </div>
              </div>
              <button 
                type="button" 
                onClick={() => setIsTujuanModalOpen(false)} 
                className="w-6 h-6 rounded-full bg-slate-200 text-slate-500 hover:bg-slate-300 flex items-center justify-center text-xs transition-colors"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
            <div className="flex flex-col p-2.5 gap-2">
              {[
                { id: 'TUNAI LACI KASIR', desc: 'Uang fisik tunai kasir / cash drawer', icon: 'fa-cash-register', color: 'emerald' },
                { id: 'NON TUNAI', desc: 'QRIS / Transfer masuk rekening bank', icon: 'fa-qrcode', color: 'purple' },
                { id: '2X BAYAR (TUNAI & NON TUNAI)', desc: 'Sebagian tunai laci, sebagian non-tunai', icon: 'fa-coins', color: 'blue' }
              ].map((item) => {
                const isSelected = tujuanMasuk === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setTujuanMasuk(item.id);
                      setIsTujuanModalOpen(false);
                    }}
                    className={cn(
                      "flex items-center justify-between p-3 rounded-2xl text-left transition-all border-2",
                      isSelected 
                        ? item.color === 'purple' 
                          ? "bg-purple-50/80 border-purple-400 ring-2 ring-purple-100 shadow-sm"
                          : item.color === 'blue'
                          ? "bg-blue-50/80 border-blue-400 ring-2 ring-blue-100 shadow-sm"
                          : "bg-emerald-50/80 border-emerald-400 ring-2 ring-emerald-100 shadow-sm"
                        : "border-gray-100 hover:bg-gray-50 hover:border-gray-200"
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "w-9 h-9 rounded-xl flex items-center justify-center text-[13px] shrink-0 shadow-xs",
                        isSelected 
                          ? item.color === 'purple'
                            ? "bg-purple-600 text-white"
                            : item.color === 'blue'
                            ? "bg-blue-600 text-white"
                            : "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-500"
                      )}>
                        <i className={cn("fa-solid", item.icon)}></i>
                      </div>
                      <div className="flex flex-col">
                        <span className={cn(
                          "text-[12px] font-black leading-tight uppercase tracking-tight",
                          isSelected ? "text-slate-900" : "text-slate-700"
                        )}>
                          {item.id}
                        </span>
                        <span className="text-[9.5px] font-bold text-slate-400 mt-0.5">
                          {item.desc}
                        </span>
                      </div>
                    </div>
                    {isSelected ? (
                      <div className={cn(
                        "flex items-center justify-center w-5 h-5 rounded-full text-white text-[9px] shrink-0 shadow-sm",
                        item.color === 'purple' ? "bg-purple-600" : item.color === 'blue' ? "bg-blue-600" : "bg-emerald-600"
                      )}>
                        <i className="fa-solid fa-check"></i>
                      </div>
                    ) : (
                      <div className="w-5 h-5 rounded-full border-2 border-gray-300 shrink-0"></div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Tema 3 Bottom Sheet / Drill-down Modal */}
      {isTema3SheetOpen && typeof document !== 'undefined' && createPortal(
        <div id="tema3-bottom-sheet" className="fixed inset-0 z-[99999] flex items-end justify-center bg-slate-900/40 backdrop-blur-sm animate-in fade-in duration-300" onClick={() => setIsTema3SheetOpen(false)}>
          <div 
            className="bg-white w-full max-w-lg rounded-t-[32px] p-6 pb-10 shadow-2xl transform transition-transform animate-in slide-in-from-bottom-full duration-300 relative overflow-hidden flex flex-col" 
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleSlideKeyDown}
            style={{ height: '480px' }}
          >
            {/* Header Handle */}
            <div className="w-12 h-1.5 bg-gray-200 rounded-full mx-auto mb-4 shrink-0"></div>
            
            <div className="relative flex-1 w-full h-full overflow-hidden">
              {/* LAYAR 1: MAIN MENU */}
              <div className={cn("absolute inset-0 w-full h-full transition-transform duration-300 ease-in-out bg-white flex flex-col", 
                tema3Step === 'MAIN' ? "translate-x-0" : "-translate-x-full"
              )}>
                <h3 className="text-center text-[15px] font-black text-slate-800 mb-4 tracking-widest uppercase shrink-0 pt-2">Pilih Mode Utama</h3>
                <div className="flex flex-col gap-2 overflow-y-auto pb-4 px-2 -mx-2 pt-2">
                  {[
                    { id: 'DIGITAL', label: (customLabels['DIGITAL'] || 'TRANSFER').toUpperCase(), subtext: 'Transfer, Ewallet dan PPOB', icon: 'fa-paper-plane', color: 'text-blue-500', bg: 'bg-blue-50' },
                    { id: 'TARIK', label: (customLabels['TARIK'] || 'TARIK TUNAI').toUpperCase(), subtext: '', icon: 'fa-money-bill-transfer', color: 'text-red-500', bg: 'bg-red-50' },
                    { id: 'AKSESORIS', label: (customLabels['AKSESORIS'] || 'AKSESORIS').toUpperCase(), subtext: '', icon: 'fa-headset', color: 'text-emerald-500', bg: 'bg-emerald-50' },
                    { id: 'VOUCHER', label: (customLabels['VOUCHER'] && customLabels['VOUCHER'].toLowerCase() !== 'voucher' ? customLabels['VOUCHER'] : 'PAKET DATA').toUpperCase(), subtext: 'Jual Cepat QRIS Paket Data', icon: 'fa-box-open', color: 'text-orange-500', bg: 'bg-orange-50' },
                  ].map(m => {
                    const isSelected = activeMode === m.id;
                    return (
                    <button 
                      key={m.id}
                      data-autofocus={m.id === 'DIGITAL' ? "true" : "false"}
                      onClick={() => {
                        if (m.id === 'VOUCHER') { 
                          setActiveMode('VOUCHER');
                          if (onOpenVoucherJualCepat) onOpenVoucherJualCepat(); 
                          setIsTema3SheetOpen(false); 
                          return; 
                        }
                        if (m.id === 'AKSESORIS') {
                          setActiveMode('AKSESORIS');
                          setKategori('Aksesoris');
                          setIsAdminManuallyEdited(false);
                          setIsTema3SheetOpen(false);
                          setClassicPopupMode('AKSESORIS');
                          return;
                        }
                        setActiveMode(m.id as any);
                        setTema3Step(m.id as any);
                      }}
                      className={cn(
                        "group px-5 py-4 rounded-[20px] border transition-all text-left flex items-center gap-4 shadow-sm outline-none focus:outline-none",
                        isSelected 
                          ? "bg-orange-500 border-orange-500 text-white active:scale-95" 
                          : "border-gray-100 bg-white hover:bg-orange-500 hover:border-orange-500 focus:bg-orange-500 focus:border-orange-500 focus:ring-4 focus:ring-orange-200 active:scale-95"
                      )}
                    >
                      <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors", 
                        isSelected ? "bg-white/20 text-white" : `${m.bg} ${m.color} group-hover:bg-white/20 group-hover:text-white group-focus:bg-white/20 group-focus:text-white`
                      )}>
                        <i className={cn("fa-solid text-lg", m.icon)}></i>
                      </div>
                      <div className="flex flex-col items-start gap-0.5">
                        <span className={cn("text-[13px] font-black uppercase tracking-widest transition-colors", 
                          isSelected ? "text-white" : "text-slate-700 group-hover:text-white group-focus:text-white"
                        )}>{m.label}</span>
                        {m.subtext && (
                          <span className={cn("text-[10px] font-medium transition-colors", 
                            isSelected ? "text-white/80" : "text-slate-500 group-hover:text-white/80 group-focus:text-white/80"
                          )}>{m.subtext}</span>
                        )}
                      </div>
                    </button>
                  )})}
                </div>
              </div>

              {/* LAYAR 2: SUB MENU (TWO COLUMN) */}
              <div className={cn("absolute inset-0 w-full h-full transition-transform duration-300 ease-in-out bg-white flex", 
                tema3Step !== 'MAIN' ? "translate-x-0" : "translate-x-full"
              )}>
                {/* Kolom Kiri: Header & Back Button */}
                <div className="w-[30%] bg-slate-50 border-r border-gray-100 flex flex-col items-center pt-8 px-2">
                  <button type="button" onClick={() => { setActiveMode(''); setTema3Step('MAIN'); }} className="mb-4 w-10 h-10 rounded-full bg-white border border-gray-200 flex items-center justify-center text-slate-600 hover:bg-gray-100 focus:outline-none cursor-pointer active:scale-90 transition-all shadow-sm">
                    <i className="fa-solid fa-chevron-left text-[13px]"></i>
                  </button>
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">
                    {tema3Step === 'DIGITAL' ? 'TRANSFER' : tema3Step === 'TARIK' ? 'TARIK TUNAI' : ''}
                  </span>
                </div>

                {/* Kolom Kanan: Pilihan Menu */}
                <div className="flex-1 flex flex-col overflow-y-auto pt-4 pb-4 px-4">
                  <div className="flex flex-col gap-2 mb-6">
                    {tema3Step === 'DIGITAL' && visibleChannels.map((src, idx) => {
                      const isAct = normalizeChannelKey(sumberAplikasi) === src.id || sumberAplikasi === src.id;
                      const label = src.label;
                      const icon = src.icon;
                      const isSelected = activeMode === 'DIGITAL' && isAct;
                      return (
                        <button 
                          key={src.id}
                          data-autofocus={idx === 0 ? "true" : "false"}
                          onClick={() => {
                            setActiveMode('DIGITAL');
                            setIsTema3SheetOpen(false);
                            handleTransferCategoryClick(src.id, false);
                          }}
                          onDoubleClick={() => {
                            setActiveMode('DIGITAL');
                            setIsTema3SheetOpen(false);
                            handleTransferCategoryClick(src.id, true);
                          }}
                          className={cn(
                            "group px-4 py-3.5 rounded-[16px] border transition-all text-left flex items-center gap-3.5 shadow-sm active:scale-95 outline-none focus:outline-none",
                            isSelected 
                              ? "bg-orange-500 border-orange-500 text-white" 
                              : "border-gray-100 bg-white hover:bg-orange-500 hover:border-orange-500 focus:bg-orange-500 focus:border-orange-500 focus:ring-4 focus:ring-orange-200"
                          )}
                        >
                          <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors", 
                            isSelected ? "bg-white/20 text-white" : "bg-blue-100 text-blue-600 group-hover:bg-white/20 group-hover:text-white group-focus:bg-white/20 group-focus:text-white"
                          )}>
                            <i className={cn("fa-solid text-lg", icon)}></i>
                          </div>
                          <span className={cn("text-[12px] font-black uppercase tracking-widest transition-colors", 
                            isSelected ? "text-white" : "text-slate-700 group-hover:text-white group-focus:text-white"
                          )}>{label}</span>
                        </button>
                      )
                    })}

                    {tema3Step === 'TARIK' && (
                      <div className="mb-2 p-2.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                        <span className="text-[10px] font-black text-slate-700 uppercase tracking-wider shrink-0">
                          Pilih Sumber Masuk:
                        </span>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <select
                            value={tarikMasukAppId}
                            onChange={e => handleSelectTarikMasukApp(e.target.value)}
                            className={cn(
                              "text-[10px] font-black rounded-xl border px-2 py-1 outline-none cursor-pointer max-w-[155px] truncate",
                              tarikMasukAppId === 'OWNER'
                                ? "bg-white border-slate-200 text-slate-700"
                                : "bg-emerald-50 border-emerald-400 text-emerald-800"
                            )}
                          >
                            <option value="OWNER">Dompet Owner (Default)</option>
                            {visibleChannels.map(ch => (
                              <option key={ch.id} value={ch.id}>
                                Masuk: {ch.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setShowTarikMasukInfo(true);
                            }}
                            title="Info Tujuan Uang Masuk Tarik Tunai"
                            aria-label="Penjelasan Tujuan Uang Masuk Tarik Tunai"
                            className="w-5 h-5 rounded-full bg-slate-200 hover:bg-blue-100 text-slate-700 hover:text-[#0066ff] flex items-center justify-center text-[10px] font-black leading-none transition-colors shrink-0 cursor-pointer"
                          >
                            !
                          </button>
                        </div>
                      </div>
                    )}

                    {tema3Step === 'TARIK' && visibleTarikSources.map((slot, idx) => {
                      const isSelected = activeMode === 'TARIK' && tarikMasukAppId === 'OWNER' && resolveTarikSourceId(selectedSumber, customLabels) === slot.id;
                      return (
                        <button 
                          key={slot.id}
                          data-autofocus={idx === 0 ? "true" : "false"}
                          onClick={() => {
                            setActiveMode('TARIK');
                            setTarikMasukAppId('OWNER');
                            setSelectedSumber(slot.valueToken);
                            setTujuanMasuk(slot.valueToken);
                            setSelectedTujuanFee(0);
                            setIsKetAuto(true);
                            setIsAdminManuallyEdited(false);
                            setIsTema3SheetOpen(false);
                          }}
                          className={cn(
                            "group px-4 py-3.5 rounded-[16px] border transition-all text-left flex items-center gap-3.5 shadow-sm active:scale-95 outline-none focus:outline-none",
                            isSelected 
                              ? "bg-orange-500 border-orange-500 text-white" 
                              : "border-gray-100 bg-white hover:bg-orange-500 hover:border-orange-500 focus:bg-orange-500 focus:border-orange-500 focus:ring-4 focus:ring-orange-200"
                          )}
                        >
                          <div className={cn("w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors", 
                            isSelected ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-600 group-hover:bg-white/20 group-hover:text-white group-focus:bg-white/20 group-focus:text-white"
                          )}>
                            <i className={cn("fa-solid text-lg", slot.icon)}></i>
                          </div>
                          <span className={cn("text-[12px] font-black uppercase tracking-widest transition-colors", 
                            isSelected ? "text-white" : "text-slate-700 group-hover:text-white group-focus:text-white"
                          )}>{slot.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>


            </div>
          </div>
        </div>,
        document.body
      )}
      {/* POPUP MELAYANG (CLASSIC THEME) */}
      {classicPopupMode && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-[24px] p-5 w-full max-w-sm shadow-2xl animate-in zoom-in-95 border border-white relative">
            {/* Toast Notifikasi Tersimpan */}
            {showPopupSavedToast && (
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 z-50 bg-[#0c1f44] text-white text-[10px] font-black px-3.5 py-1.5 rounded-full shadow-xl flex items-center gap-1.5 animate-in fade-in slide-in-from-top-2 border border-emerald-400/30 whitespace-nowrap">
                <i className="fa-solid fa-circle-check text-emerald-400 text-xs"></i>
                <span>Urutan berhasil disimpan!</span>
              </div>
            )}

            <div className="flex justify-between items-center mb-3">
              <div>
                <h3 className="text-[13px] font-black text-[#0c1f44] uppercase tracking-widest flex items-center gap-2">
                  <div className="w-2 h-4 bg-[#0066ff] rounded-full"></div>
                  {classicPopupMode === 'AKSESORIS' ? 'Pilih Jenis Aksesoris' : 'Pilih Tujuan Transaksi'}
                </h3>
                <p className="text-[10px] font-bold text-slate-500 mt-0.5">
                  {classicPopupMode === 'BANK'
                    ? 'Silakan pilih nama Bank tujuan'
                    : classicPopupMode === 'DANA'
                      ? 'Silakan pilih sub-tujuan E-Wallet / Dana'
                      : classicPopupMode === 'ORDER_KUOTA'
                        ? 'Pilih PPOB atau E-Wallet'
                        : classicPopupMode === 'FLIP'
                          ? 'Pilih tujuan transfer via Flip'
                          : classicPopupMode === 'SINERGI_PULSA'
                            ? 'Pilih produk / tujuan Sinergi Pulsa'
                            : classicPopupMode === 'AKSESORIS'
                              ? 'Silakan pilih sub-kategori aksesoris'
                              : `Pilih tujuan transaksi (${getKategoriForSumber(sumberAplikasi)})`}
                </p>
              </div>
              <div className="flex gap-2">
                <button 
                  type="button"
                  onClick={() => {
                    if (isEditingPopup) {
                      const currentList = popupLists[classicPopupMode] || [];
                      handleUpdatePopupList(classicPopupMode, currentList);
                      setShowPopupSavedToast(true);
                      setTimeout(() => setShowPopupSavedToast(false), 2200);
                    }
                    setIsEditingPopup(!isEditingPopup);
                    setDraggedPopupIndex(null);
                    setDragOverPopupIndex(null);
                  }} 
                  className={cn(
                    "w-8 h-8 rounded-full transition-all flex items-center justify-center shrink-0 cursor-pointer shadow-sm", 
                    isEditingPopup ? "bg-emerald-500 text-white ring-2 ring-emerald-300" : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                  )}
                  title={isEditingPopup ? "Selesai & Simpan Urutan" : "Ubah Urutan / Fee"}
                >
                  <i className={cn("fa-solid text-[11px]", isEditingPopup ? "fa-check" : "fa-pen")}></i>
                </button>
                <button 
                  type="button"
                  onClick={() => { 
                    if (isEditingPopup && classicPopupMode) {
                      const currentList = popupLists[classicPopupMode] || [];
                      handleUpdatePopupList(classicPopupMode, currentList);
                    }
                    setClassicPopupMode(null); 
                    setIsEditingPopup(false);
                    setDraggedPopupIndex(null);
                    setDragOverPopupIndex(null);
                  }} 
                  className="w-8 h-8 bg-slate-100 rounded-full text-slate-500 hover:bg-rose-100 hover:text-rose-600 transition-all flex items-center justify-center shrink-0 cursor-pointer"
                  title="Tutup"
                >
                  <i className="fa-solid fa-xmark text-sm"></i>
                </button>
              </div>
            </div>

            {/* Banner Panduan Mode Geser saat Edit */}
            {isEditingPopup && (
              <div className="mb-3 px-3 py-2 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200/90 rounded-2xl flex items-center justify-between text-amber-900 shadow-xs animate-in fade-in duration-200">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-amber-400/30 text-amber-800 flex items-center justify-center shrink-0">
                    <i className="fa-solid fa-up-down-left-right text-[10px]"></i>
                  </div>
                  <div>
                    <p className="text-[10px] font-black leading-tight text-amber-950">Atur Urutan & Fee</p>
                    <p className="text-[8.5px] font-semibold text-amber-800/80 leading-tight">Klik tahan & geser posisi, klik untuk atur fee</p>
                  </div>
                </div>
                <span className="text-[7.5px] font-black bg-amber-200 text-amber-900 px-2 py-0.5 rounded-md uppercase tracking-wide shrink-0">
                  Mode Geser
                </span>
              </div>
            )}
            
            <div className="grid grid-cols-4 gap-2 max-h-[60vh] overflow-y-auto no-scrollbar pb-2 pt-1">
              {(() => {
                const rawList = popupLists[classicPopupMode] || [];

                if (rawList.length === 0) {
                  return (
                    <div className="col-span-4 flex flex-col items-center justify-center py-6 px-3 text-center bg-slate-50/80 rounded-2xl border border-dashed border-slate-200">
                      <div className="w-10 h-10 rounded-full bg-blue-50 text-blue-500 flex items-center justify-center mb-2">
                        <i className="fa-solid fa-plus text-base"></i>
                      </div>
                      <p className="text-[11px] font-black text-slate-700 uppercase tracking-wide">Belum Ada Sub Pilihan</p>
                      <p className="text-[9.5px] font-medium text-slate-400 mt-0.5 mb-3">Klik tombol di bawah untuk menambahkan pilihan baru</p>
                      <button
                        type="button"
                        onClick={handleAddNewPopupItem}
                        className="px-4 py-2 bg-[#0066ff] hover:bg-blue-700 active:scale-95 text-white rounded-xl text-[10px] font-black uppercase tracking-wider shadow-md shadow-blue-500/20 flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        <i className="fa-solid fa-plus"></i> Tambah Pilihan Baru
                      </button>
                    </div>
                  );
                }

                // Jika list memiliki pilihan >= 1, pastikan selalu ada opsi "LAINNYA" di paling akhir (jika belum ada)
                const hasLainnya = rawList.some(item => isLainnyaItem(item.name, item.id));
                const list = hasLainnya 
                  ? rawList 
                  : [
                      ...rawList, 
                      { 
                        id: 'LAINNYA', 
                        name: 'LAINNYA', 
                        icon: classicPopupMode === 'BANK' ? 'fa-building-columns' : classicPopupMode === 'AKSESORIS' ? 'fa-headset' : 'fa-ellipsis', 
                        color: 'text-slate-600', 
                        fee: 0 
                      }
                    ];

                return (
                  <>
                    {list.map((item, index) => {
                      const isDragging = draggedPopupIndex === index;
                      const isDragOver = dragOverPopupIndex === index && draggedPopupIndex !== index;
                      const isCustomItem = rawList.some(r => (r.id && r.id === item.id) || r.name === item.name);

                      return (
                        <div 
                          key={item.id || item.name || index} 
                          data-drag-index={index}
                          draggable={isEditingPopup && isCustomItem}
                          onDragStart={(e) => {
                            if (!isEditingPopup) return;
                            e.dataTransfer.setData('text/plain', String(index));
                            e.dataTransfer.effectAllowed = 'move';
                            setDraggedPopupIndex(index);
                            hasDraggedPopupRef.current = true;
                          }}
                          onDragOver={(e) => {
                            if (!isEditingPopup) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (dragOverPopupIndex !== index) {
                              setDragOverPopupIndex(index);
                            }
                          }}
                          onDragEnter={(e) => {
                            if (!isEditingPopup) return;
                            e.preventDefault();
                            if (dragOverPopupIndex !== index) {
                              setDragOverPopupIndex(index);
                            }
                          }}
                          onDrop={(e) => {
                            if (!isEditingPopup) return;
                            e.preventDefault();
                            if (draggedPopupIndex !== null && draggedPopupIndex !== index) {
                              handleReorderPopupList(draggedPopupIndex, index);
                            }
                            setDraggedPopupIndex(null);
                            setDragOverPopupIndex(null);
                            setTimeout(() => {
                              hasDraggedPopupRef.current = false;
                            }, 150);
                          }}
                          onDragEnd={() => {
                            setDraggedPopupIndex(null);
                            setDragOverPopupIndex(null);
                            setTimeout(() => {
                              hasDraggedPopupRef.current = false;
                            }, 150);
                          }}
                          onTouchStart={(e) => {
                            if (!isEditingPopup) return;
                            const touch = e.touches[0];
                            popupTouchStartRef.current = { x: touch.clientX, y: touch.clientY, index };
                            popupTouchOverIndexRef.current = index;
                            hasDraggedPopupRef.current = false;
                          }}
                          onTouchMove={(e) => {
                            if (!isEditingPopup || !popupTouchStartRef.current) return;
                            const touch = e.touches[0];
                            const dx = touch.clientX - popupTouchStartRef.current.x;
                            const dy = touch.clientY - popupTouchStartRef.current.y;
                            if (Math.hypot(dx, dy) > 8) {
                              hasDraggedPopupRef.current = true;
                              if (draggedPopupIndex !== popupTouchStartRef.current.index) {
                                setDraggedPopupIndex(popupTouchStartRef.current.index);
                              }
                              const el = document.elementFromPoint(touch.clientX, touch.clientY);
                              const cardEl = el?.closest('[data-drag-index]');
                              if (cardEl) {
                                const targetIdx = parseInt(cardEl.getAttribute('data-drag-index') || '-1', 10);
                                if (targetIdx >= 0 && targetIdx !== dragOverPopupIndex) {
                                  setDragOverPopupIndex(targetIdx);
                                  popupTouchOverIndexRef.current = targetIdx;
                                }
                              }
                            }
                          }}
                          onTouchEnd={() => {
                            if (!isEditingPopup) return;
                            if (hasDraggedPopupRef.current && popupTouchStartRef.current !== null && popupTouchOverIndexRef.current !== null) {
                              const fromIdx = popupTouchStartRef.current.index;
                              const toIdx = popupTouchOverIndexRef.current;
                              if (fromIdx !== toIdx) {
                                handleReorderPopupList(fromIdx, toIdx);
                              }
                            }
                            setDraggedPopupIndex(null);
                            setDragOverPopupIndex(null);
                            popupTouchStartRef.current = null;
                            popupTouchOverIndexRef.current = null;
                            setTimeout(() => {
                              hasDraggedPopupRef.current = false;
                            }, 150);
                          }}
                          onTouchCancel={() => {
                            setDraggedPopupIndex(null);
                            setDragOverPopupIndex(null);
                            popupTouchStartRef.current = null;
                            popupTouchOverIndexRef.current = null;
                            setTimeout(() => {
                              hasDraggedPopupRef.current = false;
                            }, 150);
                          }}
                          className={cn(
                            "relative transition-all duration-200 select-none",
                            isEditingPopup ? "cursor-grab active:cursor-grabbing touch-none" : "",
                            isDragging && "opacity-35 scale-95",
                            isDragOver && "scale-105 z-20 ring-2 ring-blue-500 rounded-[14px]"
                          )}
                        >
                          <button 
                            type="button"
                            onClick={() => {
                              if (hasDraggedPopupRef.current) return;
                              if (isEditingPopup) {
                               if (classicPopupMode === 'AKSESORIS') {
                               setSelectedTujuanFee(0);
                                 const newName = window.prompt(`Ubah nama aksesoris "${item.name}":`, item.name);
                                 if (newName && newName.trim()) {
                                   const trimmed = newName.trim().toUpperCase();
                                   const currentList = popupLists[classicPopupMode] || [];
                                   const newList = currentList.map((x: any) => (x.id === item.id || x.name === item.name) ? { ...x, id: trimmed, name: trimmed } : x);
                                   handleUpdatePopupList(classicPopupMode, newList);
                                 }
                                 return;
                               }

                               // Langsung atur fee saja, tanpa perlu ganti nama
                               const currentFee = (item.fee !== undefined && item.fee !== null) ? Number(item.fee) : 0;
                               const feeStr = window.prompt(
                                 `Atur Fee Aplikasi untuk "${item.name}":\n(Ketik angka biaya fee, atau isi 0 jika tanpa fee)`,
                                 currentFee.toString()
                               );
                               if (feeStr === null) return; // user klik Batal
                               const cleanDigits = feeStr.trim().replace(/[^0-9]/g, '');
                               const newFee = cleanDigits === '' ? 0 : parseInt(cleanDigits, 10);

                               const currentList = popupLists[classicPopupMode] || [];
                               const newList = currentList.map((x: any) => 
                                 (x.id === item.id || x.name === item.name) 
                                   ? { ...x, fee: newFee } 
                                   : x
                               );
                               handleUpdatePopupList(classicPopupMode, newList);
                               return;
                            }
                            // Cek apakah item adalah pilihan "LAINNYA" atau "TAGIHAN LAIN"
                            if (isLainnyaItem(item.name, item.id)) {
                              setIsKetAuto(true);
                              setErrorMsg(null);
                              if (classicPopupMode === 'BANK') {
                                setSelectedBank('LAINNYA');
                                if (item.fee !== undefined && item.fee !== null) {
                                  setSelectedTujuanFee(Number(item.fee));
                                } else {
                                  setSelectedTujuanFee(0);
                                }
                              } else if (classicPopupMode === 'AKSESORIS') {
                                setSelectedTujuanFee(0);
                                setSelectedTujuan('LAINNYA');
                              } else {
                                setSelectedTujuan('LAINNYA');
                                if (classicPopupMode !== 'AKSESORIS' && (item.fee !== undefined && item.fee !== null)) {
                                  setSelectedTujuanFee(Number(item.fee));
                                } else {
                                  setSelectedTujuanFee(0);
                                }
                              }
                              setKeterangan('');
                              setClassicPopupMode(null);
                              setTimeout(() => {
                                keteranganRef.current?.focus();
                                keteranganRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                              }, 150);
                              return;
                            }

                            setIsKetAuto(true);
                            setErrorMsg(null);
                            if (classicPopupMode === 'AKSESORIS') {
                               setSelectedTujuanFee(0);
                               setSelectedTujuan(item.name);
                               setKeterangan('');
                               setClassicPopupMode(null);
                               setTimeout(() => {
                                 nominalRef.current?.focus();
                                 nominalRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                               }, 150);
                               return;
                            }
                            if (classicPopupMode === 'BANK') {
                               setSelectedBank(item.name);
                               if (item.fee !== undefined && item.fee !== null) {
                                  setSelectedTujuanFee(Number(item.fee));
                               } else {
                                  setSelectedTujuanFee(0);
                               }
                            } else {
                               setSelectedTujuan(item.name);
                               if (classicPopupMode !== 'AKSESORIS' && (item.fee !== undefined && item.fee !== null)) {
                                  setSelectedTujuanFee(Number(item.fee));
                               } else {
                                  setSelectedTujuanFee(0);
                               }
                            }
                            setKeterangan(''); // Keterangan manual dibiarkan bersih / kosong
                            setClassicPopupMode(null);
                            setTimeout(() => {
                              nominalRef.current?.focus();
                              nominalRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                            }, 150);
                          }} 
                          className={cn(
                            "w-full flex flex-col items-center justify-center p-2 border rounded-[14px] transition-all group shadow-sm bg-white relative",
                            isEditingPopup 
                              ? "border-amber-300 hover:border-amber-500 hover:bg-amber-50/60 ring-1 ring-amber-200 cursor-grab active:cursor-grabbing" 
                              : "border-slate-100 hover:border-blue-300 hover:bg-blue-50 cursor-pointer active:scale-95",
                            isDragOver && "border-blue-500 bg-blue-50/80 shadow-md",
                            isDragging && "border-dashed border-amber-400 bg-amber-50/50"
                          )}
                        >
                          <i className={cn("fa-solid text-[18px] mb-1.5 transition-transform group-hover:scale-110", item.color, item.icon)}></i>
                          <span className="text-[8px] font-black text-center text-slate-700 leading-tight uppercase tracking-wide truncate w-full px-0.5">{item.name}</span>
                          {item.fee !== undefined && item.fee !== null && Number(item.fee) > 0 ? (
                            <span className="absolute top-1 left-1 bg-amber-100 text-amber-700 text-[7px] font-black px-1.5 py-0.5 rounded shadow-sm">
                              +{item.fee}
                            </span>
                          ) : isEditingPopup ? (
                            <span className="absolute top-1 left-1 bg-slate-100 text-slate-400 text-[7px] font-bold px-1 py-0.2 rounded">
                              +0
                            </span>
                          ) : null}

                          {/* Indikator Geser saat Mode Edit */}
                          {isEditingPopup && (
                            <div className="mt-1 flex items-center justify-center text-slate-300 group-hover:text-amber-500 transition-colors">
                              <i className="fa-solid fa-up-down-left-right text-[8px]"></i>
                            </div>
                          )}
                        </button>
                        {isEditingPopup && isCustomItem && (
                          <button 
                            type="button"
                            title={`Hapus ${item.name}`}
                            onMouseDown={(e) => e.stopPropagation()}
                            onTouchStart={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              if (window.confirm(`Hapus "${item.name}" dari daftar pilihan?`)) {
                                const currentList = popupLists[classicPopupMode] || [];
                                const newList = currentList.filter((x: any) => x.id !== item.id && x.name !== item.name);
                                handleUpdatePopupList(classicPopupMode, newList);
                              }
                            }}
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-rose-500 hover:bg-rose-600 active:scale-90 text-white rounded-full flex items-center justify-center shadow-md border-2 border-white transition-all z-20 cursor-pointer"
                          >
                            <i className="fa-solid fa-xmark text-[9px]"></i>
                          </button>
                        )}
                      </div>
                    );
                  })}
                    {isEditingPopup && (
                      <button 
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          handleAddNewPopupItem();
                        }}
                        className="flex flex-col items-center justify-center p-2 border border-dashed border-slate-300 rounded-[14px] hover:border-blue-400 hover:bg-blue-50 transition-all text-slate-400 hover:text-blue-500 cursor-pointer active:scale-95"
                      >
                        <i className="fa-solid fa-plus text-[18px] mb-1.5"></i>
                        <span className="text-[8px] font-black text-center leading-tight uppercase tracking-wide">Tambah</span>
                      </button>
                    )}
                  </>
                )
              })()}
            </div>

            {/* Tombol Simpan Urutan saat Mode Edit Aktif */}
            {isEditingPopup && (
              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const currentList = popupLists[classicPopupMode] || [];
                    handleUpdatePopupList(classicPopupMode, currentList);
                    setIsEditingPopup(false);
                    setShowPopupSavedToast(true);
                    setTimeout(() => setShowPopupSavedToast(false), 2200);
                  }}
                  className="flex-1 py-2 px-3 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 active:scale-95 text-white font-black text-[11px] rounded-xl shadow-md shadow-emerald-500/20 flex items-center justify-center gap-1.5 transition-all cursor-pointer uppercase tracking-wider"
                >
                  <i className="fa-solid fa-check text-xs"></i>
                  <span>Simpan Urutan</span>
                </button>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}


      {/* POPUP PILIH APLIKASI LAINNYA (KETIKA > 4 DOMPET AKTIF) */}
      {isMoreAppsPopupOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[10000] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setIsMoreAppsPopupOpen(false)}
        >
          <div
            className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl border border-slate-100 animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh]"
            onClick={e => e.stopPropagation()}
          >
            <div className="bg-gradient-to-br from-[#004A8B] via-[#005BA8] to-[#0069BA] p-4 sm:p-5 text-white flex items-center justify-between">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                  <i className="fa-solid fa-grid-2 text-lg"></i>
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-black uppercase tracking-wider truncate">Pilih Dompet Aplikasi</h3>
                  <p className="text-[10px] font-bold text-blue-100 truncate">Semua aplikasi saldo aktif ({visibleChannels.length} dompet)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsMoreAppsPopupOpen(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer transition-all"
              >
                <i className="fa-solid fa-xmark text-sm"></i>
              </button>
            </div>

            <div className="p-4 overflow-y-auto grid grid-cols-2 gap-2.5">
              {visibleChannels.map((ch, idx) => {
                const normSumber = normalizeChannelKey(sumberAplikasi);
                const isSel = normSumber === ch.id || sumberAplikasi === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setIsMoreAppsPopupOpen(false);
                      handleTransferCategoryClick(ch.id, false);
                    }}
                    className={cn(
                      "p-3 rounded-2xl border-2 text-left transition-all flex items-center gap-2.5 cursor-pointer relative",
                      isSel
                        ? "border-[#004A8B] bg-blue-50/70 shadow-sm"
                        : "border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50"
                    )}
                  >
                    <div className={cn(
                      "w-9 h-9 rounded-xl flex items-center justify-center shrink-0",
                      isSel ? "bg-[#004A8B] text-white" : "bg-blue-50 text-[#0066ff]"
                    )}>
                      <i className={cn("fa-solid text-sm", ch.icon)}></i>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-black text-slate-900 truncate leading-tight">{ch.label}</p>
                      <div className="flex items-center gap-1 mt-0.5">
                        <span className={cn(
                          "text-[8px] font-black uppercase px-1.5 py-0.5 rounded",
                          ch.type === 'PPOB' ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700"
                        )}>
                          {ch.type === 'PPOB' ? 'PPOB' : 'Transfer'}
                        </span>
                        {idx < 4 && (
                          <span className="text-[7.5px] font-bold text-slate-400">#{idx + 1}</span>
                        )}
                      </div>
                    </div>
                    {isSel && (
                      <i className="fa-solid fa-circle-check text-[#004A8B] text-sm shrink-0"></i>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* MODAL KUSTOMISASI LABEL TOMBOL (KHUSUS OWNER) */}
      {isEditLabelsModalOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[99999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 animate-in fade-in duration-200">
          <div className="bg-white rounded-[24px] max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl border border-gray-100 overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header Modal */}
            <div className="px-5 py-4 bg-gradient-to-r from-amber-500 to-amber-600 text-white flex items-center justify-between shadow-sm">
              <div className="flex items-center gap-2.5 min-w-0 pr-2">
                <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                  <i className="fa-solid fa-pencil text-sm text-white"></i>
                </div>
                <div className="min-w-0">
                  <h3 className="text-[13px] font-black uppercase tracking-wider truncate">Kustomisasi Nama Tombol</h3>
                  <p className="text-[10px] text-amber-100 font-bold truncate">Khusus Owner • Terapkan Online ke Seluruh HP Kasir</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsEditLabelsModalOpen(false)}
                  className="w-7 h-7 rounded-full bg-white/20 hover:bg-white/30 text-white flex items-center justify-center transition-all active:scale-95"
                >
                  <i className="fa-solid fa-xmark text-xs"></i>
                </button>
              </div>
            </div>

            {/* Body Modal */}
            <div className="p-4 overflow-y-auto space-y-3.5 flex-1 custom-scrollbar text-left">
              {/* Pintasan Pengaturan Teks & Biaya Admin Otomatis */}
              {onOpenTeksOtomatis && (
                <button
                  type="button"
                  onClick={() => {
                    setIsEditLabelsModalOpen(false);
                    onOpenTeksOtomatis();
                  }}
                  className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl bg-indigo-50/80 hover:bg-indigo-100/80 active:scale-[0.99] border border-indigo-200/80 transition-all text-left group cursor-pointer shadow-2xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <i className="fa-solid fa-bolt text-xs"></i>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-black text-slate-900 leading-tight truncate">
                        Setting Teks &amp; Biaya Admin Otomatis
                      </p>
                      <p className="text-[9.5px] font-semibold text-slate-500 mt-0.5 truncate">
                        Atur preset keterangan cepat &amp; tarif admin otomatis
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-indigo-200 text-indigo-700 text-[9.5px] font-black uppercase tracking-wider shadow-2xs group-hover:bg-indigo-600 group-hover:text-white group-hover:border-indigo-600 transition-colors">
                    Buka
                    <i className="fa-solid fa-chevron-right text-[8px]"></i>
                  </span>
                </button>
              )}

              {/* Grup 1: Mode Layanan Utama */}
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/70">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                    <h4 className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Baris 1: Mode Layanan Utama</h4>
                  </div>
                  <span className="text-[8px] font-bold text-slate-400">ID Sistem Tetap</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {MODE_LAYANAN_DEFS.map(m => (
                    <div key={m.id} className="p-2 rounded-xl border border-slate-200 bg-white space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[7.5px] font-black uppercase px-1.5 py-0.5 rounded bg-slate-800 text-white tracking-wider">
                          ID: {m.id}
                        </span>
                        <i className={cn("fa-solid text-[10px] text-blue-600", m.icon)}></i>
                      </div>
                      <input
                        type="text"
                        value={tempLabels[m.id] ?? ''}
                        onChange={(e) => setTempLabels(prev => ({ ...prev, [m.id]: e.target.value }))}
                        placeholder={m.defaultLabel}
                        className="w-full text-xs font-bold px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-500 outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Grup 2: Sub-Kategori Transfer */}
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/70">
                <div className="flex items-center justify-between mb-2.5 gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                    <h4 className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Pilihan Sumber Transfer</h4>
                  </div>
                  {onOpenTeksOtomatis ? (
                    <button
                      type="button"
                      onClick={() => {
                        setIsEditLabelsModalOpen(false);
                        sessionStorage.setItem('alphaPro_otomatis_tab', 'tombol');
                        onOpenTeksOtomatis();
                      }}
                      className="text-[9px] font-black text-indigo-600 hover:underline uppercase tracking-wider cursor-pointer"
                    >
                      Atur 10 App &amp; Urutan →
                    </button>
                  ) : (
                    <span className="text-[8.5px] text-slate-400 font-bold">Atur Nama &amp; Sembunyikan Tombol</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {getConfiguredTransferChannels(tempLabels).filter(c => c.enabled).map((slot, index, arr) => {
                    const isHidden = isChannelHidden(slot.id, tempLabels);
                    const currentVal = (tempLabels[slot.id] !== undefined ? String(tempLabels[slot.id]) : slot.label);
                    const defLabel = DEFAULT_WALLET_SLOTS[slot.id]?.label || slot.label;
                    return (
                      <div 
                        key={slot.id} 
                        className={cn(
                          "p-2.5 rounded-xl border transition-all flex flex-col justify-between",
                          arr.length % 2 === 1 && index === arr.length - 1 ? "col-span-2 sm:col-span-1" : "",
                          isHidden 
                            ? "bg-red-50/50 border-red-200" 
                            : "bg-white border-slate-200/80 shadow-xs"
                        )}
                      >
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <i className={cn("fa-solid text-[10px]", slot.icon, isHidden ? "text-red-400" : "text-emerald-600")}></i>
                            <div className="flex flex-col min-w-0">
                              <span className={cn(
                                "text-[9px] font-black uppercase tracking-wider truncate",
                                isHidden ? "text-red-500 line-through" : "text-slate-700"
                              )}>
                                {defLabel}
                              </span>
                              <span className="text-[7.5px] font-bold text-slate-400 leading-none">{slot.type === 'PPOB' ? 'PPOB' : 'Transfer'} • {slot.id}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setTempLabels(prev => {
                                const configured = getConfiguredTransferChannels(prev);
                                const slotsMap: Record<string, WalletSlotConfig> = {};
                                configured.forEach((c, i) => {
                                  slotsMap[c.id] = {
                                    ...c,
                                    order: i,
                                    hidden: c.id === slot.id ? !isChannelHidden(slot.id, prev) : c.hidden
                                  };
                                });
                                const nextHidden = !isChannelHidden(slot.id, prev);
                                const next: Record<string, any> = { ...prev, ['HIDE_' + slot.id]: nextHidden, _WALLET_SLOTS_: slotsMap };
                                if (slot.id === 'ewallet') next['HIDE_DANA'] = nextHidden;
                                if (slot.id === 'PPOB') next['HIDE_ORDER KUOTA'] = nextHidden;
                                if (slot.id === 'BANK_2') next['HIDE_FLIP'] = nextHidden;
                                if (slot.id === 'PPOB_2') next['HIDE_SINERGI PULSA'] = nextHidden;
                                return next;
                              });
                            }}
                            className={cn(
                              "px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider transition-all flex items-center gap-1 active:scale-95 shrink-0",
                              isHidden
                                ? "bg-red-500 text-white shadow-xs"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200/80 hover:bg-emerald-100"
                            )}
                            title={isHidden ? "Klik untuk Menampilkan tombol ini di kasir" : "Klik untuk Menyembunyikan tombol ini dari kasir"}
                          >
                            <i className={cn("fa-solid text-[7.5px]", isHidden ? "fa-eye-slash" : "fa-eye")}></i>
                            {isHidden ? "Sembunyi" : "Tampil"}
                          </button>
                        </div>
                        <input
                          type="text"
                          value={currentVal}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTempLabels(prev => {
                              const configured = getConfiguredTransferChannels(prev);
                              const slotsMap: Record<string, WalletSlotConfig> = {};
                              configured.forEach((c, i) => {
                                slotsMap[c.id] = {
                                  ...c,
                                  order: i,
                                  label: c.id === slot.id ? val : c.label
                                };
                              });
                              const next: Record<string, any> = { ...prev, [slot.id]: val, _WALLET_SLOTS_: slotsMap };
                              if (slot.id === 'ewallet') next['DANA'] = val;
                              if (slot.id === 'PPOB') next['ORDER KUOTA'] = val;
                              if (slot.id === 'BANK_2') next['FLIP'] = val;
                              if (slot.id === 'PPOB_2') next['SINERGI PULSA'] = val;
                              return next;
                            });
                          }}
                          placeholder={defLabel}
                          disabled={isHidden}
                          className={cn(
                            "w-full text-xs font-bold px-2.5 py-1.5 rounded-lg border outline-none transition-all",
                            isHidden
                              ? "bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed italic"
                              : "bg-slate-50 border-slate-200 focus:bg-white focus:border-emerald-500 text-slate-800"
                          )}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Grup 3: Sub-Kategori Tarik Tunai */}
              <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200/70">
                <div className="flex items-center justify-between mb-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-purple-600"></span>
                    <h4 className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Pilihan Sumber Tarik Tunai (5 ID)</h4>
                  </div>
                  <span className="text-[8.5px] text-slate-400 font-bold">Nama &amp; Tampil/Sembunyi</span>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {getConfiguredTarikSources(tempLabels).map((slot, idx, arr) => {
                    const isHidden = slot.hidden;
                    const rawVal = tempLabels[slot.legacyKey] !== undefined
                      ? String(tempLabels[slot.legacyKey])
                      : slot.label;
                    return (
                      <div 
                        key={slot.id} 
                        className={cn(
                          "p-2.5 rounded-xl border transition-all flex flex-col justify-between",
                          arr.length % 2 === 1 && idx === arr.length - 1 && "col-span-2",
                          isHidden 
                            ? "bg-red-50/50 border-red-200" 
                            : "bg-white border-slate-200/80 shadow-xs"
                        )}
                      >
                        <div className="flex items-center justify-between mb-1.5 gap-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[7px] font-black uppercase px-1 py-0.5 rounded bg-slate-800 text-white shrink-0">
                              {slot.id}
                            </span>
                            <i className={cn("fa-solid text-[10px]", slot.icon, isHidden ? "text-red-400" : "text-purple-600")}></i>
                            <span className={cn(
                              "text-[9px] font-black uppercase tracking-wider truncate",
                              isHidden ? "text-red-500 line-through" : "text-slate-700"
                            )}>
                              {DEFAULT_TARIK_SLOTS[slot.id].label}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setTempLabels(prev => {
                                const configured = getConfiguredTarikSources(prev);
                                const slotsMap: Record<string, TarikSlotConfig> = {};
                                configured.forEach((c, i) => {
                                  slotsMap[c.id] = {
                                    ...c,
                                    order: i,
                                    hidden: c.id === slot.id ? !isHidden : c.hidden
                                  };
                                });
                                return {
                                  ...prev,
                                  [slot.hideKey]: !isHidden,
                                  [`HIDE_${slot.id}`]: !isHidden,
                                  _TARIK_SLOTS_: slotsMap
                                };
                              });
                            }}
                            className={cn(
                              "px-2 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider transition-all flex items-center gap-1 active:scale-95 shrink-0",
                              isHidden
                                ? "bg-red-500 text-white shadow-xs"
                                : "bg-emerald-50 text-emerald-700 border border-emerald-200/80 hover:bg-emerald-100"
                            )}
                            title={isHidden ? "Klik untuk Menampilkan tombol ini di kasir" : "Klik untuk Menyembunyikan tombol ini dari kasir"}
                          >
                            <i className={cn("fa-solid text-[7.5px]", isHidden ? "fa-eye-slash" : "fa-eye")}></i>
                            {isHidden ? "Sembunyi" : "Tampil"}
                          </button>
                        </div>
                        <input
                          type="text"
                          value={rawVal}
                          onChange={(e) => {
                            const val = e.target.value;
                            setTempLabels(prev => {
                              const configured = getConfiguredTarikSources(prev);
                              const slotsMap: Record<string, TarikSlotConfig> = {};
                              configured.forEach((c, i) => {
                                slotsMap[c.id] = {
                                  ...c,
                                  order: i,
                                  label: c.id === slot.id ? val : c.label
                                };
                              });
                              return {
                                ...prev,
                                [slot.legacyKey]: val,
                                [slot.id]: val,
                                _TARIK_SLOTS_: slotsMap
                              };
                            });
                          }}
                          placeholder={DEFAULT_TARIK_SLOTS[slot.id].label}
                          disabled={isHidden}
                          className={cn(
                            "w-full text-xs font-bold px-2.5 py-1.5 rounded-lg border outline-none transition-all",
                            isHidden
                              ? "bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed italic"
                              : "bg-slate-50 border-slate-200 focus:bg-white focus:border-purple-500 text-slate-800"
                          )}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Footer Modal */}
            <div className="p-3 bg-gray-50 border-t border-gray-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleResetCustomLabels}
                className="px-3 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-[10px] font-black uppercase tracking-wider transition-all"
              >
                <i className="fa-solid fa-rotate-left mr-1"></i> Reset Default
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditLabelsModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl text-slate-500 hover:text-slate-800 text-[10px] font-black uppercase tracking-wider transition-all"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isSavingLabels}
                  onClick={handleSaveCustomLabels}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-95 text-white text-[10px] font-black uppercase tracking-wider shadow-md transition-all flex items-center gap-1.5"
                >
                  {isSavingLabels ? (
                    <>
                      <i className="fa-solid fa-circle-notch fa-spin"></i> Menyimpan...
                    </>
                  ) : (
                    <>
                      <i className="fa-solid fa-check"></i> Simpan & Terapkan
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
      {showMultiPayInfo && createPortal(
        <div
          className="fixed inset-0 z-[9999] bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setShowMultiPayInfo(false)}
        >
          <div
            className="w-full max-w-[300px] bg-white rounded-2xl border border-slate-100 shadow-2xl p-4 space-y-2.5 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-blue-100 text-[#0066ff] flex items-center justify-center shrink-0">
                <i className="fa-solid fa-circle-info text-[14px]"></i>
              </div>
              <div className="min-w-0">
                <h3 className="text-[13.5px] font-black text-slate-900 leading-tight">Multi Pay (Bayar 2x)</h3>
                <p className="text-[10px] font-bold text-slate-500 leading-tight">Pembayaran campuran</p>
              </div>
            </div>
            <p className="text-[11.5px] font-medium text-slate-700 leading-relaxed">
              Gunakan jika pelanggan membayar dengan <b>2 cara sekaligus</b>: sebagian <b>Tunai</b> dan sebagian <b>Transfer / Non-Tunai</b>.
            </p>
            <div className="bg-blue-50/80 border border-blue-100 rounded-xl px-2.5 py-2 text-[10.5px] font-bold text-blue-900 leading-snug">
              Contoh: Total <b>Rp 500.000</b> — dibayar Tunai <b>Rp 200.000</b> dan Transfer <b>Rp 300.000</b>.
            </div>
            <button
              type="button"
              onClick={() => setShowMultiPayInfo(false)}
              className="w-full py-2 rounded-full bg-[#0066ff] hover:bg-blue-700 text-white text-[11px] font-black uppercase tracking-wider transition-colors active:scale-[0.98]"
            >
              Mengerti
            </button>
          </div>
        </div>,
        document.body
      )}
      {showTarikMasukInfo && createPortal(
        <div
          className="fixed inset-0 z-[100000] bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => setShowTarikMasukInfo(false)}
        >
          <div
            className="w-full max-w-[340px] bg-white rounded-3xl border border-slate-100 shadow-2xl p-4 sm:p-5 space-y-3 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <i className="fa-solid fa-circle-exclamation text-base"></i>
              </div>
              <div className="min-w-0">
                <h3 className="text-[13px] font-black text-slate-900 leading-tight uppercase tracking-wide">
                  Tujuan Uang Masuk Tarik Tunai
                </h3>
                <p className="text-[10px] font-bold text-slate-500 leading-tight mt-0.5">
                  Perbedaan 5 Tombol vs Dropdown Dompet Aplikasi
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
                <p className="text-[10.5px] font-black text-slate-800 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-slate-700 shrink-0"></span>
                  1. Pilihan 5 Tombol (EDC/ATM, QRIS, BANK, DANA, GOPAY)
                </p>
                <p className="text-[10.5px] font-medium text-slate-600 leading-relaxed">
                  Uang non-tunai dari pelanggan dicatat masuk ke <b>Dompet Owner (Default)</b> — terpisah dari saldo modal aplikasi jualan konter (tidak menambah saldo modal aplikasi konter).
                </p>
              </div>

              <div className="p-2.5 rounded-2xl bg-emerald-50/80 border border-emerald-200 space-y-1">
                <p className="text-[10.5px] font-black text-emerald-900 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0"></span>
                  2. Dropdown &ldquo;Masuk: [Dompet Aplikasi]&rdquo;
                </p>
                <p className="text-[10.5px] font-medium text-emerald-950/85 leading-relaxed">
                  Pilih ini bila transfer pelanggan benar-benar masuk ke <b>Dompet Aplikasi jualan</b> (misalnya masuk ke <b>DANA</b> atau <b>Bank UOB</b> konter). Saldo modal Dompet Aplikasi tersebut langsung bertambah otomatis, dan centang hijau di 5 tombol dinonaktifkan agar tidak ganda.
                </p>
              </div>

              <div className="px-2.5 py-2 rounded-xl bg-blue-50/70 border border-blue-100 text-[10px] font-bold text-blue-900 leading-snug">
                <i className="fa-solid fa-cash-register mr-1 text-blue-600"></i>
                Pada keduanya, uang tunai fisik yang diserahkan ke pelanggan tetap memotong <b>Laci Kasir</b>.
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowTarikMasukInfo(false)}
              className="w-full py-2.5 rounded-full bg-[#004A8B] hover:bg-blue-800 text-white text-[11px] font-black uppercase tracking-wider transition-colors active:scale-[0.98] cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>

  )
}

export default TransactionForm
