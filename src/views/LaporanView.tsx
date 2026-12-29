import { KasSummary } from '../components/KasSummary';
import React, { useState, useEffect, useMemo } from 'react'
import { GlobalHeader } from '../components/GlobalHeader';
import { SaldoRealClosingModal, type ClosingInputRow, type WalletClosingChannelInfo } from '../components/SaldoRealClosingModal';
import { formatRupiah, formatInputRupiah, cn } from '../lib/utils'
import type { Transaction, Store } from '../types'
import { supabase } from '../lib/supabase'
import {
  computePaketDataMainAppSummary,
  PAKET_DATA_SUPABASE_SCHEMA,
} from './paket-data/storage'
import { fetchPaketDataClosingsFromCloud } from './paket-data/supabaseSync'
import type { PaketDataClosingRecord } from './paket-data/types'
import {
  computePosKasirMainAppSummary,
  fetchPosTransactionsFromCloud,
  type PosTransactionCacheItem,
} from '../lib/posSummaryHelper'
import {
  TRANSFER_CHANNELS,
  getStoredCustomLabels,
  getChannelDisplayLabel,
  getTransactionSystemId,
  isDigitalTransferTx,
  isPpobTx,
  resolveSystemId,
  getTransactionFinancials,
  sumWalletCashAndBankDeltas,
  calculateWalletBalances,
  getTarikCashKeluar,
  isWalletModeEnabled,
  resolveWalletEndpoint,
  type TransferSystemId
} from '../lib/categoryHelper'

interface LaporanViewProps {
  active: boolean
  saldoBank: number
  totalPenjualan: number
  transactions: Transaction[]
  allTransactions?: Transaction[]
  totalTarik: number
  totalAdmin: number
  totalAksesoris: number
  totalVolume: number
  totalSaldoKas: number
  penjualanDigital: number
  kasModal: number
  kasirRole?: string
  filterKasir?: string
  setFilterKasir?: (v: string) => void
  filterTanggal: string
  setFilterTanggal: (v: string) => void
  saldoReal: number
  onUpdateSaldoReal?: (rows: ClosingInputRow[], operkanInfo?: { isOperkan: boolean, targetKasirId: string }) => void
  isSaving?: boolean
  onEdit: (tx: Transaction) => void
  onDelete?: (tx: Transaction) => void
  kasirList: Record<string, any>
  setActiveView: (v: string) => void
  kasLainnya: number
  storeName?: string
  storeSubtext?: string
  storePhoto?: string
  kasirName?: string
  currentUsername?: string
  setIsSidePanelOpen?: (v: boolean) => void
  isPc?: boolean
  activeStoreId?: string
  openJurnalModal?: number
  stores?: Store[]
  pantauStoreId?: string | 'all'
  setPantauStoreId?: (id: string | 'all') => void
  financialSettings?: Record<string, any>
}

interface VoucherItem {
  id: number
  name: string
  price: number
  modal: number
  awal: number
  akhir: number
}

const initialDataVoucher: Record<string, VoucherItem[]> = {
  'AXIS': [
    { id: 301, name: '5.5 GB/1 H', price: 8000, modal: 6500, awal: 0, akhir: 0 },
    { id: 302, name: '15 GB/1 H', price: 10000, modal: 8500, awal: 0, akhir: 0 },
    { id: 303, name: '5,5 GB/2 H', price: 10000, modal: 8500, awal: 0, akhir: 0 },
    { id: 304, name: '3,5 GB/3 H', price: 11000, modal: 9500, awal: 0, akhir: 0 },
    { id: 305, name: '5.5 GB/3 H', price: 13000, modal: 11500, awal: 0, akhir: 0 },
    { id: 306, name: '9 GB/3 H', price: 15000, modal: 13500, awal: 0, akhir: 0 },
    { id: 307, name: '13 GB/3 H', price: 18000, modal: 16500, awal: 0, akhir: 0 },
    { id: 308, name: '5GB/5 H', price: 15000, modal: 13500, awal: 0, akhir: 0 },
    { id: 309, name: '6 GB/5 H', price: 17000, modal: 15500, awal: 0, akhir: 0 },
    { id: 310, name: '17 GB/5 H', price: 25000, modal: 23500, awal: 0, akhir: 0 },
    { id: 311, name: '25 GB/5 H', price: 28000, modal: 26500, awal: 0, akhir: 0 },
    { id: 312, name: '4 GB/7 H', price: 16000, modal: 14500, awal: 0, akhir: 0 },
    { id: 313, name: '12 GB/7 H', price: 25000, modal: 23500, awal: 0, akhir: 0 },
    { id: 314, name: '19 GB/7 H', price: 30000, modal: 28500, awal: 0, akhir: 0 },
    { id: 315, name: '6 GB/14 H', price: 23000, modal: 21500, awal: 0, akhir: 0 },
    { id: 316, name: '9 GB/14 H', price: 29000, modal: 27500, awal: 0, akhir: 0 },
    { id: 317, name: '27 GB/14 H', price: 46000, modal: 44500, awal: 0, akhir: 0 },
    { id: 318, name: '2 GB/28 H', price: 27000, modal: 25500, awal: 0, akhir: 0 },
    { id: 319, name: '7 GB/28 H', price: 33000, modal: 31500, awal: 0, akhir: 0 },
    { id: 320, name: '16 GB/28 H', price: 47000, modal: 45500, awal: 0, akhir: 0 },
    { id: 321, name: '26 GB/28 H', price: 63000, modal: 61500, awal: 0, akhir: 0 }
  ],
  'INDOSAT': [
    { id: 601, name: '5 GB/1 H', price: 8000, modal: 6500, awal: 0, akhir: 0 },
    { id: 602, name: '6 GB/2 H', price: 11000, modal: 9500, awal: 0, akhir: 0 },
    { id: 603, name: '8 GB/3 H', price: 16000, modal: 14500, awal: 0, akhir: 0 },
    { id: 604, name: '5 GB/5 H', price: 15000, modal: 13500, awal: 0, akhir: 0 },
    { id: 605, name: '6 GB/5 H', price: 17000, modal: 15500, awal: 0, akhir: 0 },
    { id: 606, name: '9 GB/5 H', price: 20000, modal: 18500, awal: 0, akhir: 0 },
    { id: 607, name: '13 GB/7 H', price: 25000, modal: 23500, awal: 0, akhir: 0 },
    { id: 608, name: '22 GB/7 H', price: 32000, modal: 30500, awal: 0, akhir: 0 },
    { id: 609, name: '7 GB/14 H', price: 24000, modal: 22500, awal: 0, akhir: 0 },
    { id: 610, name: '5 GB/30 H', price: 27000, modal: 25500, awal: 0, akhir: 0 },
    { id: 611, name: '7 GB/28 H', price: 35000, modal: 33500, awal: 0, akhir: 0 },
    { id: 612, name: '10 GB/28 H', price: 40000, modal: 38500, awal: 0, akhir: 0 },
    { id: 613, name: '16 GB/28 H', price: 50000, modal: 48500, awal: 0, akhir: 0 },
    { id: 614, name: '24 GB/28 H', price: 62000, modal: 60500, awal: 0, akhir: 0 },
    { id: 615, name: '30 GB/28 H', price: 70000, modal: 68500, awal: 0, akhir: 0 }
  ],
  'SMARTFREN': [
    { id: 501, name: '2 GB/3 H', price: 10000, modal: 8500, awal: 0, akhir: 0 },
    { id: 502, name: '4 GB/3 H', price: 11000, modal: 9500, awal: 0, akhir: 0 },
    { id: 503, name: '3 GB/5 H', price: 15000, modal: 13500, awal: 0, akhir: 0 },
    { id: 504, name: '6 GB/7 H', price: 17000, modal: 15500, awal: 0, akhir: 0 },
    { id: 505, name: '10 GB/6 H', price: 22000, modal: 20500, awal: 0, akhir: 0 },
    { id: 506, name: '4 GB/14 H', price: 22000, modal: 20500, awal: 0, akhir: 0 },
    { id: 507, name: '7 GB/28 H', price: 35000, modal: 33500, awal: 0, akhir: 0 },
    { id: 508, name: '10 GB/28 H', price: 44000, modal: 42500, awal: 0, akhir: 0 },
    { id: 509, name: 'Unli 2 GB/7 H', price: 28000, modal: 26500, awal: 0, akhir: 0 },
    { id: 510, name: 'Unli 1 GB/28 H', price: 72000, modal: 70500, awal: 0, akhir: 0 },
    { id: 511, name: 'Unli 2 GB/28 H', price: 95000, modal: 93500, awal: 0, akhir: 0 }
  ],
  'TELKOMSEL': [
    { id: 201, name: '4 GB/1 H', price: 8000, modal: 6500, awal: 0, akhir: 0 },
    { id: 202, name: '6 GB/2 H', price: 12000, modal: 10500, awal: 0, akhir: 0 },
    { id: 203, name: '5 GB/3 H', price: 15000, modal: 13500, awal: 0, akhir: 0 },
    { id: 204, name: '4 GB/5 H', price: 15000, modal: 13500, awal: 0, akhir: 0 },
    { id: 205, name: '9 GB/5 H', price: 25000, modal: 23500, awal: 0, akhir: 0 },
    { id: 206, name: '9 GB/7 H', price: 31000, modal: 29500, awal: 0, akhir: 0 },
    { id: 207, name: '10 GB/30 H', price: 45000, modal: 43500, awal: 0, akhir: 0 },
    { id: 208, name: '18 GB/30 H', price: 55000, modal: 53500, awal: 0, akhir: 0 }
  ],
  'TRI': [
    { id: 101, name: '6 GB/1 H', price: 8000, modal: 6500, awal: 0, akhir: 0 },
    { id: 102, name: '7 GB/2 H', price: 11000, modal: 9500, awal: 0, akhir: 0 },
    { id: 103, name: '8 GB/3 H', price: 14000, modal: 12500, awal: 0, akhir: 0 },
    { id: 104, name: '10 GB/3 H', price: 16000, modal: 14500, awal: 0, akhir: 0 },
    { id: 105, name: '10 GB/5 H', price: 20000, modal: 18500, awal: 0, akhir: 0 },
    { id: 106, name: '12 GB/5 H', price: 22000, modal: 20500, awal: 0, akhir: 0 },
    { id: 107, name: '15 GB/7 H', price: 25000, modal: 23500, awal: 0, akhir: 0 },
    { id: 108, name: '8 GB/14 H', price: 25000, modal: 23500, awal: 0, akhir: 0 },
    { id: 109, name: '7 GB/28 H', price: 34000, modal: 32500, awal: 0, akhir: 0 },
    { id: 110, name: '10 GB/28 H', price: 40000, modal: 38500, awal: 0, akhir: 0 },
    { id: 111, name: '16 GB/28 H', price: 50000, modal: 48500, awal: 0, akhir: 0 }
  ],
  'XL': [
    { id: 401, name: '3 GB/1 H', price: 8000, modal: 6500, awal: 0, akhir: 0 },
    { id: 402, name: '6 GB/2 H', price: 12000, modal: 10500, awal: 0, akhir: 0 },
    { id: 403, name: '3 GB/3 H', price: 12000, modal: 10500, awal: 0, akhir: 0 },
    { id: 404, name: '7 GB/3 H', price: 16000, modal: 14500, awal: 0, akhir: 0 },
    { id: 405, name: '2 GB/5 H', price: 13000, modal: 11500, awal: 0, akhir: 0 },
    { id: 406, name: '5 GB/5 H', price: 17000, modal: 15500, awal: 0, akhir: 0 },
    { id: 407, name: '15 GB/5 H', price: 27000, modal: 25500, awal: 0, akhir: 0 },
    { id: 408, name: '4 GB/7 H', price: 16000, modal: 14500, awal: 0, akhir: 0 },
    { id: 409, name: '7 GB/7 H', price: 21000, modal: 19500, awal: 0, akhir: 0 },
    { id: 410, name: '12 GB/7 H', price: 26000, modal: 24500, awal: 0, akhir: 0 },
    { id: 411, name: '20 GB/7 H', price: 32000, modal: 30500, awal: 0, akhir: 0 },
    { id: 412, name: '4 GB/14 H', price: 23000, modal: 21500, awal: 0, akhir: 0 },
    { id: 413, name: '7 GB/28 H', price: 34000, modal: 32500, awal: 0, akhir: 0 },
    { id: 414, name: '16 GB/28 H', price: 48000, modal: 46500, awal: 0, akhir: 0 },
    { id: 415, name: '23 GB/28 H', price: 63000, modal: 61500, awal: 0, akhir: 0 },
    { id: 416, name: '31 GB/28 H', price: 68000, modal: 66500, awal: 0, akhir: 0 }
  ]
}

const LaporanView: React.FC<LaporanViewProps> = (props) => {
  const [currentTime, setCurrentTime] = useState(new Date())
  const [showSaldoRealModal, setShowSaldoRealModal] = useState(false)
  const [showPerAppClosing, setShowPerAppClosing] = useState(false)
  const [showVoucherModal, setShowVoucherModal] = useState(false)
  const [showPosModal, setShowPosModal] = useState(false)
  const [showKasDetailModal, setShowKasDetailModal] = useState(false)
  const [kasDetailFilter, setKasDetailFilter] = useState<'all' | 'masuk' | 'keluar' | 'lainnya'>('all')
  const [isAuditBannerMinimized, setIsAuditBannerMinimized] = useState(() => {
    return localStorage.getItem('alphaPro_audit_banner_minimized') === 'true'
  })
  const [isAuditBannerDismissed, setIsAuditBannerDismissed] = useState(() => {
    return localStorage.getItem('alphaPro_audit_banner_dismissed') === 'true'
  })

  const [customLabels, setCustomLabels] = useState(() => getStoredCustomLabels(props.activeStoreId));

  const currentStoreId = props.pantauStoreId || 'all';

  const availableStores = useMemo(() => {
    if (props.stores && props.stores.length > 0) {
      return props.stores;
    }
    try {
      const cached = localStorage.getItem('alphaPro_cached_stores');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch { }
    try {
      const active = localStorage.getItem('alphaPro_active_store');
      if (active) {
        const parsed = JSON.parse(active);
        if (parsed && parsed.id) return [parsed];
      }
    } catch { }
    return [];
  }, [props.stores]);

  const currentCashierOptions = useMemo(() => {
    const cashiersMap = new Map<string, string>();

    const addFromList = (list: Record<string, any> | null | undefined) => {
      if (!list) return;
      Object.entries(list).forEach(([id, acc]) => {
        if (!id) return;
        const lowerId = id.toLowerCase();
        const role = ((acc && acc.role) || '').toLowerCase();
        if (lowerId === 'owner' || role === 'owner') return;
        const name = (acc && acc.name) || id;
        cashiersMap.set(id, name);
      });
    };

    if (currentStoreId !== 'all') {
      try {
        const raw = localStorage.getItem(`alphaPro_${currentStoreId}_kasir_list`);
        if (raw) addFromList(JSON.parse(raw));
      } catch { }

      if (props.activeStoreId === currentStoreId && props.kasirList) {
        addFromList(props.kasirList);
      }

      if (props.allTransactions) {
        props.allTransactions.forEach(t => {
          if (t.store_id === currentStoreId && t.kasir_id && t.kasir_id.toLowerCase() !== 'owner') {
            if (!cashiersMap.has(t.kasir_id)) {
              cashiersMap.set(t.kasir_id, t.kasir_id);
            }
          }
        });
      }
    } else {
      availableStores.forEach(s => {
        try {
          const raw = localStorage.getItem(`alphaPro_${s.id}_kasir_list`);
          if (raw) addFromList(JSON.parse(raw));
        } catch { }
      });

      if (props.kasirList) {
        addFromList(props.kasirList);
      }

      if (props.allTransactions) {
        props.allTransactions.forEach(t => {
          if (t.kasir_id && t.kasir_id.toLowerCase() !== 'owner') {
            if (!cashiersMap.has(t.kasir_id)) {
              cashiersMap.set(t.kasir_id, t.kasir_id);
            }
          }
        });
      }
    }

    return Array.from(cashiersMap.entries()).map(([id, name]) => ({ id, name }));
  }, [currentStoreId, availableStores, props.kasirList, props.allTransactions, props.activeStoreId]);

  const handleStoreChange = (newStoreId: string) => {
    if (props.setPantauStoreId) {
      props.setPantauStoreId(newStoreId as any);
    }
    if (props.setFilterKasir) {
      props.setFilterKasir('Semua');
    }
  };

  useEffect(() => {
    const handleLabelsUpdate = (e: any) => {
      const detail = e.detail;
      const labels = detail?.labels || detail;
      if (labels && typeof labels === 'object') {
        setCustomLabels(labels);
      }
    };
    window.addEventListener('alphaCustomLabelsUpdated', handleLabelsUpdate);
    return () => window.removeEventListener('alphaCustomLabelsUpdated', handleLabelsUpdate);
  }, []);

  const DEFAULT_CLOSING_SALDO_OPTIONS = useMemo(() => [
    getChannelDisplayLabel('BANK', customLabels),
    getChannelDisplayLabel('BANK_2', customLabels),
    getChannelDisplayLabel('PPOB', customLabels),
    getChannelDisplayLabel('ewallet', customLabels)
  ], [customLabels]);

  const [quickOptions, setQuickOptions] = useState<string[]>(() => {
    const storeId = props.activeStoreId || 'default';
    const saved = localStorage.getItem(`alphaPro_${storeId}_closing_saldo_options`) || localStorage.getItem('alphaPro_closing_saldo_options');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch (e) { }
    }
    return DEFAULT_CLOSING_SALDO_OPTIONS;
  });

  const [showManageClosingOptionsModal, setShowManageClosingOptionsModal] = useState(false);
  const [editingClosingOptions, setEditingClosingOptions] = useState<string[]>([]);
  const [newClosingOptionInput, setNewClosingOptionInput] = useState('');
  const [isSavingClosingOptions, setIsSavingClosingOptions] = useState(false);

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

        if (data && data.labels && Array.isArray(data.labels.CLOSING_SALDO_OPTIONS) && data.labels.CLOSING_SALDO_OPTIONS.length > 0) {
          setQuickOptions(data.labels.CLOSING_SALDO_OPTIONS);
          localStorage.setItem(`alphaPro_${storeId}_closing_saldo_options`, JSON.stringify(data.labels.CLOSING_SALDO_OPTIONS));
          localStorage.setItem('alphaPro_closing_saldo_options', JSON.stringify(data.labels.CLOSING_SALDO_OPTIONS));
        }
      } catch (e) { }
    };

    fetchCloudOptions();

    const handleOptionsUpdated = (e: any) => {
      if (e.detail?.options && Array.isArray(e.detail.options)) {
        setQuickOptions(e.detail.options);
      }
    };

    window.addEventListener('alphaClosingSaldoOptionsUpdated', handleOptionsUpdated);
    return () => window.removeEventListener('alphaClosingSaldoOptionsUpdated', handleOptionsUpdated);
  }, [props.activeStoreId]);

  const handleOpenManageClosingOptions = () => {
    setEditingClosingOptions([...quickOptions]);
    setNewClosingOptionInput('');
    setShowManageClosingOptionsModal(true);
  };

  const handleAddClosingOption = () => {
    const trimmed = newClosingOptionInput.trim().toUpperCase();
    if (!trimmed) return;
    if (editingClosingOptions.includes(trimmed)) {
      alert('Nama pilihan sudah ada!');
      return;
    }
    setEditingClosingOptions(prev => [...prev, trimmed]);
    setNewClosingOptionInput('');
  };

  const handleRemoveClosingOption = (index: number) => {
    if (editingClosingOptions.length <= 1) {
      alert('Minimal harus ada 1 pilihan!');
      return;
    }
    setEditingClosingOptions(prev => prev.filter((_, i) => i !== index));
  };

  const handleEditClosingOptionChange = (index: number, val: string) => {
    setEditingClosingOptions(prev => {
      const next = [...prev];
      next[index] = val.toUpperCase();
      return next;
    });
  };

  const handleResetClosingToDefault = () => {
    setEditingClosingOptions([...DEFAULT_CLOSING_SALDO_OPTIONS]);
  };

  const handleSaveManageClosingOptions = async () => {
    const cleaned = editingClosingOptions.map(o => o.trim().toUpperCase()).filter(Boolean);
    if (cleaned.length === 0) {
      alert('Pilihan tidak boleh kosong!');
      return;
    }
    setIsSavingClosingOptions(true);
    setQuickOptions(cleaned);

    const storeId = props.activeStoreId || 'default';
    localStorage.setItem(`alphaPro_${storeId}_closing_saldo_options`, JSON.stringify(cleaned));
    localStorage.setItem('alphaPro_closing_saldo_options', JSON.stringify(cleaned));

    window.dispatchEvent(new CustomEvent('alphaClosingSaldoOptionsUpdated', {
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
        const updatedLabels = { ...currentLabels, CLOSING_SALDO_OPTIONS: cleaned };

        await supabase.from('store_custom_labels').upsert({
          store_id: props.activeStoreId,
          labels: updatedLabels,
          updated_at: new Date().toISOString()
        }, { onConflict: 'store_id' });
      } catch (err) {
        console.error('Error saving closing saldo options to cloud:', err);
      }
    }

    setIsSavingClosingOptions(false);
    setShowManageClosingOptionsModal(false);
  };

  // Hanya buka jurnal modal jika ada trigger baru setelah halaman terbuka (bukan auto-open saat pertama masuk)
  const lastJurnalTriggerRef = React.useRef(props.openJurnalModal || 0)
  useEffect(() => {
    if (props.openJurnalModal && props.openJurnalModal > lastJurnalTriggerRef.current) {
      lastJurnalTriggerRef.current = props.openJurnalModal
      setShowSaldoRealModal(true)
    }
  }, [props.openJurnalModal])

  const [catatanKasir, setCatatanKasir] = useState('')
  const [isEditingCatatan, setIsEditingCatatan] = useState(false)
  const [tempCatatan, setTempCatatan] = useState('')
  const [confirmSelisih, setConfirmSelisih] = useState(false)
  const [selisihNotification, setSelisihNotification] = useState<{ show: boolean, selisih: number }>({ show: false, selisih: 0 })
  const [isOperkanSaldo, setIsOperkanSaldo] = useState(false)
  const [targetKasirId, setTargetKasirId] = useState('')
  const [showKasirPenerimaSheet, setShowKasirPenerimaSheet] = useState(false)
  const [showAuditModal, setShowAuditModal] = useState(false)

  // Logika pasangan kronologis audit shift (Berkelanjutan Pagi -> Malam -> Pagi Besok)
  const auditShiftPairs = useMemo(() => {
    const txs = props.allTransactions || props.transactions || []

    // 1. Ambil transaksi Saldo Real Aplikasi (Saldo HP/Fisik closing shift kasir)
    const closingTxs = txs.filter(t => t.kategori === 'Isi Saldo Real Aplikasi')

    // 2. Ambil transaksi yang benar-benar OPERAN SALDO RESMI
    // Syarat: kategori 'Isi Saldo Bank' yang keterangannya mengandung kata operan
    // PENTING: Transaksi 'Tambah Saldo Bank' biasa (kasir isi form tambah saldo atau owner topup modal)
    // TIDAK mengandung kata operan, sehingga 100% DIABAIKAN dari audit serah terima shift ini.
    const operanTxs = txs.filter(t => {
      if (t.kategori !== 'Isi Saldo Bank') return false
      const ket = (t.keterangan || '').toLowerCase()
      return ket.includes('operan saldo') || ket.includes('operan')
    })

    // Kelompokkan Saldo Real menjadi batch per sesi (menit + kasir_id)
    const closingBatchesMap = new Map<string, {
      id: string,
      timestamp: string,
      kasir_id: string,
      totalNominal: number,
      items: string[]
    }>()

    closingTxs.forEach(t => {
      const kId = t.kasir_id || 'unknown'
      const batchKey = `${t.timestamp.substring(0, 16)}_${kId}`
      if (!closingBatchesMap.has(batchKey)) {
        closingBatchesMap.set(batchKey, {
          id: t.id,
          timestamp: t.timestamp,
          kasir_id: kId,
          totalNominal: 0,
          items: []
        })
      }
      const b = closingBatchesMap.get(batchKey)!
      b.totalNominal += t.nominal
      if (t.keterangan) b.items.push(`${t.keterangan}: ${formatRupiah(t.nominal).replace(',00', '')}`)
    })

    const closingBatches = Array.from(closingBatchesMap.values()).sort((a, b) => a.timestamp.localeCompare(b.timestamp))

    // Kelompokkan transaksi operan resmi menjadi batch per penerimaan
    const operanBatchesMap = new Map<string, {
      id: string,
      timestamp: string,
      kasir_id: string,
      totalNominal: number,
      items: string[]
    }>()

    operanTxs.forEach(t => {
      const kId = t.kasir_id || 'unknown'
      const batchKey = `${t.timestamp.substring(0, 16)}_${kId}`
      if (!operanBatchesMap.has(batchKey)) {
        operanBatchesMap.set(batchKey, {
          id: t.id,
          timestamp: t.timestamp,
          kasir_id: kId,
          totalNominal: 0,
          items: []
        })
      }
      const ob = operanBatchesMap.get(batchKey)!
      ob.totalNominal += t.nominal
      if (t.keterangan) ob.items.push(`${t.keterangan}: ${formatRupiah(t.nominal).replace(',00', '')}`)
    })

    const operanBatches = Array.from(operanBatchesMap.values()).sort((a, b) => a.timestamp.localeCompare(b.timestamp))

    const pairs: {
      id: string
      dateStr: string
      timeStr: string
      kasirClosing: string
      kasirOpening: string
      saldoClosing: number
      saldoOpening: number
      selisih: number
      isOperan: boolean
      details: string[]
    }[] = []

    const usedOperanKeys = new Set<string>()
    const usedTulisSendiriKeys = new Set<string>()

    closingBatches.forEach(cb => {
      const dateStr = cb.timestamp.substring(0, 10)
      const timeStr = cb.timestamp.substring(11, 16)
      const kasirClosingName = props.kasirList?.[cb.kasir_id]?.name || cb.kasir_id

      // CARA 1: Cek apakah ada Operan Saldo Resmi yang diterima kasir lain
      const matchedOperan = operanBatches.find(ob => {
        if (usedOperanKeys.has(ob.id)) return false
        if (ob.kasir_id === cb.kasir_id) return false
        const obTime = new Date(ob.timestamp).getTime()
        const cbTime = new Date(cb.timestamp).getTime()
        const isNearOrAfter = obTime >= cbTime - 30 * 60 * 1000
        const isSameDateOrAfter = ob.timestamp.substring(0, 10) >= cb.timestamp.substring(0, 10)
        return isSameDateOrAfter && isNearOrAfter
      })

      if (matchedOperan) {
        usedOperanKeys.add(matchedOperan.id)
        const kasirOpeningName = props.kasirList?.[matchedOperan.kasir_id]?.name || matchedOperan.kasir_id || 'Unknown'
        const diff = matchedOperan.totalNominal - cb.totalNominal

        pairs.push({
          id: cb.id,
          dateStr,
          timeStr,
          kasirClosing: kasirClosingName,
          kasirOpening: kasirOpeningName,
          saldoClosing: cb.totalNominal,
          saldoOpening: matchedOperan.totalNominal,
          selisih: diff,
          isOperan: true,
          details: cb.items
        })
        return
      }

      // CARA 2: Jika tidak pakai tiket operan, cek apakah Kasir 2 'Tulis Sendiri' Saldo Real HP
      // (Batch Saldo Real Aplikasi berikutnya oleh kasir yang berbeda)
      const matchedTulisSendiri = closingBatches.find(b => {
        if (usedTulisSendiriKeys.has(b.id)) return false
        if (b.kasir_id === cb.kasir_id) return false
        return new Date(b.timestamp).getTime() >= new Date(cb.timestamp).getTime()
      })

      if (matchedTulisSendiri) {
        usedTulisSendiriKeys.add(matchedTulisSendiri.id)
        const kasirOpeningName = props.kasirList?.[matchedTulisSendiri.kasir_id]?.name || matchedTulisSendiri.kasir_id || 'Unknown'
        const diff = matchedTulisSendiri.totalNominal - cb.totalNominal

        pairs.push({
          id: cb.id,
          dateStr,
          timeStr,
          kasirClosing: kasirClosingName,
          kasirOpening: kasirOpeningName,
          saldoClosing: cb.totalNominal,
          saldoOpening: matchedTulisSendiri.totalNominal,
          selisih: diff,
          isOperan: false,
          details: cb.items
        })
        return
      }

      // CARA 3: Belum ada operan dan belum ada kasir 2 tulis saldo real
      // PENTING: Transaksi Tambah Saldo Bank biasa (kasir/owner) TIDAK BOLEH ditarik ke sini!
      pairs.push({
        id: cb.id,
        dateStr,
        timeStr,
        kasirClosing: kasirClosingName,
        kasirOpening: 'Shift Selanjutnya',
        saldoClosing: cb.totalNominal,
        saldoOpening: cb.totalNominal,
        selisih: 0,
        isOperan: false,
        details: cb.items
      })
    })

    // Saring sesuai filter tanggal yang dipilih jika ada
    const filteredPairs = props.filterTanggal
      ? pairs.filter(p => p.dateStr === props.filterTanggal)
      : pairs

    return filteredPairs.reverse()
  }, [props.transactions, props.allTransactions, props.kasirList, props.filterTanggal])

  const auditDiscrepancies = useMemo(() => {
    return auditShiftPairs.filter(p => p.selisih !== 0 && p.kasirOpening !== 'Shift Selanjutnya')
  }, [auditShiftPairs])

  useEffect(() => {
    if (props.activeStoreId && props.filterTanggal) {
      const savedCatatan = localStorage.getItem(`alphaPro_${props.activeStoreId}_catatan_laporan_${props.filterTanggal}`)
      const val = savedCatatan || ''
      setCatatanKasir(val)
      setTempCatatan(val)
      setIsEditingCatatan(false)
    }
  }, [props.activeStoreId, props.filterTanggal])

  const handleCatatanChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value
    setCatatanKasir(val)
    setTempCatatan(val)
    if (props.activeStoreId && props.filterTanggal) {
      localStorage.setItem(`alphaPro_${props.activeStoreId}_catatan_laporan_${props.filterTanggal}`, val)
    }
  }

  const handleSaveCatatan = () => {
    setCatatanKasir(tempCatatan)
    if (props.activeStoreId && props.filterTanggal) {
      localStorage.setItem(`alphaPro_${props.activeStoreId}_catatan_laporan_${props.filterTanggal}`, tempCatatan)
    }
    setIsEditingCatatan(false)
  }

  const handleCancelCatatan = () => {
    setTempCatatan(catatanKasir)
    setIsEditingCatatan(false)
  }

  const handleStartEditCatatan = () => {
    setTempCatatan(catatanKasir)
    setIsEditingCatatan(true)
  }

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const dayName = currentTime.toLocaleDateString('id-ID', { weekday: 'long' })
  const fullDate = currentTime.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
  const clockStr = currentTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  const [showShareMenu, setShowShareMenu] = React.useState(false);
  const [isSharing, setIsSharing] = React.useState(false);

  const [syncTrigger, setSyncTrigger] = useState(0)
  const [cloudPdClosings, setCloudPdClosings] = useState<PaketDataClosingRecord[]>([])
  const [cloudPosRows, setCloudPosRows] = useState<PosTransactionCacheItem[]>([])

  useEffect(() => {
    const handleSync = () => setSyncTrigger(prev => prev + 1)
    window.addEventListener('alphaSyncUpdate', handleSync)
    return () => window.removeEventListener('alphaSyncUpdate', handleSync)
  }, [])

  useEffect(() => {
    const storeId = props.activeStoreId;
    if (!storeId || storeId === 'all') return;
    let cancelled = false;
    const fetchDirect = async () => {
      const [closingsData, posData] = await Promise.all([
        fetchPaketDataClosingsFromCloud(storeId),
        fetchPosTransactionsFromCloud(storeId),
      ]);
      if (!cancelled) {
        if (closingsData) setCloudPdClosings(closingsData);
        if (posData) setCloudPosRows(posData);
        if (closingsData || posData) setSyncTrigger(prev => prev + 1);
      }
    };
    void fetchDirect();

    const ch = supabase
      .channel(`laporan-pd-pos-${props.activeStoreId}-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: PAKET_DATA_SUPABASE_SCHEMA, table: 'shift_closings', filter: `store_id=eq.${props.activeStoreId}` },
        () => { void fetchDirect(); }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'pos_transactions', filter: `store_id=eq.${props.activeStoreId}` },
        () => { void fetchDirect(); }
      )
      .subscribe();

    return () => {
      cancelled = true;
      void supabase.removeChannel(ch);
    };
  }, [props.activeStoreId]);

  const posSummary = useMemo(() => {
    if (!props.activeStoreId) {
      return { totalTxCount: 0, totalQty: 0, totalOmset: 0, totalCashAmount: 0, totalQrisAmount: 0, totalProfit: 0 }
    }
    const effectiveKasir = props.kasirRole !== 'owner'
      ? (props.currentUsername || props.filterKasir)
      : props.filterKasir;
    return computePosKasirMainAppSummary({
      storeId: props.activeStoreId,
      dateStr: props.filterTanggal,
      targetKasir: effectiveKasir,
      kasirList: props.kasirList,
      fallbackCashierName: props.kasirName,
      rowsOverride: cloudPosRows.length > 0 ? cloudPosRows : undefined,
    });
  }, [props.activeStoreId, props.filterTanggal, syncTrigger, props.filterKasir, props.kasirList, props.kasirRole, props.currentUsername, props.kasirName, cloudPosRows]);

  const { totalQtyLaku, totalUangKeseluruhan, totalUangQris, totalProfitVoucher } = useMemo(() => {
    if (!props.activeStoreId) {
      return { totalQtyLaku: 0, totalUangKeseluruhan: 0, totalUangQris: 0, totalProfitVoucher: 0 }
    }

    const effectiveKasir = props.kasirRole !== 'owner'
      ? (props.currentUsername || props.filterKasir)
      : props.filterKasir;

    const summary = computePaketDataMainAppSummary({
      storeId: props.activeStoreId,
      dateStr: props.filterTanggal,
      targetKasir: effectiveKasir,
      kasirList: props.kasirList,
      fallbackCashierName: props.kasirName,
      closingsOverride: cloudPdClosings.length > 0 ? cloudPdClosings : undefined,
    });

    return {
      totalQtyLaku: summary.totalSoldPcs,
      totalUangKeseluruhan: summary.totalOmset,
      totalUangQris: summary.totalQrisAmount,
      totalProfitVoucher: summary.totalProfit,
    }
  }, [props.activeStoreId, props.filterTanggal, syncTrigger, props.filterKasir, props.kasirList, props.kasirRole, props.currentUsername, props.kasirName, cloudPdClosings])

  const walletMode = isWalletModeEnabled(props.financialSettings);

  const walletBalances = useMemo(
    () => calculateWalletBalances(props.transactions || [], customLabels),
    [props.transactions, customLabels]
  );

  const walletLaciBreakdown = walletBalances.laciKasir;

  const walletClosingChannels: WalletClosingChannelInfo[] = useMemo(() => {
    return TRANSFER_CHANNELS
      .map(c => walletBalances.channels[c.id])
      .filter(ch => ch && !ch.hidden)
      .map(ch => ({
        id: ch.id as TransferSystemId,
        label: ch.label,
        saldoAkhir: ch.saldoAkhir
      }));
  }, [walletBalances]);

  const perAppClosingRows = useMemo(() => {
    const realMap: Record<string, number> = {};
    (props.transactions || []).forEach(tx => {
      if (tx.kategori !== 'Isi Saldo Real Aplikasi') return;
      const ep = resolveWalletEndpoint(tx.keterangan || '', customLabels);
      realMap[ep] = (realMap[ep] || 0) + (Number(tx.nominal || 0) || 0);
    });

    const rows = walletClosingChannels.map(ch => {
      const saldoReal = realMap[ch.id] || 0;
      const saldoSistem = ch.saldoAkhir;
      const selisih = saldoReal - saldoSistem;
      return {
        id: ch.id,
        label: ch.label,
        saldoSistem,
        saldoReal,
        selisih,
        isKosongZero: saldoSistem === 0 && saldoReal === 0
      };
    });

    const umumSistem = walletBalances.umum.saldoAkhir;
    const umumReal = realMap.UMUM || 0;
    if (umumSistem !== 0 || umumReal !== 0) {
      rows.push({
        id: 'UMUM' as any,
        label: 'Saldo Umum / Lainnya',
        saldoSistem: umumSistem,
        saldoReal: umumReal,
        selisih: umumReal - umumSistem,
        isKosongZero: false
      });
    }
    return rows;
  }, [props.transactions, customLabels, walletClosingChannels, walletBalances.umum.saldoAkhir]);

  // Hitung ulang total berdasarkan transaksi yang difilter agar laporan akurat sesuai tanggal terpilih
  const sum = (txs: Transaction[]) => txs.reduce((s, t) => s + t.nominal, 0);
  const sumModalRiil = (txs: Transaction[]) => txs.reduce((s, t) => s + getTransactionFinancials(t, customLabels).modalRiil, 0);
  const sumAdmin = (txs: Transaction[]) => txs.reduce((s, t) => s + getTransactionFinancials(t, customLabels).adminBersih, 0);
  const totalTunaiVoucher = totalUangKeseluruhan - totalUangQris;
  const {
    currentIsiBank,
    currentPenjualanDigital,
    currentSaldoBank,
    currentTotalAksesoris,
    currentTotalTarik,
    totalAdminDalam,
    totalNonTunai,
    totalKhusus,
    currentTotalAdmin,
    currentTotalSaldoKasLama,
    currentTotalSaldoKas,
    currentTxCount,
    currentUangMasuk
  } = useMemo(() => {
    const isiBank = sum(props.transactions.filter(t => t.kategori === 'Isi Saldo Bank'));
    const walletDeltas = sumWalletCashAndBankDeltas(props.transactions, customLabels);
    const penjualanDigital = sumModalRiil(props.transactions.filter(t => isDigitalTransferTx(t, customLabels) && !(t.keterangan || '').includes('[KHUSUS]') && !(t.keterangan || '').includes('[NON_TUNAI]')));
    const saldoBank = isiBank - sumModalRiil(props.transactions.filter(t => isDigitalTransferTx(t, customLabels))) + walletDeltas.bankDelta;

    const totalAksesoris = sum(props.transactions.filter(t => (t.kategori === 'Aksesoris' || getTransactionSystemId(t, customLabels) === 'AKSESORIS') && !(t.keterangan || '').includes('[KHUSUS]') && !(t.keterangan || '').includes('[NON_TUNAI]')));
    const totalTarik = props.transactions
      .filter(t => (t.kategori === 'Tarik Tunai' || getTransactionSystemId(t, customLabels) === 'TARIK') && !(t.keterangan || '').includes('[KHUSUS]') && !(t.keterangan || '').includes('[NON_TUNAI]'))
      .reduce((s, t) => s + getTarikCashKeluar(t, customLabels), 0);

    const txsAdminDalam = props.transactions.filter(t => (t.keterangan || '').includes('[ADMIN_DALAM]'));
    const adminDalam = sumAdmin(txsAdminDalam);

    const txsNonTunai = props.transactions.filter(t => (t.keterangan || '').includes('[NON_TUNAI]'));
    const nonTunai = txsNonTunai.reduce((s, t) => {
      const fin = getTransactionFinancials(t, customLabels);
      return s + fin.modalRiil + fin.adminBersih;
    }, 0);

    const txsKhusus = props.transactions.filter(t => (t.keterangan || '').includes('[KHUSUS]'));
    const khusus = txsKhusus.reduce((s, t) => {
      const fin = getTransactionFinancials(t, customLabels);
      return s + fin.modalRiil + fin.adminBersih;
    }, 0);

    const totalAdmin = sumAdmin(props.transactions.filter(t => !(t.keterangan || '').includes('[ADMIN_DALAM]') && !(t.keterangan || '').includes('[KHUSUS]') && !(t.keterangan || '').includes('[NON_TUNAI]')));
    const totalSaldoKasLama = props.kasModal + penjualanDigital + totalAksesoris + totalAdmin - totalTarik - walletDeltas.laciOutDelta;
    const totalSaldoKas = totalSaldoKasLama + totalTunaiVoucher + posSummary.totalCashAmount;

    const txCount = props.transactions.filter(t => !t.kategori.startsWith('Isi') && !(t.keterangan || '').includes('[KHUSUS]') && !(t.keterangan || '').includes('[NON_TUNAI]')).length;
    const uangMasuk = sumModalRiil(props.transactions.filter(t => (t.kategori !== 'Tarik Tunai' && getTransactionSystemId(t, customLabels) !== 'TARIK') && !t.kategori.startsWith('Isi') && !(t.keterangan || '').includes('[KHUSUS]') && !(t.keterangan || '').includes('[NON_TUNAI]')));

    return {
      currentIsiBank: isiBank,
      currentPenjualanDigital: penjualanDigital,
      currentSaldoBank: saldoBank,
      currentTotalAksesoris: totalAksesoris,
      currentTotalTarik: totalTarik,
      totalAdminDalam: adminDalam,
      totalNonTunai: nonTunai,
      totalKhusus: khusus,
      currentTotalAdmin: totalAdmin,
      currentTotalSaldoKasLama: totalSaldoKasLama,
      currentTotalSaldoKas: totalSaldoKas,
      currentTxCount: txCount,
      currentUangMasuk: uangMasuk
    };
  }, [props.transactions, customLabels, props.kasModal, totalTunaiVoucher]);

  const yesterdayStats = useMemo(() => {
    if (!props.allTransactions || !props.filterTanggal) return null;

    // Convert filterTanggal (YYYY-MM-DD) to a Date object
    const [y, m, d] = props.filterTanggal.split('-');
    const current = new Date(parseInt(y), parseInt(m) - 1, parseInt(d));
    current.setDate(current.getDate() - 1); // subtract 1 day

    // Format back to YYYY-MM-DD
    const yy = current.getFullYear();
    const mm = String(current.getMonth() + 1).padStart(2, '0');
    const dd = String(current.getDate()).padStart(2, '0');
    const yesterdayStr = `${yy}-${mm}-${dd}`;

    // Filter transactions for yesterday
    const yTxs = props.allTransactions.filter(t => t.timestamp.startsWith(yesterdayStr));

    if (yTxs.length === 0) return null; // No data for yesterday

    // Calculate stats
    const yAdmin = sumAdmin(yTxs.filter(t => !(t.keterangan || '').includes('[ADMIN_DALAM]') && !(t.keterangan || '').includes('[KHUSUS]') && !(t.keterangan || '').includes('[NON_TUNAI]')));
    const yTarik = sum(yTxs.filter(t => (t.kategori === 'Tarik Tunai' || getTransactionSystemId(t, customLabels) === 'TARIK') && !(t.keterangan || '').includes('[KHUSUS]') && !(t.keterangan || '').includes('[NON_TUNAI]')));
    const yTxCount = yTxs.filter(t => !t.kategori.startsWith('Isi') && !(t.keterangan || '').includes('[KHUSUS]') && !(t.keterangan || '').includes('[NON_TUNAI]')).length;
    const yUangMasuk = sumModalRiil(yTxs.filter(t => (t.kategori !== 'Tarik Tunai' && getTransactionSystemId(t, customLabels) !== 'TARIK') && !t.kategori.startsWith('Isi') && !(t.keterangan || '').includes('[KHUSUS]') && !(t.keterangan || '').includes('[NON_TUNAI]')));

    return {
      admin: yAdmin,
      tarik: yTarik,
      txCount: yTxCount,
      uangMasuk: yUangMasuk
    };
  }, [props.allTransactions, props.filterTanggal, customLabels]);

  const categoryBreakdown = useMemo(() => {
    const channelConfigs: { sysId: string; label: string; icon: string; color: string; printColor: string }[] = [
      { sysId: 'BANK', label: getChannelDisplayLabel('BANK', customLabels), icon: 'fa-building-columns', color: 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 border border-blue-200/50', printColor: 'bg-blue-100 text-blue-700' },
      { sysId: 'ewallet', label: getChannelDisplayLabel('ewallet', customLabels), icon: 'fa-wallet', color: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400 border border-cyan-200/50', printColor: 'bg-cyan-100 text-cyan-700' },
      { sysId: 'BANK_2', label: getChannelDisplayLabel('BANK_2', customLabels), icon: 'fa-arrow-right-arrow-left', color: 'bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400 border border-orange-200/50', printColor: 'bg-orange-100 text-orange-700' },
      { sysId: 'PPOB', label: getChannelDisplayLabel('PPOB', customLabels), icon: 'fa-wifi', color: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border border-emerald-200/50', printColor: 'bg-emerald-100 text-emerald-700' },
      { sysId: 'PPOB_2', label: getChannelDisplayLabel('PPOB_2', customLabels), icon: 'fa-bolt', color: 'bg-teal-50 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400 border border-teal-200/50', printColor: 'bg-teal-100 text-teal-700' },
      { sysId: 'TARIK', label: 'Tarik Tunai', icon: 'fa-hand-holding-dollar', color: 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400 border border-rose-200/50', printColor: 'bg-rose-100 text-rose-700' },
      { sysId: 'AKSESORIS', label: 'Aksesoris', icon: 'fa-headphones', color: 'bg-fuchsia-50 text-fuchsia-700 dark:bg-fuchsia-900/30 dark:text-fuchsia-400 border border-fuchsia-200/50', printColor: 'bg-fuchsia-100 text-fuchsia-700' },
      { sysId: 'KHUSUS', label: 'Transaksi Khusus', icon: 'fa-star', color: 'bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400 border border-purple-200/50', printColor: 'bg-purple-100 text-purple-700' },
    ];

    const results: { key: string; label: string; icon: string; color: string; printColor: string; txs: Transaction[]; nominal: number; adminFee: number }[] = [];
    const assignedTxIds = new Set<string>();

    // 1. First assign Transaksi Khusus
    const khususTxs = props.transactions.filter(t => (t.keterangan || '').includes('[KHUSUS]'));
    khususTxs.forEach(t => assignedTxIds.add(t.id));
    if (khususTxs.length > 0) {
      const cfg = channelConfigs.find(c => c.sysId === 'KHUSUS')!;
      results.push({
        key: 'KHUSUS',
        label: cfg.label,
        icon: cfg.icon,
        color: cfg.color,
        printColor: cfg.printColor,
        txs: khususTxs,
        nominal: khususTxs.reduce((s, t) => s + getTransactionFinancials(t, customLabels).modalRiil, 0),
        adminFee: khususTxs.reduce((s, t) => s + getTransactionFinancials(t, customLabels).adminBersih, 0)
      });
    }

    // 2. Assign channel categories (BANK, ewallet, BANK_2, PPOB, PPOB_2, TARIK, AKSESORIS)
    for (const cfg of channelConfigs) {
      if (cfg.sysId === 'KHUSUS') continue;
      const matched = props.transactions.filter(t => {
        if (assignedTxIds.has(t.id)) return false;
        if (t.kategori.startsWith('Isi Saldo')) return false;
        const sId = getTransactionSystemId(t, customLabels);
        return sId === cfg.sysId;
      });
      if (matched.length > 0) {
        matched.forEach(t => assignedTxIds.add(t.id));
        results.push({
          key: cfg.sysId,
          label: cfg.label,
          icon: cfg.icon,
          color: cfg.color,
          printColor: cfg.printColor,
          txs: matched,
          nominal: matched.reduce((s, t) => s + getTransactionFinancials(t, customLabels).modalRiil, 0),
          adminFee: matched.reduce((s, t) => s + getTransactionFinancials(t, customLabels).adminBersih, 0)
        });
      }
    }

    // 3. Catch any remaining non-isi transactions
    const remaining = props.transactions.filter(t => !assignedTxIds.has(t.id) && !t.kategori.startsWith('Isi Saldo'));
    if (remaining.length > 0) {
      const remByKat = new Map<string, Transaction[]>();
      for (const t of remaining) {
        const list = remByKat.get(t.kategori) || [];
        list.push(t);
        remByKat.set(t.kategori, list);
      }
      for (const [kat, txs] of remByKat.entries()) {
        results.push({
          key: kat,
          label: kat,
          icon: 'fa-tag',
          color: 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
          printColor: 'bg-gray-100 text-gray-600',
          txs,
          nominal: txs.reduce((s, t) => s + getTransactionFinancials(t, customLabels).modalRiil, 0),
          adminFee: txs.reduce((s, t) => s + getTransactionFinancials(t, customLabels).adminBersih, 0)
        });
      }
    }

    return results;
  }, [props.transactions, customLabels, props.allTransactions, props.filterTanggal]);

  const renderDelta = (current: number, yesterday: number | undefined, isRupiah: boolean = true) => {
    if (yesterday === undefined) return null;
    const diff = current - yesterday;
    if (diff === 0) return <span className="text-[9px] text-slate-400 mt-0.5 inline-block font-bold">=</span>;

    const isUp = diff > 0;
    const color = isUp ? "text-emerald-500 bg-emerald-50/80 dark:bg-emerald-500/10" : "text-rose-500 bg-rose-50/80 dark:bg-rose-500/10";
    const icon = isUp ? "fa-arrow-up" : "fa-arrow-down";
    const valStr = isRupiah ? formatRupiah(Math.abs(diff)) : Math.abs(diff).toString() + ' TRX';

    return (
      <span className={cn("text-[9px] font-black px-1.5 py-0.5 rounded-md mt-0.5 inline-flex items-center gap-1 leading-none shadow-sm", color)}>
        <i className={cn("fa-solid", icon, "text-[8px]")}></i>
        {valStr}
      </span>
    );
  };

  const handleShare = async (type: 'download-pdf' | 'share-pdf' | 'share-excel' | 'share-wa-text') => {
    setShowShareMenu(false);
    setIsSharing(true);
    try {
      if (type === 'download-pdf' || type === 'share-pdf') {
        const jsPDF = (await import('jspdf')).default;

        const pdf = new jsPDF({
          orientation: 'portrait',
          unit: 'mm',
          format: 'a4'
        });

        // Define margins and pointer
        let y = 10;

        // 1. Header (Deep Blue / Navy card)
        pdf.setFillColor(5, 28, 95);
        pdf.rect(10, y, 190, 36, 'F');

        pdf.setTextColor(255, 255, 255);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(16);
        pdf.text((props.storeName || 'ALFAZA CELL').toUpperCase(), 15, y + 9);

        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8.5);
        pdf.setTextColor(200, 210, 255);
        pdf.text(props.storeSubtext || 'Pembukuan Agen brilink & Konter', 15, y + 14);

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9.5);
        pdf.setTextColor(255, 255, 255);
        pdf.text(`Kasir: ${props.kasirName || '-'} (${props.kasirRole === 'owner' ? 'OWNER' : 'KASIR'})`, 15, y + 23);

        if (props.filterKasir && props.filterKasir !== 'Semua') {
          const kasirObj = props.kasirList[props.filterKasir];
          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(8);
          pdf.setTextColor(200, 210, 255);
          pdf.text(`Pantau Kasir: ${kasirObj ? kasirObj.name : props.filterKasir}`, 15, y + 28);
        }

        // Date on Right of Header
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.setTextColor(200, 210, 255);
        pdf.text('Laporan Tanggal:', 195, y + 9, { align: 'right' });

        pdf.setFontSize(12);
        pdf.setTextColor(255, 220, 100);
        pdf.text(props.filterTanggal, 195, y + 15, { align: 'right' });

        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(7.5);
        pdf.setTextColor(200, 210, 255);
        pdf.text(`Waktu Cetak: ${new Date().toLocaleString('id-ID')}`, 195, y + 30, { align: 'right' });

        y += 42;

        // 2. Summary Boxes (Bank & Laci)
        // Box 1: Saldo Bank
        pdf.setFillColor(235, 245, 255);
        pdf.rect(10, y, 92, 20, 'F');
        pdf.setDrawColor(200, 225, 255);
        pdf.rect(10, y, 92, 20, 'D');

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8.5);
        pdf.setTextColor(30, 80, 150);
        pdf.text('SALDO BANK', 15, y + 6);
        pdf.setFontSize(12.5);
        pdf.setTextColor(5, 28, 95);
        pdf.text(formatRupiah(currentSaldoBank), 15, y + 14);

        // Box 2: Saldo Laci Kasir
        pdf.setFillColor(230, 250, 240);
        pdf.rect(108, y, 92, 20, 'F');
        pdf.setDrawColor(180, 240, 200);
        pdf.rect(108, y, 92, 20, 'D');

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8.5);
        pdf.setTextColor(20, 120, 80);
        pdf.text('SALDO LACI KASIR', 113, y + 6);
        pdf.setFontSize(12.5);
        pdf.setTextColor(10, 90, 50);
        pdf.text(formatRupiah(currentTotalSaldoKas), 113, y + 14);

        y += 25;

        // 2b. Voucher Summary Row in PDF
        pdf.setFillColor(250, 250, 250);
        pdf.rect(10, y, 190, 12, 'F');
        pdf.setDrawColor(230, 230, 235);
        pdf.rect(10, y, 190, 12, 'D');

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8);
        pdf.setTextColor(80, 80, 100);
        pdf.text('REKAP PAKET DATA:', 15, y + 8);

        pdf.setFont('helvetica', 'normal');
        pdf.text(`Laku: ${totalQtyLaku} pcs`, 50, y + 8);
        pdf.text(`Tunai: ${formatRupiah(totalUangKeseluruhan - totalUangQris)}`, 100, y + 8);
        pdf.text(`QRIS: ${formatRupiah(totalUangQris)}`, 150, y + 8);

        y += 18;

        // 3. Table: Rekap per Kategori
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9.5);
        pdf.setTextColor(5, 28, 95);
        pdf.text('REKAP PER KATEGORI', 10, y);
        y += 3.5;

        pdf.setFillColor(240, 244, 248);
        pdf.rect(10, y, 190, 7, 'F');
        pdf.setDrawColor(210, 215, 220);
        pdf.line(10, y, 200, y);
        pdf.line(10, y + 7, 200, y + 7);

        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(8);
        pdf.setTextColor(60, 60, 60);
        pdf.text('Kategori', 13, y + 4.5);
        pdf.text('Qty', 90, y + 4.5, { align: 'center' });
        pdf.text('Nominal', 140, y + 4.5, { align: 'right' });
        pdf.text('Laba / Admin', 195, y + 4.5, { align: 'right' });

        y += 7;

        let rowCount = 0;
        categoryBreakdown.forEach(item => {
          const qty = item.txs.length;
          const nom = item.nominal;
          const laba = item.adminFee;

          if (rowCount % 2 === 1) {
            pdf.setFillColor(249, 250, 251);
            pdf.rect(10, y, 190, 6, 'F');
          }

          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(8);
          pdf.setTextColor(40, 40, 40);
          pdf.text(item.label, 13, y + 4.2);

          pdf.setFont('helvetica', 'bold');
          pdf.text(String(qty), 90, y + 4.2, { align: 'center' });
          pdf.text(formatRupiah(nom), 140, y + 4.2, { align: 'right' });

          pdf.setTextColor(16, 185, 129); // green
          pdf.text(formatRupiah(laba), 195, y + 4.2, { align: 'right' });

          pdf.setDrawColor(240, 242, 245);
          pdf.line(10, y + 6, 200, y + 6);

          y += 6;
          rowCount++;
        });

        y += 6;

        // 4. Details Section (Two Columns)
        const col1X = 10;
        const col2X = 108;
        const startY = y;

        // Col 1: Kas Masuk & Kas Keluar
        let col1Y = startY;
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9.5);
        pdf.setTextColor(16, 185, 129);
        pdf.text('KAS MASUK', col1X, col1Y);
        col1Y += 3.5;

        const drawPDFDetailRow = (cx: number, cy: number, label: string, value: number, isMinus = false) => {
          pdf.setFillColor(248, 250, 252);
          pdf.rect(cx, cy, 92, 6, 'F');
          pdf.setDrawColor(240, 242, 245);
          pdf.rect(cx, cy, 92, 6, 'D');

          pdf.setFont('helvetica', 'normal');
          pdf.setFontSize(7.5);
          pdf.setTextColor(60, 60, 60);
          pdf.text(label, cx + 3, cy + 4.2);

          pdf.setFont('helvetica', 'bold');
          pdf.setTextColor(20, 20, 20);
          pdf.text(`${isMinus ? '-' : ''}${formatRupiah(value)}`, cx + 89, cy + 4.2, { align: 'right' });
          return cy + 6.5;
        };

        col1Y = drawPDFDetailRow(col1X, col1Y, 'Modal Tunai Kasir', props.kasModal);
        col1Y = drawPDFDetailRow(col1X, col1Y, 'Penjualan Digital', currentPenjualanDigital);
        col1Y = drawPDFDetailRow(col1X, col1Y, 'Penjualan Aksesoris', currentTotalAksesoris);
        col1Y = drawPDFDetailRow(col1X, col1Y, 'Total Admin Fee', currentTotalAdmin);
        col1Y = drawPDFDetailRow(col1X, col1Y, 'Penjualan Paket Data', totalTunaiVoucher);
        col1Y = drawPDFDetailRow(col1X, col1Y, 'Penjualan POS Kasir', posSummary.totalCashAmount);

        col1Y += 2;
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9.5);
        pdf.setTextColor(225, 29, 72);
        pdf.text('KAS KELUAR', col1X, col1Y);
        col1Y += 3.5;
        col1Y = drawPDFDetailRow(col1X, col1Y, 'Tarik Tunai Nasabah', currentTotalTarik, true);

        // Total Saldo Laci Kasir Banner (under col1)
        col1Y += 2;
        pdf.setFillColor(5, 28, 95);
        pdf.rect(col1X, col1Y, 92, 9, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.5);
        pdf.setTextColor(200, 210, 255);
        pdf.text('TOTAL SALDO LACI KASIR', col1X + 3, col1Y + 5.8);
        pdf.setFontSize(9.5);
        pdf.setTextColor(74, 222, 128);
        pdf.text(formatRupiah(currentTotalSaldoKas), col1X + 89, col1Y + 5.8, { align: 'right' });
        col1Y += 9;

        // Col 2: Kas Masuk Non Tunai (Dompet Owner)
        let col2Y = startY;
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9.5);
        pdf.setTextColor(124, 58, 237);
        pdf.text('KAS MASUK NON TUNAI (DOMPET OWNER)', col2X, col2Y);
        col2Y += 3.5;

        col2Y = drawPDFDetailRow(col2X, col2Y, 'Admin Dalam/Non Tunai', totalAdminDalam);
        col2Y = drawPDFDetailRow(col2X, col2Y, 'Transaksi Non Tunai', totalNonTunai);
        col2Y = drawPDFDetailRow(col2X, col2Y, 'Transaksi Khusus', totalKhusus);
        col2Y = drawPDFDetailRow(col2X, col2Y, 'Penjualan Paket Data', totalUangQris);
        col2Y = drawPDFDetailRow(col2X, col2Y, 'Penjualan POS Kasir', posSummary.totalQrisAmount);

        col2Y += 2;
        const pdfDompetOwner = totalAdminDalam + totalNonTunai + totalKhusus + totalUangQris + posSummary.totalQrisAmount + currentTotalTarik;
        pdf.setFillColor(30, 41, 59);
        pdf.rect(col2X, col2Y, 92, 9, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.5);
        pdf.setTextColor(253, 224, 71);
        pdf.text('DOMPET OWNER', col2X + 3, col2Y + 5.8);
        pdf.setFontSize(9.5);
        pdf.text(formatRupiah(pdfDompetOwner), col2X + 89, col2Y + 5.8, { align: 'right' });
        col2Y += 9;

        col2Y += 2;
        pdf.setFillColor(124, 58, 237);
        pdf.rect(col2X, col2Y, 92, 9, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(7.5);
        pdf.setTextColor(240, 230, 255);
        pdf.text('TOTAL KAS LAINNYA', col2X + 3, col2Y + 5.8);
        pdf.setFontSize(9.5);
        pdf.setTextColor(255, 255, 255);
        pdf.text(formatRupiah(totalAdminDalam + totalNonTunai + totalKhusus), col2X + 89, col2Y + 5.8, { align: 'right' });
        col2Y += 9;

        y = Math.max(col1Y, col2Y) + 6;

        // 5. Jurnal Penyesuaian Saldo Section
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9.5);
        pdf.setTextColor(5, 28, 95);
        pdf.text('JURNAL PENYESUAIAN SALDO', 10, y);
        y += 3.5;

        pdf.setFillColor(250, 251, 252);
        pdf.rect(10, y, 190, 38, 'F');
        pdf.setDrawColor(210, 215, 220);
        pdf.rect(10, y, 190, 38, 'D');

        let itemY = y + 1.5;
        const drawPDFJurnalRow = (label: string, subtitle: string, val: number, isMinus = false) => {
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(8);
          pdf.setTextColor(40, 40, 40);
          pdf.text(label, 14, itemY + 3.2);

          pdf.setFont('helvetica', 'italic');
          pdf.setFontSize(7);
          pdf.setTextColor(120, 120, 120);
          pdf.text(subtitle, 14, itemY + 6.8);

          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(8.5);
          pdf.setTextColor(20, 20, 20);
          pdf.text(`${isMinus ? '-' : ''}${formatRupiah(val)}`, 196, itemY + 5, { align: 'right' });

          pdf.setDrawColor(240, 242, 245);
          pdf.line(12, itemY + 8.5, 198, itemY + 8.5);
          itemY += 9;
        };

        drawPDFJurnalRow('1. Modal Saldo Bank (Isi)', 'Total pengisian/setoran saldo hari ini', currentIsiBank);
        drawPDFJurnalRow('2. Penjualan Digital', 'Saldo Bank yang sudah terpakai', currentPenjualanDigital, true);
        drawPDFJurnalRow('3. Sisa Saldo (Buku)', 'Uang seharusnya di bank', currentSaldoBank);
        drawPDFJurnalRow('4. Saldo Real App (HP)', "Input menu 'Isi Saldo'", props.saldoReal);

        // Status box under Jurnal - Centered and narrower to prevent cut-off issues
        const selisih = props.saldoReal - currentSaldoBank;
        let statusText = '';
        let statusDesc = '';
        let statusVal = '';
        let r = 0, g = 0, b = 0;

        if (selisih === 0) {
          statusText = 'STATUS: KLOP';
          statusDesc = 'Sisa saldo di HP cocok dengan catatan buku';
          statusVal = '✓ MATCH';
          r = 16; g = 185; b = 129; // Emerald green
        } else if (selisih > 0) {
          statusText = 'STATUS: SURPLUS';
          statusDesc = 'Saldo di HP lebih besar dari catatan';
          statusVal = `+${formatRupiah(selisih)}`;
          r = 37; g = 99; b = 235; // Blue
        } else {
          statusText = 'STATUS: SELISIH';
          statusDesc = 'Saldo di HP lebih kecil (Uang kurang)';
          statusVal = formatRupiah(selisih);
          r = 225; g = 29; b = 72; // Rose/Red
        }

        const boxWidth = 150;
        const boxHeight = 15;
        const boxX = (210 - boxWidth) / 2; // 30mm margin on left and right
        const boxY = y + 38;

        pdf.setFillColor(r, g, b);
        pdf.rect(boxX, boxY, boxWidth, boxHeight, 'F');

        pdf.setTextColor(255, 255, 255);
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.text(`${statusText} (${statusVal})`, 105, boxY + 5.5, { align: 'center' });

        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(7.5);
        pdf.setTextColor(240, 240, 240);
        pdf.text(statusDesc, 105, boxY + 10.5, { align: 'center' });

        let footerY = boxY + 21;
        if (walletMode && perAppClosingRows.length > 0) {
          if (footerY > 250) {
            pdf.addPage();
            footerY = 18;
          }
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(8.5);
          pdf.setTextColor(5, 28, 95);
          pdf.text('KROSCEK PER-APLIKASI (SISTEM VS REAL HP):', 15, footerY);
          footerY += 4.5;

          perAppClosingRows.forEach(row => {
            if (footerY > 272) {
              pdf.addPage();
              footerY = 18;
            }
            const statusStr = row.isKosongZero
              ? 'Kosong (Rp 0)'
              : row.selisih === 0
                ? 'KLOP'
                : row.selisih > 0
                  ? `LEBIH +${formatRupiah(row.selisih)}`
                  : `KURANG ${formatRupiah(row.selisih)}`;

            pdf.setFont('helvetica', 'bold');
            pdf.setFontSize(7.5);
            pdf.setTextColor(40, 40, 40);
            pdf.text(`• ${row.label}`, 16, footerY);

            pdf.setFont('helvetica', 'normal');
            pdf.setTextColor(70, 70, 70);
            pdf.text(`Sistem: ${formatRupiah(row.saldoSistem)} | Real: ${formatRupiah(row.saldoReal)}`, 75, footerY);

            pdf.setFont('helvetica', 'bold');
            if (row.isKosongZero) pdf.setTextColor(120, 120, 120);
            else if (row.selisih === 0) pdf.setTextColor(16, 185, 129);
            else if (row.selisih > 0) pdf.setTextColor(217, 119, 6);
            else pdf.setTextColor(225, 29, 72);
            pdf.text(statusStr, 195, footerY, { align: 'right' });
            footerY += 4.5;
          });
          footerY += 4;
        }

        if (catatanKasir.trim()) {
          if (footerY > 268) {
            pdf.addPage();
            footerY = 18;
          }
          pdf.setFont('helvetica', 'bold');
          pdf.setFontSize(9);
          pdf.setTextColor(60, 60, 60);
          pdf.text('CATATAN KASIR:', 15, footerY);

          pdf.setFont('helvetica', 'italic');
          pdf.setFontSize(8.5);
          pdf.setTextColor(80, 80, 80);
          const splitCatatan = pdf.splitTextToSize(`"${catatanKasir}"`, 180);
          pdf.text(splitCatatan, 15, footerY + 5);
          footerY += (splitCatatan.length * 4) + 10;
        }

        // Footer at bottom of A4
        pdf.setFont('helvetica', 'italic');
        pdf.setFontSize(7.5);
        pdf.setTextColor(140, 140, 140);
        pdf.text('Dokumen ini dibuat otomatis oleh Aplikasi ALFAZA CELL dan sah sebagai rekapitulasi keuangan.', 105, 285, { align: 'center' });

        const fileName = `Laporan_Alfaza_${props.filterTanggal}.pdf`;

        if (type === 'download-pdf') {
          pdf.save(fileName);
        } else {
          try {
            const { Share } = await import('@capacitor/share');
            const { Filesystem, Directory } = await import('@capacitor/filesystem');
            const pdfBase64 = pdf.output('datauristring').split(',')[1];

            const result = await Filesystem.writeFile({
              path: fileName,
              data: pdfBase64,
              directory: Directory.Cache
            });
            await Share.share({
              title: 'Laporan Alfaza Cell',
              text: `Laporan keuangan tanggal ${props.filterTanggal}`,
              files: [result.uri],
              dialogTitle: 'Bagikan Laporan PDF'
            });
          } catch (e) {
            console.error('Share failed, fallback to download', e);
            pdf.save(fileName);
          }
        }
      } else if (type === 'share-wa-text') {
        const lines = [
          `*LAPORAN KEUANGAN HARIAN*`,
          `*${(props.storeName || 'ALFAZA CELL').toUpperCase()}*`,
          `_${props.storeSubtext || 'Pembukuan Agen brilink & Konter'}_`,
          `==================================`,
          `📅 *Tanggal:* ${props.filterTanggal}`,
          `👤 *Kasir:* ${props.kasirName || '-'} (${props.kasirRole === 'owner' ? 'OWNER' : 'KASIR'})`,
          props.filterKasir && props.filterKasir !== 'Semua' ? `👁️ *Mode Pantau:* ${props.kasirList[props.filterKasir]?.name || props.filterKasir}` : '',
          `==================================`,
          `💵 *Saldo Laci Kasir:* *${formatRupiah(currentTotalSaldoKas)}*`,
          `🏦 *Saldo Bank:* *${formatRupiah(currentSaldoBank)}*`,
          `==================================`,
          `📦 *REKAP PENJUALAN PAKET DATA*`,
          `• Laku: ${totalQtyLaku} pcs`,
          `• Tunai: ${formatRupiah(totalUangKeseluruhan - totalUangQris)}`,
          `• QRIS: ${formatRupiah(totalUangQris)}`,
          `🛒 *REKAP PENJUALAN POS KASIR*`,
          `• Struk/Item: ${posSummary.totalTxCount} trx (${posSummary.totalQty} item)`,
          `• Tunai: ${formatRupiah(posSummary.totalCashAmount)}`,
          `• QRIS: ${formatRupiah(posSummary.totalQrisAmount)}`,
          `==================================`,
          `📊 *REKAP PER KATEGORI*`
        ].filter(Boolean);

        categoryBreakdown.forEach(item => {
          lines.push(`• *${item.label}* (${item.txs.length} Qty)\n  Nominal: ${formatRupiah(item.nominal)}\n  Laba: ${formatRupiah(item.adminFee)}`);
        });

        lines.push(`==================================`);
        lines.push(`📥 *KAS MASUK*`);
        lines.push(`• Modal Tunai Kasir: ${formatRupiah(props.kasModal)}`);
        lines.push(`• Penjualan Digital: ${formatRupiah(currentPenjualanDigital)}`);
        lines.push(`• Penjualan Aksesoris: ${formatRupiah(currentTotalAksesoris)}`);
        lines.push(`• Total Admin Fee: ${formatRupiah(currentTotalAdmin)}`);
        lines.push(`• Penjualan Paket Data (Tunai): ${formatRupiah(totalTunaiVoucher)}`);
        lines.push(`• Penjualan POS Kasir (Tunai): ${formatRupiah(posSummary.totalCashAmount)}`);

        lines.push(`==================================`);
        lines.push(`📤 *KAS KELUAR*`);
        lines.push(`_(Uang keluar laci Kasir > Masuk ke Dompet Owner)_`);
        lines.push(`• Tarik Tunai Nasabah: -${formatRupiah(currentTotalTarik)}`);

        lines.push(`==================================`);
        lines.push(`💼 *KAS MASUK NON TUNAI (DOMPET OWNER)*`);
        lines.push(`• Admin Dalam: ${formatRupiah(totalAdminDalam)}`);
        lines.push(`• Transaksi Non Tunai: ${formatRupiah(totalNonTunai)}`);
        lines.push(`• Transaksi Khusus: ${formatRupiah(totalKhusus)}`);
        lines.push(`• Penjualan Paket Data (QRIS): ${formatRupiah(totalUangQris)}`);
        lines.push(`• Penjualan POS Kasir (QRIS): ${formatRupiah(posSummary.totalQrisAmount)}`);
        lines.push(`*Total Non Tunai:* ${formatRupiah(totalAdminDalam + totalNonTunai + totalKhusus + totalUangQris + posSummary.totalQrisAmount)}`);
        lines.push(`👛 *Dompet Owner (Non Tunai + Tarik):* *${formatRupiah(totalAdminDalam + totalNonTunai + totalKhusus + totalUangQris + posSummary.totalQrisAmount + currentTotalTarik)}*`);

        lines.push(`==================================`);
        lines.push(`⚖️ *JURNAL PENYESUAIAN SALDO*`);
        lines.push(`• 1. Modal Saldo Bank (Isi): ${formatRupiah(currentIsiBank)}`);
        lines.push(`• 2. Penjualan Digital: -${formatRupiah(currentPenjualanDigital)}`);
        lines.push(`• 3. Sisa Saldo (Buku): ${formatRupiah(currentSaldoBank)}`);
        lines.push(`• 4. Saldo Real HP: ${formatRupiah(props.saldoReal)}`);

        const selisih = props.saldoReal - currentSaldoBank;
        let statusStr = '';
        if (selisih === 0) statusStr = '✅ KLOP (✓ MATCH)';
        else if (selisih > 0) statusStr = `🔵 SURPLUS (+${formatRupiah(selisih)})`;
        else statusStr = `🔴 SELISIH (${formatRupiah(selisih)})`;

        lines.push(`👉 *STATUS:* *${statusStr}*`);
        if (walletMode && perAppClosingRows.length > 0) {
          lines.push(`----------------------------------`);
          lines.push(`📱 *KROSCEK PER-APLIKASI:*`);
          perAppClosingRows.forEach(row => {
            const st = row.isKosongZero
              ? '➖ Kosong (Rp 0)'
              : row.selisih === 0
                ? '✅ KLOP'
                : row.selisih > 0
                  ? `⚠️ LEBIH +${formatRupiah(row.selisih)}`
                  : `❌ KURANG ${formatRupiah(row.selisih)}`;
            lines.push(`• *${row.label}:* Sistem ${formatRupiah(row.saldoSistem)} | Real ${formatRupiah(row.saldoReal)} → *${st}*`);
          });
        }
        if (catatanKasir.trim()) {
          lines.push(`==================================`);
          lines.push(`📝 *CATATAN KASIR:*`);
          lines.push(`"${catatanKasir}"`);
        }
        lines.push(`==================================`);
        lines.push(`_Dicetak via Aplikasi ALFAZA CELL_`);

        const text = lines.join('\n');

        const { Capacitor } = await import('@capacitor/core');
        if (Capacitor.isNativePlatform()) {
          const { Share } = await import('@capacitor/share');
          await Share.share({
            title: 'Laporan Keuangan',
            text: text,
            dialogTitle: 'Bagikan Laporan WA'
          });
        } else {
          if (navigator.share) {
            await navigator.share({
              title: 'Laporan Keuangan',
              text: text
            });
          } else {
            window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
          }
        }
      } else if (type === 'share-excel') {
        let csvContent = "Kategori,Jumlah Transaksi,Nominal,Laba/Admin\n";
        categoryBreakdown.forEach(item => {
          csvContent += `"${item.label}",${item.txs.length},${item.nominal},${item.adminFee}\n`;
        });

        csvContent += `\nRingkasan Kas\n`;
        csvContent += `"Modal Tunai Kasir",${props.kasModal}\n`;
        csvContent += `"Penjualan Digital",${currentPenjualanDigital}\n`;
        csvContent += `"Penjualan Aksesoris",${currentTotalAksesoris}\n`;
        csvContent += `"Total Admin Fee",${currentTotalAdmin}\n`;
        csvContent += `"Penjualan Paket Data (Tunai)",${totalTunaiVoucher}\n`;
        csvContent += `"Penjualan POS Kasir (Tunai)",${posSummary.totalCashAmount}\n`;
        csvContent += `"Tarik Tunai Nasabah",-${currentTotalTarik}\n`;
        csvContent += `"Total KAS MASUK NON TUNAI",${totalAdminDalam + totalNonTunai + totalKhusus + totalUangQris + posSummary.totalQrisAmount}\n`;
        csvContent += `"TOTAL SALDO LACI KASIR",${currentTotalSaldoKas}\n`;
        csvContent += `\nRekap Penjualan Paket Data\n`;
        csvContent += `"Paket Data Laku (Qty)",${totalQtyLaku}\n`;
        csvContent += `"Paket Data Tunai",${totalUangKeseluruhan - totalUangQris}\n`;
        csvContent += `"Paket Data QRIS",${totalUangQris}\n`;
        csvContent += `\nRekap Penjualan POS Kasir\n`;
        csvContent += `"POS Kasir Transaksi",${posSummary.totalTxCount}\n`;
        csvContent += `"POS Kasir Item Laku",${posSummary.totalQty}\n`;
        csvContent += `"POS Kasir Tunai",${posSummary.totalCashAmount}\n`;
        csvContent += `"POS Kasir QRIS",${posSummary.totalQrisAmount}\n`;

        if (catatanKasir.trim()) {
          csvContent += `\nCatatan Kasir\n`;
          csvContent += `"${catatanKasir.replace(/"/g, '""')}"\n`;
        }

        const fileName = `Laporan_Alfaza_${props.filterTanggal}.csv`;
        try {
          const { Share } = await import('@capacitor/share');
          const { Filesystem, Directory } = await import('@capacitor/filesystem');

          const result = await Filesystem.writeFile({
            path: fileName,
            data: btoa(unescape(encodeURIComponent(csvContent))),
            directory: Directory.Cache
          });
          await Share.share({
            title: 'Laporan Alfaza Cell',
            text: `Data Laporan Excel (CSV) tanggal ${props.filterTanggal}`,
            files: [result.uri],
            dialogTitle: 'Bagikan Laporan Excel'
          });
        } catch (e) {
          console.error('Share failed, fallback to download', e);
          const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
          const url = URL.createObjectURL(blob);
          const link = document.createElement('a');
          link.href = url;
          link.download = fileName;
          link.click();
        }
      }
    } catch (e) {
      console.error("Error generating share file:", e);
      alert("Terjadi kesalahan saat memproses file bagikan.");
    } finally {
      setIsSharing(false);
    }
  };

  const handleModalCatatanChange = (val: string) => {
    setCatatanKasir(val);
    setTempCatatan(val);
    if (props.activeStoreId && props.filterTanggal) {
      localStorage.setItem(`alphaPro_${props.activeStoreId}_catatan_laporan_${props.filterTanggal}`, val);
    }
  };

  const handleSaveFromModal = (
    finalRows: ClosingInputRow[],
    options: { isOperkan: boolean; targetKasirId: string },
    catatan: string,
    andShareWA: boolean
  ) => {
    setCatatanKasir(catatan);
    setTempCatatan(catatan);
    if (props.activeStoreId && props.filterTanggal) {
      localStorage.setItem(`alphaPro_${props.activeStoreId}_catatan_laporan_${props.filterTanggal}`, catatan);
    }

    props.onUpdateSaldoReal?.(finalRows, options);
    setIsOperkanSaldo(false);
    setTargetKasirId('');
    setShowSaldoRealModal(false);

    if (andShareWA) {
      setTimeout(() => {
        handleShare('share-wa-text');
      }, 400);
    }
  };

  const renderManageClosingOptionsModal = () => {
    if (!showManageClosingOptionsModal) return null;

    return (
      <div
        className="fixed inset-0 z-[300] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in duration-200"
        onClick={(e) => {
          e.stopPropagation();
          setShowManageClosingOptionsModal(false);
        }}
      >
        <div
          className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-md overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-700 animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh] relative z-10"
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-700 text-white p-4 px-5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                <i className="fa-solid fa-sliders text-sm"></i>
              </div>
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider">Atur Pilihan Cepat Closing</h3>
                <p className="text-[10px] text-emerald-100 font-medium">Khusus Akun Owner Toko</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowManageClosingOptionsModal(false)}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-all"
            >
              <i className="fa-solid fa-xmark text-sm"></i>
            </button>
          </div>

          {/* Content */}
          <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 custom-scrollbar">
            <div>
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 block mb-2">
                Daftar Pilihan Aktif ({editingClosingOptions.length})
              </label>
              <div className="space-y-2">
                {editingClosingOptions.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900/50 p-2 rounded-xl border border-slate-200 dark:border-slate-700">
                    <span className="w-6 h-6 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 font-black text-xs flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={opt}
                      onChange={(e) => handleEditClosingOptionChange(idx, e.target.value)}
                      className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-black uppercase text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveClosingOption(idx)}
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
                  value={newClosingOptionInput}
                  onChange={e => setNewClosingOptionInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddClosingOption(); } }}
                  className="flex-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-black uppercase text-slate-800 dark:text-slate-100 outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleAddClosingOption}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-black px-3.5 py-2 rounded-xl text-xs transition-all flex items-center gap-1 shrink-0"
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
              onClick={handleResetClosingToDefault}
              className="text-[10px] font-bold text-slate-500 hover:text-red-500 underline decoration-dotted"
            >
              Reset Default
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowManageClosingOptionsModal(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-all"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveManageClosingOptions}
                disabled={isSavingClosingOptions}
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider shadow-md shadow-emerald-600/30 transition-all flex items-center gap-1.5"
              >
                <i className="fa-solid fa-check"></i> Simpan
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderPerAppClosingBreakdown = () => {
    if (!walletMode || perAppClosingRows.length === 0) return null;
    const mismatchCount = perAppClosingRows.filter(r => !r.isKosongZero && r.selisih !== 0).length;

    return (
      <div className="mt-2.5 rounded-2xl bg-slate-50/90 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700/70 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowPerAppClosing(v => !v)}
          className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Kroscek Closing Per-Aplikasi
              </span>
              {mismatchCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[8px] font-black bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                  {mismatchCount} Beda
                </span>
              )}
            </div>
            <span className="text-[8.5px] font-bold text-slate-400 block">
              Sistem vs Real HP
            </span>
          </div>
          <i
            className={cn(
              "fa-solid fa-chevron-right text-xs text-slate-400 transition-transform duration-200 shrink-0",
              showPerAppClosing && "rotate-90 text-blue-600"
            )}
          ></i>
        </button>

        {showPerAppClosing && (
          <div className="px-2.5 pb-2.5 pt-1 border-t border-slate-200/80 dark:border-slate-700/60 space-y-1.5">
            {perAppClosingRows.map(row => (
              <div
                key={row.id}
                className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/70 flex items-center justify-between gap-2 text-[10px]"
              >
                <div className="min-w-0">
                  <div className="font-black text-slate-800 dark:text-slate-100 uppercase truncate">
                    {row.label}
                  </div>
                  <div className="text-[8.5px] font-bold text-slate-400 tabular-nums truncate">
                    Sistem: {formatRupiah(row.saldoSistem)} • Real: {formatRupiah(row.saldoReal)}
                  </div>
                </div>
                {row.isKosongZero ? (
                  <span className="px-2 py-0.5 rounded-full text-[8px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 shrink-0">
                    Kosong Rp 0
                  </span>
                ) : row.selisih === 0 ? (
                  <span className="px-2 py-0.5 rounded-full text-[8px] font-black bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 shrink-0">
                    ✓ KLOP
                  </span>
                ) : row.selisih > 0 ? (
                  <span className="px-2 py-0.5 rounded-full text-[8px] font-black bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 shrink-0 tabular-nums">
                    LEBIH +{formatRupiah(row.selisih)}
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-full text-[8px] font-black bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 shrink-0 tabular-nums">
                    KURANG {formatRupiah(row.selisih)}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderSaldoRealModal = () => {
    return (
      <>
        <SaldoRealClosingModal
          isOpen={showSaldoRealModal}
          onClose={() => setShowSaldoRealModal(false)}
          currentSaldoBank={currentSaldoBank}
          isSaving={props.isSaving || false}
          kasirRole={props.kasirRole}
          quickOptions={quickOptions}
          kasirList={props.kasirList}
          initialCatatan={catatanKasir}
          onCatatanChange={handleModalCatatanChange}
          onSave={handleSaveFromModal}
          onOpenManageClosingOptions={handleOpenManageClosingOptions}
          onOpenKasirPenerimaSheet={() => setShowKasirPenerimaSheet(true)}
          targetKasirId={targetKasirId}
          setTargetKasirId={setTargetKasirId}
          isOperkanSaldo={isOperkanSaldo}
          setIsOperkanSaldo={setIsOperkanSaldo}
          walletMode={walletMode}
          walletChannels={walletClosingChannels}
          existingClosingTotal={props.saldoReal}
        />
        {renderManageClosingOptionsModal()}
      </>
    );
  };



  if (props.isPc) {
    if (!props.active) return null;
    return (
      <div className="flex-1 flex flex-col h-full bg-slate-50 dark:bg-slate-900 p-6 overflow-y-auto hide-scrollbar">
        {/* TOP BAR & TOOLBAR */}
        <div className="bg-white dark:bg-slate-800 rounded-3xl p-4 lg:p-5 shadow-sm border border-slate-100 dark:border-slate-700/60 flex flex-wrap items-center justify-between gap-4 mb-5 shrink-0">
          <div className="flex items-center gap-3">
            {props.storePhoto ? (
              <img src={props.storePhoto} alt="Store" className="w-10 h-10 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shadow-sm" />
            ) : (
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-black text-sm border border-indigo-100 dark:border-indigo-900/50 shadow-sm">
                <i className="fa-solid fa-file-invoice-dollar"></i>
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-black text-slate-800 dark:text-white uppercase tracking-wider">Rekapitulasi Laporan Keuangan</h2>
                {props.storeName && (
                  <span className="text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                    {props.storeName}
                  </span>
                )}
              </div>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-tight">
                Arus kas laci, laba admin, & audit saldo kasir
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Tanggal Laporan */}
            <div className="flex flex-col">
              <span className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-0.5">Tanggal Laporan</span>
              <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-1 shadow-sm">
                <button
                  onClick={() => {
                    if (!props.filterTanggal) return;
                    const d = new Date(props.filterTanggal);
                    if (!isNaN(d.getTime())) {
                      d.setDate(d.getDate() - 1);
                      props.setFilterTanggal(d.toISOString().split('T')[0]);
                    }
                  }}
                  className="w-7 h-7 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-all active:scale-95"
                  title="Hari Sebelumnya"
                >
                  <i className="fa-solid fa-chevron-left text-[10px]"></i>
                </button>
                <input
                  type="date"
                  value={props.filterTanggal}
                  onChange={(e) => props.setFilterTanggal(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 outline-none w-[125px] text-center cursor-pointer"
                />
                <button
                  onClick={() => {
                    if (!props.filterTanggal) return;
                    const d = new Date(props.filterTanggal);
                    if (!isNaN(d.getTime())) {
                      d.setDate(d.getDate() + 1);
                      props.setFilterTanggal(d.toISOString().split('T')[0]);
                    }
                  }}
                  className="w-7 h-7 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-all active:scale-95"
                  title="Hari Berikutnya"
                >
                  <i className="fa-solid fa-chevron-right text-[10px]"></i>
                </button>
              </div>
            </div>

            {/* Toko / Cabang (Owner Only) */}
            {props.kasirRole === 'owner' && (
              <div className="flex flex-col">
                <span className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-0.5">Pilih Toko</span>
                <select
                  value={currentStoreId}
                  onChange={(e) => handleStoreChange(e.target.value)}
                  className="h-[38px] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-xs font-bold text-slate-800 dark:text-slate-200 outline-none focus:ring-2 focus:ring-violet-500/20 cursor-pointer shadow-sm"
                >
                  <option value="all">Semua Toko</option>
                  {availableStores.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Pantau Kasir (Owner Only) */}
            {props.kasirRole === 'owner' && props.setFilterKasir && (
              <div className="flex flex-col">
                <span className="text-[8px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-0.5">Pantau Kasir</span>
                <select
                  value={props.filterKasir || 'Semua'}
                  onChange={(e) => props.setFilterKasir && props.setFilterKasir(e.target.value)}
                  className="h-[38px] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 text-xs font-bold text-slate-800 dark:text-slate-200 outline-none focus:ring-2 focus:ring-violet-500/20 cursor-pointer shadow-sm"
                >
                  <option value="Semua">Semua Kasir</option>
                  {currentCashierOptions.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Action Buttons Group */}
            <div className="flex items-center gap-2 pt-3.5">
              {/* Tombol Audit Shift */}
              <button
                onClick={() => setShowAuditModal(true)}
                className={cn(
                  "h-[38px] px-3.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 transition-all shadow-sm active:scale-95",
                  auditDiscrepancies.length > 0
                    ? "bg-rose-600 hover:bg-rose-700 text-white shadow-rose-500/20 animate-pulse"
                    : "bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/70 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200"
                )}
                title="Audit Fisik Laci & Pergantian Shift"
              >
                <i className="fa-solid fa-clipboard-check text-xs"></i>
                <span>Audit Shift</span>
                {auditDiscrepancies.length > 0 && (
                  <span className="w-4 h-4 rounded-full bg-white text-rose-600 text-[9px] font-black flex items-center justify-center shadow-sm">
                    {auditDiscrepancies.length}
                  </span>
                )}
              </button>

              {/* Tombol Catat Sisa Saldo Real HP */}
              <button
                onClick={() => setShowSaldoRealModal(true)}
                className="h-[38px] bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 active:scale-95 transition-all shadow-sm shadow-emerald-500/10"
                title="Input Sisa Saldo Aplikasi M-Banking di HP"
              >
                <i className="fa-solid fa-mobile-screen-button text-xs"></i>
                <span>Update Saldo HP</span>
              </button>

              {/* Tombol Cetak / Print Struk Laporan */}
              <button
                onClick={() => window.print()}
                className="h-[38px] bg-slate-100 hover:bg-slate-200 dark:bg-slate-700/70 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 px-3.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 active:scale-95 transition-all shadow-sm"
                title="Cetak Laporan Keuangan"
              >
                <i className="fa-solid fa-print text-xs"></i>
                <span>Cetak</span>
              </button>

              {/* Action Buttons Share */}
              <div className="relative">
                <button
                  onClick={() => setShowShareMenu(!showShareMenu)}
                  disabled={isSharing}
                  className="h-[38px] bg-blue-600 hover:bg-blue-700 text-white px-4 rounded-xl text-xs font-black uppercase tracking-wider flex items-center gap-2 active:scale-95 transition-all shadow-sm shadow-blue-500/10"
                >
                  <span>Bagikan</span>
                  {isSharing ? <i className="fa-solid fa-circle-notch fa-spin text-[10px]"></i> : <i className="fa-solid fa-share-nodes text-[10px]"></i>}
                </button>

                {showShareMenu && (
                  <div className="absolute right-0 top-12 w-[180px] bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-100 dark:border-slate-700 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
                    <button onClick={() => handleShare('download-pdf')} className="w-full text-left px-4 py-3 text-[11px] font-black text-gray-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-3 border-b border-gray-50 dark:border-slate-700 transition-colors">
                      <i className="fa-solid fa-download text-emerald-500 w-4 text-center text-sm"></i> Download PDF
                    </button>
                    <button onClick={() => handleShare('share-pdf')} className="w-full text-left px-4 py-3 text-[11px] font-black text-gray-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-3 border-b border-gray-50 dark:border-slate-700 transition-colors">
                      <i className="fa-solid fa-file-pdf text-red-500 w-4 text-center text-sm"></i> Share PDF
                    </button>
                    <button onClick={() => handleShare('share-wa-text')} className="w-full text-left px-4 py-3 text-[11px] font-black text-gray-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-3 border-b border-gray-50 dark:border-slate-700 transition-colors">
                      <i className="fa-brands fa-whatsapp text-green-500 w-4 text-center text-sm"></i> Share WA Teks
                    </button>
                    <button onClick={() => handleShare('share-excel')} className="w-full text-left px-4 py-3 text-[11px] font-black text-gray-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 flex items-center gap-3 transition-colors">
                      <i className="fa-solid fa-file-excel text-green-600 w-4 text-center text-sm"></i> Share Excel
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* SECTION 1: 4 FINANCIAL BALANCE KPI CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-5 shrink-0">
          {/* Card 1: Saldo Bank */}
          <div className="bg-gradient-to-br from-blue-600 via-indigo-600 to-indigo-800 p-5 rounded-3xl shadow-sm relative overflow-hidden text-white flex flex-col justify-between">
            <div className="absolute right-3 -bottom-2 text-white/10 text-6xl font-black pointer-events-none">
              <i className="fa-solid fa-building-columns"></i>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-blue-200 font-black uppercase tracking-widest flex items-center gap-1.5">
                  <i className="fa-solid fa-building-columns"></i> Saldo Bank (Buku)
                </span>
                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-white/15 text-white/90">Teoritis</span>
              </div>
              <p className="text-2xl font-black mt-2 tracking-tight drop-shadow-sm">{formatRupiah(currentSaldoBank)}</p>
            </div>
            <p className="text-[9px] text-blue-200/80 font-medium mt-2 uppercase tracking-wider">Sisa saldo tercatat di bank</p>
          </div>

          {/* Card 2: Saldo Laci Kasir */}
          <div className="bg-gradient-to-br from-emerald-600 via-teal-600 to-teal-800 p-5 rounded-3xl shadow-sm relative overflow-hidden text-white flex flex-col justify-between">
            <div className="absolute right-3 -bottom-2 text-white/10 text-6xl font-black pointer-events-none">
              <i className="fa-solid fa-cash-register"></i>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-emerald-200 font-black uppercase tracking-widest flex items-center gap-1.5">
                  <i className="fa-solid fa-cash-register"></i> Saldo Laci Kasir
                </span>
                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-white/15 text-white/90">Fisik Tunai</span>
              </div>
              <p className="text-2xl font-black mt-2 tracking-tight drop-shadow-sm">{formatRupiah(currentTotalSaldoKas)}</p>
            </div>
            <p className="text-[9px] text-emerald-200/80 font-medium mt-2 uppercase tracking-wider">Uang tunai fisik dalam laci kasir</p>
          </div>

          {/* Card 3: Modal Awal Kasir */}
          <div className="bg-gradient-to-br from-slate-700 via-slate-800 to-slate-900 p-5 rounded-3xl shadow-sm relative overflow-hidden text-white flex flex-col justify-between">
            <div className="absolute right-3 -bottom-2 text-white/10 text-6xl font-black pointer-events-none">
              <i className="fa-solid fa-vault"></i>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-slate-300 font-black uppercase tracking-widest flex items-center gap-1.5">
                  <i className="fa-solid fa-vault"></i> Modal Awal Kasir
                </span>
                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-white/15 text-white/90">Modal Toko</span>
              </div>
              <p className="text-2xl font-black mt-2 tracking-tight drop-shadow-sm">{formatRupiah(props.kasModal)}</p>
            </div>
            <p className="text-[9px] text-slate-400 font-medium mt-2 uppercase tracking-wider">Modal laci saat buka toko</p>
          </div>

          {/* Card 4: Total Laba / Admin Fee */}
          <div className="bg-gradient-to-br from-purple-600 via-violet-600 to-indigo-700 p-5 rounded-3xl shadow-sm relative overflow-hidden text-white flex flex-col justify-between">
            <div className="absolute right-3 -bottom-2 text-white/10 text-6xl font-black pointer-events-none">
              <i className="fa-solid fa-coins"></i>
            </div>
            <div>
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-purple-200 font-black uppercase tracking-widest flex items-center gap-1.5">
                  <i className="fa-solid fa-coins"></i> Laba / Admin Fee
                </span>
                {renderDelta(currentTotalAdmin, yesterdayStats?.admin, true)}
              </div>
              <p className="text-2xl font-black mt-2 tracking-tight drop-shadow-sm">{formatRupiah(currentTotalAdmin)}</p>
            </div>
            <p className="text-[9px] text-purple-200/80 font-medium mt-2 uppercase tracking-wider">Keuntungan admin transaksi hari ini</p>
          </div>
        </div>

        {/* SECTION 2: OPERATIONAL SUMMARY RIBBON (4 COLUMNS) */}
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 shadow-sm border border-slate-100 dark:border-slate-700/60 mb-5 shrink-0">
          <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-slate-700/70">
            {/* 1. TRX HARI INI */}
            <div className="flex flex-col justify-between items-center text-center px-3 py-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">Total Transaksi</span>
              <span className="text-xl font-black text-slate-800 dark:text-white my-1 leading-none">{currentTxCount} <span className="text-xs font-bold text-slate-400">Trx</span></span>
              {renderDelta(currentTxCount, yesterdayStats?.txCount, false)}
            </div>

            {/* 2. UANG MASUK */}
            <div className="flex flex-col justify-between items-center text-center px-3 py-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Kas Masuk (Penjualan)</span>
              <span className="text-xl font-black text-emerald-600 dark:text-emerald-400 my-1 leading-none truncate max-w-full" title={formatRupiah(currentUangMasuk)}>
                {formatRupiah(currentUangMasuk)}
              </span>
              {renderDelta(currentUangMasuk, yesterdayStats?.uangMasuk, true)}
            </div>

            {/* 3. TARIK TUNAI */}
            <div className="flex flex-col justify-between items-center text-center px-3 py-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-rose-600 dark:text-rose-400">Tarik Tunai (Keluar)</span>
              <span className="text-xl font-black text-rose-600 dark:text-rose-400 my-1 leading-none truncate max-w-full" title={formatRupiah(currentTotalTarik)}>
                {formatRupiah(currentTotalTarik)}
              </span>
              {renderDelta(currentTotalTarik, yesterdayStats?.tarik, true)}
            </div>

            {/* 4. PAKET DATA & QRIS */}
            <div className="flex flex-col justify-between items-center text-center px-3 py-1">
              <span className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Paket Data &amp; Non-Tunai</span>
              <span className="text-xl font-black text-indigo-600 dark:text-indigo-400 my-1 leading-none">
                {totalQtyLaku} <span className="text-xs font-bold text-slate-400">pcs</span>
              </span>
              <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 truncate max-w-full">
                Tunai: {formatRupiah(totalTunaiVoucher)} • QRIS: {formatRupiah(totalUangQris)}
              </span>
            </div>
          </div>
        </div>

        {/* SECTION 3: MAIN 2-COLUMN DASHBOARD (OPERATIONS vs AUDIT) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 mb-5 items-start">
          {/* LEFT COLUMN: REKAP KATEGORI & CASH FLOW DETAILS (7 COLUMNS) */}
          <div className="xl:col-span-7 flex flex-col gap-5">
            {/* Rekap per Kategori Table */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-5 shadow-sm border border-slate-100 dark:border-slate-700/60">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-xs shadow-sm">
                    <i className="fa-solid fa-chart-pie"></i>
                  </div>
                  <div>
                    <h3 className="font-black text-xs text-slate-800 dark:text-slate-200 tracking-wider uppercase">
                      Rekap per Kategori Transaksi
                    </h3>
                    <p className="text-[9px] text-slate-400 font-bold uppercase tracking-tight">Rincian volume dan keuntungan per produk</p>
                  </div>
                </div>
                <span className="text-[9px] font-black text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50 px-2.5 py-1 rounded-lg uppercase tracking-wider">
                  Otomatis
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-700 text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                      <th className="pb-3 pl-1">Kategori</th>
                      <th className="pb-3 text-center w-16">Qty</th>
                      <th className="pb-3 text-right">Nominal</th>
                      <th className="pb-3 text-right">Laba / Admin</th>
                      <th className="pb-3 text-right pr-1 w-20">Porsi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 dark:divide-slate-700/40">
                    {(() => {
                      if (categoryBreakdown.length === 0) {
                        return (
                          <tr>
                            <td colSpan={5} className="py-8 text-center text-slate-400">
                              <i className="fa-solid fa-folder-open text-2xl mb-1.5 opacity-40 block"></i>
                              <span className="text-xs font-bold uppercase tracking-wider">Belum ada transaksi pada tanggal ini</span>
                            </td>
                          </tr>
                        );
                      }

                      const totalAllNominal = props.transactions.reduce((s, t) => s + t.nominal, 0) || 1;

                      return categoryBreakdown.map(item => {
                        const porsiPct = Math.round((item.nominal / totalAllNominal) * 100);

                        return (
                          <tr key={item.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-700/30 transition-all">
                            <td className="py-2.5 pl-1">
                              <span className={cn("px-2.5 py-1 rounded-xl text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5", item.color)}>
                                <i className={cn("fa-solid text-[10px]", item.icon)}></i>
                                {item.label}
                              </span>
                            </td>
                            <td className="py-2.5 font-bold text-slate-600 dark:text-slate-300 text-center text-xs">{item.txs.length}</td>
                            <td className="py-2.5 font-black text-slate-800 dark:text-slate-200 text-xs text-right">{formatRupiah(item.nominal)}</td>
                            <td className="py-2.5 font-black text-emerald-600 dark:text-emerald-400 text-right text-xs">{formatRupiah(item.adminFee)}</td>
                            <td className="py-2.5 pr-1 text-right">
                              <span className="text-[10px] font-bold text-slate-400 bg-slate-100 dark:bg-slate-700 px-2 py-0.5 rounded-md">
                                {porsiPct}%
                              </span>
                            </td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                  {props.transactions.length > 0 && (
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 dark:border-slate-700 font-black text-xs">
                        <td className="pt-3 pl-1 text-slate-800 dark:text-white uppercase tracking-wider">Grand Total</td>
                        <td className="pt-3 text-center text-slate-800 dark:text-white">{props.transactions.filter(t => !t.kategori.startsWith('Isi Saldo Real')).length}</td>
                        <td className="pt-3 text-right text-slate-800 dark:text-white">{formatRupiah(props.transactions.reduce((s, t) => s + t.nominal, 0))}</td>
                        <td className="pt-3 text-right text-emerald-600 dark:text-emerald-400">{formatRupiah(currentTotalAdmin)}</td>
                        <td className="pt-3 pr-1 text-right text-slate-400 text-[10px]">100%</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            {/* Rincian Aliran Dana Kasir (3 Columns in 1 Card) */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-5 shadow-sm border border-slate-100 dark:border-slate-700/60">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs shadow-sm">
                    <i className="fa-solid fa-money-bill-transfer"></i>
                  </div>
                  <div>
                    <h3 className="font-black text-xs text-slate-800 dark:text-slate-200 tracking-wider uppercase">
                      Rincian Aliran Dana Kasir
                    </h3>
                    <p className="text-[9px] text-slate-400 font-bold uppercase tracking-tight">Arus kas masuk laci, keluar, dan mutasi non-tunai</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-100 dark:divide-slate-700/60 pt-1">
                {/* 1. Kas Masuk */}
                <div className="flex flex-col justify-between pr-0 md:pr-4 pb-4 md:pb-0">
                  <div>
                    <span className="text-[11px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-widest flex items-center gap-1.5 mb-2.5">
                      <i className="fa-solid fa-arrow-down-long text-xs"></i> KAS MASUK LACI
                    </span>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between items-center bg-slate-50/70 dark:bg-slate-900/50 px-2.5 py-1.5 rounded-xl border border-slate-100 dark:border-slate-800">
                        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-400">Modal Tunai</span>
                        <span className="font-black text-slate-800 dark:text-slate-200">{formatRupiah(props.kasModal)}</span>
                      </div>
                      {currentPenjualanDigital !== 0 && (
                        <div className="flex justify-between items-center bg-blue-50/50 dark:bg-blue-950/20 px-2.5 py-1.5 rounded-xl border border-blue-100/50 dark:border-blue-900/30">
                          <span className="text-[11px] font-bold text-blue-700 dark:text-blue-400">Digital</span>
                          <span className="font-black text-blue-600 dark:text-blue-400">{formatRupiah(currentPenjualanDigital)}</span>
                        </div>
                      )}
                      {currentTotalAksesoris !== 0 && (
                        <div className="flex justify-between items-center bg-fuchsia-50/50 dark:bg-fuchsia-950/20 px-2.5 py-1.5 rounded-xl border border-fuchsia-100/50 dark:border-fuchsia-900/30">
                          <span className="text-[11px] font-bold text-fuchsia-700 dark:text-fuchsia-400">Aksesoris</span>
                          <span className="font-black text-fuchsia-600 dark:text-fuchsia-400">{formatRupiah(currentTotalAksesoris)}</span>
                        </div>
                      )}
                      {currentTotalAdmin !== 0 && (
                        <div className="flex justify-between items-center bg-emerald-50/50 dark:bg-emerald-950/20 px-2.5 py-1.5 rounded-xl border border-emerald-100/50 dark:border-emerald-900/30">
                          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">Admin Fee</span>
                          <span className="font-black text-emerald-600 dark:text-emerald-400">{formatRupiah(currentTotalAdmin)}</span>
                        </div>
                      )}
                      {totalTunaiVoucher !== 0 && (
                        <div className="flex justify-between items-center bg-teal-50/50 dark:bg-teal-950/20 px-2.5 py-1.5 rounded-xl border border-teal-100/50 dark:border-teal-900/30">
                          <span className="text-[11px] font-bold text-teal-700 dark:text-teal-400">Penjualan Paket Data</span>
                          <span className="font-black text-teal-600 dark:text-teal-400">{formatRupiah(totalTunaiVoucher)}</span>
                        </div>
                      )}
                      {posSummary.totalCashAmount !== 0 && (
                        <div className="flex justify-between items-center bg-cyan-50/50 dark:bg-cyan-950/20 px-2.5 py-1.5 rounded-xl border border-cyan-100/50 dark:border-cyan-900/30">
                          <span className="text-[11px] font-bold text-cyan-700 dark:text-cyan-400">Penjualan POS Kasir</span>
                          <span className="font-black text-cyan-600 dark:text-cyan-400">{formatRupiah(posSummary.totalCashAmount)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-700/60 flex justify-between items-center">
                    <span className="text-[10px] font-black text-slate-400 uppercase">Total Masuk</span>
                    <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                      {formatRupiah(props.kasModal + currentPenjualanDigital + currentTotalAksesoris + currentTotalAdmin + totalTunaiVoucher + posSummary.totalCashAmount)}
                    </span>
                  </div>
                </div>

                {/* 2. Kas Keluar */}
                <div className="flex flex-col justify-between px-0 md:px-4 py-4 md:py-0">
                  <div>
                    <span className="text-[11px] font-black text-rose-600 dark:text-rose-400 uppercase tracking-widest flex items-center gap-1.5 mb-2.5">
                      <i className="fa-solid fa-arrow-up-long text-xs"></i> KAS KELUAR LACI
                    </span>
                    <div className="space-y-1.5 text-xs">
                      <div className="flex justify-between items-center bg-rose-50/50 dark:bg-rose-950/20 px-2.5 py-2 rounded-xl border border-rose-100/50 dark:border-rose-900/30">
                        <div>
                          <span className="text-[11px] font-bold text-rose-700 dark:text-rose-400 block">Tarik Tunai</span>
                          <span className="text-[8px] text-slate-400 font-medium">Uang keluar laci Kasir &gt; Masuk ke Dompet Owner</span>
                        </div>
                        <span className="font-black text-rose-600 dark:text-rose-400">-{formatRupiah(currentTotalTarik)}</span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-700/60 flex justify-between items-center">
                    <span className="text-[10px] font-black text-slate-400 uppercase">Total Keluar</span>
                    <span className="text-xs font-black text-rose-600 dark:text-rose-400">
                      -{formatRupiah(currentTotalTarik)}
                    </span>
                  </div>
                </div>

                {/* 3. Kas Masuk Non Tunai (Dompet Owner) */}
                <div className="flex flex-col justify-between pl-0 md:pl-4 pt-4 md:pt-0">
                  <div>
                    <div className="mb-2">
                      <span className="text-[11px] font-black text-purple-600 dark:text-purple-400 uppercase tracking-widest flex items-center gap-1.5">
                        <i className="fa-solid fa-layer-group text-xs"></i> KAS MASUK NON TUNAI (Dompet owner)
                      </span>
                      <p className="text-[8px] font-bold text-slate-400 uppercase tracking-tight mt-0.5">Pemasukan Non tunai Via Qris atau TF</p>
                    </div>
                    <div className="space-y-1.5 text-xs">
                      {totalAdminDalam !== 0 && (
                        <div className="flex justify-between items-center bg-purple-50/50 dark:bg-purple-950/20 px-2.5 py-1.5 rounded-xl border border-purple-100/50 dark:border-purple-900/30">
                          <span className="text-[11px] font-bold text-purple-700 dark:text-purple-400">Admin Dalam</span>
                          <span className="font-black text-purple-600 dark:text-purple-400">{formatRupiah(totalAdminDalam)}</span>
                        </div>
                      )}
                      {totalNonTunai !== 0 && (
                        <div className="flex justify-between items-center bg-indigo-50/50 dark:bg-indigo-950/20 px-2.5 py-1.5 rounded-xl border border-indigo-100/50 dark:border-indigo-900/30">
                          <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400">Non-Tunai / QRIS</span>
                          <span className="font-black text-indigo-600 dark:text-indigo-400">{formatRupiah(totalNonTunai)}</span>
                        </div>
                      )}
                      {totalKhusus !== 0 && (
                        <div className="flex justify-between items-center bg-fuchsia-50/50 dark:bg-fuchsia-950/20 px-2.5 py-1.5 rounded-xl border border-fuchsia-100/50 dark:border-fuchsia-900/30">
                          <span className="text-[11px] font-bold text-fuchsia-700 dark:text-fuchsia-400">Khusus</span>
                          <span className="font-black text-fuchsia-600 dark:text-fuchsia-400">{formatRupiah(totalKhusus)}</span>
                        </div>
                      )}
                      {totalUangQris !== 0 && (
                        <div className="flex justify-between items-center bg-sky-50/50 dark:bg-sky-950/20 px-2.5 py-1.5 rounded-xl border border-sky-100/50 dark:border-sky-900/30">
                          <span className="text-[11px] font-bold text-sky-700 dark:text-sky-400">Penjualan Paket Data</span>
                          <span className="font-black text-sky-600 dark:text-sky-400">{formatRupiah(totalUangQris)}</span>
                        </div>
                      )}
                      {posSummary.totalQrisAmount !== 0 && (
                        <div className="flex justify-between items-center bg-cyan-50/50 dark:bg-cyan-950/20 px-2.5 py-1.5 rounded-xl border border-cyan-100/50 dark:border-cyan-900/30">
                          <span className="text-[11px] font-bold text-cyan-700 dark:text-cyan-400">Penjualan POS Kasir</span>
                          <span className="font-black text-cyan-600 dark:text-cyan-400">{formatRupiah(posSummary.totalQrisAmount)}</span>
                        </div>
                      )}
                      {(totalAdminDalam + totalNonTunai + totalKhusus + totalUangQris + posSummary.totalQrisAmount) === 0 && (
                        <p className="text-[10px] font-bold text-slate-400 text-center py-3">Belum ada pemasukan non tunai</p>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-700/60 flex justify-between items-center">
                    <span className="text-[10px] font-black text-slate-400 uppercase">Total Non Tunai</span>
                    <span className="text-xs font-black text-purple-600 dark:text-purple-400">
                      {formatRupiah(totalAdminDalam + totalNonTunai + totalKhusus + totalUangQris + posSummary.totalQrisAmount)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Footer 2 Kolom Sejejer: Saldo Laci Kasir & Dompet Owner */}
              <div className="grid grid-cols-2 gap-3 pt-3 mt-3 border-t border-slate-100 dark:border-slate-700/60">
                <div className="rounded-2xl bg-[#051c5f] px-4 py-2.5 text-white flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[9px] font-black uppercase tracking-wider text-blue-300">Saldo Laci Kasir</p>
                    <p className="text-[8px] font-bold text-blue-200/70 uppercase">Kas Masuk − Kas Keluar</p>
                  </div>
                  <span className="text-sm font-black text-emerald-400 tabular-nums">{formatRupiah(currentTotalSaldoKas)}</span>
                </div>
                <div className="rounded-2xl bg-gradient-to-br from-slate-800 via-slate-900 to-zinc-900 px-4 py-2.5 text-white flex items-center justify-between gap-2 border border-amber-400/25">
                  <div>
                    <p className="text-[9px] font-black uppercase tracking-wider text-amber-300">Dompet Owner</p>
                    <p className="text-[8px] font-bold text-slate-400 uppercase">Non Tunai + Tarik Tunai</p>
                  </div>
                  <span className="text-sm font-black text-amber-300 tabular-nums">
                    {formatRupiah(totalAdminDalam + totalNonTunai + totalKhusus + totalUangQris + posSummary.totalQrisAmount + currentTotalTarik)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: JURNAL PENYESUAIAN, VOUCHER, & CATATAN (5 COLUMNS) */}
          <div className="xl:col-span-5 flex flex-col gap-5">
            {/* Card 1: Jurnal Penyesuaian Saldo */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-5 shadow-sm border border-slate-100 dark:border-slate-700/60">
              <div className="flex justify-between items-center mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-xs shadow-sm">
                    <i className="fa-solid fa-scale-balanced"></i>
                  </div>
                  <div>
                    <h3 className="font-black text-xs text-slate-800 dark:text-slate-200 tracking-wider uppercase">
                      Jurnal Penyesuaian Saldo
                    </h3>
                    <p className="text-[9px] text-slate-400 font-bold uppercase tracking-tight">Audit komparasi saldo bank vs riil HP</p>
                  </div>
                </div>
                <span className="text-[9px] bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-400 px-2 py-0.5 rounded-full font-black uppercase">
                  Otomatis
                </span>
              </div>

              <div className="space-y-2.5">
                {/* 1. Modal Saldo Bank */}
                <div className="flex justify-between items-center p-2.5 bg-indigo-50/40 dark:bg-indigo-950/20 rounded-2xl border border-indigo-100/60 dark:border-indigo-900/30">
                  <div>
                    <p className="text-xs font-bold text-indigo-700 dark:text-indigo-400 uppercase tracking-tight">1. Modal Saldo Bank (Isi)</p>
                    <p className="text-[9px] text-slate-400 font-medium italic mt-0.5">Total setoran saldo bank hari ini</p>
                  </div>
                  <span className="font-black text-xs text-indigo-900 dark:text-white">
                    {formatRupiah(currentIsiBank)}
                  </span>
                </div>

                {/* 2. Penjualan Digital */}
                <div className="flex justify-between items-center p-2.5 bg-orange-50/40 dark:bg-orange-950/20 rounded-2xl border border-orange-100/60 dark:border-orange-900/30">
                  <div>
                    <p className="text-xs font-bold text-orange-700 dark:text-orange-400 uppercase tracking-tight">2. Penjualan Digital</p>
                    <p className="text-[9px] text-slate-400 font-medium italic mt-0.5">Saldo terpakai untuk transaksi digital</p>
                  </div>
                  <span className="font-black text-xs text-orange-600 dark:text-orange-400">-{formatRupiah(currentPenjualanDigital)}</span>
                </div>

                {/* 3. Sisa Saldo (Buku) */}
                <div className="flex justify-between items-center p-2.5 bg-blue-50/60 dark:bg-blue-950/30 rounded-2xl border-2 border-blue-100 dark:border-blue-900/50">
                  <div>
                    <p className="text-xs font-bold text-blue-700 dark:text-blue-400 uppercase tracking-tight">3. Sisa Saldo (Buku)</p>
                    <p className="text-[9px] text-slate-400 font-medium italic mt-0.5">Sisa saldo di bank secara catatan buku</p>
                  </div>
                  <span className="font-black text-xs text-blue-900 dark:text-white">{formatRupiah(currentSaldoBank)}</span>
                </div>

                {/* 4. Saldo Real App (HP) */}
                <div className="p-2.5 bg-emerald-50/40 dark:bg-emerald-950/20 rounded-2xl border border-emerald-100/60 dark:border-emerald-900/30">
                  <div className="flex justify-between items-center">
                    <div>
                      <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-tight">4. Saldo Real App (HP)</p>
                      <p className="text-[9px] text-slate-400 font-medium italic mt-0.5">Sisa saldo riil di aplikasi HP</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-xs text-emerald-600 dark:text-emerald-400">{formatRupiah(props.saldoReal)}</span>
                      {props.onUpdateSaldoReal && (
                        <button
                          onClick={() => setShowSaldoRealModal(true)}
                          className="px-2.5 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[10px] uppercase tracking-wider flex items-center gap-1 shadow-sm active:scale-95 transition-all"
                          title="Input Sisa Saldo M-Banking"
                        >
                          <i className="fa-solid fa-pen-to-square text-[9px]"></i>
                          <span>Update</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Selisih Verification Box */}
                {(() => {
                  const selisih = props.saldoReal - currentSaldoBank;

                  return (
                    <div className={cn(
                      "p-3.5 rounded-2xl flex justify-between items-center border-2 transition-all shadow-sm",
                      selisih === 0 ? "bg-emerald-600 border-emerald-400 text-white shadow-emerald-500/10" :
                        selisih > 0 ? "bg-blue-600 border-blue-400 text-white shadow-blue-500/10" : "bg-rose-600 border-rose-400 text-white shadow-rose-500/10"
                    )}>
                      <div>
                        <p className="text-xs font-black uppercase tracking-widest flex items-center gap-1.5 leading-none">
                          {selisih === 0 ? <><i className="fa-solid fa-circle-check"></i> KLOP / MATCH</> :
                            selisih > 0 ? <><i className="fa-solid fa-circle-exclamation"></i> SURPLUS</> :
                              <><i className="fa-solid fa-circle-xmark"></i> SELISIH</>}
                        </p>
                        <p className="text-[9px] opacity-90 font-bold italic mt-1 leading-tight">
                          {selisih === 0 ? 'Catatan sisa saldo HP & buku pas sempurna' :
                            selisih > 0 ? 'Saldo di HP surplus dibanding catatan buku' : 'Uang di bank riil kurang dari catatan'}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="font-black text-sm block">{selisih === 0 ? '✓ MATCH (Rp 0)' : formatRupiah(selisih)}</span>
                        {selisih !== 0 && <span className="text-[8px] font-black opacity-80 uppercase tracking-widest">Cek Kembali</span>}
                      </div>
                    </div>
                  );
                })()}
                {renderPerAppClosingBreakdown()}
              </div>
            </div>

            {/* Card 2: Ringkasan Penjualan Paket Data & QRIS */}
            {(totalUangKeseluruhan > 0 || totalQtyLaku > 0) && (
            <div
              onClick={() => setShowVoucherModal(true)}
              className="bg-white dark:bg-slate-800 rounded-3xl p-5 shadow-sm border border-slate-100 dark:border-slate-700/60 cursor-pointer hover:border-emerald-300 transition-colors"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <i className="fa-solid fa-box-open text-indigo-500 text-xs"></i>
                  <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    Paket Data &amp; QRIS
                  </h4>
                </div>
                <span className="text-[9px] font-bold text-slate-400 uppercase">Rekap Closing Shift ›</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-100/60 dark:border-blue-900/30">
                  <span className="text-[9px] font-black text-blue-600 dark:text-blue-400 uppercase block">Terjual</span>
                  <span className="text-base font-black text-slate-800 dark:text-white mt-0.5 block">{totalQtyLaku} <span className="text-[10px] text-slate-400 font-bold">pcs</span></span>
                </div>
                <div className="p-2.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100/60 dark:border-emerald-900/30">
                  <span className="text-[9px] font-black text-emerald-600 dark:text-emerald-400 uppercase block">Tunai Paket Data</span>
                  <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 mt-1 block truncate" title={formatRupiah(totalTunaiVoucher)}>
                    {formatRupiah(totalTunaiVoucher)}
                  </span>
                </div>
                <div className="p-2.5 rounded-2xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-100/60 dark:border-sky-900/30">
                  <span className="text-[9px] font-black text-sky-600 dark:text-sky-400 uppercase block">QRIS Non-Tunai</span>
                  <span className="text-xs font-black text-sky-600 dark:text-sky-400 mt-1 block truncate" title={formatRupiah(totalUangQris)}>
                    {formatRupiah(totalUangQris)}
                  </span>
                </div>
              </div>
            </div>
            )}

            {/* Card 2B: Ringkasan Penjualan POS Kasir */}
            {(posSummary.totalOmset > 0 || posSummary.totalTxCount > 0 || posSummary.totalQty > 0) && (
            <div
              onClick={() => setShowPosModal(true)}
              className="bg-white dark:bg-slate-800 rounded-3xl p-5 shadow-sm border border-slate-100 dark:border-slate-700/60 cursor-pointer hover:border-blue-300 transition-colors"
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <i className="fa-solid fa-store text-blue-600 text-xs"></i>
                  <h4 className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                    POS Kasir &amp; QRIS
                  </h4>
                </div>
                <span className="text-[9px] font-bold text-slate-400 uppercase">{posSummary.totalTxCount} Struk ›</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-100/60 dark:border-blue-900/30">
                  <span className="text-[9px] font-black text-blue-600 dark:text-blue-400 uppercase block">Terjual</span>
                  <span className="text-base font-black text-slate-800 dark:text-white mt-0.5 block">{posSummary.totalQty} <span className="text-[10px] text-slate-400 font-bold">pcs</span></span>
                </div>
                <div className="p-2.5 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-100/60 dark:border-emerald-900/30">
                  <span className="text-[9px] font-black text-emerald-600 dark:text-emerald-400 uppercase block">Tunai POS</span>
                  <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 mt-1 block truncate" title={formatRupiah(posSummary.totalCashAmount)}>
                    {formatRupiah(posSummary.totalCashAmount)}
                  </span>
                </div>
                <div className="p-2.5 rounded-2xl bg-sky-50/60 dark:bg-sky-950/20 border border-sky-100/60 dark:border-sky-900/30">
                  <span className="text-[9px] font-black text-sky-600 dark:text-sky-400 uppercase block">QRIS Non-Tunai</span>
                  <span className="text-xs font-black text-sky-600 dark:text-sky-400 mt-1 block truncate" title={formatRupiah(posSummary.totalQrisAmount)}>
                    {formatRupiah(posSummary.totalQrisAmount)}
                  </span>
                </div>
              </div>
            </div>
            )}

            {/* Card 3: Catatan Kasir */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-5 border border-slate-100 dark:border-slate-700/60 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <i className="fa-solid fa-pen-to-square text-amber-500 text-xs"></i>
                  <h4 className="text-xs font-black text-amber-800 dark:text-amber-500 uppercase tracking-widest">Catatan Kasir / Shift</h4>
                </div>
                {!isEditingCatatan && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleStartEditCatatan}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 text-[10px] font-bold border border-amber-200/60 transition-all cursor-pointer"
                      title="Tulis Catatan"
                    >
                      <i className="fa-solid fa-plus text-[9px]"></i>
                      <span>Tulis</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStartEditCatatan}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 text-[10px] font-bold border border-amber-200/60 transition-all cursor-pointer"
                      title="Edit Catatan"
                    >
                      <i className="fa-solid fa-pen text-[9px]"></i>
                      <span>Edit</span>
                    </button>
                  </div>
                )}
              </div>

              {isEditingCatatan ? (
                <div className="space-y-2 animate-in fade-in duration-150">
                  <textarea
                    autoFocus
                    value={tempCatatan}
                    onChange={(e) => setTempCatatan(e.target.value)}
                    placeholder="Tulis pesan, kendala serah terima, atau keterangan tambahan untuk owner di sini..."
                    className="w-full bg-slate-50 dark:bg-slate-900 border-2 border-amber-400 dark:border-amber-600 rounded-2xl p-3 text-xs font-medium text-slate-700 dark:text-slate-300 outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-400 resize-none min-h-[75px]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleCancelCatatan}
                      className="px-3 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-bold text-xs transition-all cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveCatatan}
                      className="px-3.5 py-1 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-xs transition-all cursor-pointer flex items-center gap-1"
                    >
                      <i className="fa-solid fa-check text-[10px]"></i>
                      Simpan
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  {catatanKasir.trim() ? (
                    <div className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-3 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed select-text">
                      {catatanKasir}
                    </div>
                  ) : (
                    <div className="w-full bg-slate-50/60 dark:bg-slate-900/40 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-3 text-xs text-slate-400 italic min-h-[50px] flex items-center select-none">
                      <span>Belum ada catatan untuk shift ini...</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* MODAL UPDATE SALDO REAL APLIKASI (PC View) */}
        {renderSaldoRealModal()}

        {/* MODAL TIMELINE AUDIT SERAH TERIMA SHIFT (PC View) */}
        {showAuditModal && (
          <div className="fixed inset-0 z-[160] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md animate-in fade-in duration-200">
            <div className="bg-white dark:bg-slate-900 rounded-[2rem] max-w-xl w-full shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[85vh]">
              {/* Header Modal */}
              <div className="p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between border-b border-slate-800">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-600/30">
                    <i className="fa-solid fa-clipboard-check text-lg"></i>
                  </div>
                  <div>
                    <h3 className="text-sm font-black uppercase tracking-wider text-white">Timeline Audit Serah Terima Shift</h3>
                    <p className="text-slate-300 text-[10px] font-medium">Rekap Kronologis Closing Kasir A ➔ Saldo Awal Kasir B</p>
                  </div>
                </div>
                <button
                  onClick={() => setShowAuditModal(false)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all"
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              {/* Content List */}
              <div className="p-4 overflow-y-auto flex-1 space-y-3 custom-scrollbar">
                {auditShiftPairs.length === 0 ? (
                  <div className="py-12 text-center text-slate-400">
                    <i className="fa-solid fa-folder-open text-4xl mb-2 opacity-50"></i>
                    <p className="text-xs font-bold uppercase tracking-wider">Belum ada riwayat closing/serah terima shift</p>
                  </div>
                ) : (
                  auditShiftPairs.map((pair, idx) => {
                    const isDiscrepancy = pair.selisih !== 0 && pair.kasirOpening !== 'Shift Selanjutnya'

                    return (
                      <div
                        key={pair.id + '-' + idx}
                        className={cn(
                          "p-4 rounded-2xl border transition-all space-y-3",
                          isDiscrepancy
                            ? "bg-rose-50/60 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 shadow-sm"
                            : "bg-slate-50 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-700/80"
                        )}
                      >
                        {/* Top Header Row */}
                        <div className="flex justify-between items-center pb-2 border-b border-slate-200/60 dark:border-slate-700/60">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                              <i className="fa-regular fa-calendar-check mr-1"></i> {pair.dateStr} • {pair.timeStr}
                            </span>
                            {pair.isOperan ? (
                              <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 text-[8px] font-black uppercase">
                                Auto Operan
                              </span>
                            ) : pair.kasirOpening !== 'Shift Selanjutnya' ? (
                              <span className="px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 text-[8px] font-black uppercase">
                                Tulis Sendiri
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[8px] font-black uppercase">
                                Menunggu Serah Terima
                              </span>
                            )}
                          </div>

                          {isDiscrepancy ? (
                            <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[9px] font-black uppercase tracking-wider shadow-sm flex items-center gap-1">
                              <i className="fa-solid fa-triangle-exclamation"></i> Selisih {formatRupiah(pair.selisih)}
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[9px] font-black uppercase tracking-wider shadow-sm flex items-center gap-1">
                              <i className="fa-solid fa-circle-check"></i> KLOP / MATCH
                            </span>
                          )}
                        </div>

                        {/* Main Handover Flow */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1">
                          {/* Kasir Penyerah (Closing) */}
                          <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200/70 dark:border-slate-700">
                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                              Shift Penyerah (Closing)
                            </span>
                            <p className="text-xs font-black text-slate-800 dark:text-white flex items-center gap-1.5">
                              <i className="fa-solid fa-user-minus text-rose-500"></i>
                              {pair.kasirClosing}
                            </p>
                            <p className="text-sm font-black text-emerald-600 mt-1">
                              {formatRupiah(pair.saldoClosing)}
                            </p>
                          </div>

                          {/* Kasir Penerima (Saldo Awal) */}
                          <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200/70 dark:border-slate-700">
                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                              Shift Penerima (Saldo Awal)
                            </span>
                            <p className="text-xs font-black text-slate-800 dark:text-white flex items-center gap-1.5">
                              <i className="fa-solid fa-user-plus text-blue-500"></i>
                              {pair.kasirOpening}
                            </p>
                            <p className="text-sm font-black text-blue-600 mt-1">
                              {pair.kasirOpening === 'Shift Selanjutnya' ? 'Menunggu Konfirmasi' : formatRupiah(pair.saldoOpening)}
                            </p>
                          </div>
                        </div>

                        {/* Details Items if any */}
                        {pair.details.length > 0 && (
                          <div className="pt-2 border-t border-slate-200/40 dark:border-slate-700/40">
                            <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest block mb-1">Rincian Saldo Real HP:</span>
                            <div className="flex flex-wrap gap-1.5">
                              {pair.details.map((d, i) => (
                                <span key={i} className="px-2 py-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-700/70 text-slate-700 dark:text-slate-300 text-[9px] font-bold">
                                  {d}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )
                  })
                )}
              </div>

              {/* Footer Modal */}
              <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                  Total Record: {auditShiftPairs.length} Shift
                </span>
                <button
                  onClick={() => setShowAuditModal(false)}
                  className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}

        {/* BOTTOM SHEET / MODAL: PILIH KASIR PENERIMA (PC View) */}
        {showKasirPenerimaSheet && (
          <div className="fixed inset-0 z-[280] flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowKasirPenerimaSheet(false)}></div>
            <div className="bg-white dark:bg-slate-800 w-full max-w-md rounded-[2rem] shadow-2xl relative z-10 overflow-hidden animate-in zoom-in-95 duration-200">
              <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-white dark:bg-slate-800">
                <div>
                  <h3 className="font-black text-[13px] uppercase tracking-widest text-slate-800 dark:text-white">Pilih Kasir Penerima</h3>
                  <p className="text-[9px] text-slate-500 font-bold mt-0.5 uppercase tracking-wider">Shift Selanjutnya</p>
                </div>
                <button
                  onClick={() => setShowKasirPenerimaSheet(false)}
                  className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 transition-colors"
                >
                  <i className="fa-solid fa-xmark text-sm text-slate-600 dark:text-slate-300"></i>
                </button>
              </div>
              <div className="p-4 max-h-[60vh] overflow-y-auto space-y-2 custom-scrollbar">
                {Object.entries(props.kasirList || {})
                  .filter(([username, data]: [string, any]) => username.toLowerCase() !== 'owner' && (data.role || '').toLowerCase() !== 'owner')
                  .map(([username, data]: [string, any]) => {
                    const isSelected = targetKasirId === username;
                    const kasirName = data.name || username;
                    return (
                      <button
                        key={username}
                        onClick={() => {
                          setTargetKasirId(username);
                          setTimeout(() => setShowKasirPenerimaSheet(false), 200);
                        }}
                        className={cn(
                          "w-full flex items-center gap-4 p-3 rounded-2xl border transition-all active:scale-[0.98]",
                          isSelected
                            ? "bg-blue-50 dark:bg-blue-900/20 border-blue-300 shadow-sm"
                            : "bg-white dark:bg-slate-800 border-slate-100 dark:border-slate-700 hover:border-blue-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                        )}
                      >
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white text-sm font-black shadow-sm">
                          {kasirName.charAt(0).toUpperCase()}
                        </div>
                        <div className="text-left flex-1">
                          <p className="text-xs font-black text-slate-800 dark:text-white uppercase">{kasirName}</p>
                          <p className="text-[10px] text-slate-400 font-bold">{data.role || 'Kasir'}</p>
                        </div>
                        {isSelected && (
                          <i className="fa-solid fa-circle-check text-blue-600 text-base"></i>
                        )}
                      </button>
                    );
                  })}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div id="laporan-content" className={cn("page-view hide-scrollbar bg-gray-50/50", props.active && "active")}>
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
      />

      <div className="mx-1.5 mb-4 mt-[-1.25rem] relative z-[40]">
        <div className="bg-gradient-to-r from-[#004A8B] to-[#0069BA] rounded-t-[1.5rem] rounded-b-[2rem] shadow-lg border-[2px] border-white p-3.5 overflow-hidden relative flex flex-col gap-3.5">

          {/* TOP ROW */}
          <div className="flex items-center justify-between gap-2 relative">
            <div className="flex-1 min-w-0">
              <h2 className="text-[17px] font-black text-white leading-none truncate mb-1.5">Rekapitulasi</h2>
              <p className="text-[11px] text-white/90 truncate">Arus kas & laba</p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => setShowAuditModal(true)}
                className={cn(
                  "border border-white/30 bg-white/10 text-white rounded-full py-1.5 px-2.5 flex items-center justify-center gap-1.5 font-bold text-[9px] shadow-sm active:scale-95 transition",
                  auditDiscrepancies.length > 0 ? "bg-rose-500 border-rose-500 animate-pulse" : ""
                )}
              >
                <i className="fa-solid fa-clipboard-check text-[10px] text-white/90"></i>
                <span>AUDIT SHIFT</span>
                {auditDiscrepancies.length > 0 && (
                  <span className="w-3.5 h-3.5 rounded-full bg-white text-rose-600 text-[8px] font-black flex items-center justify-center ml-0.5">
                    {auditDiscrepancies.length}
                  </span>
                )}
              </button>

              <button
                id="laporan-share-action"
                onClick={() => setShowShareMenu(!showShareMenu)}
                disabled={isSharing}
                className="border border-white/30 bg-white/10 text-white rounded-full py-1.5 px-2.5 flex items-center justify-center gap-1.5 font-bold text-[9px] shadow-sm active:scale-95 transition"
              >
                <span>BAGIKAN</span>
                {isSharing ? <i className="fa-solid fa-circle-notch fa-spin text-white/90 text-[10px]"></i> : <i className="fa-solid fa-share-nodes text-white/90 text-[10px]"></i>}
              </button>

              <div className="w-7 h-7 rounded-full border border-white/30 bg-white/10 flex items-center justify-center shrink-0 shadow-sm">
                <i className="fa-solid fa-chart-line text-[11px] text-white/90"></i>
              </div>
            </div>
          </div>

          {/* Share Menu Dropdown */}
          {showShareMenu && (
            <div className="absolute right-2 top-12 w-[180px] bg-white rounded-2xl shadow-xl border border-emerald-100/50 overflow-hidden z-50">
              <button onClick={() => handleShare('download-pdf')} className="w-full text-left px-4 py-3 text-[11px] font-black text-gray-700 hover:bg-emerald-50 flex items-center gap-3 border-b border-gray-50 transition-colors">
                <i className="fa-solid fa-download text-emerald-500 w-4 text-center text-sm"></i> Download PDF
              </button>
              <button onClick={() => handleShare('share-pdf')} className="w-full text-left px-4 py-3 text-[11px] font-black text-gray-700 hover:bg-emerald-50 flex items-center gap-3 border-b border-gray-50 transition-colors">
                <i className="fa-solid fa-file-pdf text-red-500 w-4 text-center text-sm"></i> Share PDF
              </button>
              <button onClick={() => handleShare('share-wa-text')} className="w-full text-left px-4 py-3 text-[11px] font-black text-gray-700 hover:bg-emerald-50 flex items-center gap-3 border-b border-gray-50 transition-colors">
                <i className="fa-brands fa-whatsapp text-green-500 w-4 text-center text-sm"></i> Share WA Teks
              </button>
              <button onClick={() => handleShare('share-excel')} className="w-full text-left px-4 py-3 text-[11px] font-black text-gray-700 hover:bg-emerald-50 flex items-center gap-3 transition-colors">
                <i className="fa-solid fa-file-excel text-green-600 w-4 text-center text-sm"></i> Share Excel
              </button>
            </div>
          )}

          {/* DATE SELECTOR ROW */}
          <div className="bg-white/10 p-1.5 rounded-[1.25rem] border border-white/20 flex items-center justify-between gap-2 pl-3">
            <span className="text-[10px] font-bold text-white uppercase tracking-wider flex-shrink-0 flex items-center gap-1.5">
              <i className="fa-solid fa-calendar-day text-[11px]"></i> TANGGAL LAPORAN:
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  if (!props.filterTanggal) return;
                  const d = new Date(props.filterTanggal);
                  if (!isNaN(d.getTime())) {
                    d.setDate(d.getDate() - 1);
                    props.setFilterTanggal(d.toISOString().split('T')[0]);
                  }
                }}
                className="w-7 h-7 shrink-0 rounded-full bg-white/20 border border-white/10 flex items-center justify-center text-white hover:bg-white/30 transition-all active:scale-95"
              >
                <i className="fa-solid fa-chevron-left text-[9px]"></i>
              </button>

              <div className="relative">
                <div className="bg-white text-[#0069BA] text-[11px] font-black rounded-full pl-3 pr-7 py-1.5 shadow-sm flex items-center justify-center min-w-[85px]">
                  {(() => {
                    if (!props.filterTanggal) return '';
                    const parts = props.filterTanggal.split('-');
                    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
                    return props.filterTanggal;
                  })()}
                </div>
                <input
                  type="date"
                  value={props.filterTanggal}
                  onChange={(e) => props.setFilterTanggal(e.target.value)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <i className="fa-solid fa-chevron-down absolute right-2.5 top-1/2 -translate-y-1/2 text-[9px] text-[#0069BA] pointer-events-none"></i>
              </div>

              <button
                onClick={() => {
                  if (!props.filterTanggal) return;
                  const d = new Date(props.filterTanggal);
                  if (!isNaN(d.getTime())) {
                    d.setDate(d.getDate() + 1);
                    props.setFilterTanggal(d.toISOString().split('T')[0]);
                  }
                }}
                className="w-7 h-7 shrink-0 rounded-full bg-white/20 border border-white/10 flex items-center justify-center text-white hover:bg-white/30 transition-all active:scale-95"
              >
                <i className="fa-solid fa-chevron-right text-[9px]"></i>
              </button>
            </div>
          </div>

        </div>

        {props.kasirRole === 'owner' && (
          <div className="mt-2.5 grid grid-cols-2 gap-2 mx-0.5">
            {/* Kolom 1: Filter per Toko */}
            <div className="bg-white shadow-sm p-2.5 rounded-[1.25rem] border border-blue-100 flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                <i className="fa-solid fa-store text-[10px]"></i>
              </div>
              <div className="relative flex-1 min-w-0">
                <span className="block text-[8px] font-black text-slate-400 uppercase tracking-wider leading-none mb-0.5">Toko / Cabang</span>
                <select
                  value={currentStoreId}
                  onChange={(e) => handleStoreChange(e.target.value)}
                  className="w-full bg-transparent text-blue-700 text-[10px] font-black outline-none border-none cursor-pointer appearance-none pr-3.5 truncate font-sans"
                >
                  <option value="all" className="text-slate-800 font-bold">Semua Toko</option>
                  {availableStores.map(s => (
                    <option key={s.id} value={s.id} className="text-slate-800 font-bold">{s.name}</option>
                  ))}
                </select>
                <i className="fa-solid fa-chevron-down absolute right-0 top-1/2 -translate-y-1/2 text-[8px] text-blue-500 pointer-events-none"></i>
              </div>
            </div>

            {/* Kolom 2: Filter per Kasir */}
            <div className="bg-white shadow-sm p-2.5 rounded-[1.25rem] border border-blue-100 flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <i className="fa-solid fa-user-tie text-[10px]"></i>
              </div>
              <div className="relative flex-1 min-w-0">
                <span className="block text-[8px] font-black text-slate-400 uppercase tracking-wider leading-none mb-0.5">Pantau Kasir</span>
                <select
                  value={props.filterKasir || 'Semua'}
                  onChange={(e) => props.setFilterKasir && props.setFilterKasir(e.target.value)}
                  className="w-full bg-transparent text-blue-700 text-[10px] font-black outline-none border-none cursor-pointer appearance-none pr-3.5 truncate font-sans"
                >
                  <option value="Semua" className="text-slate-800 font-bold">Semua Kasir</option>
                  {currentCashierOptions.map(c => (
                    <option key={c.id} value={c.id} className="text-slate-800 font-bold">{c.name}</option>
                  ))}
                </select>
                <i className="fa-solid fa-chevron-down absolute right-0 top-1/2 -translate-y-1/2 text-[8px] text-blue-500 pointer-events-none"></i>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="px-1.5 pb-5 space-y-2.5">
        {/* BANNER NOTIFIKASI AUDIT SERAH TERIMA SHIFT */}
        {auditDiscrepancies.length > 0 && !isAuditBannerDismissed && (
          <div className="p-3.5 bg-gradient-to-r from-rose-50 to-orange-50 dark:from-rose-950/40 dark:to-orange-950/40 border-2 border-rose-300 dark:border-rose-800 rounded-2xl shadow-sm flex items-center justify-between gap-3 animate-in fade-in duration-300">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-rose-600/30">
                <i className="fa-solid fa-triangle-exclamation text-base"></i>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-black text-rose-900 dark:text-rose-200 uppercase tracking-wider flex items-center gap-1">
                    <i className="fa-solid fa-triangle-exclamation"></i> Peringatan Audit Shift
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-black">
                    {auditDiscrepancies.length} Selisih
                  </span>
                </div>
                {!isAuditBannerMinimized && (
                  <p className="text-[10px] font-bold text-rose-700 dark:text-rose-300 mt-0.5">
                    Ditemukan selisih input antara Saldo Closing Penyerah & Saldo Awal Shift Penerima!
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setShowAuditModal(true)}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-[10px] font-black uppercase tracking-wider shadow-md active:scale-95 transition-all cursor-pointer"
              >
                Cek Audit
              </button>

              {/* Controls _ and X */}
              <div className="flex items-center gap-1">
                <button
                  onClick={() => {
                    const next = !isAuditBannerMinimized
                    setIsAuditBannerMinimized(next)
                    localStorage.setItem('alphaPro_audit_banner_minimized', String(next))
                  }}
                  title={isAuditBannerMinimized ? "Perbesar (Expand)" : "Minimize"}
                  className="w-6 h-6 rounded-lg bg-rose-200 dark:bg-rose-900/60 hover:bg-rose-300 text-rose-900 dark:text-white font-black text-[11px] flex items-center justify-center active:scale-90 transition-all cursor-pointer"
                >
                  <i className={isAuditBannerMinimized ? "fa-solid fa-plus" : "fa-solid fa-minus"}></i>
                </button>
                <button
                  onClick={() => {
                    setIsAuditBannerDismissed(true)
                    localStorage.setItem('alphaPro_audit_banner_dismissed', 'true')
                  }}
                  title="Tutup Notifikasi"
                  className="w-6 h-6 rounded-lg bg-rose-200 dark:bg-rose-900/60 hover:bg-rose-600 hover:text-white text-rose-900 dark:text-white font-black text-xs flex items-center justify-center active:scale-90 transition-all cursor-pointer"
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          {/* Baris 1 Kiri: Saldo Bank */}
          <div className="bg-gradient-to-br from-blue-500 to-indigo-600 p-3 rounded-2xl shadow-md relative overflow-hidden flex flex-col justify-between">
            <div className="absolute -right-4 -top-4 w-16 h-16 bg-white/10 rounded-full blur-xl"></div>
            <div>
              <p className="text-[9px] text-white/90 font-bold uppercase tracking-widest leading-tight mb-0.5"><i className="fa-solid fa-building-columns mr-1"></i>Saldo Bank</p>
              <p className="text-sm sm:text-base font-black text-white drop-shadow-sm truncate">{formatRupiah(currentSaldoBank)}</p>
            </div>
            <p className="text-[7.5px] text-blue-100 font-medium leading-tight mt-1.5 opacity-80">Total seluruh uang di rekening bank</p>
          </div>

          {/* Baris 1 Kanan: Saldo Laci Kasir */}
          <div className="bg-slate-900 dark:bg-slate-950 p-3 rounded-2xl shadow-md relative overflow-hidden flex flex-col justify-between">
            <div>
              <p className="text-[9px] text-slate-300 font-bold uppercase tracking-widest leading-tight mb-0.5">Saldo Laci Kasir</p>
              <p className="text-sm sm:text-base font-black text-emerald-400 drop-shadow-sm truncate">{formatRupiah(currentTotalSaldoKas)}</p>
            </div>
            <p className="text-[7.5px] text-slate-400 font-medium leading-tight mt-1.5">Total semua uang cash di laci kasir</p>
          </div>

          {/* Kartu Penjualan Pintar: Hanya muncul bila ada nominal / transaksi */}
          {(() => {
            const hasDigital = currentTotalSaldoKasLama > 0;
            const hasPaketData = totalUangKeseluruhan > 0 || totalQtyLaku > 0;
            const hasPosKasir = posSummary.totalOmset > 0 || posSummary.totalTxCount > 0 || posSummary.totalQty > 0;

            const activeCards: Array<{ key: string; render: (isFullSpan: boolean) => React.ReactNode }> = [];

            if (hasDigital) {
              activeCards.push({
                key: 'digital',
                render: (isFullSpan) => (
                  <div
                    key="digital"
                    className={cn(
                      "bg-gradient-to-br from-indigo-500 to-purple-600 p-3 rounded-2xl shadow-md relative overflow-hidden flex flex-col justify-between",
                      isFullSpan && "col-span-2"
                    )}
                  >
                    <div>
                      <p className="text-[9px] text-white/90 font-bold uppercase tracking-widest leading-tight mb-0.5">Penjualan Digital</p>
                      <p className="text-sm sm:text-base font-black text-white drop-shadow-sm truncate">{formatRupiah(currentTotalSaldoKasLama)}</p>
                    </div>
                    <p className="text-[7.5px] text-indigo-100 font-medium leading-tight mt-1.5 opacity-80">Transfer, e-wallet, pulsa, aksesoris, dll</p>
                  </div>
                )
              });
            }

            if (hasPaketData) {
              activeCards.push({
                key: 'paket-data',
                render: (isFullSpan) => (
                  <div
                    key="paket-data"
                    onClick={() => setShowVoucherModal(true)}
                    className={cn(
                      "bg-gradient-to-br from-emerald-500 to-green-600 p-3 rounded-2xl shadow-md relative overflow-hidden cursor-pointer hover:opacity-90 transition-all",
                      isFullSpan ? "col-span-2 flex items-center justify-between gap-2" : "flex flex-col justify-between"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between">
                        <p className="text-[9px] text-white/90 font-bold uppercase tracking-widest leading-tight mb-0.5">Penjualan Paket Data</p>
                        {!isFullSpan && (
                          <span className="bg-white/25 rounded-full w-4 h-4 flex items-center justify-center shrink-0 ml-1">
                            <i className="fa-solid fa-chevron-right text-white text-[7px]"></i>
                          </span>
                        )}
                      </div>
                      <p className="text-sm sm:text-base font-black text-white drop-shadow-sm truncate">{formatRupiah(totalUangKeseluruhan)}</p>
                      <p className="text-[7.5px] text-emerald-100 font-medium leading-tight mt-1 opacity-90">
                        {isFullSpan
                          ? `Total pendapatan cash & qris paket data (${totalQtyLaku} pcs)`
                          : `Tunai: ${formatRupiah(totalTunaiVoucher)} • QRIS: ${formatRupiah(totalUangQris)}`}
                      </p>
                    </div>
                    {isFullSpan && (
                      <div className="text-right shrink-0 flex items-center gap-2">
                        <div className="text-[8.5px] font-bold text-white/95 space-y-0.5">
                          <p>Tunai: {formatRupiah(totalTunaiVoucher)}</p>
                          <p>QRIS: {formatRupiah(totalUangQris)}</p>
                        </div>
                        <span className="bg-white/25 rounded-full w-5 h-5 flex items-center justify-center shrink-0">
                          <i className="fa-solid fa-chevron-right text-white text-[8px]"></i>
                        </span>
                      </div>
                    )}
                  </div>
                )
              });
            }

            if (hasPosKasir) {
              activeCards.push({
                key: 'pos-kasir',
                render: (isFullSpan) => (
                  <div
                    key="pos-kasir"
                    onClick={() => setShowPosModal(true)}
                    className={cn(
                      "bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 p-3 rounded-2xl shadow-md relative overflow-hidden cursor-pointer hover:opacity-95 transition-all",
                      isFullSpan ? "col-span-2 flex items-center justify-between gap-2" : "flex flex-col justify-between"
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between">
                        <p className="text-[9px] text-white/90 font-bold uppercase tracking-widest leading-tight mb-0.5">
                          <i className="fa-solid fa-store mr-1"></i>Penjualan POS Kasir
                        </p>
                        {!isFullSpan && (
                          <span className="bg-white/25 rounded-full w-4 h-4 flex items-center justify-center shrink-0 ml-1">
                            <i className="fa-solid fa-chevron-right text-white text-[7px]"></i>
                          </span>
                        )}
                      </div>
                      <p className="text-sm sm:text-base font-black text-white drop-shadow-sm truncate">{formatRupiah(posSummary.totalOmset)}</p>
                      <p className="text-[7.5px] text-sky-100 font-medium leading-tight mt-1 opacity-90">
                        {isFullSpan
                          ? `Total pendapatan cash & qris POS Kasir (${posSummary.totalTxCount} struk • ${posSummary.totalQty} item)`
                          : `Tunai: ${formatRupiah(posSummary.totalCashAmount)} • QRIS: ${formatRupiah(posSummary.totalQrisAmount)}`}
                      </p>
                    </div>
                    {isFullSpan && (
                      <div className="text-right shrink-0 flex items-center gap-2">
                        <div className="text-[8.5px] font-bold text-white/95 space-y-0.5">
                          <p>Tunai: {formatRupiah(posSummary.totalCashAmount)}</p>
                          <p>QRIS: {formatRupiah(posSummary.totalQrisAmount)}</p>
                        </div>
                        <span className="bg-white/25 rounded-full w-5 h-5 flex items-center justify-center shrink-0">
                          <i className="fa-solid fa-chevron-right text-white text-[8px]"></i>
                        </span>
                      </div>
                    )}
                  </div>
                )
              });
            }

            if (activeCards.length === 0) return null;

            return activeCards.map((card, idx) => {
              const isOddTotal = activeCards.length % 2 === 1;
              const isLast = idx === activeCards.length - 1;
              return card.render(isOddTotal && isLast);
            });
          })()}
        </div>

        {/* 4 RINGKASAN HARIAN */}
        <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/60 rounded-3xl p-2 shadow-sm">
          <div className="grid grid-cols-4 divide-x divide-slate-100 dark:divide-slate-700/60">
            {/* 1. TRX HARI INI */}
            <div className="flex flex-col justify-start items-center text-center px-0.5 pb-1">
              <span className="text-[8px] font-black uppercase tracking-tight text-blue-600 dark:text-blue-400 mt-1 leading-tight whitespace-nowrap">TRX HARI INI</span>
              <span className="text-sm font-black text-slate-800 dark:text-white my-1 leading-none">{currentTxCount}</span>
              <span className="text-[7.5px] font-medium text-slate-400 dark:text-slate-500 leading-tight">Jml Trx</span>
              <div className="mt-auto pt-1">{renderDelta(currentTxCount, yesterdayStats?.txCount, false)}</div>
            </div>

            {/* 2. ADMIN / LABA */}
            <div className="flex flex-col justify-start items-center text-center px-0.5 pb-1 w-full overflow-hidden">
              <span className="text-[8px] font-black uppercase tracking-tight text-emerald-600 dark:text-emerald-400 mt-1 leading-tight whitespace-nowrap">ADMIN / LABA</span>
              <span className="text-[10.5px] sm:text-xs font-black text-emerald-600 dark:text-emerald-400 my-1 leading-none w-full text-center tracking-tighter" title={formatRupiah(currentTotalAdmin)} style={{ wordBreak: 'break-word', hyphens: 'auto' }}>{formatRupiah(currentTotalAdmin)}</span>
              <span className="text-[7.5px] font-medium text-slate-400 dark:text-slate-500 leading-tight">Fee & Laba</span>
              <div className="mt-auto pt-1">{renderDelta(currentTotalAdmin, yesterdayStats?.admin, true)}</div>
            </div>

            {/* 3. UANG MASUK */}
            <div className="flex flex-col justify-start items-center text-center px-0.5 pb-1 w-full overflow-hidden">
              <span className="text-[8px] font-black uppercase tracking-tight text-indigo-600 dark:text-indigo-400 mt-1 leading-tight whitespace-nowrap">UANG MASUK</span>
              <span className="text-[10.5px] sm:text-xs font-black text-indigo-600 dark:text-indigo-400 my-1 leading-none w-full text-center tracking-tighter" title={formatRupiah(currentUangMasuk)} style={{ wordBreak: 'break-word', hyphens: 'auto' }}>{formatRupiah(currentUangMasuk)}</span>
              <span className="text-[7.5px] font-medium text-slate-400 dark:text-slate-500 leading-tight">Penjualan</span>
              <div className="mt-auto pt-1">{renderDelta(currentUangMasuk, yesterdayStats?.uangMasuk, true)}</div>
            </div>

            {/* 4. TARIK TUNAI */}
            <div className="flex flex-col justify-start items-center text-center px-0.5 pb-1 w-full overflow-hidden">
              <span className="text-[8px] font-black uppercase tracking-tight text-rose-600 dark:text-rose-400 mt-1 leading-tight whitespace-nowrap">TARIK TUNAI</span>
              <span className="text-[10.5px] sm:text-xs font-black text-rose-600 dark:text-rose-400 my-1 leading-none w-full text-center tracking-tighter" title={formatRupiah(currentTotalTarik)} style={{ wordBreak: 'break-word', hyphens: 'auto' }}>{formatRupiah(currentTotalTarik)}</span>
              <span className="text-[7.5px] font-medium text-slate-400 dark:text-slate-500 leading-tight">Laci keluar</span>
              <div className="mt-auto pt-1">{renderDelta(currentTotalTarik, yesterdayStats?.tarik, true)}</div>
            </div>
          </div>
        </div>

        {/* KAS MASUK & KELUAR BLOCK */}
        <div className="bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700/60 rounded-3xl overflow-hidden shadow-sm">
          {/* Header */}
          <div className="bg-gradient-to-r from-emerald-700 to-teal-700 px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                <i className="fa-solid fa-right-left text-white text-xs"></i>
              </div>
              <div>
                <p className="text-xs font-black text-white uppercase tracking-widest">ARUS KAS MASUK &amp; KAS KELUAR</p>
                <p className="text-[9px] text-emerald-100 font-medium">Rincian kas masuk tunai, non tunai &amp; kas keluar hari ini</p>
              </div>
            </div>
            <button
              onClick={() => { setKasDetailFilter('all'); setShowKasDetailModal(true); }}
              className="flex items-center gap-1.5 bg-white/20 hover:bg-white/30 transition-colors px-3 py-1.5 rounded-full"
            >
              <span className="text-[10px] font-black text-white">Lihat Detail</span>
              <i className="fa-solid fa-chevron-right text-white text-[8px]"></i>
            </button>
          </div>

          {/* 3 Kolom — hanya judul + nominal */}
          <div className="grid grid-cols-3 divide-x divide-slate-100 dark:divide-slate-700/60 p-3">
            {/* Kas Masuk */}
            <div
              onClick={() => { setKasDetailFilter('masuk'); setShowKasDetailModal(true); }}
              className="flex flex-col gap-1 px-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50 rounded-xl transition-colors py-1"
            >
              <p className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Kas Masuk</p>
              <p className="text-sm font-black text-emerald-500">{formatRupiah(currentUangMasuk + totalTunaiVoucher + posSummary.totalCashAmount)}</p>
            </div>
            {/* Kas Keluar */}
            <div
              onClick={() => { setKasDetailFilter('keluar'); setShowKasDetailModal(true); }}
              className="flex flex-col gap-1 px-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50 rounded-xl transition-colors py-1"
            >
              <p className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Kas Keluar</p>
              <p className="text-sm font-black text-rose-500">{formatRupiah(currentTotalTarik)}</p>
            </div>
            {/* Kas Masuk Non Tunai */}
            <div
              onClick={() => { setKasDetailFilter('lainnya'); setShowKasDetailModal(true); }}
              className="flex flex-col gap-1 px-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50 rounded-xl transition-colors py-1"
            >
              <p className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Kas Non Tunai</p>
              <p className="text-sm font-black text-violet-500">{formatRupiah(totalKhusus + totalNonTunai + totalAdminDalam + totalUangQris + posSummary.totalQrisAmount)}</p>
            </div>
          </div>
        </div>

        <div className="bg-white border border-gray-100 rounded-[2rem] p-4 shadow-xl shadow-gray-200/50">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-black text-xs text-gray-800 tracking-widest uppercase flex items-center gap-2">
              <i className="fa-solid fa-chart-pie text-indigo-500 text-sm"></i> Rekap per Kategori
            </h3>
            <span className="text-[10px] font-black text-indigo-400 bg-indigo-50 px-2 py-1 rounded-lg uppercase tracking-tighter">Otomatis</span>
          </div>
          <div className="overflow-x-auto hide-scrollbar">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-400 border-b border-gray-50">
                  <th className="pb-2 font-black uppercase text-[10px] tracking-widest opacity-80">Kategori</th>
                  <th className="pb-2 font-black uppercase text-[10px] tracking-widest opacity-80 text-center">Qty</th>
                  <th className="pb-2 font-black uppercase text-[10px] tracking-widest opacity-80">Nominal</th>
                  <th className="pb-2 font-black uppercase text-[10px] tracking-widest opacity-80 text-right">Laba</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 text-gray-700">
                {categoryBreakdown.map(item => (
                  <tr key={item.key} className="group hover:bg-gray-50/80 transition-all">
                    <td className="py-1 pr-2">
                      <span className={cn("px-2 py-0.5 rounded-xl text-xs font-black whitespace-nowrap inline-block", item.printColor)}>
                        {item.label}
                      </span>
                    </td>
                    <td className="py-1 font-bold text-gray-500 text-center text-xs">{item.txs.length}</td>
                    <td className="py-1 font-black text-gray-800 text-xs">{formatRupiah(item.nominal)}</td>
                    <td className="py-1 font-black text-emerald-600 text-right text-xs">{formatRupiah(item.adminFee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* JURNAL PENYESUAIAN SALDO BLOCK */}
        <div className="mt-4 flex flex-col gap-2 relative w-full overflow-hidden">

          {/* Header Block */}
          <div className="bg-gradient-to-r from-[#004bb8] to-[#0073e6] rounded-2xl p-4 flex items-center justify-between shadow-lg relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-full opacity-20 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-white via-transparent to-transparent"></div>
            <div className="flex items-center gap-3 relative z-10">
              <div className="w-10 h-10 border border-white/30 rounded-xl flex items-center justify-center bg-white/10 backdrop-blur-sm shadow-inner">
                <i className="fa-solid fa-scale-balanced text-white text-xl"></i>
              </div>
              <div>
                <h3 className="text-white font-black text-[15px] sm:text-base uppercase tracking-tight leading-none mb-1 shadow-sm">Jurnal Penyesuaian</h3>
                <p className="text-blue-100/90 text-[10px] sm:text-xs">Sinkronisasi saldo aplikasi & fisik</p>
              </div>
            </div>
            <div className="relative z-10 border border-white/30 rounded-full px-2.5 py-1.5 flex items-center gap-1.5 bg-white/10 backdrop-blur-sm cursor-default hover:bg-white/20 transition-colors">
              <i className="fa-solid fa-arrows-rotate text-white text-[10px]"></i>
              <span className="text-white text-[9px] font-black uppercase tracking-widest">Otomatis</span>
            </div>
          </div>

          {/* Row 1 */}
          <div className="grid grid-cols-2 gap-2 mt-1">
            {/* Saldo Masuk Card */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl p-3 border-l-4 border-l-emerald-500 shadow-sm relative overflow-hidden flex flex-col justify-center border-t border-r border-b border-slate-100 dark:border-slate-700/50">
              <div className="absolute top-3 right-3 w-6 h-6 rounded-full bg-emerald-50 dark:bg-emerald-500/10 flex items-center justify-center">
                <i className="fa-solid fa-arrow-up text-emerald-500 text-[10px]"></i>
              </div>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-6 h-6 rounded-full bg-emerald-600 flex items-center justify-center text-white text-[10px] shadow-sm">
                  <i className="fa-solid fa-plus"></i>
                </div>
                <span className="text-[9px] sm:text-[10px] font-black text-[#003d99] dark:text-blue-400 uppercase tracking-wide">Saldo Masuk</span>
              </div>
              <p className="text-base sm:text-lg font-black text-slate-800 dark:text-slate-100 leading-tight tracking-tight">{formatRupiah(currentIsiBank)}</p>
              <p className="text-[8px] sm:text-[9px] text-slate-500 dark:text-slate-400 italic mt-1 font-medium">Total tambah saldo hari ini</p>
            </div>

            {/* Saldo Keluar Card */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl p-3 border-l-4 border-l-rose-600 shadow-sm relative overflow-hidden flex flex-col justify-center border-t border-r border-b border-slate-100 dark:border-slate-700/50">
              <div className="absolute top-3 right-3 w-6 h-6 rounded-full bg-rose-50 dark:bg-rose-500/10 flex items-center justify-center">
                <i className="fa-solid fa-arrow-up text-rose-500 text-[10px]"></i>
              </div>
              <div className="flex items-center gap-2 mb-2">
                <div className="w-6 h-6 rounded-full bg-rose-600 flex items-center justify-center text-white text-[10px] shadow-sm">
                  <i className="fa-solid fa-minus"></i>
                </div>
                <span className="text-[9px] sm:text-[10px] font-black text-[#003d99] dark:text-blue-400 uppercase tracking-wide">Saldo Keluar</span>
              </div>
              <p className="text-base sm:text-lg font-black text-slate-800 dark:text-slate-100 leading-tight tracking-tight">-{formatRupiah(currentPenjualanDigital)}</p>
              <p className="text-[8px] sm:text-[9px] text-slate-500 dark:text-slate-400 italic mt-1 font-medium">Total Transaksi digital (keluar)</p>
            </div>
          </div>

          {/* HASIL AKHIR Divider */}
          <div className="flex items-center justify-center relative my-0.5">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-300 dark:border-slate-600"></div>
            </div>
            <div className="relative bg-[#f1f5f9] dark:bg-slate-900 px-3 text-[10px] font-black text-[#0066ff] dark:text-blue-400 uppercase tracking-widest">
              Hasil Akhir
            </div>
          </div>

          {/* Row 2 */}
          <div className="grid grid-cols-2 gap-2 relative z-0">
            {/* VS Badge */}
            <div className="absolute top-[45%] left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-7 h-7 sm:w-8 sm:h-8 bg-[#0052cc] rounded-full flex items-center justify-center border-[3px] border-white dark:border-slate-800 shadow-md">
              <span className="text-white text-[9px] sm:text-[10px] font-black uppercase tracking-tighter">VS</span>
            </div>

            {/* Saldo Pembukuan Card */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-blue-100 dark:border-slate-700 shadow-sm flex flex-col relative overflow-hidden">
              {/* Header decorative bg */}
              <div className="absolute top-0 left-0 right-0 h-16 bg-gradient-to-b from-blue-50 to-transparent dark:from-blue-900/20 dark:to-transparent opacity-80 pointer-events-none"></div>

              <div className="p-2.5 sm:p-3 relative z-10 flex flex-col h-full justify-between gap-2.5">
                <div>
                  <div className="flex items-center gap-1.5 sm:gap-2 mb-1.5">
                    <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#0066ff] flex items-center justify-center text-white text-[10px] sm:text-xs shrink-0 shadow-sm shadow-blue-500/30">
                      <i className="fa-solid fa-wallet"></i>
                    </div>
                    <span className="text-[8px] sm:text-[9px] font-black text-[#003d99] dark:text-blue-300 uppercase leading-tight tracking-tight line-clamp-2">Saldo Pembukuan</span>
                  </div>
                  <p className="text-sm sm:text-base font-black text-slate-800 dark:text-slate-100 tracking-tight leading-none mb-1">{formatRupiah(currentSaldoBank)}</p>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/80 rounded-xl p-1.5 sm:p-2 flex items-center gap-1.5 border border-slate-100 dark:border-slate-700/50 mt-auto">
                  <div className="text-blue-500 text-xs w-4 text-center shrink-0"><i className="fa-solid fa-book-open"></i></div>
                  <p className="text-[7px] sm:text-[8px] text-slate-600 dark:text-slate-400 leading-tight font-medium">Pencatatan sisa saldo sistem otomatis</p>
                </div>
              </div>
            </div>

            {/* Saldo Riil Card */}
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-blue-100 dark:border-slate-700 shadow-sm flex flex-col relative overflow-hidden">
              {/* Header decorative bg */}
              <div className="absolute top-0 left-0 right-0 h-16 bg-gradient-to-b from-blue-50 to-transparent dark:from-blue-900/20 dark:to-transparent opacity-80 pointer-events-none"></div>

              <div className="p-2.5 sm:p-3 relative z-10 flex flex-col h-full justify-between gap-2.5">
                <div>
                  <div className="flex items-center gap-1.5 sm:gap-2 mb-1.5">
                    <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#0066ff] flex items-center justify-center text-white text-[10px] sm:text-xs shrink-0 shadow-sm shadow-blue-500/30">
                      <i className="fa-solid fa-building-columns"></i>
                    </div>
                    <span className="text-[8px] sm:text-[9px] font-black text-[#003d99] dark:text-blue-300 uppercase leading-tight tracking-tight line-clamp-2">Saldo Real Bank</span>
                  </div>
                  <p className="text-sm sm:text-base font-black text-slate-800 dark:text-slate-100 tracking-tight leading-none mb-1">{formatRupiah(props.saldoReal)}</p>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/80 rounded-xl p-1.5 sm:p-2 flex items-center gap-1.5 border border-slate-100 dark:border-slate-700/50 mt-auto">
                  <div className="text-blue-500 text-xs w-4 text-center shrink-0"><i className="fa-solid fa-mobile-screen"></i></div>
                  <p className="text-[7px] sm:text-[8px] text-slate-600 dark:text-slate-400 leading-tight font-medium">Pencatatan Saldo Real di Mbanking (Manual)</p>
                </div>
              </div>
            </div>
          </div>

          {/* Update Button Row */}
          {props.onUpdateSaldoReal && (
            <div className="bg-white dark:bg-slate-800 rounded-2xl p-1.5 sm:p-2 border border-slate-200 dark:border-slate-700 shadow-sm flex items-center justify-between gap-2 mt-0.5 relative z-10">
              <div className="flex items-center gap-2 pl-1 overflow-hidden">
                <div className="w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-blue-50 dark:bg-blue-900/30 text-[#0066ff] flex items-center justify-center shrink-0 border border-blue-100 dark:border-blue-800/50">
                  <i className="fa-solid fa-pen text-[9px] sm:text-xs"></i>
                </div>
                <div className="w-px h-4 sm:h-5 bg-slate-200 dark:bg-slate-700 shrink-0"></div>
                <span className="text-[7px] sm:text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-widest whitespace-nowrap overflow-hidden text-ellipsis">Input Saldo M.Bangking Disini</span>
              </div>

              <button
                onClick={() => setShowSaldoRealModal(true)}
                className="bg-[#0052cc] hover:bg-[#0040a3] active:bg-[#003380] text-white rounded-xl px-3 py-1.5 sm:px-4 sm:py-2.5 flex items-center gap-1.5 sm:gap-2 transition-all shadow-md shadow-blue-500/20 shrink-0"
              >
                <i className="fa-solid fa-pen text-[8px] sm:text-[10px]"></i>
                <span className="text-[8px] sm:text-[10px] font-black uppercase tracking-widest">Update <i className="fa-solid fa-arrow-right ml-0.5 sm:ml-1"></i></span>
              </button>
            </div>
          )}

          {/* Status Selisih/Match */}
          {(() => {
            const selisih = props.saldoReal - currentSaldoBank;
            const isKlop = selisih === 0;
            const isSurplus = selisih > 0;

            return (
              <div className={cn(
                "p-3 sm:p-4 rounded-2xl flex justify-between items-center shadow-lg transition-all mt-0.5",
                isKlop ? "bg-gradient-to-r from-emerald-500 to-teal-500 shadow-emerald-500/30 text-white" :
                  isSurplus ? "bg-gradient-to-r from-blue-500 to-indigo-500 shadow-blue-500/30 text-white" : "bg-gradient-to-r from-rose-500 to-red-500 shadow-rose-500/30 text-white"
              )}>
                <div>
                  <p className="text-[10px] sm:text-xs font-black uppercase tracking-widest flex items-center gap-1.5">
                    {isKlop ? <><i className="fa-solid fa-circle-check"></i> STATUS: KLOP</> :
                      isSurplus ? <><i className="fa-solid fa-circle-exclamation"></i> STATUS: SURPLUS</> :
                        <><i className="fa-solid fa-circle-xmark"></i> STATUS: SELISIH</>}
                  </p>
                  <p className="text-[7px] sm:text-[9px] opacity-90 font-bold italic mt-0.5">
                    {isKlop ? 'Sisa saldo di HP cocok dengan catatan' :
                      isSurplus ? 'Saldo di HP lebih besar dari catatan' : 'Saldo di HP lebih kecil (Uang kurang)'}
                  </p>
                </div>
                <div className="text-right">
                  <span className="font-black text-xs sm:text-base block leading-none flex items-center justify-end gap-1">{isKlop ? <><i className="fa-solid fa-check text-sm"></i> MATCH</> : formatRupiah(selisih)}</span>
                  {!isKlop && <span className="text-[7px] sm:text-[8px] font-black opacity-90 uppercase tracking-widest mt-1 block">Periksa Kembali</span>}
                </div>
              </div>
            );
          })()}
          {renderPerAppClosingBreakdown()}
        </div>



        {/* Catatan Kasir Mobile (Mode Pesan Mati + Edit Inline) */}
        <div className="bg-gradient-to-br from-amber-50 to-orange-50 border-2 border-amber-100 rounded-[1.8rem] p-4 shadow-lg shadow-amber-500/10 mb-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-amber-200/50 flex items-center justify-center text-amber-600 shadow-2xs">
                <i className="fa-solid fa-pen-to-square text-sm"></i>
              </div>
              <div>
                <h4 className="text-[13px] font-black text-amber-800 tracking-widest uppercase">Catatan Kasir</h4>
                <p className="text-[9px] font-bold text-amber-600/80 italic -mt-0.5">Pesan untuk owner</p>
              </div>
            </div>

            {/* Tombol Tulis & Edit di samping kanan header */}
            {!isEditingCatatan && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleStartEditCatatan}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white hover:bg-amber-100/70 text-amber-800 border border-amber-200 shadow-2xs text-[11px] font-black active:scale-95 transition-all cursor-pointer"
                  title="Tulis Catatan"
                >
                  <i className="fa-solid fa-plus text-[10px] text-amber-600"></i>
                  <span>Tulis</span>
                </button>
                <button
                  type="button"
                  onClick={handleStartEditCatatan}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white hover:bg-amber-100/70 text-amber-800 border border-amber-200 shadow-2xs text-[11px] font-black active:scale-95 transition-all cursor-pointer"
                  title="Edit Catatan"
                >
                  <i className="fa-solid fa-pen text-[10px] text-amber-600"></i>
                  <span>Edit</span>
                </button>
              </div>
            )}
          </div>

          {isEditingCatatan ? (
            <div className="space-y-2.5 animate-in fade-in duration-200">
              <textarea
                autoFocus
                value={tempCatatan}
                onChange={(e) => setTempCatatan(e.target.value)}
                placeholder="Tulis pesan, selisih uang, atau keterangan tambahan shift ini..."
                className="w-full bg-white border-2 border-amber-400 rounded-2xl p-3 text-xs font-semibold text-gray-800 outline-none focus:ring-2 focus:ring-amber-400/50 resize-none min-h-[90px] shadow-sm leading-relaxed"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleCancelCatatan}
                  className="px-3.5 py-1.5 rounded-xl bg-white hover:bg-gray-100 text-gray-600 border border-gray-200 font-bold text-xs transition-all active:scale-95 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveCatatan}
                  className="px-4 py-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-black text-xs shadow-xs transition-all active:scale-95 cursor-pointer flex items-center gap-1.5"
                >
                  <i className="fa-solid fa-check text-[11px]"></i>
                  Simpan
                </button>
              </div>
            </div>
          ) : (
            <div>
              {catatanKasir.trim() ? (
                <div
                  className="w-full bg-white/95 backdrop-blur-sm border border-amber-200/90 rounded-2xl p-3.5 shadow-2xs relative overflow-hidden select-text"
                >
                  <div className="absolute top-0 left-0 bottom-0 w-1.5 bg-gradient-to-b from-amber-400 to-orange-400 rounded-l-2xl"></div>
                  <div className="pl-2.5">
                    <div className="flex items-start gap-2">
                      <i className="fa-solid fa-quote-left text-amber-400 text-xs mt-0.5 shrink-0"></i>
                      <p className="text-xs font-semibold text-gray-800 whitespace-pre-wrap leading-relaxed break-words flex-1">
                        {catatanKasir}
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="w-full bg-white/70 border border-amber-200/70 rounded-2xl p-3.5 min-h-[60px] flex items-center shadow-2xs select-none">
                  <p className="text-[11px] font-medium italic text-gray-400 flex items-center gap-2">
                    <i className="fa-regular fa-comment-dots text-amber-400 text-sm"></i>
                    <span>Belum ada catatan untuk shift ini...</span>
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

      </div>

      {/* MODAL UPDATE SALDO REAL APLIKASI */}
      {renderSaldoRealModal()}

      {/* SELISIH NOTIFICATION FLOAT */}
      {selisihNotification.show && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center p-4 pointer-events-none animate-in fade-in zoom-in duration-300">
          <div className="bg-rose-600/95 backdrop-blur-md rounded-[2rem] p-6 max-w-sm w-full shadow-2xl shadow-rose-600/50 border-2 border-rose-400 text-center pointer-events-auto">
            <div className="w-16 h-16 bg-rose-100 rounded-full flex items-center justify-center mx-auto mb-4 animate-bounce shadow-inner">
              <i className="fa-solid fa-triangle-exclamation text-rose-600 text-3xl"></i>
            </div>
            <h2 className="text-xl font-black text-white uppercase tracking-widest mb-1 shadow-black drop-shadow-sm">STATUS: SELISIH</h2>
            <p className="text-rose-100 text-[11px] font-bold uppercase tracking-wider mb-4">Saldo di HP lebih kecil (Uang kurang)</p>

            <div className="bg-white/20 rounded-2xl py-3 px-4 mb-5 border border-white/30 backdrop-blur-sm">
              <span className="text-3xl font-black text-white drop-shadow-md">
                {formatRupiah(selisihNotification.selisih)}
              </span>
            </div>

            <p className="text-white text-xs font-black uppercase tracking-widest leading-relaxed">
              ⚠️ SILAHKAN PERIKSA KEMBALI PEMBUKUAN KAMU
            </p>

            <button
              onClick={() => setSelisihNotification({ show: false, selisih: 0 })}
              className="mt-6 w-full py-3 rounded-xl bg-white text-rose-700 font-black text-sm uppercase tracking-widest shadow-lg active:scale-95 transition-all hover:bg-rose-50"
            >
              OK, SAYA PERIKSA
            </button>
          </div>
        </div>
      )}

      {/* MODAL TIMELINE AUDIT SERAH TERIMA SHIFT */}
      {showAuditModal && (
        <div className="fixed inset-0 z-[160] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 rounded-[2rem] max-w-xl w-full shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[85vh]">

            {/* Header Modal */}
            <div className="p-5 bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex items-center justify-between border-b border-slate-800">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-lg shadow-indigo-600/30">
                  <i className="fa-solid fa-clipboard-check text-lg"></i>
                </div>
                <div>
                  <h3 className="text-sm font-black uppercase tracking-wider text-white">Timeline Audit Serah Terima Shift</h3>
                  <p className="text-slate-300 text-[10px] font-medium">Rekap Kronologis Closing Kasir A ➔ Saldo Awal Kasir B</p>
                </div>
              </div>
              <button
                onClick={() => setShowAuditModal(false)}
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {/* Content List */}
            <div className="p-4 overflow-y-auto flex-1 space-y-3 custom-scrollbar">
              {auditShiftPairs.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  <i className="fa-solid fa-folder-open text-4xl mb-2 opacity-50"></i>
                  <p className="text-xs font-bold uppercase tracking-wider">Belum ada riwayat closing/serah terima shift</p>
                </div>
              ) : (
                auditShiftPairs.map((pair, idx) => {
                  const isDiscrepancy = pair.selisih !== 0 && pair.kasirOpening !== 'Shift Selanjutnya'

                  return (
                    <div
                      key={pair.id + '-' + idx}
                      className={cn(
                        "p-4 rounded-2xl border transition-all space-y-3",
                        isDiscrepancy
                          ? "bg-rose-50/60 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 shadow-sm"
                          : "bg-slate-50 dark:bg-slate-800/40 border-slate-200/80 dark:border-slate-700/80"
                      )}
                    >
                      {/* Top Header Row */}
                      <div className="flex justify-between items-center pb-2 border-b border-slate-200/60 dark:border-slate-700/60">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">
                            <i className="fa-regular fa-calendar-check mr-1"></i> {pair.dateStr} • {pair.timeStr}
                          </span>
                          {pair.isOperan ? (
                            <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 text-[8px] font-black uppercase">
                              Auto Operan
                            </span>
                          ) : pair.kasirOpening !== 'Shift Selanjutnya' ? (
                            <span className="px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300 text-[8px] font-black uppercase">
                              Tulis Sendiri
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[8px] font-black uppercase">
                              Menunggu Serah Terima
                            </span>
                          )}
                        </div>

                        {isDiscrepancy ? (
                          <span className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[9px] font-black uppercase tracking-wider shadow-sm flex items-center gap-1">
                            <i className="fa-solid fa-triangle-exclamation"></i> Selisih {formatRupiah(pair.selisih)}
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[9px] font-black uppercase tracking-wider shadow-sm flex items-center gap-1">
                            <i className="fa-solid fa-circle-check"></i> KLOP / MATCH
                          </span>
                        )}
                      </div>

                      {/* Main Handover Flow */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center pt-1">
                        {/* Kasir Penyerah (Closing) */}
                        <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200/70 dark:border-slate-700">
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                            Shift Penyerah (Closing)
                          </span>
                          <p className="text-xs font-black text-slate-800 dark:text-white flex items-center gap-1.5">
                            <i className="fa-solid fa-user-minus text-rose-500"></i>
                            {pair.kasirClosing}
                          </p>
                          <p className="text-sm font-black text-emerald-600 mt-1">
                            {formatRupiah(pair.saldoClosing)}
                          </p>
                        </div>

                        {/* Kasir Penerima (Saldo Awal) */}
                        <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200/70 dark:border-slate-700">
                          <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                            Shift Penerima (Saldo Awal)
                          </span>
                          <p className="text-xs font-black text-slate-800 dark:text-white flex items-center gap-1.5">
                            <i className="fa-solid fa-user-plus text-blue-500"></i>
                            {pair.kasirOpening}
                          </p>
                          <p className="text-sm font-black text-blue-600 mt-1">
                            {formatRupiah(pair.saldoOpening)}
                          </p>
                        </div>
                      </div>

                      {/* Details Items if any */}
                      {pair.details.length > 0 && (
                        <div className="pt-2 border-t border-slate-200/40 dark:border-slate-700/40">
                          <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest block mb-1">Rincian Saldo Real HP:</span>
                          <div className="flex flex-wrap gap-1.5">
                            {pair.details.map((d, i) => (
                              <span key={i} className="px-2 py-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-700/70 text-slate-700 dark:text-slate-300 text-[9px] font-bold">
                                {d}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>

            {/* Footer Modal */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">
                Total Record: {auditShiftPairs.length} Shift
              </span>
              <button
                onClick={() => setShowAuditModal(false)}
                className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all"
              >
                Tutup
              </button>
            </div>

          </div>
        </div>
      )}

      {/* BOTTOM SHEET: PILIH KASIR PENERIMA */}
      {showKasirPenerimaSheet && (
        <div className="fixed inset-0 z-[280] flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowKasirPenerimaSheet(false)}></div>
          <div className="bg-white dark:bg-slate-800 w-full sm:max-w-md rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl relative z-10 overflow-hidden animate-in slide-in-from-bottom-10 sm:slide-in-from-bottom-4 duration-300">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center bg-white dark:bg-slate-800">
              <div>
                <h3 className="font-black text-[13px] uppercase tracking-widest text-slate-800 dark:text-white">Pilih Kasir Penerima</h3>
                <p className="text-[9px] text-slate-500 font-bold mt-0.5 uppercase tracking-wider">Shift Selanjutnya</p>
              </div>
              <button
                onClick={() => setShowKasirPenerimaSheet(false)}
                className="w-8 h-8 flex items-center justify-center rounded-full bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 transition-colors"
              >
                <i className="fa-solid fa-xmark text-sm text-slate-600 dark:text-slate-300"></i>
              </button>
            </div>

            {/* Body / List */}
            <div className="p-4 pb-12 sm:pb-4 max-h-[60vh] overflow-y-auto space-y-2 custom-scrollbar">
              {Object.entries(props.kasirList || {})
                .filter(([username, data]: [string, any]) => username.toLowerCase() !== 'owner' && (data.role || '').toLowerCase() !== 'owner')
                .map(([username, data]: [string, any]) => {
                  const isSelected = targetKasirId === username;
                  const kasirName = data.name || username;
                  const initial = kasirName.charAt(0).toUpperCase();
                  return (
                    <button
                      key={username}
                      onClick={() => {
                        setTargetKasirId(username);
                        setTimeout(() => setShowKasirPenerimaSheet(false), 200);
                      }}
                      className={cn(
                        "w-full flex items-center gap-4 p-3 rounded-2xl border transition-all active:scale-[0.98]",
                        isSelected
                          ? "bg-blue-50 dark:bg-blue-900/20 border-blue-300 shadow-sm"
                          : "bg-white dark:bg-slate-800 border-slate-100 dark:border-slate-700 hover:border-blue-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                      )}
                    >
                      {/* Avatar */}
                      <div className={cn(
                        "w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-black shadow-sm overflow-hidden",
                        isSelected && !data.avatar ? "bg-gradient-to-br from-blue-500 to-indigo-600" : !data.avatar ? "bg-gradient-to-br from-slate-300 to-slate-400 dark:from-slate-600 dark:to-slate-700" : ""
                      )}>
                        {data.avatar ? (
                          <img src={data.avatar} alt="Avatar" className="w-full h-full object-cover" />
                        ) : (
                          initial
                        )}
                      </div>

                      {/* Name */}
                      <div className="flex-1 text-left">
                        <p className={cn("text-xs font-black uppercase tracking-wider", isSelected ? "text-blue-900 dark:text-blue-300" : "text-slate-700 dark:text-slate-200")}>
                          {kasirName}
                        </p>
                      </div>

                      {/* Radio Indicator */}
                      <div className={cn(
                        "w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-all",
                        isSelected ? "border-blue-500" : "border-slate-300 dark:border-slate-600"
                      )}>
                        {isSelected && <div className="w-2.5 h-2.5 bg-blue-500 rounded-full animate-in zoom-in duration-200"></div>}
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL KAS DETAIL (UKURAN POPUP SAMA DENGAN ASET BANK & LACI BERANDA) */}
      {showKasDetailModal && (
        <div
          className="fixed inset-0 z-[240] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={() => setShowKasDetailModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white dark:bg-slate-800 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden max-h-[88vh] flex flex-col"
          >
            {/* Header Modal */}
            <div className="bg-gradient-to-r from-emerald-700 to-teal-700 px-5 py-4 flex items-center justify-between text-white shrink-0">
              <div>
                <h3 className="text-xs font-black uppercase tracking-wider">ARUS KAS MASUK &amp; KAS KELUAR</h3>
                <p className="text-[10px] font-bold text-emerald-100 mt-0.5">Rincian kas masuk tunai, non tunai &amp; kas keluar hari ini</p>
              </div>
              <button
                onClick={() => setShowKasDetailModal(false)}
                className="w-8 h-8 flex items-center justify-center rounded-full bg-white/15 hover:bg-white/25 transition-colors cursor-pointer"
              >
                <i className="fa-solid fa-xmark text-sm text-white"></i>
              </button>
            </div>

            <div className="p-3.5 space-y-3 overflow-y-auto bg-gray-50/70 dark:bg-slate-900/50">
              <KasSummary
                kasModal={props.kasModal}
                penjualanDigital={currentPenjualanDigital}
                penjualanAksesoris={currentTotalAksesoris}
                totalAdminFee={currentTotalAdmin}
                penjualanVoucherTunai={totalTunaiVoucher}
                penjualanPaketDataQris={totalUangQris}
                penjualanPosTunai={posSummary.totalCashAmount}
                penjualanPosQris={posSummary.totalQrisAmount}
                tarikTunaiNasabah={currentTotalTarik}
                setorKeAplikasi={walletLaciBreakdown.setorKeAplikasi + walletLaciBreakdown.biayaAdminSetor}
                ambilTunaiOwner={walletLaciBreakdown.ambilTunaiOwner}
                adminDalamNonTunai={totalAdminDalam}
                transaksiKhusus={totalKhusus}
                transaksiNonTunai={totalNonTunai}
                filter={kasDetailFilter}
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL PAKET DATA */}
      {showVoucherModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl relative animate-in fade-in zoom-in duration-200">
            <div className="px-6 py-5 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex justify-between items-center">
              <div>
                <h3 className="font-black text-sm uppercase tracking-widest">Penjualan Paket Data</h3>
                <p className="text-[10px] text-emerald-100 font-medium mt-0.5">Rincian Laku &amp; Tunai Closing Shift</p>
              </div>
              <button
                onClick={() => setShowVoucherModal(false)}
                className="w-8 h-8 flex items-center justify-center rounded-full bg-white/20 hover:bg-white/30 transition-colors"
              >
                <i className="fa-solid fa-xmark text-sm"></i>
              </button>
            </div>
            <div className="p-6">
              <div className="border border-slate-200 dark:border-slate-700 rounded-2xl p-4 mb-4 relative mt-2">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-white dark:bg-slate-900 px-3">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 whitespace-nowrap">TOTAL PENJUALAN PAKET DATA</span>
                </div>
                <div className="grid grid-cols-3 divide-x divide-slate-200 dark:divide-slate-700 text-center mt-2">
                  <div>
                    <p className="text-[9px] font-bold text-slate-500 uppercase flex items-center justify-center gap-1"><i className="fa-solid fa-box-open text-blue-500"></i> LAKU</p>
                    <p className="text-base font-black text-slate-800 dark:text-white mt-1">{totalQtyLaku}</p>
                  </div>
                  <div>
                    <p className="text-[9px] font-bold text-slate-500 uppercase flex items-center justify-center gap-1"><i className="fa-solid fa-money-bill-wave text-emerald-500"></i> TUNAI</p>
                    <p className="text-sm font-black text-emerald-600 mt-1">{formatRupiah(totalTunaiVoucher)}</p>
                  </div>
                  <div>
                    <p className="text-[9px] font-bold text-slate-500 uppercase flex items-center justify-center gap-1"><i className="fa-solid fa-qrcode text-blue-500"></i> QRIS</p>
                    <p className="text-sm font-black text-blue-600 mt-1">{formatRupiah(totalUangQris)}</p>
                  </div>
                </div>
              </div>

              <div className="bg-orange-50/50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-800/50 rounded-2xl p-4 relative mt-6 text-center">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-white dark:bg-slate-900 px-3">
                  <span className="text-[10px] font-black uppercase tracking-widest text-orange-500 whitespace-nowrap">ESTIMASI KEUNTUNGAN</span>
                </div>
                <p className="text-xl font-black text-orange-500 mt-2">{formatRupiah(totalProfitVoucher)}</p>
                <p className="text-[9px] font-bold text-slate-400 mt-1 uppercase tracking-widest">Laba Bersih Paket Data Laporan Ini</p>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* MODAL POS KASIR */}
      {showPosModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4" onClick={() => setShowPosModal(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white dark:bg-slate-900 rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl relative animate-in fade-in zoom-in duration-200">
            <div className="px-6 py-5 bg-gradient-to-r from-sky-600 to-blue-700 text-white flex justify-between items-center">
              <div>
                <h3 className="font-black text-sm uppercase tracking-widest">Penjualan POS Kasir</h3>
                <p className="text-[10px] text-sky-100 font-medium mt-0.5">Rincian Struk, Tunai &amp; QRIS ({posSummary.totalTxCount} Transaksi)</p>
              </div>
              <button
                onClick={() => setShowPosModal(false)}
                className="w-8 h-8 flex items-center justify-center rounded-full bg-white/20 hover:bg-white/30 transition-colors cursor-pointer"
              >
                <i className="fa-solid fa-xmark text-sm"></i>
              </button>
            </div>
            <div className="p-6">
              <div className="border border-slate-200 dark:border-slate-700 rounded-2xl p-4 mb-4 relative mt-2">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-white dark:bg-slate-900 px-3">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 whitespace-nowrap">TOTAL PENJUALAN POS KASIR</span>
                </div>
                <div className="grid grid-cols-3 divide-x divide-slate-200 dark:divide-slate-700 text-center mt-2">
                  <div>
                    <p className="text-[9px] font-bold text-slate-500 uppercase flex items-center justify-center gap-1"><i className="fa-solid fa-store text-blue-500"></i> ITEM</p>
                    <p className="text-base font-black text-slate-800 dark:text-white mt-1">{posSummary.totalQty}</p>
                  </div>
                  <div>
                    <p className="text-[9px] font-bold text-slate-500 uppercase flex items-center justify-center gap-1"><i className="fa-solid fa-money-bill-wave text-emerald-500"></i> TUNAI</p>
                    <p className="text-sm font-black text-emerald-600 mt-1">{formatRupiah(posSummary.totalCashAmount)}</p>
                  </div>
                  <div>
                    <p className="text-[9px] font-bold text-slate-500 uppercase flex items-center justify-center gap-1"><i className="fa-solid fa-qrcode text-blue-500"></i> QRIS</p>
                    <p className="text-sm font-black text-blue-600 mt-1">{formatRupiah(posSummary.totalQrisAmount)}</p>
                  </div>
                </div>
              </div>

              <div className="bg-orange-50/50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-800/50 rounded-2xl p-4 relative mt-6 text-center">
                <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-white dark:bg-slate-900 px-3">
                  <span className="text-[10px] font-black uppercase tracking-widest text-orange-500 whitespace-nowrap">ESTIMASI KEUNTUNGAN</span>
                </div>
                <p className="text-xl font-black text-orange-500 mt-2">{formatRupiah(posSummary.totalProfit)}</p>
                <p className="text-[9px] font-bold text-slate-400 mt-1 uppercase tracking-widest">Laba Bersih POS Kasir (Dari Harga Modal)</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default LaporanView
