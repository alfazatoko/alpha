import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Bell,
  Box,
  ChevronDown,
  FileBarChart2,
  History,
  Home,
  Layers,
  Menu,
  Plus,
  Settings,
  ShoppingCart,
  UserCheck,
} from 'lucide-react';
import { cn, formatRupiah, getLocalDateString, getLocalISOString } from '../../lib/utils';
import {
  appendAuditLog,
  clearPaketDataAbsenPendingOpen,
  computeShiftOpnameRow,
  generatePaketDataId,
  getPendingShift2Id,
  loadPaketDataDataset,
  readPaketDataAbsenPendingOpen,
  readPaketDataLoginShiftRaw,
  resolvePaketDataShiftFromName,
  rolloverExpiredPaketDataShift,
  savePaketDataBucket,
  setActivePaketDataLogoStore,
} from './storage';
import {
  enqueuePaketDataSync,
  flushPaketDataOutbox,
  getPaketDataLastSync,
  getPaketDataOutboxCount,
  pullPaketDataFromCloud,
  pushAllLocalPaketDataToCloud,
  subscribePaketDataRealtime,
  subscribePaketDataSyncStatus,
  type PaketDataOutboxOpPayload,
  type PaketDataSyncStatus,
} from './supabaseSync';
import PaketDataBerandaTab from './components/PaketDataBerandaTab';
import PaketDataProdukTab from './components/PaketDataProdukTab';
import PaketDataStokTab from './components/PaketDataStokTab';
import PaketDataRiwayatTab from './components/PaketDataRiwayatTab';
import PaketDataLaporanTab from './components/PaketDataLaporanTab';
import PaketDataNotifikasiTab from './components/PaketDataNotifikasiTab';
import { PaketDataSettingTab } from './components/PaketDataSettingTab';
import PaketDataQuickSellModals, { type QuickSellModalType } from './components/PaketDataQuickSellModals';
import PaketDataProductModals, { type ProductModalMode } from './components/PaketDataProductModals';
import type { Store as StoreItem } from '../../types';
import type {
  PaketDataActiveShift,
  PaketDataAfterClosingSale,
  PaketDataAuditReasonType,
  PaketDataClosingItem,
  PaketDataClosingRecord,
  PaketDataDataset,
  PaketDataPendingAbsen,
  PaketDataProduct,
  PaketDataQrisSale,
  PaketDataStockEntry,
  PaketDataTab,
} from './types';

interface PaketDataViewProps {
  active: boolean;
  isPc: boolean;
  screenSize?: string;
  setActiveView: (view: string) => void;
  onResetAppMode?: () => void;
  onOpenSidePanel?: () => void;
  showToast?: (msg: string) => void;
  onConfirm?: (title: string, message: string, onConfirm: () => void) => void;
  activeStoreId: string;
  storeName?: string;
  storeSubtext?: string;
  storePhoto?: string;
  kasirName?: string;
  kasirUsername?: string;
  googleUid?: string;
  kasirRole?: string;
  kasirList?: Record<string, { name?: string; role?: string }>;
  filterKasir?: string;
  setFilterKasir?: (val: string) => void;
  pantauStoreId?: string | 'all';
  setPantauStoreId?: (id: string | 'all') => void;
  stores?: StoreItem[];
}

const NAV_TABS: { id: PaketDataTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'beranda', label: 'Beranda', icon: Home },
  { id: 'produk', label: 'Produk', icon: Box },
  { id: 'stok', label: 'Stok', icon: Layers },
  { id: 'riwayat', label: 'Riwayat', icon: History },
  { id: 'laporan', label: 'Laporan', icon: FileBarChart2 },
  { id: 'notifikasi', label: 'Notifikasi', icon: Bell },
  { id: 'setting', label: 'Setting', icon: Settings },
];

export const PaketDataView: React.FC<PaketDataViewProps> = ({
  active,
  isPc,
  screenSize = 'tablet',
  setActiveView,
  onResetAppMode,
  onOpenSidePanel,
  showToast,
  onConfirm,
  activeStoreId,
  storeName = 'Toko',
  storeSubtext = '',
  storePhoto = '',
  kasirName = 'Owner',
  kasirUsername = '',
  googleUid = '',
  kasirRole = 'owner',
  kasirList = {},
  filterKasir = 'Semua',
  setFilterKasir,
  pantauStoreId = 'all',
  setPantauStoreId,
  stores = [],
}) => {
  const fallbackStoreId = stores[0]?.id || 'default';
  const effectiveStoreId = activeStoreId && activeStoreId !== 'all' ? activeStoreId : fallbackStoreId;
  const [activeTab, setActiveTab] = useState<PaketDataTab>('beranda');
  const [requestedStokModal, setRequestedStokModal] = useState<'awal' | 'buka' | 'tambah' | 'akhir' | null>(null);
  const [liveNow, setLiveNow] = useState<Date>(() => new Date());
  const [quickSellModal, setQuickSellModal] = useState<QuickSellModalType>(null);
  const [productModalMode, setProductModalMode] = useState<ProductModalMode>(null);
  const [editingProductTarget, setEditingProductTarget] = useState<PaketDataProduct | null>(null);
  const [dataset, setDataset] = useState<PaketDataDataset>(() => {
    setActivePaketDataLogoStore(effectiveStoreId);
    const loaded = loadPaketDataDataset(effectiveStoreId);
    const { dataset: rolled } = rolloverExpiredPaketDataShift(effectiveStoreId, loaded);
    return rolled;
  });
  const [pendingAbsen, setPendingAbsen] = useState<PaketDataPendingAbsen | null>(() =>
    readPaketDataAbsenPendingOpen(effectiveStoreId)
  );
  const [selectedHeaderCashier, setSelectedHeaderCashier] = useState<string>('Semua');
  const [syncStatus, setSyncStatus] = useState<PaketDataSyncStatus>(() => ({
    state: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle',
    pendingCount: getPaketDataOutboxCount(effectiveStoreId),
    lastSyncedAt: getPaketDataLastSync(effectiveStoreId),
  }));
  const finalInputSyncTimerRef = useRef<number | null>(null);
  const navScrollRef = useRef<HTMLDivElement | null>(null);
  const navBtnRefs = useRef<Partial<Record<PaketDataTab, HTMLButtonElement | null>>>({});

  const cashierFilterNames = useMemo(() => {
    const names = new Set<string>();
    Object.entries(kasirList || {}).forEach(([id, acc]) => {
      if (id.toLowerCase() !== 'owner' && (acc?.role || '').toLowerCase() !== 'owner' && acc?.name) {
        names.add(acc.name);
      }
    });
    if (dataset.activeShift?.openedBy) names.add(dataset.activeShift.openedBy);
    dataset.closings.forEach(c => {
      if (c.cashierFromName) names.add(c.cashierFromName);
    });
    dataset.qrisSales.forEach(q => {
      if (q.cashierName) names.add(q.cashierName);
    });
    return ['Semua', ...Array.from(names)];
  }, [kasirList, dataset.activeShift, dataset.closings, dataset.qrisSales]);

  useEffect(() => {
    if (!active || kasirRole !== 'owner') return;
    if ((pantauStoreId === 'all' || !pantauStoreId) && stores.length > 0 && setPantauStoreId) {
      setPantauStoreId(stores[0].id);
    }
  }, [active, kasirRole, pantauStoreId, stores, setPantauStoreId]);

  useEffect(() => {
    if (!filterKasir || filterKasir === 'Semua') {
      setSelectedHeaderCashier('Semua');
      return;
    }
    const matched = kasirList?.[filterKasir]?.name;
    if (matched) setSelectedHeaderCashier(matched);
  }, [filterKasir, kasirList]);

  const handleHeaderCashierChange = (cashierNameVal: string) => {
    setSelectedHeaderCashier(cashierNameVal);
    if (!setFilterKasir) return;
    if (cashierNameVal === 'Semua') {
      setFilterKasir('Semua');
      return;
    }
    const entry = Object.entries(kasirList || {}).find(([, acc]) => acc?.name === cashierNameVal);
    if (entry) {
      setFilterKasir(entry[0]);
    }
  };

  const centerNavTab = useCallback((tabId: PaketDataTab) => {
    const container = navScrollRef.current;
    const btn = navBtnRefs.current[tabId];
    if (!container || !btn) return;
    if (container.scrollWidth <= container.clientWidth) return;
    const containerRect = container.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    const delta = btnRect.left - containerRect.left - (containerRect.width - btnRect.width) / 2;
    container.scrollBy({ left: delta, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    if (!active || isPc) return;
    const raf = window.requestAnimationFrame(() => centerNavTab(activeTab));
    return () => window.cancelAnimationFrame(raf);
  }, [active, activeTab, isPc, screenSize, centerNavTab]);

  useEffect(() => {
    if (!active) return;
    setLiveNow(new Date());
    const timer = window.setInterval(() => setLiveNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, [active]);

  useEffect(() => {
    setActivePaketDataLogoStore(effectiveStoreId);
    const loaded = loadPaketDataDataset(effectiveStoreId);
    const { dataset: rolled, rolledOver } = rolloverExpiredPaketDataShift(effectiveStoreId, loaded);
    setDataset(rolled);
    setPendingAbsen(readPaketDataAbsenPendingOpen(effectiveStoreId));
    setSyncStatus({
      state: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'idle',
      pendingCount: getPaketDataOutboxCount(effectiveStoreId),
      lastSyncedAt: getPaketDataLastSync(effectiveStoreId),
    });
    if (rolledOver && active) {
      showToast?.('Ganti hari terdeteksi: shift kemarin otomatis ditutup. Silakan buka toko.');
    }
  }, [effectiveStoreId, active]);

  // Sinkronisasi Cloud + Realtime ke Schema `paket_data` Supabase (Offline-First)
  useEffect(() => {
    if (!active) return;
    let cancelled = false;

    const unsubStatus = subscribePaketDataSyncStatus(effectiveStoreId, (st) => {
      if (!cancelled) setSyncStatus(st);
    });

    const syncNow = async () => {
      const res = await pullPaketDataFromCloud(effectiveStoreId, googleUid);
      if (cancelled) return;
      setDataset(res.dataset);
      setSyncStatus(res.status);
      if (res.migratedLocalToCloud) {
        showToast?.('Data lokal Paket Data otomatis disinkronkan ke cloud Supabase.');
      }
    };

    void syncNow();

    const unsubRealtime = subscribePaketDataRealtime(effectiveStoreId, () => {
      if (!cancelled) void syncNow();
    });

    const handleOnline = () => {
      if (cancelled) return;
      void flushPaketDataOutbox(effectiveStoreId, googleUid).then(() => {
        if (!cancelled) void syncNow();
      });
    };
    window.addEventListener('online', handleOnline);

    return () => {
      cancelled = true;
      unsubStatus();
      unsubRealtime();
      window.removeEventListener('online', handleOnline);
      if (finalInputSyncTimerRef.current) {
        window.clearTimeout(finalInputSyncTimerRef.current);
        finalInputSyncTimerRef.current = null;
      }
    };
  }, [effectiveStoreId, active, googleUid]);

  const todayNotifCount = useMemo(() => {
    const today = getLocalDateString();
    return dataset.auditLogs.filter(l => l.date === today).length;
  }, [dataset.auditLogs]);

  const todayDateForShift2 = getLocalDateString();
  const pendingShift2Id = getPendingShift2Id(todayDateForShift2);
  const pendingShift2QrisList = useMemo(
    () => dataset.qrisSales.filter(q => q.shiftId === pendingShift2Id),
    [dataset.qrisSales, pendingShift2Id]
  );
  const pendingShift2QrisCount = useMemo(
    () => pendingShift2QrisList.reduce((sum, q) => sum + q.qty, 0),
    [pendingShift2QrisList]
  );
  const pendingShift2QrisAmount = useMemo(
    () => pendingShift2QrisList.reduce((sum, q) => sum + q.totalAmount, 0),
    [pendingShift2QrisList]
  );

  const isCashierMode = kasirRole !== 'owner';
  const loggedInShiftInfo = useMemo(() => {
    const raw = readPaketDataLoginShiftRaw(effectiveStoreId, kasirUsername);
    if (raw) return resolvePaketDataShiftFromName(raw);
    if (pendingAbsen?.shiftName) return resolvePaketDataShiftFromName(pendingAbsen.shiftName);
    const h = new Date().getHours();
    if (h >= 21) return { shiftNumber: 3 as const, shiftName: 'Shift 3 (Malam)' };
    if (h >= 14) return { shiftNumber: 2 as const, shiftName: 'Shift 2 (Siang)' };
    return { shiftNumber: 1 as const, shiftName: 'Shift 1 (Pagi)' };
  }, [effectiveStoreId, kasirUsername, pendingAbsen, active]);

  const handleOpenQuickQrisRef = useRef<() => void>(() => {});
  handleOpenQuickQrisRef.current = () => {
    const openFlag = Boolean(dataset.activeShift && dataset.activeShift.status === 'OPEN');
    const activeProds = dataset.products.filter(p => !p.isHidden);
    if (!openFlag) {
      showToast?.('Shift belum dibuka. Buka toko dulu lewat Atur Stok Awal.');
      setRequestedStokModal('buka');
      setActiveTab('stok');
      return;
    }
    if (activeProds.length === 0) {
      showToast?.('Tambahkan produk terlebih dahulu sebelum Jual Cepat.');
      setEditingProductTarget(null);
      setProductModalMode('choice');
      return;
    }
    setQuickSellModal('qris');
  };

  useEffect(() => {
    if (!active) return;
    const triggerQuickSale = () => {
      try {
        sessionStorage.removeItem('alphaPro_paket_data_pending_quick_sale');
      } catch {
        // ignore
      }
      handleOpenQuickQrisRef.current();
    };

    try {
      if (sessionStorage.getItem('alphaPro_paket_data_pending_quick_sale') === '1') {
        triggerQuickSale();
      }
    } catch {
      // ignore
    }

    window.addEventListener('open-paket-data-quick-sale', triggerQuickSale);
    return () => window.removeEventListener('open-paket-data-quick-sale', triggerQuickSale);
  }, [active]);

  if (!active) return null;

  const actor = kasirName || 'Owner';

  const handleAddProduct = (
    item: Omit<PaketDataProduct, 'id' | 'storeId' | 'createdAt' | 'updatedAt'>
  ) => {
    const now = getLocalISOString();
    const newProduct: PaketDataProduct = {
      ...item,
      id: generatePaketDataId('PRD'),
      storeId: effectiveStoreId,
      createdAt: now,
      updatedAt: now,
    };
    const nextProducts = [newProduct, ...dataset.products];
    savePaketDataBucket(effectiveStoreId, 'products', nextProducts);
    const nextLogs = appendAuditLog(
      effectiveStoreId,
      dataset.auditLogs,
      'produk',
      'Tambah Produk Baru',
      `${actor} menambahkan "${newProduct.name}" (${newProduct.operator}) • Jual ${formatRupiah(newProduct.sellingPrice).replace(',00', '')} • Stok ${newProduct.currentStock} pcs`,
      actor,
      newProduct.id
    );
    setDataset(prev => ({ ...prev, products: nextProducts, auditLogs: nextLogs }));
    enqueuePaketDataSync(
      effectiveStoreId,
      [
        { kind: 'UPSERT_PRODUCTS', items: [newProduct] },
        ...(nextLogs[0] ? [{ kind: 'UPSERT_AUDIT_LOGS' as const, items: [nextLogs[0]] }] : []),
      ],
      googleUid
    );
    showToast?.(`Produk "${newProduct.name}" ditambahkan ke Paket Data.`);
  };

  const handleBulkAddProducts = (
    items: Omit<PaketDataProduct, 'id' | 'storeId' | 'createdAt' | 'updatedAt'>[]
  ) => {
    if (items.length === 0) return;
    const now = getLocalISOString();
    const created: PaketDataProduct[] = items.map(item => ({
      ...item,
      id: generatePaketDataId('PRD'),
      storeId: effectiveStoreId,
      createdAt: now,
      updatedAt: now,
    }));
    const nextProducts = [...created, ...dataset.products];
    savePaketDataBucket(effectiveStoreId, 'products', nextProducts);
    const nextLogs = appendAuditLog(
      effectiveStoreId,
      dataset.auditLogs,
      'produk',
      'Tambah Produk Massal',
      `${actor} menambahkan ${created.length} produk baru sekaligus ke Paket Data`,
      actor
    );
    setDataset(prev => ({ ...prev, products: nextProducts, auditLogs: nextLogs }));
    enqueuePaketDataSync(
      effectiveStoreId,
      [
        { kind: 'UPSERT_PRODUCTS', items: created },
        ...(nextLogs[0] ? [{ kind: 'UPSERT_AUDIT_LOGS' as const, items: [nextLogs[0]] }] : []),
      ],
      googleUid
    );
    showToast?.(`${created.length} produk berhasil ditambahkan ke Paket Data.`);
  };

  const handleUpdateProduct = (updated: PaketDataProduct, note?: string) => {
    const old = dataset.products.find(p => p.id === updated.id);
    const nextProduct: PaketDataProduct = { ...updated, updatedAt: getLocalISOString() };
    const nextProducts = dataset.products.map(p => (p.id === updated.id ? nextProduct : p));
    savePaketDataBucket(effectiveStoreId, 'products', nextProducts);

    const changes: string[] = [];
    if (old && old.name !== updated.name) changes.push(`Nama: "${old.name}" → "${updated.name}"`);
    if (old && old.sellingPrice !== updated.sellingPrice) {
      changes.push(
        `Jual: ${formatRupiah(old.sellingPrice).replace(',00', '')} → ${formatRupiah(updated.sellingPrice).replace(',00', '')}`
      );
    }
    if (old && old.costPrice !== updated.costPrice) {
      changes.push(
        `Modal: ${formatRupiah(old.costPrice).replace(',00', '')} → ${formatRupiah(updated.costPrice).replace(',00', '')}`
      );
    }
    if (old && old.currentStock !== updated.currentStock) {
      changes.push(`Stok: ${old.currentStock} → ${updated.currentStock} pcs`);
    }
    if (note) changes.push(note);

    const nextLogs = appendAuditLog(
      effectiveStoreId,
      dataset.auditLogs,
      'produk',
      `Edit Produk: ${updated.name}`,
      `${actor} mengubah ${changes.join(' • ') || updated.name}`,
      actor,
      updated.id
    );
    setDataset(prev => ({ ...prev, products: nextProducts, auditLogs: nextLogs }));
    enqueuePaketDataSync(
      effectiveStoreId,
      [
        { kind: 'UPSERT_PRODUCTS', items: [nextProduct] },
        ...(nextLogs[0] ? [{ kind: 'UPSERT_AUDIT_LOGS' as const, items: [nextLogs[0]] }] : []),
      ],
      googleUid
    );
    showToast?.(`Perubahan produk "${updated.name}" disimpan.`);
  };

  const handleDeleteProduct = (product: PaketDataProduct) => {
    const doDelete = () => {
      const nextProducts = dataset.products.filter(p => p.id !== product.id);
      savePaketDataBucket(effectiveStoreId, 'products', nextProducts);
      const nextLogs = appendAuditLog(
        effectiveStoreId,
        dataset.auditLogs,
        'produk',
        'Hapus Produk',
        `${actor} menghapus produk "${product.name}" (${product.operator})`,
        actor
      );
      setDataset(prev => ({ ...prev, products: nextProducts, auditLogs: nextLogs }));
      enqueuePaketDataSync(
        effectiveStoreId,
        [
          { kind: 'DELETE_PRODUCT', itemId: product.id },
          ...(nextLogs[0] ? [{ kind: 'UPSERT_AUDIT_LOGS' as const, items: [nextLogs[0]] }] : []),
        ],
        googleUid
      );
      showToast?.(`Produk "${product.name}" dihapus.`);
    };

    if (onConfirm) {
      onConfirm('Hapus Produk Paket Data', `Hapus "${product.name}" dari daftar Paket Data?`, doDelete);
    } else if (window.confirm(`Hapus "${product.name}" dari Paket Data?`)) {
      doDelete();
    }
  };

  // ── TAHAP 2 HANDLERS (STOK, QRIS, CLOSING, JUAL SUSULAN) ──
  const handleOpenShift = (
    shiftName: string,
    shiftNumber: number,
    cashierName: string,
    adjustedStocks?: Record<string, number>,
    adjustReason?: string
  ) => {
    const now = getLocalISOString();
    const initialStocks: Record<string, number> = {};
    let nextProducts = dataset.products;
    const prevLogCount = dataset.auditLogs.length;
    let nextLogs = dataset.auditLogs;

    if (adjustedStocks && Object.keys(adjustedStocks).length > 0) {
      const reasonText = (adjustReason || 'Penyesuaian stok awal saat buka toko').trim();
      nextProducts = dataset.products.map(p => {
        if (p.isHidden) return p;
        const oldStk = Math.max(0, Number(p.currentStock) || 0);
        const targetStk = adjustedStocks[p.id];
        if (targetStk !== undefined && targetStk !== oldStk) {
          const delta = targetStk - oldStk;
          const lossAmount = delta < 0 ? Math.abs(delta) * Math.max(0, Number(p.costPrice) || 0) : 0;
          nextLogs = appendAuditLog(
            effectiveStoreId,
            nextLogs,
            'stok',
            delta < 0 ? `[Audit Hilang/Rusak] Revisi Awal: ${p.name}` : `Revisi Stok Awal: ${p.name}`,
            `${cashierName || actor} menyesuaikan stok awal "${p.name}" (${oldStk} → ${targetStk} pcs) • Alasan: ${reasonText}${
              lossAmount > 0 ? ` • Potensi Rugi Modal: ${formatRupiah(lossAmount).replace(',00', '')}` : ''
            }`,
            cashierName || actor,
            p.id,
            {
              oldStock: oldStk,
              newStock: targetStk,
              delta,
              reasonType: delta < 0 ? 'audit_loss' : 'adjustment',
              unitCost: p.costPrice,
              unitPrice: p.sellingPrice,
              lossAmount,
              isHighRisk: delta < 0,
            }
          );
          return { ...p, currentStock: targetStk, updatedAt: now };
        }
        return p;
      });
      savePaketDataBucket(effectiveStoreId, 'products', nextProducts);
    }

    nextProducts
      .filter(p => !p.isHidden)
      .forEach(p => {
        initialStocks[p.id] = Math.max(0, Number(p.currentStock) || 0);
      });

    const todayDate = getLocalDateString();
    const newShift: PaketDataActiveShift = {
      id: generatePaketDataId('SHF'),
      storeId: effectiveStoreId,
      status: 'OPEN',
      shiftNumber,
      shiftName,
      date: todayDate,
      openedAt: now,
      openedBy: cashierName || actor,
      initialStocks,
      incomingStocks: {},
      finalInputs: {},
    };
    savePaketDataBucket(effectiveStoreId, 'activeShift', newShift);

    let nextQris = dataset.qrisSales;
    const transitionId = getPendingShift2Id(todayDate);
    let linkedTransitionCount = 0;
    if (shiftNumber === 2) {
      nextQris = dataset.qrisSales.map(q => {
        if (q.shiftId === transitionId) {
          linkedTransitionCount += 1;
          return { ...q, shiftId: newShift.id };
        }
        return q;
      });
      if (linkedTransitionCount > 0) {
        savePaketDataBucket(effectiveStoreId, 'qrisSales', nextQris);
      }
    }

    clearPaketDataAbsenPendingOpen(effectiveStoreId);
    setPendingAbsen(null);

    nextLogs = appendAuditLog(
      effectiveStoreId,
      nextLogs,
      'stok',
      `Buka ${shiftName}`,
      `${cashierName || actor} membuka ${shiftName} • ${Object.keys(initialStocks).length} produk aktif (${Object.values(initialStocks).reduce((a, b) => a + b, 0)} pcs) siap dipantau.${
        linkedTransitionCount > 0 ? ` • ${linkedTransitionCount} transaksi QRIS Transisi Shift 2 otomatis ditautkan.` : ''
      }`,
      cashierName || actor
    );
    setDataset(prev => ({
      ...prev,
      products: nextProducts,
      activeShift: newShift,
      qrisSales: nextQris,
      auditLogs: nextLogs,
    }));
    const addedLogCount = nextLogs.length - prevLogCount;
    const syncOps: PaketDataOutboxOpPayload[] = [
      { kind: 'UPSERT_ACTIVE_SHIFT', item: newShift },
      { kind: 'UPSERT_STORE_SETTINGS', pendingAbsen: null, hasPendingAbsen: true },
    ];
    if (adjustedStocks && Object.keys(adjustedStocks).length > 0) {
      const changedProds = nextProducts.filter(p => adjustedStocks[p.id] !== undefined);
      if (changedProds.length > 0) syncOps.push({ kind: 'UPSERT_PRODUCTS', items: changedProds });
    }
    if (linkedTransitionCount > 0) {
      const linkedQris = nextQris.filter(q => q.shiftId === newShift.id);
      if (linkedQris.length > 0) syncOps.push({ kind: 'UPSERT_QRIS_SALES', items: linkedQris });
    }
    if (addedLogCount > 0) {
      syncOps.push({ kind: 'UPSERT_AUDIT_LOGS', items: nextLogs.slice(0, addedLogCount) });
    }
    enqueuePaketDataSync(effectiveStoreId, syncOps, googleUid);
    showToast?.(
      linkedTransitionCount > 0
        ? `${shiftName} dibuka & ${linkedTransitionCount} transaksi QRIS Transisi Shift 2 ditautkan.`
        : `${shiftName} dibuka & stok awal dikunci.`
    );
  };

  const handleUpdateFinalInput = (productId: string, val: number | '') => {
    if (!dataset.activeShift || dataset.activeShift.status !== 'OPEN') return;
    const nextShift: PaketDataActiveShift = {
      ...dataset.activeShift,
      finalInputs: { ...dataset.activeShift.finalInputs, [productId]: val },
    };
    savePaketDataBucket(effectiveStoreId, 'activeShift', nextShift);
    setDataset(prev => ({ ...prev, activeShift: nextShift }));
    if (finalInputSyncTimerRef.current) window.clearTimeout(finalInputSyncTimerRef.current);
    finalInputSyncTimerRef.current = window.setTimeout(() => {
      enqueuePaketDataSync(effectiveStoreId, [{ kind: 'UPSERT_ACTIVE_SHIFT', item: nextShift }], googleUid);
    }, 450);
  };

  const handleAddStockEntry = (product: PaketDataProduct, qty: number, newCostPrice: number, note: string) => {
    const prevStock = Math.max(0, Number(product.currentStock) || 0);
    const newStock = prevStock + qty;
    const now = getLocalISOString();

    const nextProducts = dataset.products.map(p =>
      p.id === product.id
        ? { ...p, currentStock: newStock, costPrice: newCostPrice || p.costPrice, updatedAt: now }
        : p
    );
    savePaketDataBucket(effectiveStoreId, 'products', nextProducts);

    const entry: PaketDataStockEntry = {
      id: generatePaketDataId('STK'),
      storeId: effectiveStoreId,
      productId: product.id,
      productName: product.name,
      operator: product.operator,
      qty,
      costPrice: newCostPrice,
      totalCost: qty * newCostPrice,
      previousStock: prevStock,
      newStock,
      cashierName: actor,
      note: note || undefined,
      date: getLocalDateString(),
      timestamp: now,
    };
    const nextEntries = [entry, ...dataset.stockEntries];
    savePaketDataBucket(effectiveStoreId, 'stockEntries', nextEntries);

    let nextShift = dataset.activeShift;
    if (nextShift && nextShift.status === 'OPEN') {
      nextShift = {
        ...nextShift,
        incomingStocks: {
          ...nextShift.incomingStocks,
          [product.id]: (nextShift.incomingStocks[product.id] || 0) + qty,
        },
      };
      savePaketDataBucket(effectiveStoreId, 'activeShift', nextShift);
    }

    const nextLogs = appendAuditLog(
      effectiveStoreId,
      dataset.auditLogs,
      'stok',
      `Tambah Stok: ${product.name}`,
      `${actor} menambah stok "${product.name}" +${qty} pcs (${prevStock} → ${newStock} pcs)${note ? ` • Catatan: ${note}` : ''}`,
      actor,
      product.id
    );
    setDataset(prev => ({
      ...prev,
      products: nextProducts,
      stockEntries: nextEntries,
      activeShift: nextShift,
      auditLogs: nextLogs,
    }));
    const updatedProd = nextProducts.find(p => p.id === product.id);
    const restockOps: PaketDataOutboxOpPayload[] = [
      { kind: 'UPSERT_STOCK_ENTRIES', items: [entry] },
      ...(updatedProd ? [{ kind: 'UPSERT_PRODUCTS' as const, items: [updatedProd] }] : []),
      ...(nextShift ? [{ kind: 'UPSERT_ACTIVE_SHIFT' as const, item: nextShift }] : []),
      ...(nextLogs[0] ? [{ kind: 'UPSERT_AUDIT_LOGS' as const, items: [nextLogs[0]] }] : []),
    ];
    enqueuePaketDataSync(effectiveStoreId, restockOps, googleUid);
    showToast?.(`Stok "${product.name}" bertambah +${qty} pcs.`);
  };

  const handleReviseStockManual = (
    product: PaketDataProduct,
    newStock: number,
    reason: string,
    reasonType: PaketDataAuditReasonType = 'adjustment'
  ) => {
    const prevStock = Math.max(0, Number(product.currentStock) || 0);
    const now = getLocalISOString();
    const nextProducts = dataset.products.map(p =>
      p.id === product.id ? { ...p, currentStock: newStock, updatedAt: now } : p
    );
    savePaketDataBucket(effectiveStoreId, 'products', nextProducts);

    let nextShift = dataset.activeShift;
    if (nextShift && nextShift.status === 'OPEN') {
      nextShift = {
        ...nextShift,
        initialStocks: { ...nextShift.initialStocks, [product.id]: newStock },
      };
      savePaketDataBucket(effectiveStoreId, 'activeShift', nextShift);
    }

    const delta = newStock - prevStock;
    const isLoss = delta < 0 && reasonType === 'audit_loss';
    const isSaleFix = delta < 0 && reasonType === 'sale';
    const lossAmount = isLoss ? Math.abs(delta) * Math.max(0, Number(product.costPrice) || 0) : 0;
    const titlePrefix = isLoss
      ? `[Audit Hilang/Rusak] ${product.name}`
      : isSaleFix
        ? `[Koreksi Penjualan] ${product.name}`
        : `Revisi Stok: ${product.name}`;

    const nextLogs = appendAuditLog(
      effectiveStoreId,
      dataset.auditLogs,
      'stok',
      titlePrefix,
      `${actor} mengubah stok "${product.name}" (${prevStock} → ${newStock} pcs) • ${
        isLoss ? 'Kategori: Hilang/Rusak' : isSaleFix ? 'Kategori: Penjualan' : 'Kategori: Koreksi'
      } • Alasan: ${reason}${lossAmount > 0 ? ` • Potensi Rugi Modal: ${formatRupiah(lossAmount).replace(',00', '')}` : ''}`,
      actor,
      product.id,
      {
        oldStock: prevStock,
        newStock,
        delta,
        reasonType,
        unitCost: product.costPrice,
        unitPrice: product.sellingPrice,
        lossAmount,
        isHighRisk: isLoss,
      }
    );
    setDataset(prev => ({
      ...prev,
      products: nextProducts,
      activeShift: nextShift,
      auditLogs: nextLogs,
    }));
    const revisedProd = nextProducts.find(p => p.id === product.id);
    const reviseOps: PaketDataOutboxOpPayload[] = [
      ...(revisedProd ? [{ kind: 'UPSERT_PRODUCTS' as const, items: [revisedProd] }] : []),
      ...(nextShift ? [{ kind: 'UPSERT_ACTIVE_SHIFT' as const, item: nextShift }] : []),
      ...(nextLogs[0] ? [{ kind: 'UPSERT_AUDIT_LOGS' as const, items: [nextLogs[0]] }] : []),
    ];
    enqueuePaketDataSync(effectiveStoreId, reviseOps, googleUid);
    showToast?.(
      lossAmount > 0
        ? `Audit rugi "${product.name}" dicatat (${formatRupiah(lossAmount).replace(',00', '')}).`
        : `Stok "${product.name}" direvisi menjadi ${newStock} pcs.`
    );
  };

  const handleAddQrisSale = (product: PaketDataProduct, qty: number) => {
    if (!dataset.activeShift || dataset.activeShift.status !== 'OPEN') return;
    const now = getLocalISOString();
    const sale: PaketDataQrisSale = {
      id: generatePaketDataId('QRS'),
      storeId: effectiveStoreId,
      shiftId: dataset.activeShift.id,
      productId: product.id,
      productName: product.name,
      operator: product.operator,
      qty,
      sellingPrice: product.sellingPrice,
      costPrice: product.costPrice,
      totalAmount: qty * product.sellingPrice,
      totalCost: qty * product.costPrice,
      cashierName: actor,
      date: getLocalDateString(),
      timestamp: now,
    };
    const nextQris = [sale, ...dataset.qrisSales];
    savePaketDataBucket(effectiveStoreId, 'qrisSales', nextQris);

    const nextLogs = appendAuditLog(
      effectiveStoreId,
      dataset.auditLogs,
      'qris',
      `Jual Cepat QRIS: ${product.name}`,
      `${actor} mencatat ${qty}x "${product.name}" via QRIS (${formatRupiah(sale.totalAmount).replace(',00', '')})`,
      actor,
      product.id
    );
    setDataset(prev => ({ ...prev, qrisSales: nextQris, auditLogs: nextLogs }));
    enqueuePaketDataSync(
      effectiveStoreId,
      [
        { kind: 'UPSERT_QRIS_SALES', items: [sale] },
        ...(nextLogs[0] ? [{ kind: 'UPSERT_AUDIT_LOGS' as const, items: [nextLogs[0]] }] : []),
      ],
      googleUid
    );
    showToast?.(`Tercatat ${qty}x "${product.name}" via QRIS.`);
  };

  const handleAddQrisSaleBatch = (
    items: Array<{ product: PaketDataProduct; qty: number }>,
    targetMode: 'active' | 'pending_shift2' = 'active'
  ) => {
    if (!dataset.activeShift || dataset.activeShift.status !== 'OPEN' || items.length === 0) return;
    const now = getLocalISOString();
    const dateStr = getLocalDateString();
    const targetShiftId =
      targetMode === 'pending_shift2' ? getPendingShift2Id(dateStr) : dataset.activeShift.id;

    const newSales: PaketDataQrisSale[] = items.map(({ product, qty }) => ({
      id: generatePaketDataId('QRS'),
      storeId: effectiveStoreId,
      shiftId: targetShiftId,
      productId: product.id,
      productName: product.name,
      operator: product.operator,
      qty,
      sellingPrice: product.sellingPrice,
      costPrice: product.costPrice,
      totalAmount: qty * product.sellingPrice,
      totalCost: qty * product.costPrice,
      cashierName: actor,
      date: dateStr,
      timestamp: now,
    }));

    const nextQris = [...newSales, ...dataset.qrisSales];
    savePaketDataBucket(effectiveStoreId, 'qrisSales', nextQris);

    const prevLogCount = dataset.auditLogs.length;
    let nextLogs = dataset.auditLogs;
    const isShift2Trans = targetMode === 'pending_shift2';
    newSales.forEach(s => {
      nextLogs = appendAuditLog(
        effectiveStoreId,
        nextLogs,
        'qris',
        `${isShift2Trans ? 'QRIS Shift 2 (Transisi)' : 'Jual Cepat QRIS'}: ${s.productName}`,
        `${actor} mencatat ${s.qty}x "${s.productName}" via ${isShift2Trans ? 'QRIS Shift 2 Transisi' : 'QRIS'} (${formatRupiah(s.totalAmount).replace(',00', '')})`,
        actor,
        s.productId
      );
    });

    setDataset(prev => ({ ...prev, qrisSales: nextQris, auditLogs: nextLogs }));
    const addedLogCount = nextLogs.length - prevLogCount;
    enqueuePaketDataSync(
      effectiveStoreId,
      [
        { kind: 'UPSERT_QRIS_SALES', items: newSales },
        ...(addedLogCount > 0 ? [{ kind: 'UPSERT_AUDIT_LOGS' as const, items: nextLogs.slice(0, addedLogCount) }] : []),
      ],
      googleUid
    );
    const totalPcs = newSales.reduce((a, b) => a + b.qty, 0);
    const totalRp = newSales.reduce((a, b) => a + b.totalAmount, 0);
    showToast?.(
      isShift2Trans
        ? `Tersimpan ${newSales.length} produk (${totalPcs} pcs • ${formatRupiah(totalRp).replace(',00', '')}) ke QRIS Shift 2 (Transisi).`
        : `Tersimpan ${newSales.length} produk (${totalPcs} pcs • ${formatRupiah(totalRp).replace(',00', '')}) via QRIS.`
    );
  };

  const handleCancelQrisSale = (sale: PaketDataQrisSale) => {
    const nextQris = dataset.qrisSales.filter(q => q.id !== sale.id);
    savePaketDataBucket(effectiveStoreId, 'qrisSales', nextQris);
    const nextLogs = appendAuditLog(
      effectiveStoreId,
      dataset.auditLogs,
      'qris',
      `[QRIS Batal] ${sale.productName}`,
      `${actor} membatalkan catatan QRIS ${sale.qty}x "${sale.productName}" (${formatRupiah(sale.totalAmount).replace(',00', '')}) sebelum closing`,
      actor,
      sale.productId
    );
    setDataset(prev => ({ ...prev, qrisSales: nextQris, auditLogs: nextLogs }));
    enqueuePaketDataSync(
      effectiveStoreId,
      [
        { kind: 'DELETE_QRIS_SALE', itemId: sale.id },
        ...(nextLogs[0] ? [{ kind: 'UPSERT_AUDIT_LOGS' as const, items: [nextLogs[0]] }] : []),
      ],
      googleUid
    );
    showToast?.(`Catatan QRIS "${sale.productName}" dibatalkan.`);
  };

  const handleCompleteClosing = (params: {
    cashierFromName: string;
    cashierToName: string;
    cashPhysical: number;
    note: string;
  }) => {
    if (!dataset.activeShift || dataset.activeShift.status !== 'OPEN') return;
    const shift = dataset.activeShift;
    const shiftQris = dataset.qrisSales.filter(q => q.shiftId === shift.id);
    const qrisMap: Record<string, number> = {};
    shiftQris.forEach(q => {
      qrisMap[q.productId] = (qrisMap[q.productId] || 0) + q.qty;
    });

    const items: PaketDataClosingItem[] = [];
    const finalStockMap: Record<string, number> = {};
    const lowAlerts: PaketDataProduct[] = [];

    let totalInitialStock = 0;
    let totalIncomingStock = 0;
    let totalFinalStock = 0;
    let totalSoldPcs = 0;
    let totalCashPcs = 0;
    let totalQrisPcs = 0;
    let totalOmset = 0;
    let totalModalHpp = 0;
    let qrisAmount = 0;
    let cashExpected = 0;

    dataset.products
      .filter(p => !p.isHidden)
      .forEach(p => {
        const calc = computeShiftOpnameRow({
          initialStock: shift.initialStocks[p.id] ?? p.currentStock,
          incomingStock: shift.incomingStocks[p.id] || 0,
          qrisPcs: qrisMap[p.id] || 0,
          finalPhysicalInput: shift.finalInputs[p.id],
          costPrice: p.costPrice,
          sellingPrice: p.sellingPrice,
        });

        finalStockMap[p.id] = calc.finalStock;
        if (calc.finalStock <= p.minStockLevel) {
          lowAlerts.push({ ...p, currentStock: calc.finalStock });
        }

        totalInitialStock += calc.initialStock;
        totalIncomingStock += calc.incomingStock;
        totalFinalStock += calc.finalStock;
        totalSoldPcs += calc.soldPcs;
        totalCashPcs += calc.cashPcs;
        totalQrisPcs += calc.qrisPcs;
        totalOmset += calc.totalOmset;
        totalModalHpp += calc.totalCost;
        qrisAmount += calc.qrisAmount;
        cashExpected += calc.cashAmount;

        if (calc.soldPcs > 0 || calc.incomingStock > 0) {
          items.push({
            productId: p.id,
            productName: p.name,
            operator: p.operator,
            costPrice: p.costPrice,
            sellingPrice: p.sellingPrice,
            initialStock: calc.initialStock,
            incomingStock: calc.incomingStock,
            finalStock: calc.finalStock,
            soldPcs: calc.soldPcs,
            qrisPcs: calc.qrisPcs,
            cashPcs: calc.cashPcs,
            qrisAmount: calc.qrisAmount,
            cashAmount: calc.cashAmount,
            totalOmset: calc.totalOmset,
            totalCost: calc.totalCost,
            profit: calc.profit,
          });
        }
      });

    const now = getLocalISOString();
    const closingId = generatePaketDataId('CLS');
    const closingRecord: PaketDataClosingRecord = {
      id: closingId,
      storeId: effectiveStoreId,
      shiftNumber: shift.shiftNumber,
      shiftName: shift.shiftName,
      date: shift.date,
      timestamp: now,
      cashierFromName: params.cashierFromName,
      cashierToName: params.cashierToName,
      totalInitialStock,
      totalIncomingStock,
      totalFinalStock,
      totalSoldPcs,
      totalCashPcs,
      totalQrisPcs,
      totalOmset,
      totalModalHpp,
      totalLabaBersih: totalOmset - totalModalHpp,
      qrisAmount,
      cashExpected,
      cashPhysical: params.cashPhysical,
      cashDifference: params.cashPhysical - cashExpected,
      isLocked: true,
      note: params.note || undefined,
      items,
    };

    const nextClosings = [closingRecord, ...dataset.closings];
    savePaketDataBucket(effectiveStoreId, 'closings', nextClosings);

    const nextProducts = dataset.products.map(p =>
      finalStockMap[p.id] !== undefined
        ? { ...p, currentStock: finalStockMap[p.id], updatedAt: now }
        : p
    );
    savePaketDataBucket(effectiveStoreId, 'products', nextProducts);

    const closedShift: PaketDataActiveShift = {
      ...shift,
      status: 'CLOSED',
      closedAt: now,
      closingId,
    };
    savePaketDataBucket(effectiveStoreId, 'activeShift', closedShift);

    const prevLogCount = dataset.auditLogs.length;
    let nextLogs = appendAuditLog(
      effectiveStoreId,
      dataset.auditLogs,
      'closing',
      `Closing ${shift.shiftName} Selesai`,
      `${params.cashierFromName} → ${params.cashierToName} • Laku ${totalSoldPcs} pcs (Cash ${formatRupiah(cashExpected).replace(',00', '')} | QRIS ${formatRupiah(qrisAmount).replace(',00', '')}) • Selisih: ${formatRupiah(closingRecord.cashDifference).replace(',00', '')}`,
      params.cashierFromName
    );

    if (lowAlerts.length > 0) {
      nextLogs = appendAuditLog(
        effectiveStoreId,
        nextLogs,
        'alert',
        `Peringatan Stok Menipis (${lowAlerts.length} Produk)`,
        lowAlerts
          .slice(0, 5)
          .map(p => `${p.name} (${p.currentStock} pcs)`)
          .join(', '),
        'Sistem'
      );
    }

    setDataset(prev => ({
      ...prev,
      products: nextProducts,
      closings: nextClosings,
      activeShift: closedShift,
      auditLogs: nextLogs,
    }));
    if (finalInputSyncTimerRef.current) {
      window.clearTimeout(finalInputSyncTimerRef.current);
      finalInputSyncTimerRef.current = null;
    }
    const addedLogCount = nextLogs.length - prevLogCount;
    const updatedProducts = nextProducts.filter(p => finalStockMap[p.id] !== undefined);
    enqueuePaketDataSync(
      effectiveStoreId,
      [
        { kind: 'UPSERT_CLOSINGS', items: [closingRecord] },
        { kind: 'UPSERT_ACTIVE_SHIFT', item: closedShift },
        ...(updatedProducts.length > 0 ? [{ kind: 'UPSERT_PRODUCTS' as const, items: updatedProducts }] : []),
        ...(addedLogCount > 0 ? [{ kind: 'UPSERT_AUDIT_LOGS' as const, items: nextLogs.slice(0, addedLogCount) }] : []),
      ],
      googleUid
    );
    showToast?.(`${shift.shiftName} selesai ditutup & stok akhir diperbarui.`);
  };

  const handleUnlockClosingForOwner = (closingId: string) => {
    const target = dataset.closings.find(c => c.id === closingId);
    if (!target) return;
    const nextClosings = dataset.closings.map(c =>
      c.id === closingId ? { ...c, isLocked: false } : c
    );
    savePaketDataBucket(effectiveStoreId, 'closings', nextClosings);

    let nextShift = dataset.activeShift;
    if (nextShift && nextShift.closingId === closingId) {
      nextShift = { ...nextShift, status: 'OPEN' };
      savePaketDataBucket(effectiveStoreId, 'activeShift', nextShift);
    }

    const nextLogs = appendAuditLog(
      effectiveStoreId,
      dataset.auditLogs,
      'closing',
      `Buka Revisi ${target.shiftName} (Owner)`,
      `${actor} membuka kembali kunci closing ${target.shiftName} tanggal ${target.date} untuk revisi.`,
      actor
    );
    setDataset(prev => ({ ...prev, closings: nextClosings, activeShift: nextShift, auditLogs: nextLogs }));
    const unlockedClosing = nextClosings.find(c => c.id === closingId);
    enqueuePaketDataSync(
      effectiveStoreId,
      [
        ...(unlockedClosing ? [{ kind: 'UPSERT_CLOSINGS' as const, items: [unlockedClosing] }] : []),
        ...(nextShift ? [{ kind: 'UPSERT_ACTIVE_SHIFT' as const, item: nextShift }] : []),
        ...(nextLogs[0] ? [{ kind: 'UPSERT_AUDIT_LOGS' as const, items: [nextLogs[0]] }] : []),
      ],
      googleUid
    );
    showToast?.(`Kunci closing ${target.shiftName} dibuka oleh Owner.`);
  };

  const handleAddAfterClosingSale = (params: {
    product: PaketDataProduct;
    qty: number;
    paymentMethod: 'CASH' | 'QRIS';
    cashDestination: 'TITIP_LACI' | 'SETOR_OWNER';
  }) => {
    const now = getLocalISOString();
    const prevStock = Math.max(0, Number(params.product.currentStock) || 0);
    const newStock = Math.max(0, prevStock - params.qty);

    const nextProducts = dataset.products.map(p =>
      p.id === params.product.id ? { ...p, currentStock: newStock, updatedAt: now } : p
    );
    savePaketDataBucket(effectiveStoreId, 'products', nextProducts);

    const sale: PaketDataAfterClosingSale = {
      id: generatePaketDataId('SSL'),
      storeId: effectiveStoreId,
      closingId: dataset.activeShift?.closingId,
      productId: params.product.id,
      productName: params.product.name,
      operator: params.product.operator,
      qty: params.qty,
      sellingPrice: params.product.sellingPrice,
      costPrice: params.product.costPrice,
      totalAmount: params.qty * params.product.sellingPrice,
      totalCost: params.qty * params.product.costPrice,
      paymentMethod: params.paymentMethod,
      cashDestination: params.cashDestination,
      cashierName: actor,
      date: getLocalDateString(),
      timestamp: now,
      acknowledgedByMorningCashier: false,
    };

    const nextSusulan = [sale, ...dataset.afterClosingSales];
    savePaketDataBucket(effectiveStoreId, 'afterClosingSales', nextSusulan);

    const payInfo =
      params.paymentMethod === 'CASH'
        ? `Cash ${formatRupiah(sale.totalAmount).replace(',00', '')} — ${params.cashDestination === 'TITIP_LACI' ? 'Titip di Laci' : 'Setor Owner'}`
        : `QRIS ${formatRupiah(sale.totalAmount).replace(',00', '')}`;

    const nextLogs = appendAuditLog(
      effectiveStoreId,
      dataset.auditLogs,
      'susulan',
      `Jual Susulan: ${params.product.name}`,
      `Pasca closing: ${params.qty}x "${params.product.name}" (${payInfo}) oleh ${actor} • Stok ${prevStock} → ${newStock} pcs`,
      actor,
      params.product.id
    );

    setDataset(prev => ({
      ...prev,
      products: nextProducts,
      afterClosingSales: nextSusulan,
      auditLogs: nextLogs,
    }));
    const updatedProd = nextProducts.find(p => p.id === params.product.id);
    enqueuePaketDataSync(
      effectiveStoreId,
      [
        { kind: 'UPSERT_AFTER_CLOSING_SALES', items: [sale] },
        ...(updatedProd ? [{ kind: 'UPSERT_PRODUCTS' as const, items: [updatedProd] }] : []),
        ...(nextLogs[0] ? [{ kind: 'UPSERT_AUDIT_LOGS' as const, items: [nextLogs[0]] }] : []),
      ],
      googleUid
    );
    showToast?.(`Jual susulan ${params.qty}x "${params.product.name}" disimpan & stok disesuaikan.`);
  };

  const handleAddAfterClosingSaleBatch = (params: {
    items: Array<{ product: PaketDataProduct; qty: number }>;
    paymentMethod: 'CASH' | 'QRIS';
    cashDestination: 'TITIP_LACI' | 'SETOR_OWNER';
  }) => {
    if (params.items.length === 0) return;
    const now = getLocalISOString();
    const dateStr = getLocalDateString();

    const qtyByProd = new Map<string, number>();
    params.items.forEach(({ product, qty }) => {
      qtyByProd.set(product.id, (qtyByProd.get(product.id) || 0) + qty);
    });

    const nextProducts = dataset.products.map(p => {
      const deduct = qtyByProd.get(p.id) || 0;
      if (deduct <= 0) return p;
      const prevStock = Math.max(0, Number(p.currentStock) || 0);
      return { ...p, currentStock: Math.max(0, prevStock - deduct), updatedAt: now };
    });
    savePaketDataBucket(effectiveStoreId, 'products', nextProducts);

    const newSales: PaketDataAfterClosingSale[] = params.items.map(({ product, qty }) => ({
      id: generatePaketDataId('SSL'),
      storeId: effectiveStoreId,
      closingId: dataset.activeShift?.closingId,
      productId: product.id,
      productName: product.name,
      operator: product.operator,
      qty,
      sellingPrice: product.sellingPrice,
      costPrice: product.costPrice,
      totalAmount: qty * product.sellingPrice,
      totalCost: qty * product.costPrice,
      paymentMethod: params.paymentMethod,
      cashDestination: params.cashDestination,
      cashierName: actor,
      date: dateStr,
      timestamp: now,
      acknowledgedByMorningCashier: false,
    }));

    const nextSusulan = [...newSales, ...dataset.afterClosingSales];
    savePaketDataBucket(effectiveStoreId, 'afterClosingSales', nextSusulan);

    const prevLogCount = dataset.auditLogs.length;
    let nextLogs = dataset.auditLogs;
    params.items.forEach(({ product, qty }) => {
      const prevStock = Math.max(0, Number(product.currentStock) || 0);
      const newStock = Math.max(0, prevStock - qty);
      const totalAmt = qty * product.sellingPrice;
      const payInfo =
        params.paymentMethod === 'CASH'
          ? `Cash ${formatRupiah(totalAmt).replace(',00', '')} — ${params.cashDestination === 'TITIP_LACI' ? 'Titip di Laci' : 'Setor Owner'}`
          : `QRIS ${formatRupiah(totalAmt).replace(',00', '')}`;
      nextLogs = appendAuditLog(
        effectiveStoreId,
        nextLogs,
        'susulan',
        `Jual Susulan: ${product.name}`,
        `Pasca closing: ${qty}x "${product.name}" (${payInfo}) oleh ${actor} • Stok ${prevStock} → ${newStock} pcs`,
        actor,
        product.id
      );
    });

    setDataset(prev => ({
      ...prev,
      products: nextProducts,
      afterClosingSales: nextSusulan,
      auditLogs: nextLogs,
    }));
    const addedLogCount = nextLogs.length - prevLogCount;
    const updatedProds = nextProducts.filter(p => qtyByProd.has(p.id));
    enqueuePaketDataSync(
      effectiveStoreId,
      [
        { kind: 'UPSERT_AFTER_CLOSING_SALES', items: newSales },
        ...(updatedProds.length > 0 ? [{ kind: 'UPSERT_PRODUCTS' as const, items: updatedProds }] : []),
        ...(addedLogCount > 0 ? [{ kind: 'UPSERT_AUDIT_LOGS' as const, items: nextLogs.slice(0, addedLogCount) }] : []),
      ],
      googleUid
    );
    const totalPcs = newSales.reduce((a, b) => a + b.qty, 0);
    const totalRp = newSales.reduce((a, b) => a + b.totalAmount, 0);
    showToast?.(`Jual pasca closing (${newSales.length} produk • ${totalPcs} pcs • ${formatRupiah(totalRp).replace(',00', '')}) disimpan.`);
  };

  const handleCancelAfterClosingSale = (sale: PaketDataAfterClosingSale) => {
    const now = getLocalISOString();
    const targetProd = dataset.products.find(p => p.id === sale.productId);
    const prevStock = Math.max(0, Number(targetProd?.currentStock) || 0);
    const restoredStock = prevStock + sale.qty;

    const nextProducts = dataset.products.map(p =>
      p.id === sale.productId ? { ...p, currentStock: restoredStock, updatedAt: now } : p
    );
    savePaketDataBucket(effectiveStoreId, 'products', nextProducts);

    const nextSusulan = dataset.afterClosingSales.filter(s => s.id !== sale.id);
    savePaketDataBucket(effectiveStoreId, 'afterClosingSales', nextSusulan);

    const nextLogs = appendAuditLog(
      effectiveStoreId,
      dataset.auditLogs,
      'susulan',
      `[Pasca Closing Batal] ${sale.productName}`,
      `${actor} membatalkan jual susulan ${sale.qty}x "${sale.productName}" (${formatRupiah(sale.totalAmount).replace(',00', '')}) • Stok dikembalikan ${prevStock} → ${restoredStock} pcs`,
      actor,
      sale.productId
    );

    setDataset(prev => ({
      ...prev,
      products: nextProducts,
      afterClosingSales: nextSusulan,
      auditLogs: nextLogs,
    }));
    const restoredProd = nextProducts.find(p => p.id === sale.productId);
    enqueuePaketDataSync(
      effectiveStoreId,
      [
        { kind: 'DELETE_AFTER_CLOSING_SALE', itemId: sale.id },
        ...(restoredProd ? [{ kind: 'UPSERT_PRODUCTS' as const, items: [restoredProd] }] : []),
        ...(nextLogs[0] ? [{ kind: 'UPSERT_AUDIT_LOGS' as const, items: [nextLogs[0]] }] : []),
      ],
      googleUid
    );
    showToast?.(`Jual pasca closing "${sale.productName}" dibatalkan & stok dikembalikan.`);
  };

  const handleAcknowledgeMorningAlerts = () => {
    const nextSusulan = dataset.afterClosingSales.map(s => ({ ...s, acknowledgedByMorningCashier: true }));
    savePaketDataBucket(effectiveStoreId, 'afterClosingSales', nextSusulan);
    setDataset(prev => ({ ...prev, afterClosingSales: nextSusulan }));
    enqueuePaketDataSync(
      effectiveStoreId,
      nextSusulan.length > 0 ? [{ kind: 'UPSERT_AFTER_CLOSING_SALES', items: nextSusulan }] : [],
      googleUid
    );
    showToast?.('Info susulan malam ditandai sudah dibaca.');
  };

  const isShiftOpen = Boolean(dataset.activeShift && dataset.activeShift.status === 'OPEN');
  const isShiftClosed = Boolean(dataset.activeShift && dataset.activeShift.status === 'CLOSED');
  const activeProductsList = dataset.products.filter(p => !p.isHidden);

  const handleOpenQuickQrisModal = () => {
    if (!isShiftOpen) {
      showToast?.('Shift belum dibuka. Buka toko dulu lewat Atur Stok Awal.');
      setRequestedStokModal('buka');
      setActiveTab('stok');
      return;
    }
    if (activeProductsList.length === 0) {
      showToast?.('Tambahkan produk terlebih dahulu sebelum Jual Cepat.');
      setEditingProductTarget(null);
      setProductModalMode('choice');
      return;
    }
    setQuickSellModal('qris');
  };

  const handleOpenQuickQrisShift2Modal = () => {
    if (!isShiftOpen || dataset.activeShift?.shiftNumber !== 1) {
      showToast?.('Mode transisi hanya aktif saat Shift 1 masih berjalan.');
      return;
    }
    if (activeProductsList.length === 0) {
      showToast?.('Tambahkan produk terlebih dahulu sebelum Jual Cepat.');
      setEditingProductTarget(null);
      setProductModalMode('choice');
      return;
    }
    setQuickSellModal('qris-shift2');
  };

  const handleOpenQuickSusulanModal = () => {
    if (pendingAbsen) {
      showToast?.('Absen baru terdeteksi. Wajib Buka Toko & Atur Stok Awal terlebih dahulu.');
      setRequestedStokModal('buka');
      setActiveTab('stok');
      return;
    }
    if (isShiftOpen) {
      showToast?.('Shift masih aktif. Gunakan Jual Cepat QRIS untuk transaksi non-tunai.');
      return;
    }
    const available = activeProductsList.filter(p => p.currentStock > 0);
    if (available.length === 0) {
      showToast?.('Tidak ada stok tersisa untuk Jual Pasca Closing.');
      return;
    }
    setQuickSellModal('susulan');
  };

  const handleDockQuickSell = () => {
    if (isShiftOpen) {
      handleOpenQuickQrisModal();
    } else if (isShiftClosed && !pendingAbsen) {
      handleOpenQuickSusulanModal();
    } else {
      showToast?.('Toko belum dibuka. Silakan Atur Stok Awal dulu untuk membuka shift.');
      setRequestedStokModal('buka');
      setActiveTab('stok');
    }
  };

  const handleDockTambahStok = () => {
    if (!isShiftOpen) {
      showToast?.('Toko belum dibuka. Buka toko dulu lewat Atur Stok Awal.');
      setRequestedStokModal('buka');
      setActiveTab('stok');
      return;
    }
    setRequestedStokModal('tambah');
    setActiveTab('stok');
  };

  const activeCashierDisplay = isCashierMode
    ? actor
    : dataset.activeShift?.status === 'OPEN'
      ? dataset.activeShift.openedBy
      : actor;
  const activeShiftDisplay = isCashierMode
    ? loggedInShiftInfo.shiftName
    : dataset.activeShift?.status === 'OPEN'
      ? dataset.activeShift.shiftName
      : loggedInShiftInfo.shiftName;
  const cleanStoreAddress = (storeSubtext || '')
    .replace(/^\s*alamat\s*[:\-]\s*/i, '')
    .trim();
  const resolvedStoreId =
    pantauStoreId && pantauStoreId !== 'all'
      ? pantauStoreId
      : activeStoreId && activeStoreId !== 'all'
        ? activeStoreId
        : (stores[0]?.id || 'default');
  const resolvedLogo = storePhoto || '/logo_icon.png';

  const liveDateLabel = liveNow.toLocaleDateString('id-ID', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const liveTimeLabel = liveNow.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="w-full h-full flex-1 overflow-y-auto bg-slate-50 dark:bg-slate-900 relative z-10">
      {/* Header Utama Ringkas: Kiri Logo + Nama Toko + Alamat; Kanan Filter Owner atau Nama Kasir Live + Hari/Tgl/Jam + Panel Samping */}
      <header className="theme-header text-white px-3 py-1.5 shadow-sm">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2">
          {/* Kiri: Logo Alfaza + Nama Toko + Alamat langsung (tanpa pill nama kasir di samping alamat) */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <img
              src={resolvedLogo}
              onError={(e) => {
                e.currentTarget.src = '/logo_icon.png';
              }}
              alt={storeName || 'Alfaza'}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl object-cover border border-white/25 shadow-sm shrink-0 bg-white/10"
            />

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <h1 className="text-xs sm:text-sm font-black text-white leading-tight truncate uppercase tracking-tight">
                  {storeName || 'LOKET ALFAZA'}
                </h1>
                {syncStatus.state !== 'idle' && (
                  <span
                    title={
                      syncStatus.state === 'error'
                        ? syncStatus.errorMessage || 'Gagal sinkronisasi cloud'
                        : syncStatus.state === 'offline'
                          ? `Offline (${syncStatus.pendingCount} antrean)`
                          : syncStatus.state === 'syncing'
                            ? 'Menyinkronkan ke cloud...'
                            : 'Tersinkron ke cloud paket_data'
                    }
                    className={cn(
                      'px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase shrink-0',
                      syncStatus.state === 'synced'
                        ? 'bg-emerald-400/25 text-emerald-100 border border-emerald-300/40'
                        : syncStatus.state === 'syncing'
                          ? 'bg-sky-400/30 text-white animate-pulse'
                          : syncStatus.state === 'offline'
                            ? 'bg-amber-400/30 text-amber-100'
                            : 'bg-rose-500/80 text-white'
                    )}
                  >
                    {syncStatus.state === 'synced'
                      ? 'Cloud'
                      : syncStatus.state === 'syncing'
                        ? 'Sync...'
                        : syncStatus.state === 'offline'
                          ? `Offline${syncStatus.pendingCount > 0 ? ` (${syncStatus.pendingCount})` : ''}`
                          : 'Sync Err'}
                  </span>
                )}
              </div>
              {cleanStoreAddress && (
                <p className="text-[9.5px] sm:text-[10.5px] font-semibold text-blue-100/95 leading-tight truncate mt-0.5">
                  {cleanStoreAddress}
                </p>
              )}
            </div>
          </div>

          {/* Kanan: Filter Toko & Filter Kasir (Khusus Owner) ATAU Nama Kasir Live + Tanggal & Jam (Mode Kasir) + Panel Samping */}
          <div className="shrink-0 flex items-center gap-1.5">
            {kasirRole === 'owner' ? (
              <div className="flex flex-col gap-1 items-end">
                <div className="relative inline-flex items-center h-5 bg-white/15 hover:bg-white/20 border border-white/25 rounded-md px-1.5 w-[98px] sm:w-[130px]">
                  <select
                    value={resolvedStoreId}
                    onChange={(e) => setPantauStoreId?.(e.target.value)}
                    disabled={!setPantauStoreId || stores.length === 0}
                    className="w-full h-full py-0 m-0 bg-transparent text-white text-[9px] sm:text-[10px] font-black leading-none outline-none cursor-pointer appearance-none pr-3 truncate uppercase"
                    aria-label="Filter Toko"
                  >
                    {stores.length === 0 ? (
                      <option value={resolvedStoreId} className="text-slate-900">
                        {storeName || 'Toko'}
                      </option>
                    ) : (
                      stores.map(store => (
                        <option key={store.id} value={store.id} className="text-slate-900">
                          {store.name}
                        </option>
                      ))
                    )}
                  </select>
                  <ChevronDown className="w-2.5 h-2.5 text-white/85 absolute right-1 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>

                <div className="relative inline-flex items-center h-5 bg-white/15 hover:bg-white/20 border border-white/25 rounded-md px-1.5 w-[98px] sm:w-[130px]">
                  <select
                    value={selectedHeaderCashier}
                    onChange={(e) => handleHeaderCashierChange(e.target.value)}
                    className="w-full h-full py-0 m-0 bg-transparent text-white text-[9px] sm:text-[10px] font-black leading-none outline-none cursor-pointer appearance-none pr-3 truncate uppercase"
                    aria-label="Filter Kasir"
                  >
                    {cashierFilterNames.map(name => (
                      <option key={name} value={name} className="text-slate-900">
                        {name === 'Semua' ? 'Semua Kasir' : name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-2.5 h-2.5 text-white/85 absolute right-1 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-end justify-center text-right leading-tight">
                <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white text-slate-900 text-[9px] sm:text-[10px] font-black shadow-xs max-w-[165px] sm:max-w-[240px]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                  <UserCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                  <span className="truncate">{activeCashierDisplay} • {activeShiftDisplay}</span>
                </div>
                <span className="text-[8.5px] sm:text-[9.5px] font-bold text-blue-100/95 tabular-nums mt-0.5 whitespace-nowrap">
                  {liveDateLabel} • {liveTimeLabel}
                </span>
              </div>
            )}

            {onOpenSidePanel && (
              <button
                type="button"
                onClick={onOpenSidePanel}
                title="Buka Panel Samping"
                aria-label="Buka Panel Samping"
                className="w-9 h-9 rounded-[10px] bg-blue-500/90 hover:bg-blue-400/90 backdrop-blur-md flex items-center justify-center text-white border border-blue-300/50 shadow-sm active:scale-90 transition-all cursor-pointer shrink-0"
              >
                <Menu className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Sticky 6-Menu Horizontal Bar (HP: Scrollable Pills otomatis ke tengah saat dipilih, Tablet/PC: Full 6 Kolom) */}
      <nav className="sticky top-0 z-20 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-3 py-2 shadow-2xs">
        <div
          ref={navScrollRef}
          className={cn(
            'max-w-7xl mx-auto items-center gap-1.5',
            isPc ? 'grid grid-cols-7' : 'flex overflow-x-auto hide-scrollbar scroll-smooth'
          )}
        >
          {NAV_TABS.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  navBtnRefs.current[tab.id] = el;
                }}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  window.requestAnimationFrame(() => centerNavTab(tab.id));
                }}
                className={cn(
                  'px-3 py-1.5 rounded-xl text-[10.5px] font-black whitespace-nowrap inline-flex items-center justify-center gap-1.5 border transition-all shrink-0 cursor-pointer',
                  !isPc && 'flex-1 min-w-fit',
                  isActive
                    ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-300'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.id === 'notifikasi' && todayNotifCount > 0 && (
                  <span
                    className={cn(
                      'text-[8.5px] px-1.5 py-0.2 rounded-full font-black tabular-nums',
                      isActive ? 'bg-white/25 text-white' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300'
                    )}
                  >
                    {todayNotifCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Content Area */}
      <main className="px-3 pt-3 pb-24">
        <div className="max-w-7xl mx-auto">
          {activeTab === 'beranda' && (
            <PaketDataBerandaTab
              isPc={isPc}
              isWideLayout={isPc || screenSize === 'tablet'}
              products={dataset.products}
              closings={dataset.closings}
              qrisSales={dataset.qrisSales}
              afterClosingSales={dataset.afterClosingSales}
              activeShift={dataset.activeShift}
              isCashierMode={isCashierMode}
              actorName={actor}
              loginShiftName={loggedInShiftInfo.shiftName}
              kasirList={kasirList}
              selectedCashier={selectedHeaderCashier}
              onSelectCashier={handleHeaderCashierChange}
              onCancelQrisSale={handleCancelQrisSale}
              onCancelAfterClosingSale={handleCancelAfterClosingSale}
              pendingAbsen={pendingAbsen}
              pendingShift2QrisCount={pendingShift2QrisCount}
              pendingShift2QrisAmount={pendingShift2QrisAmount}
              onOpenQuickQris={handleOpenQuickQrisModal}
              onOpenQuickQrisShift2={handleOpenQuickQrisShift2Modal}
              onOpenQuickSusulan={handleOpenQuickSusulanModal}
              onNavigateTab={(tab, stokModal) => {
                if (tab === 'stok' && stokModal) {
                  setRequestedStokModal(stokModal);
                } else {
                  setRequestedStokModal(null);
                }
                setActiveTab(tab);
              }}
            />
          )}

          {activeTab === 'produk' && (
            <PaketDataProdukTab
              isPc={isPc}
              isExternalModalOpen={productModalMode !== null || quickSellModal !== null}
              products={dataset.products}
              stockEntries={dataset.stockEntries}
              closings={dataset.closings}
              qrisSales={dataset.qrisSales}
              afterClosingSales={dataset.afterClosingSales}
              auditLogs={dataset.auditLogs}
              activeShift={dataset.activeShift}
              onOpenEditProduct={(prod) => {
                setEditingProductTarget(prod);
                setProductModalMode('form');
              }}
              onUpdateProduct={handleUpdateProduct}
              onDeleteProduct={handleDeleteProduct}
            />
          )}

          {activeTab === 'stok' && (
            <PaketDataStokTab
              isPc={isPc}
              isWideLayout={isPc || screenSize === 'tablet'}
              requestedModal={requestedStokModal}
              onClearRequestedModal={() => setRequestedStokModal(null)}
              products={dataset.products}
              stockEntries={dataset.stockEntries}
              activeShift={dataset.activeShift}
              qrisSales={dataset.qrisSales}
              closings={dataset.closings}
              afterClosingSales={dataset.afterClosingSales}
              pendingAbsen={pendingAbsen}
              pendingShift2Qris={pendingShift2QrisList}
              kasirList={kasirList}
              actorName={actor}
              isCashierMode={isCashierMode}
              loginShiftNumber={loggedInShiftInfo.shiftNumber}
              loginShiftName={loggedInShiftInfo.shiftName}
              onNavigateToRiwayat={() => setActiveTab('riwayat')}
              onOpenShift={handleOpenShift}
              onUpdateFinalInput={handleUpdateFinalInput}
              onAddStockEntry={handleAddStockEntry}
              onReviseStockManual={handleReviseStockManual}
              onAddQrisSale={handleAddQrisSale}
              onCancelQrisSale={handleCancelQrisSale}
              onCompleteClosing={handleCompleteClosing}
              onUnlockClosingForOwner={handleUnlockClosingForOwner}
              onAddAfterClosingSale={handleAddAfterClosingSale}
              onAddAfterClosingSaleBatch={handleAddAfterClosingSaleBatch}
              onAcknowledgeMorningAlerts={handleAcknowledgeMorningAlerts}
              showToast={showToast}
            />
          )}

          {activeTab === 'riwayat' && (
            <PaketDataRiwayatTab
              isPc={isPc}
              closings={dataset.closings}
              stockEntries={dataset.stockEntries}
              qrisSales={dataset.qrisSales}
              afterClosingSales={dataset.afterClosingSales}
              activeShift={dataset.activeShift}
              selectedCashier={selectedHeaderCashier}
            />
          )}

          {activeTab === 'laporan' && (
            <PaketDataLaporanTab
              isPc={isPc}
              storeName={storeName}
              products={dataset.products}
              closings={dataset.closings}
              stockEntries={dataset.stockEntries}
              qrisSales={dataset.qrisSales}
              afterClosingSales={dataset.afterClosingSales}
              activeShift={dataset.activeShift}
              selectedCashier={selectedHeaderCashier}
              showToast={showToast}
            />
          )}

          {activeTab === 'notifikasi' && (
            <PaketDataNotifikasiTab logs={dataset.auditLogs} />
          )}

          {activeTab === 'setting' && (
            <PaketDataSettingTab
              storeId={effectiveStoreId}
              storeName={storeName}
              googleUid={googleUid}
              kasirRole={kasirRole === 'owner' ? 'owner' : 'kasir'}
              syncStatus={syncStatus}
              onForceSyncCloud={async () => {
                const res = await pullPaketDataFromCloud(effectiveStoreId, googleUid);
                setDataset(res.dataset);
                setSyncStatus(res.status);
                if (res.status.state === 'synced') {
                  showToast?.('Sinkronisasi Supabase (schema paket_data) berhasil.');
                } else {
                  showToast?.(res.status.errorMessage || 'Sinkronisasi tertunda (mode offline).');
                }
              }}
              onUploadLocalToCloud={async () => {
                const { status, uploadedCounts } = await pushAllLocalPaketDataToCloud(effectiveStoreId, googleUid);
                setSyncStatus(status);
                if (status.state === 'synced') {
                  showToast?.(`Berhasil unggah ke cloud: ${uploadedCounts.products} produk, ${uploadedCounts.closings} closing.`);
                } else {
                  showToast?.(status.errorMessage || 'Upload ditunda ke antrean offline.');
                }
              }}
              showToast={(msg) => showToast?.(msg)}
              onConfirm={(title, msg, cb) => {
                if (onConfirm) {
                  onConfirm(title, msg, cb);
                } else if (window.confirm(msg)) {
                  cb();
                }
              }}
            />
          )}
        </div>
      </main>

      {/* FLOATING BOTTOM DOCK: 4 PILL MELAYANG TRANSPARAN DI ATAS SEMUA HALAMAN */}
      <div className="fixed bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 z-[90] w-[calc(100%-16px)] max-w-lg sm:w-auto sm:min-w-[490px] pointer-events-none bg-transparent">
        <div className="grid grid-cols-4 gap-1 sm:gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => {
              onResetAppMode?.();
              setActiveView('view-beranda');
            }}
            className="py-1.5 sm:py-2.5 px-1 sm:px-3 rounded-2xl sm:rounded-full bg-white/95 dark:bg-slate-800/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-100 text-[9px] sm:text-[11px] font-black flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 shadow-lg shadow-slate-900/10 cursor-pointer active:scale-95 transition-all whitespace-nowrap min-w-0"
          >
            <Home className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="truncate max-w-full leading-tight">Utama</span>
          </button>

          <button
            type="button"
            onClick={handleDockQuickSell}
            className={cn(
              'py-1.5 sm:py-2.5 px-1 sm:px-3 rounded-2xl sm:rounded-full text-white text-[9px] sm:text-[11px] font-black flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 shadow-lg cursor-pointer active:scale-95 transition-all whitespace-nowrap min-w-0',
              isShiftClosed
                ? 'bg-amber-500/95 hover:bg-amber-600 shadow-amber-500/25'
                : 'bg-sky-600/95 hover:bg-sky-700 shadow-sky-600/25'
            )}
          >
            <ShoppingCart className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="truncate max-w-full leading-tight">
              {isShiftClosed && !pendingAbsen ? 'Pasca Closing' : 'Jual Cepat'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingProductTarget(null);
              setProductModalMode('choice');
            }}
            className="py-1.5 sm:py-2.5 px-1 sm:px-3 rounded-2xl sm:rounded-full bg-white/95 dark:bg-slate-800/95 backdrop-blur-md hover:bg-blue-50 dark:hover:bg-slate-700 border border-blue-200/90 dark:border-blue-800/70 text-blue-700 dark:text-blue-300 text-[9px] sm:text-[11px] font-black flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 shadow-lg shadow-slate-900/10 cursor-pointer active:scale-95 transition-all whitespace-nowrap min-w-0"
          >
            <Plus className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="truncate max-w-full leading-tight">Produk</span>
          </button>

          <button
            type="button"
            onClick={handleDockTambahStok}
            className="py-1.5 sm:py-2.5 px-1 sm:px-3 rounded-2xl sm:rounded-full bg-white/95 dark:bg-slate-800/95 backdrop-blur-md hover:bg-emerald-50 dark:hover:bg-slate-700 border border-emerald-200/90 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-300 text-[9px] sm:text-[11px] font-black flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 shadow-lg shadow-slate-900/10 cursor-pointer active:scale-95 transition-all whitespace-nowrap min-w-0"
          >
            <ArrowDownToLine className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span className="truncate max-w-full leading-tight">Tambah Stok</span>
          </button>
        </div>
      </div>

      {/* SHARED MODALS (TERSEDIA DARI HALAMAN MANA SAJA) */}
      <PaketDataQuickSellModals
        activeModal={quickSellModal}
        onClose={() => setQuickSellModal(null)}
        isWideLayout={isPc || screenSize === 'tablet'}
        products={dataset.products}
        onAddQrisSale={handleAddQrisSale}
        onAddQrisSaleBatch={handleAddQrisSaleBatch}
        onAddAfterClosingSale={handleAddAfterClosingSale}
        onAddAfterClosingSaleBatch={handleAddAfterClosingSaleBatch}
        showToast={showToast}
      />

      <PaketDataProductModals
        storeId={effectiveStoreId}
        products={dataset.products}
        mode={productModalMode}
        editingProduct={editingProductTarget}
        onChangeMode={(nextMode, editTarget) => {
          setEditingProductTarget(editTarget ?? null);
          setProductModalMode(nextMode);
        }}
        onAddProduct={handleAddProduct}
        onBulkAddProducts={handleBulkAddProducts}
        onUpdateProduct={handleUpdateProduct}
        showToast={showToast}
      />
    </div>
  );
};

export default PaketDataView;
