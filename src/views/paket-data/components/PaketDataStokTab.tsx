import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  Banknote,
  Box,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Database,
  History,
  Lock,
  Minus,
  Moon,
  Package,
  Pencil,
  Play,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import { cn, formatInputRupiah, formatRupiah, getLocalDateString } from '../../../lib/utils';
import ProviderLogo from './OperatorLogo';
import {
  PAKET_DATA_CATEGORIES,
  PAKET_DATA_OPERATOR_ORDER,
  computeShiftOpnameRow,
  normalizePaketDataCategory,
  sortPaketDataProducts,
} from '../storage';
import type {
  PaketDataActiveShift,
  PaketDataAfterClosingSale,
  PaketDataAuditReasonType,
  PaketDataCategory,
  PaketDataClosingRecord,
  PaketDataOperator,
  PaketDataPendingAbsen,
  PaketDataProduct,
  PaketDataQrisSale,
  PaketDataStockEntry,
} from '../types';

interface PaketDataStokTabProps {
  isPc?: boolean;
  isWideLayout?: boolean;
  requestedModal?: 'awal' | 'buka' | 'tambah' | 'akhir' | null;
  onClearRequestedModal?: () => void;
  products: PaketDataProduct[];
  stockEntries?: PaketDataStockEntry[];
  activeShift: PaketDataActiveShift | null;
  qrisSales: PaketDataQrisSale[];
  closings: PaketDataClosingRecord[];
  afterClosingSales: PaketDataAfterClosingSale[];
  pendingAbsen?: PaketDataPendingAbsen | null;
  pendingShift2Qris?: PaketDataQrisSale[];
  kasirList?: Record<string, { name?: string; role?: string }>;
  actorName: string;
  isCashierMode?: boolean;
  loginShiftNumber?: 1 | 2 | 3;
  loginShiftName?: string;
  onNavigateToRiwayat?: () => void;
  onOpenShift: (
    shiftName: string,
    shiftNumber: number,
    cashierName: string,
    adjustedStocks?: Record<string, number>,
    adjustReason?: string
  ) => void;
  onUpdateFinalInput: (productId: string, val: number | '') => void;
  onAddStockEntry: (product: PaketDataProduct, qty: number, newCostPrice: number, note: string) => void;
  onReviseStockManual: (
    product: PaketDataProduct,
    newStock: number,
    reason: string,
    reasonType?: PaketDataAuditReasonType
  ) => void;
  onAddQrisSale: (product: PaketDataProduct, qty: number) => void;
  onCancelQrisSale: (sale: PaketDataQrisSale) => void;
  onCompleteClosing: (params: {
    cashierFromName: string;
    cashierToName: string;
    cashPhysical: number;
    note: string;
  }) => void;
  onUnlockClosingForOwner: (closingId: string) => void;
  onAddAfterClosingSale: (params: {
    product: PaketDataProduct;
    qty: number;
    paymentMethod: 'CASH' | 'QRIS';
    cashDestination: 'TITIP_LACI' | 'SETOR_OWNER';
  }) => void;
  onAddAfterClosingSaleBatch?: (params: {
    items: Array<{ product: PaketDataProduct; qty: number }>;
    paymentMethod: 'CASH' | 'QRIS';
    cashDestination: 'TITIP_LACI' | 'SETOR_OWNER';
  }) => void;
  onAcknowledgeMorningAlerts: () => void;
  showToast?: (msg: string) => void;
}

type KelolaModalType = 'awal' | 'tambah' | 'akhir' | 'closing' | null;

const formatTimeShort = (iso: string) => {
  try {
    return new Date(iso).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '--:--';
  }
};

export const PaketDataStokTab: React.FC<PaketDataStokTabProps> = ({
  isPc = false,
  isWideLayout = false,
  requestedModal = null,
  onClearRequestedModal,
  products,
  stockEntries = [],
  activeShift,
  qrisSales,
  closings,
  afterClosingSales,
  pendingAbsen = null,
  pendingShift2Qris = [],
  kasirList = {},
  actorName,
  isCashierMode = false,
  loginShiftNumber = 1,
  loginShiftName = 'Shift 1 (Pagi)',
  onNavigateToRiwayat,
  onOpenShift,
  onUpdateFinalInput,
  onAddStockEntry,
  onReviseStockManual,
  onCancelQrisSale,
  onCompleteClosing,
  onUnlockClosingForOwner,
  onAddAfterClosingSale,
  onAcknowledgeMorningAlerts,
  showToast,
}) => {
  const todayStr = getLocalDateString();
  const useWideModal = Boolean(isPc || isWideLayout);
  const isShiftOpen = Boolean(activeShift && activeShift.status === 'OPEN');
  const isShiftClosed = Boolean(activeShift && activeShift.status === 'CLOSED');
  const latestClosing = closings[0] || null;
  const [storeAnimPhase, setStoreAnimPhase] = useState<'opening-app' | 'opened-celebrate' | null>(null);
  const [activityTab, setActivityTab] = useState<'restok' | 'qris'>('restok');
  const animTimerRef = useRef<number | null>(null);

  const todayStockEntries = useMemo(
    () => stockEntries.filter(e => e.date === todayStr),
    [stockEntries, todayStr]
  );

  useEffect(() => {
    return () => {
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    };
  }, []);

  // Modal utama KELOLA STOK
  const [activeModal, setActiveModal] = useState<KelolaModalType>(null);
  const [modalSearch, setModalSearch] = useState('');
  const [modalOperatorFilter, setModalOperatorFilter] = useState<string>('Semua');
  const [modalCategoryFilter, setModalCategoryFilter] = useState<'Semua' | PaketDataCategory>('Semua');

  // State khusus Popup 1: Atur Stok Awal + Detail Per Produk + Kunci Stok & Buka Toko
  const [selectedInitialProductId, setSelectedInitialProductId] = useState<string | null>(null);
  const [initialDraftStocks, setInitialDraftStocks] = useState<Record<string, number>>({});
  const [initialAdjustReason, setInitialAdjustReason] = useState('');
  const [showConfirmOpenShift, setShowConfirmOpenShift] = useState(false);
  const [openShiftNum, setOpenShiftNum] = useState<1 | 2 | 3>(loginShiftNumber || 1);
  const [openCashierName, setOpenCashierName] = useState(actorName || 'Owner');

  // State khusus Popup 2: Tambah Stok Baru
  const [restokTarget, setRestokTarget] = useState<PaketDataProduct | null>(null);
  const [restokQty, setRestokQty] = useState('0');
  const [restokCost, setRestokCost] = useState('');
  const [restokNote, setRestokNote] = useState('');

  // State khusus Popup 3: Detail Opname Per Produk di Atur Stok Akhir
  const [selectedEndProductId, setSelectedEndProductId] = useState<string | null>(null);

  // Modal Revisi Stok Manual (ketika shift sudah OPEN & perlu koreksi darurat)
  const [reviseTarget, setReviseTarget] = useState<PaketDataProduct | null>(null);
  const [reviseNewStock, setReviseNewStock] = useState('');
  const [reviseReason, setReviseReason] = useState('');
  const [reviseReasonType, setReviseReasonType] = useState<PaketDataAuditReasonType>('adjustment');

  // State khusus Popup 4: Closing Shift
  const [closingCashierTo, setClosingCashierTo] = useState('Tutup Toko (Malam)');
  const [closingCashPhysical, setClosingCashPhysical] = useState('');
  const [closingNote, setClosingNote] = useState('');

  // Modal Jual Susulan Pasca Closing (saat status CLOSED)
  const [showSusulanModal, setShowSusulanModal] = useState(false);
  const [susulanProductId, setSusulanProductId] = useState('');
  const [susulanQty, setSusulanQty] = useState('1');
  const [susulanMethod, setSusulanMethod] = useState<'CASH' | 'QRIS'>('CASH');
  const [susulanCashDest, setSusulanCashDest] = useState<'TITIP_LACI' | 'SETOR_OWNER'>('TITIP_LACI');

  const activeProducts = useMemo(
    () => sortPaketDataProducts(products.filter(p => !p.isHidden)),
    [products]
  );

  const cashierOptions = useMemo(() => {
    const set = new Set<string>();
    if (actorName) set.add(actorName);
    Object.entries(kasirList || {}).forEach(([id, acc]) => {
      if (id.toLowerCase() !== 'owner' && (acc?.role || '').toLowerCase() !== 'owner' && acc?.name) {
        set.add(acc.name);
      }
    });
    return Array.from(set);
  }, [kasirList, actorName]);

  const shiftQrisSales = useMemo(() => {
    if (!activeShift) return [];
    return qrisSales.filter(q => q.shiftId === activeShift.id);
  }, [qrisSales, activeShift]);

  const qrisQtyByProduct = useMemo(() => {
    const map: Record<string, number> = {};
    shiftQrisSales.forEach(q => {
      map[q.productId] = (map[q.productId] || 0) + q.qty;
    });
    return map;
  }, [shiftQrisSales]);

  const pendingShift2QtyByProduct = useMemo(() => {
    const map: Record<string, number> = {};
    pendingShift2Qris.forEach(q => {
      map[q.productId] = (map[q.productId] || 0) + q.qty;
    });
    return map;
  }, [pendingShift2Qris]);

  const pendingShift2TotalQty = useMemo(
    () => pendingShift2Qris.reduce((sum, q) => sum + q.qty, 0),
    [pendingShift2Qris]
  );

  // Banner info susulan tadi malam yang belum dibaca kasir pagi
  const unacknowledgedSusulan = useMemo(
    () => afterClosingSales.filter(s => !s.acknowledgedByMorningCashier),
    [afterClosingSales]
  );

  // Hitung semua baris opname shift dengan rumus double-entry ketat
  const opnameRows = useMemo(() => {
    return activeProducts.map(p => {
      const initialStock = activeShift
        ? (activeShift.initialStocks[p.id] ?? p.currentStock)
        : p.currentStock;
      const incomingStock = activeShift ? (activeShift.incomingStocks[p.id] || 0) : 0;
      const qrisPcs = qrisQtyByProduct[p.id] || 0;
      const finalPhysicalInput = activeShift ? activeShift.finalInputs[p.id] : '';

      const calc = computeShiftOpnameRow({
        initialStock,
        incomingStock,
        qrisPcs,
        finalPhysicalInput,
        costPrice: p.costPrice,
        sellingPrice: p.sellingPrice,
      });

      return { product: p, calc };
    });
  }, [activeProducts, activeShift, qrisQtyByProduct]);

  const opnameTotals = useMemo(() => {
    let totalInitial = 0;
    let totalIncoming = 0;
    let totalFinal = 0;
    let totalSoldPcs = 0;
    let totalCashPcs = 0;
    let totalQrisPcs = 0;
    let totalCashAmount = 0;
    let totalQrisAmount = 0;
    let totalOmset = 0;
    let totalProfit = 0;
    let errorCount = 0;
    let filledCount = 0;

    opnameRows.forEach(({ product, calc }) => {
      totalInitial += calc.initialStock;
      totalIncoming += calc.incomingStock;
      totalFinal += calc.finalStock;
      totalSoldPcs += calc.soldPcs;
      totalCashPcs += calc.cashPcs;
      totalQrisPcs += calc.qrisPcs;
      totalCashAmount += calc.cashAmount;
      totalQrisAmount += calc.qrisAmount;
      totalOmset += calc.totalOmset;
      totalProfit += calc.profit;
      if (calc.isOverMaxError) errorCount += 1;
      const raw = activeShift?.finalInputs[product.id];
      if (raw !== undefined && raw !== '') filledCount += 1;
    });

    return {
      totalInitial,
      totalIncoming,
      totalFinal,
      totalSoldPcs,
      totalCashPcs,
      totalQrisPcs,
      totalCashAmount,
      totalQrisAmount,
      totalOmset,
      totalProfit,
      errorCount,
      filledCount,
    };
  }, [opnameRows, activeShift]);

  // Filter untuk isi Popup 1, 2, 3
  const availableOperators = useMemo(() => {
    const counts = new Map<PaketDataOperator, number>();
    opnameRows.forEach(r => {
      counts.set(r.product.operator, (counts.get(r.product.operator) || 0) + 1);
    });
    return PAKET_DATA_OPERATOR_ORDER.filter(op => (counts.get(op) || 0) > 0).map(op => ({
      operator: op,
      count: counts.get(op) || 0,
    }));
  }, [opnameRows]);

  const filteredModalRows = useMemo(() => {
    const q = modalSearch.trim().toLowerCase();
    return opnameRows.filter(r => {
      const matchOp = modalOperatorFilter === 'Semua' || r.product.operator === modalOperatorFilter;
      if (!matchOp) return false;
      if (modalCategoryFilter !== 'Semua' && normalizePaketDataCategory(r.product.category) !== modalCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        r.product.name.toLowerCase().includes(q) ||
        r.product.operator.toLowerCase().includes(q)
      );
    });
  }, [opnameRows, modalOperatorFilter, modalCategoryFilter, modalSearch]);

  const groupedModalRows = useMemo(() => {
    const buckets = new Map<PaketDataOperator, typeof filteredModalRows>();
    filteredModalRows.forEach(row => {
      const list = buckets.get(row.product.operator) || [];
      list.push(row);
      buckets.set(row.product.operator, list);
    });
    return PAKET_DATA_OPERATOR_ORDER.filter(op => (buckets.get(op)?.length || 0) > 0).map(op => ({
      operator: op,
      rows: buckets.get(op) || [],
    }));
  }, [filteredModalRows]);

  // Detail produk di dalam Popup 1 (Atur Stok Awal) + navigasi kiri/kanan + keyboard PC
  const selectedInitialIndex = useMemo(() => {
    if (!selectedInitialProductId) return -1;
    return filteredModalRows.findIndex(r => r.product.id === selectedInitialProductId);
  }, [filteredModalRows, selectedInitialProductId]);

  const selectedInitialRow = selectedInitialIndex >= 0 ? filteredModalRows[selectedInitialIndex] : null;

  const navigateInitialDetail = (dir: -1 | 1) => {
    if (selectedInitialIndex < 0 || filteredModalRows.length === 0) return;
    const nextIdx = selectedInitialIndex + dir;
    if (nextIdx >= 0 && nextIdx < filteredModalRows.length) {
      setSelectedInitialProductId(filteredModalRows[nextIdx].product.id);
    }
  };

  useEffect(() => {
    if (activeModal !== 'awal' || !selectedInitialProductId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navigateInitialDetail(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        navigateInitialDetail(1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setSelectedInitialProductId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeModal, selectedInitialProductId, selectedInitialIndex, filteredModalRows]);

  // Detail produk di dalam Popup 3 (Atur Stok Akhir) + navigasi kiri/kanan + keyboard PC
  const selectedEndIndex = useMemo(() => {
    if (!selectedEndProductId) return -1;
    return filteredModalRows.findIndex(r => r.product.id === selectedEndProductId);
  }, [filteredModalRows, selectedEndProductId]);

  const selectedEndRow = selectedEndIndex >= 0 ? filteredModalRows[selectedEndIndex] : null;

  const navigateEndDetail = (dir: -1 | 1) => {
    if (selectedEndIndex < 0 || filteredModalRows.length === 0) return;
    const nextIdx = selectedEndIndex + dir;
    if (nextIdx >= 0 && nextIdx < filteredModalRows.length) {
      setSelectedEndProductId(filteredModalRows[nextIdx].product.id);
    }
  };

  useEffect(() => {
    if (activeModal !== 'akhir' || !selectedEndProductId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navigateEndDetail(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        navigateEndDetail(1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setSelectedEndProductId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeModal, selectedEndProductId, selectedEndIndex, filteredModalRows]);

  // Ringkasan perubahan di Popup 1 (Atur Stok Awal)
  // Saat shift OPEN: bandingkan Stok Awal Shift terhadap closing sebelumnya (jika ada), bukan currentStock berjalan agar restok tidak terbaca selisih.
  const initialStats = useMemo(() => {
    const prevMap = new Map<string, number>();
    if (isShiftOpen && latestClosing) {
      latestClosing.items.forEach(it => prevMap.set(it.productId, it.finalStock));
    }

    let totalPrev = 0;
    let totalDraft = 0;
    let changedCount = 0;

    activeProducts.forEach(p => {
      if (isShiftOpen && activeShift) {
        const lockedInitial = activeShift.initialStocks[p.id] ?? Math.max(0, Number(p.currentStock) || 0);
        const prev = prevMap.has(p.id) ? prevMap.get(p.id)! : lockedInitial;
        totalPrev += prev;
        totalDraft += lockedInitial;
        if (lockedInitial !== prev) changedCount += 1;
      } else {
        const prev = Math.max(0, Number(p.currentStock) || 0);
        const draft = initialDraftStocks[p.id] ?? prev;
        totalPrev += prev;
        totalDraft += draft;
        if (draft !== prev) changedCount += 1;
      }
    });

    return {
      totalPrev,
      totalDraft,
      changedCount,
      diff: totalDraft - totalPrev,
    };
  }, [activeProducts, initialDraftStocks, isShiftOpen, activeShift, latestClosing]);

  const openModalWithReset = (type: Exclude<KelolaModalType, null>) => {
    setModalSearch('');
    setModalOperatorFilter('Semua');
    setModalCategoryFilter('Semua');
    if (type === 'awal') {
      const draft: Record<string, number> = {};
      activeProducts.forEach(p => {
        draft[p.id] = activeShift && activeShift.status === 'OPEN'
          ? (activeShift.initialStocks[p.id] ?? p.currentStock)
          : Math.max(0, Number(p.currentStock) || 0);
      });
      setSelectedInitialProductId(null);
      setInitialDraftStocks(draft);
      setInitialAdjustReason('');
      setShowConfirmOpenShift(false);
      setOpenShiftNum(
        isCashierMode
          ? (loginShiftNumber || 1)
          : pendingAbsen
            ? (/malam|3/i.test(pendingAbsen.shiftName) ? 3 : /2|siang|sore/i.test(pendingAbsen.shiftName) ? 2 : 1)
            : activeShift?.shiftNumber === 1 && activeShift?.date === todayStr
              ? 2
              : (loginShiftNumber || 1)
      );
      setOpenCashierName(
        isCashierMode
          ? (actorName || 'Kasir')
          : (pendingAbsen?.cashierName || actorName || cashierOptions[0] || 'Owner')
      );
    } else if (type === 'tambah') {
      if (!isShiftOpen) {
        showToast?.('Shift belum dibuka. Buka toko dulu lewat Atur Stok Awal.');
        return;
      }
      setRestokTarget(null);
      setRestokQty('0');
      setRestokCost('');
      setRestokNote('');
    } else if (type === 'akhir') {
      if (!isShiftOpen) {
        showToast?.('Shift belum dibuka. Buka toko dulu lewat Atur Stok Awal.');
        return;
      }
      setSelectedEndProductId(null);
    } else if (type === 'closing') {
      if (!isShiftOpen) {
        showToast?.('Belum ada shift aktif untuk di-closing.');
        return;
      }
      setClosingCashPhysical(String(opnameTotals.totalCashAmount));
      setClosingNote('');
    }
    setActiveModal(type);
  };

  const triggerBukaTokoAnimation = () => {
    if (isShiftOpen) {
      openModalWithReset('awal');
      return;
    }
    if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    setStoreAnimPhase('opening-app');
    animTimerRef.current = window.setTimeout(() => {
      setStoreAnimPhase(null);
      openModalWithReset('awal');
    }, 1150);
  };

  useEffect(() => {
    if (!requestedModal) return;
    if (requestedModal === 'buka') {
      triggerBukaTokoAnimation();
    } else {
      openModalWithReset(requestedModal);
    }
    onClearRequestedModal?.();
  }, [requestedModal]);

  const handleConfirmOpenAndLock = (e: React.FormEvent) => {
    e.preventDefault();
    if (initialStats.changedCount > 0 && !initialAdjustReason.trim()) {
      showToast?.('Karena ada selisih stok awal, mohon isi alasan penyesuaian.');
      return;
    }
    const effectiveShiftNum = isCashierMode ? (loginShiftNumber || openShiftNum) : openShiftNum;
    const effectiveShiftName =
      isCashierMode && loginShiftName
        ? loginShiftName
        : effectiveShiftNum === 1
          ? 'Shift 1 (Pagi)'
          : effectiveShiftNum === 2
            ? 'Shift 2 (Siang)'
            : 'Shift 3 (Malam)';
    const effectiveCashier = isCashierMode ? (actorName || openCashierName) : openCashierName;
    onOpenShift(
      effectiveShiftName,
      effectiveShiftNum,
      effectiveCashier,
      initialStats.changedCount > 0 ? initialDraftStocks : undefined,
      initialAdjustReason
    );
    setShowConfirmOpenShift(false);
    setActiveModal(null);
    if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    setStoreAnimPhase('opened-celebrate');
    animTimerRef.current = window.setTimeout(() => {
      setStoreAnimPhase(null);
    }, 1250);
  };

  const handleSubmitRestok = (e: React.FormEvent) => {
    e.preventDefault();
    if (!restokTarget) return;
    const qty = Math.max(0, parseInt(restokQty.replace(/[^0-9]/g, ''), 10) || 0);
    if (qty <= 0) {
      showToast?.('Jumlah stok masuk minimal 1 pcs.');
      return;
    }
    const cost = Math.max(0, parseInt(restokCost.replace(/[^0-9]/g, ''), 10) || restokTarget.costPrice);
    onAddStockEntry(restokTarget, qty, cost, restokNote.trim());
    setRestokTarget(null);
    setRestokQty('0');
    setRestokNote('');
  };

  const handleSubmitRevise = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviseTarget) return;
    const newStk = Math.max(0, parseInt(reviseNewStock.replace(/[^0-9]/g, ''), 10) || 0);
    if (!reviseReason.trim()) {
      showToast?.('Alasan koreksi wajib diisi agar tercatat di Notifikasi!');
      return;
    }
    const effectiveType: PaketDataAuditReasonType =
      newStk < reviseTarget.currentStock ? reviseReasonType : 'adjustment';
    onReviseStockManual(reviseTarget, newStk, reviseReason.trim(), effectiveType);
    setReviseTarget(null);
  };

  const handleSubmitClosing = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isShiftOpen || !activeShift) return;
    if (opnameTotals.filledCount < opnameRows.length) {
      showToast?.('Masih ada produk yang Stok Akhir-nya belum diisi. Lengkapi dulu di Atur Stok Akhir.');
      return;
    }
    if (opnameTotals.errorCount > 0) {
      showToast?.('Ada input Stok Akhir yang melebihi batas stok + QRIS. Perbaiki dulu.');
      return;
    }
    const physical = Math.max(0, parseInt(closingCashPhysical.replace(/[^0-9]/g, ''), 10) || 0);
    onCompleteClosing({
      cashierFromName: isCashierMode ? (actorName || activeShift.openedBy) : activeShift.openedBy,
      cashierToName: closingCashierTo,
      cashPhysical: physical,
      note: closingNote.trim(),
    });
    setActiveModal(null);
  };

  const handleSubmitSusulan = (e: React.FormEvent) => {
    e.preventDefault();
    const p = activeProducts.find(x => x.id === susulanProductId);
    if (!p) return;
    const qty = Math.max(1, parseInt(susulanQty.replace(/[^0-9]/g, ''), 10) || 1);
    if (qty > p.currentStock) {
      showToast?.(`Stok "${p.name}" hanya tersisa ${p.currentStock} pcs.`);
      return;
    }
    onAddAfterClosingSale({
      product: p,
      qty,
      paymentMethod: susulanMethod,
      cashDestination: susulanCashDest,
    });
    setShowSusulanModal(false);
  };

  // Komponen kecil filter cari + jenis kategori + chip provider untuk isi popup 1, 2, 3
  const renderModalFilterBar = (accent: 'emerald' | 'blue' | 'indigo' = 'blue') => (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={modalSearch}
            onChange={(e) => setModalSearch(e.target.value)}
            placeholder="Cari produk atau provider..."
            className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-blue-500"
          />
        </div>
        <select
          value={modalCategoryFilter}
          onChange={(e) => setModalCategoryFilter(e.target.value as 'Semua' | PaketDataCategory)}
          aria-label="Filter jenis barang"
          className={cn(
            'rounded-xl px-2 py-1.5 text-[10.5px] font-black border outline-none cursor-pointer shrink-0',
            modalCategoryFilter !== 'Semua'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 text-emerald-700 dark:text-emerald-300'
              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
          )}
        >
          <option value="Semua">Semua Jenis</option>
          {PAKET_DATA_CATEGORIES.map(cat => (
            <option key={cat} value={cat}>{cat}</option>
          ))}
        </select>
      </div>
      {availableOperators.length > 0 && (
        <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setModalOperatorFilter('Semua')}
            className={cn(
              'px-2.5 py-1 rounded-full text-[9.5px] font-black whitespace-nowrap border shrink-0 cursor-pointer',
              modalOperatorFilter === 'Semua'
                ? accent === 'emerald'
                  ? 'bg-emerald-600 border-emerald-600 text-white'
                  : accent === 'indigo'
                    ? 'bg-indigo-600 border-indigo-600 text-white'
                    : 'bg-blue-600 border-blue-600 text-white'
                : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            )}
          >
            Semua ({opnameRows.length})
          </button>
          {availableOperators.map(({ operator, count }) => (
            <button
              key={operator}
              type="button"
              onClick={() => setModalOperatorFilter(operator)}
              className={cn(
                'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[9.5px] font-black whitespace-nowrap border shrink-0 cursor-pointer',
                modalOperatorFilter === operator
                  ? accent === 'emerald'
                    ? 'bg-emerald-600 border-emerald-600 text-white'
                    : accent === 'indigo'
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-blue-600 border-blue-600 text-white'
                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              )}
            >
              <ProviderLogo operator={operator} size="xs" className="w-3.5 h-3.5" />
              <span>{operator}</span>
              <span className="opacity-75">({count})</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-3 pb-10">
      {/* BANNER JUAL SUSULAN TADI MALAM (WAJIB DILIHAT KASIR PAGI) */}
      {unacknowledgedSusulan.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 shadow-xs">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-black text-amber-900 dark:text-amber-200 uppercase">
                Info Jual Susulan Pasca Closing ({unacknowledgedSusulan.length} Transaksi)
              </p>
              <div className="text-[10px] font-semibold text-amber-800/90 dark:text-amber-300/90 mt-0.5 space-y-0.5">
                {unacknowledgedSusulan.map(s => (
                  <p key={s.id}>
                    • {s.qty}x <strong>{s.productName}</strong> ({s.paymentMethod} •{' '}
                    {s.cashDestination === 'TITIP_LACI' ? 'Uang dititip di Laci' : 'Setor terpisah ke Owner'}) —{' '}
                    {formatRupiah(s.totalAmount).replace(',00', '')}
                  </p>
                ))}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onAcknowledgeMorningAlerts}
            className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-black shrink-0 cursor-pointer"
          >
            Oke, Mengerti
          </button>
        </div>
      )}

      {/* RINGKASAN CLOSING TERAKHIR + JUAL SUSULAN (KHUSUS SAAT STATUS SUDAH CLOSING & TIDAK PENDING ABSEN) */}
      {isShiftClosed && latestClosing && (
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-black text-slate-900 dark:text-white leading-tight">
                  Rekap {latestClosing.shiftName} ({latestClosing.isLocked ? 'Terkunci' : 'Dibuka Owner'})
                </p>
                <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                  {latestClosing.cashierFromName} → {latestClosing.cashierToName} ({latestClosing.date})
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {latestClosing.isLocked && (
                <button
                  type="button"
                  onClick={() => onUnlockClosingForOwner(latestClosing.id)}
                  className="text-[9.5px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-900/40 px-2.5 py-1 rounded-xl inline-flex items-center gap-1 cursor-pointer"
                >
                  <Unlock className="w-3 h-3" />
                  <span>Buka Revisi</span>
                </button>
              )}
              {!pendingAbsen && (
                <button
                  type="button"
                  onClick={() => {
                    const firstAvail = activeProducts.find(p => p.currentStock > 0) || activeProducts[0];
                    setSusulanProductId(firstAvail?.id || '');
                    setSusulanQty('1');
                    setSusulanMethod('CASH');
                    setSusulanCashDest('TITIP_LACI');
                    setShowSusulanModal(true);
                  }}
                  className="px-2.5 py-1 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-black inline-flex items-center gap-1 shadow-xs cursor-pointer active:scale-95 transition-all"
                >
                  <Moon className="w-3 h-3" />
                  <span>+ Jual Susulan</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="bg-slate-50 dark:bg-slate-900/60 rounded-xl p-2 border border-slate-100 dark:border-slate-700">
              <p className="text-[8.5px] text-slate-400 font-bold uppercase">Terjual</p>
              <p className="text-xs font-black text-slate-900 dark:text-white tabular-nums">{latestClosing.totalSoldPcs} pcs</p>
              <p className="text-[8.5px] text-slate-500">Cash {latestClosing.totalCashPcs} • QRIS {latestClosing.totalQrisPcs}</p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-900/60 rounded-xl p-2 border border-slate-100 dark:border-slate-700">
              <p className="text-[8.5px] text-slate-400 font-bold uppercase">Cash Wajib Setor</p>
              <p className="text-xs font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatRupiah(latestClosing.cashExpected).replace(',00', '')}
              </p>
              <p className="text-[8.5px] text-slate-500">Fisik: {formatRupiah(latestClosing.cashPhysical).replace(',00', '')}</p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-900/60 rounded-xl p-2 border border-slate-100 dark:border-slate-700">
              <p className="text-[8.5px] text-slate-400 font-bold uppercase">Non-Tunai QRIS</p>
              <p className="text-xs font-black text-sky-600 dark:text-sky-400 tabular-nums">
                {formatRupiah(latestClosing.qrisAmount).replace(',00', '')}
              </p>
              <p className="text-[8.5px] text-slate-500">{latestClosing.totalQrisPcs} pcs QRIS</p>
            </div>
            <div className="bg-slate-50 dark:bg-slate-900/60 rounded-xl p-2 border border-slate-100 dark:border-slate-700">
              <p className="text-[8.5px] text-slate-400 font-bold uppercase">Selisih Kas</p>
              <p
                className={cn(
                  'text-xs font-black tabular-nums',
                  latestClosing.cashDifference === 0 ? 'text-emerald-600' : 'text-rose-600'
                )}
              >
                {latestClosing.cashDifference === 0
                  ? 'Klop (Rp 0)'
                  : formatRupiah(latestClosing.cashDifference).replace(',00', '')}
              </p>
              <p className="text-[8.5px] text-slate-500">Laba {formatRupiah(latestClosing.totalLabaBersih).replace(',00', '')}</p>
            </div>
          </div>
        </div>
      )}

      {/* 1. KARTU AKTIVITAS STOK & CLOSING (TANPA NOMOR URUT, FOKUS DINAMIS MEMBESAR/KABUR) */}
      <div className="bg-white dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700 rounded-3xl overflow-hidden shadow-xs">
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-3.5 py-2.5 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-4 h-4" />
            </div>
            <h3 className="text-xs sm:text-sm font-black tracking-tight truncate">
              Aktivitas Stok &amp; Closing
            </h3>
          </div>
          <span className="text-[9.5px] font-bold text-blue-100 italic shrink-0">
            {isShiftOpen ? 'Shift sedang berjalan' : 'Buka toko untuk mulai'}
          </span>
        </div>

        <div className="p-3 space-y-2.5">
          {/* LANGKAH A: ATUR STOK AWAL (MEMBESAR SAAT TOKO TUTUP, MENGECIL SAAT SUDAH BUKA) */}
          {!isShiftOpen ? (
            <button
              type="button"
              onClick={triggerBukaTokoAnimation}
              className="w-full text-left rounded-2xl p-4 bg-gradient-to-br from-emerald-50 via-white to-sky-50 dark:from-emerald-950/40 dark:via-slate-800 dark:to-sky-950/30 border-2 border-emerald-400 dark:border-emerald-600 shadow-md flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition-all"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-lg shadow-emerald-500/30">
                  <Store className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-tight">
                      Buka Toko &amp; Atur Stok Awal
                    </p>
                  </div>
                  <p className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                    {pendingAbsen
                      ? `Absen ${isCashierMode ? actorName : pendingAbsen.cashierName} (${isCashierMode ? loginShiftName : pendingAbsen.shiftName}) • Cek stok fisik lalu buka toko`
                      : isCashierMode
                        ? `${actorName} (${loginShiftName}) • Bandingkan stok fisik rak dengan sisa stok kemarin lalu kunci.`
                        : 'Bandingkan stok fisik rak dengan sisa stok kemarin lalu kunci.'}
                  </p>
                </div>
              </div>
              <span className="px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1 shrink-0 shadow-sm">
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Buka Toko</span>
              </span>
            </button>
          ) : (
            <div className="rounded-2xl px-3 py-2 bg-emerald-50/75 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between gap-2 transition-all">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Box className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-900 dark:text-white leading-tight">Atur Stok Awal</p>
                  <p className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    Bandingkan stok fisik dengan stok kemarin.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-black">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Selesai • {formatTimeShort(activeShift?.openedAt || '')}</span>
                </span>
                <button
                  type="button"
                  onClick={() => openModalWithReset('awal')}
                  title="Lihat / Koreksi Stok Awal"
                  className="p-1.5 rounded-xl bg-white dark:bg-slate-800 border border-emerald-200 dark:border-emerald-700 text-slate-500 hover:text-amber-600 cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* LANGKAH B: TAMBAH STOK BARU (KABUR SAAT TOKO TUTUP, MEMBESAR FOKUS SAAT SHIFT BERJALAN) */}
          <button
            type="button"
            disabled={!isShiftOpen}
            onClick={() => openModalWithReset('tambah')}
            className={cn(
              'w-full text-left rounded-2xl border transition-all flex items-center justify-between gap-2.5',
              isShiftOpen
                ? 'p-3.5 sm:p-4 bg-gradient-to-br from-blue-50 via-white to-indigo-50/70 dark:from-blue-950/35 dark:via-slate-800 dark:to-indigo-950/25 border-2 border-blue-400 dark:border-blue-600 shadow-sm cursor-pointer active:scale-[0.99]'
                : 'p-2.5 bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700 opacity-45 blur-[0.6px] cursor-not-allowed'
            )}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={cn(
                  'rounded-2xl flex items-center justify-center shrink-0 text-white transition-all',
                  isShiftOpen
                    ? 'w-11 h-11 bg-gradient-to-br from-blue-500 to-indigo-600 shadow-md shadow-blue-500/25'
                    : 'w-8 h-8 bg-slate-400'
                )}
              >
                <ArrowDownToLine className={isShiftOpen ? 'w-5 h-5' : 'w-4 h-4'} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <p className={cn('font-black text-slate-900 dark:text-white leading-tight', isShiftOpen ? 'text-sm' : 'text-xs')}>
                    Tambah Stok Baru
                  </p>
                  {isShiftOpen && opnameTotals.totalIncoming > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-black tabular-nums">
                      +{opnameTotals.totalIncoming} pcs masuk
                    </span>
                  )}
                </div>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                  {isShiftOpen ? 'Catat tambahan barang masuk dari owner.' : 'Aktif setelah Buka Toko selesai'}
                </p>
              </div>
            </div>

            {isShiftOpen ? (
              <span className="px-3.5 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-black inline-flex items-center gap-1 shrink-0 shadow-xs">
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Stok</span>
              </span>
            ) : (
              <span className="px-2.5 py-1 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-300 text-[9.5px] font-black shrink-0 inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                <span>Menunggu</span>
              </span>
            )}
          </button>

          {/* LANGKAH C: TOMBOL TUTUP TOKO (OTOMATIS MASUK HITUNG STOK AKHIR & CLOSING) */}
          <button
            type="button"
            disabled={!isShiftOpen}
            onClick={() => openModalWithReset('akhir')}
            className={cn(
              'w-full rounded-2xl py-2.5 px-3.5 flex items-center justify-between gap-2 transition-all border',
              isShiftOpen
                ? 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 border-indigo-500 text-white shadow-md shadow-indigo-500/20 cursor-pointer active:scale-[0.99]'
                : 'bg-slate-100 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700 text-slate-400 opacity-40 blur-[0.6px] cursor-not-allowed'
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center shrink-0', isShiftOpen ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-400')}>
                <Lock className="w-4 h-4" />
              </div>
              <div className="text-left min-w-0">
                <p className="text-xs sm:text-sm font-black uppercase tracking-wide leading-tight">
                  TUTUP TOKO
                </p>
                <p className={cn('text-[9.5px] font-medium leading-tight', isShiftOpen ? 'text-indigo-100' : 'text-slate-400')}>
                  Hitung sisa stok akhir &amp; closing kasir
                </p>
              </div>
            </div>
            <span className={cn('px-2.5 py-1 rounded-full text-[9.5px] font-black shrink-0 tabular-nums', isShiftOpen ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-500')}>
              {isShiftOpen ? `Isi Akhir (${opnameTotals.filledCount}/${opnameRows.length})` : 'Terkunci'}
            </span>
          </button>
        </div>
      </div>

      {/* 2. KARTU LIVE STOK PERSEDIAAN (MINIMALIS & HEMAT RUANG) */}
      <div className="bg-white dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-xs">
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-3 py-1.5 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Box className="w-3.5 h-3.5 text-blue-100 shrink-0" />
            <h3 className="text-[11px] sm:text-xs font-black tracking-tight truncate">Stok Persediaan</h3>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="px-2 py-0.5 rounded-full bg-white/15 border border-white/25 text-white text-[8.5px] font-black tabular-nums">
              {opnameTotals.filledCount}/{opnameRows.length} akhir
            </span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white text-emerald-700 text-[8.5px] font-black">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              LIVE
            </span>
          </div>
        </div>

        <div className="p-2.5 space-y-2">
          <div className="grid grid-cols-3 divide-x divide-slate-200/80 dark:divide-slate-700 text-center">
            <div className="px-1">
              <p className="text-[9.5px] font-bold text-slate-400">Stok Awal</p>
              <p className="text-sm sm:text-base font-black text-slate-900 dark:text-white tabular-nums leading-tight mt-0.5">
                {opnameTotals.totalInitial} <span className="text-[9.5px] font-semibold text-slate-400">pcs</span>
              </p>
            </div>
            <div className="px-1">
              <p className="text-[9.5px] font-bold text-slate-400">Stok Masuk</p>
              <p className="text-sm sm:text-base font-black text-emerald-600 dark:text-emerald-400 tabular-nums leading-tight mt-0.5">
                {opnameTotals.totalIncoming > 0 ? `+${opnameTotals.totalIncoming}` : '0'}{' '}
                <span className="text-[9.5px] font-semibold text-slate-400">pcs</span>
              </p>
            </div>
            <div className="px-1">
              <p className="text-[9.5px] font-bold text-slate-400">Total Tersedia</p>
              <p className="text-sm sm:text-base font-black text-slate-900 dark:text-white tabular-nums leading-tight mt-0.5">
                {opnameTotals.totalInitial + opnameTotals.totalIncoming}{' '}
                <span className="text-[9.5px] font-semibold text-slate-400">pcs</span>
              </p>
            </div>
          </div>

          {/* Bar Ringkas 1 Baris QRIS / Non-Tunai */}
          <div className="bg-sky-50/80 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-800/60 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <QrCode className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
              <span className="text-[10px] font-black text-slate-700 dark:text-slate-200 truncate">
                QRIS / Non-Tunai
              </span>
            </div>
            <div className="flex items-center gap-2 text-[10.5px] font-black text-blue-700 dark:text-sky-300 tabular-nums shrink-0">
              <span>{opnameTotals.totalQrisPcs} pcs</span>
              <span className="text-sky-300 dark:text-sky-700">•</span>
              <span>{formatRupiah(opnameTotals.totalQrisAmount).replace(',00', '')}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 3. RIWAYAT AKTIVITAS HARI INI (RESTOK & QRIS + LIHAT SEMUA >) */}
      <div className="bg-white dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700 rounded-3xl overflow-hidden shadow-xs">
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-3.5 py-2 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <History className="w-4 h-4 text-blue-100 shrink-0" />
            <h3 className="text-xs sm:text-sm font-black tracking-tight truncate">
              Riwayat Aktivitas Hari Ini
            </h3>
          </div>
          {onNavigateToRiwayat && (
            <button
              type="button"
              onClick={onNavigateToRiwayat}
              className="px-2.5 py-1 rounded-full bg-white text-blue-700 hover:bg-blue-50 text-[9.5px] font-black inline-flex items-center gap-0.5 shrink-0 cursor-pointer transition-colors"
            >
              <span>Lihat Semua</span>
              <ChevronRight className="w-3 h-3" />
            </button>
          )}
        </div>

        <div className="p-3 space-y-2.5">
          <div className="grid grid-cols-2 gap-1.5 bg-slate-100 dark:bg-slate-900 p-1 rounded-full border border-slate-200/80 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setActivityTab('restok')}
              className={cn(
                'py-1.5 px-2 rounded-full text-[10.5px] font-black inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer',
                activityTab === 'restok'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              )}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Restok ({todayStockEntries.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActivityTab('qris')}
              className={cn(
                'py-1.5 px-2 rounded-full text-[10.5px] font-black inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer',
                activityTab === 'qris'
                  ? 'bg-sky-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
              )}
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>QRIS/Transfer ({shiftQrisSales.length})</span>
            </button>
          </div>

          {activityTab === 'restok' ? (
            todayStockEntries.length === 0 ? (
              <p className="text-[10.5px] font-semibold text-slate-400 text-center py-4 bg-slate-50/70 dark:bg-slate-900/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
                Belum ada penambahan stok hari ini.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-700/60 max-h-[220px] overflow-y-auto">
                {todayStockEntries.map(entry => (
                  <div key={entry.id} className="py-2 flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-[10px] font-bold text-slate-400 tabular-nums shrink-0">
                        {formatTimeShort(entry.timestamp)}
                      </span>
                      <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                        {entry.productName}
                      </span>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[10px] font-black tabular-nums shrink-0">
                      +{entry.qty} pcs
                    </span>
                  </div>
                ))}
              </div>
            )
          ) : shiftQrisSales.length === 0 ? (
            <p className="text-[10.5px] font-semibold text-slate-400 text-center py-4 bg-slate-50/70 dark:bg-slate-900/40 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
              Belum ada catatan penjualan QRIS pada shift ini.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-700/60 max-h-[220px] overflow-y-auto">
              {shiftQrisSales.map(q => (
                <div key={q.id} className="py-2 flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="text-[10px] font-bold text-slate-400 tabular-nums shrink-0">
                      {formatTimeShort(q.timestamp)}
                    </span>
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                        {q.qty}x {q.productName}
                      </p>
                      <p className="text-[9px] text-slate-400">
                        {q.cashierName} • {formatRupiah(q.totalAmount).replace(',00', '')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 text-[10px] font-black tabular-nums">
                      -{q.qty} pcs
                    </span>
                    {isShiftOpen && (
                      <button
                        type="button"
                        onClick={() => onCancelQrisSale(q)}
                        className="p-1 rounded-lg bg-rose-50 dark:bg-rose-900/40 text-rose-500 hover:bg-rose-100 cursor-pointer"
                        title="Batalkan QRIS (Salah Input)"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* OVERLAY ANIMASI KREATIF GAYA BUKA APLIKASI / BUKA TOKO */}
      {storeAnimPhase && (
        <div className="fixed inset-0 z-[160] bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="relative w-full max-w-xs bg-white dark:bg-slate-800 rounded-3xl p-6 text-center shadow-2xl border border-emerald-200/70 dark:border-emerald-700/60 overflow-hidden">
            <div className="absolute -inset-6 bg-gradient-to-br from-emerald-500/15 via-sky-500/10 to-indigo-500/15 blur-xl pointer-events-none" />
            <div className="relative space-y-3">
              <div className="mx-auto w-20 h-20 rounded-3xl bg-gradient-to-br from-emerald-500 via-teal-500 to-sky-600 text-white flex items-center justify-center shadow-xl shadow-emerald-500/35 animate-bounce">
                {storeAnimPhase === 'opening-app' ? (
                  <Store className="w-10 h-10" />
                ) : (
                  <Sparkles className="w-10 h-10" />
                )}
              </div>

              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-black uppercase tracking-widest">
                  {storeAnimPhase === 'opening-app' ? 'Persiapan Buka Toko' : 'Toko Resmi Dibuka'}
                </span>
                <h3 className="text-base font-black text-slate-900 dark:text-white mt-1.5">
                  {storeAnimPhase === 'opening-app' ? 'Membuka Gerai Paket Data...' : 'Siap Berjualan!'}
                </h3>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1">
                  {storeAnimPhase === 'opening-app'
                    ? 'Memuat daftar stok kemarin untuk pemeriksaan rak fisik...'
                    : `${isCashierMode && loginShiftName ? loginShiftName : activeShift?.shiftName || 'Shift Aktif'} • ${isCashierMode ? actorName : activeShift?.openedBy || actorName} • ${opnameTotals.totalInitial} pcs siap dipantau`}
                </p>
              </div>

              <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                <div className="h-full bg-gradient-to-r from-emerald-500 via-sky-500 to-indigo-500 rounded-full animate-pulse w-full" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* POPUP 1: ATUR STOK AWAL (HP FULL ATAS-BAWAH, TABLET MENYAMPING)*/}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {activeModal === 'awal' && (
        <div
          className="fixed inset-0 z-[125] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setActiveModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-[92vh] max-h-[92vh] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header Seragam Rincian Aset Bank */}
            <div className="bg-gradient-to-r from-emerald-600 to-teal-700 px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                  {isShiftOpen ? <Lock className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-black uppercase tracking-wider truncate">
                    Atur Stok Awal {isShiftOpen && '(Terkunci)'}
                  </h3>
                  <p className="text-[10px] font-bold text-emerald-100 mt-0.5 truncate">
                    {isShiftOpen
                      ? 'Stok awal terkunci • tap produk / pensil untuk koreksi'
                      : 'Cocokkan stok lalu dengan rak fisik, lalu Kunci Stok'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedInitialRow ? (() => {
              const { product } = selectedInitialRow;
              const prevStock = Math.max(0, Number(product.currentStock) || 0);
              const activeInitial = isShiftOpen
                ? (activeShift?.initialStocks[product.id] ?? prevStock)
                : (initialDraftStocks[product.id] ?? prevStock);
              const delta = activeInitial - prevStock;
              const transisiQty = !isShiftOpen ? (pendingShift2QtyByProduct[product.id] || 0) : 0;

              return (
                <>
                  <div className="p-4 space-y-3 overflow-y-auto flex-1">
                    {/* Identitas Produk + Tombol Daftar */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ProviderLogo operator={product.operator} productName={product.name} size="sm" />
                        <div className="min-w-0">
                          <span className="text-[9.5px] font-black uppercase text-emerald-600 dark:text-emerald-400">
                            {product.operator} • {normalizePaketDataCategory(product.category)}
                          </span>
                          <h4 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                            {product.name}
                          </h4>
                          <p className="text-[10px] font-bold text-slate-400 tabular-nums">
                            Harga Jual {formatRupiah(product.sellingPrice).replace(',00', '')}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedInitialProductId(null)}
                        className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" /> Daftar
                      </button>
                    </div>

                    {/* Kartu Stok Lalu vs Stok Awal */}
                    <div className="grid grid-cols-2 gap-2 text-center">
                      <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3">
                        <p className="text-[9.5px] font-bold uppercase text-slate-400">Stok Shift Lalu</p>
                        <p className="text-xl font-black text-slate-700 dark:text-slate-200 tabular-nums mt-0.5">
                          {isShiftOpen ? activeInitial : prevStock} <span className="text-xs font-bold text-slate-400">pcs</span>
                        </p>
                      </div>
                      <div
                        className={cn(
                          'rounded-2xl border p-3',
                          delta !== 0
                            ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-300 dark:border-amber-700'
                            : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                        )}
                      >
                        <p className="text-[9.5px] font-bold uppercase text-slate-500">
                          {isShiftOpen ? 'Stok Awal Terkunci' : 'Stok Awal Baru'}
                        </p>
                        <p className="text-xl font-black text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                          {activeInitial} <span className="text-xs font-bold opacity-75">pcs</span>
                        </p>
                        {delta !== 0 && (
                          <p className="text-[9px] font-black text-amber-600 tabular-nums">
                            Selisih {delta > 0 ? `+${delta}` : delta} pcs
                          </p>
                        )}
                      </div>
                    </div>

                    {transisiQty > 0 && (
                      <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-3 py-2 text-[10.5px] font-semibold text-amber-900 dark:text-amber-200">
                        Ada <strong>{transisiQty} pcs QRIS Transisi Shift 2</strong> • Perkiraan sisa rak ~<strong>{Math.max(0, prevStock - transisiQty)} pcs</strong>.
                      </div>
                    )}

                    {/* Kontrol Atur Angka - / + atau Koreksi Darurat */}
                    {!isShiftOpen ? (
                      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10.5px] font-black text-slate-700 dark:text-slate-200 uppercase">
                            Atur Jumlah Stok Awal Fisik
                          </span>
                          {activeInitial !== prevStock && (
                            <button
                              type="button"
                              onClick={() => setInitialDraftStocks(prev => ({ ...prev, [product.id]: prevStock }))}
                              className="text-[9.5px] font-black text-blue-600 hover:underline cursor-pointer"
                            >
                              Samakan Stok Lalu ({prevStock})
                            </button>
                          )}
                        </div>
                        <div className="flex items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setInitialDraftStocks(prev => ({
                                ...prev,
                                [product.id]: Math.max(0, (prev[product.id] ?? prevStock) - 1),
                              }))
                            }
                            className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-800 dark:text-white flex items-center justify-center cursor-pointer active:scale-90 transition"
                          >
                            <Minus className="w-5 h-5" />
                          </button>
                          <input
                            type="number"
                            min={0}
                            value={activeInitial}
                            onChange={(e) => {
                              const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                              setInitialDraftStocks(prev => ({ ...prev, [product.id]: val }));
                            }}
                            className="w-24 text-center rounded-2xl py-2 text-2xl font-black bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white outline-none focus:border-emerald-500 tabular-nums"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setInitialDraftStocks(prev => ({
                                ...prev,
                                [product.id]: (prev[product.id] ?? prevStock) + 1,
                              }))
                            }
                            className="w-11 h-11 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center cursor-pointer active:scale-90 transition shadow-xs"
                          >
                            <Plus className="w-5 h-5" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10.5px] font-black text-slate-800 dark:text-white">Stok Awal Terkunci</p>
                          <p className="text-[9.5px] font-medium text-slate-500">
                            Gunakan tombol koreksi jika ada selisih darurat.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setReviseTarget(product);
                            setReviseNewStock(String(product.currentStock));
                            setReviseReason('');
                            setReviseReasonType('adjustment');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-900/40 border border-amber-200 dark:border-amber-700 text-amber-700 dark:text-amber-300 text-[10px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Koreksi</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Navigasi Sebelumnya / Lanjut Berikutnya sesuai Urutan Nama Produk */}
                  <div className="px-4 py-2.5 bg-white dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={selectedInitialIndex <= 0}
                      onClick={() => navigateInitialDetail(-1)}
                      className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-black inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-4 h-4" /> Sebelumnya
                    </button>
                    <span className="text-[10.5px] font-black text-slate-500 tabular-nums">
                      {selectedInitialIndex + 1} / {filteredModalRows.length}
                    </span>
                    <button
                      type="button"
                      disabled={selectedInitialIndex >= filteredModalRows.length - 1}
                      onClick={() => navigateInitialDetail(1)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      Lanjut <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              );
            })() : (
              <>
            {/* Filter Cari + Provider */}
            <div className="px-3 py-2 bg-white dark:bg-slate-800 border-b border-slate-100 dark:border-slate-700 shrink-0 space-y-2">
              {renderModalFilterBar('emerald')}
              {!isShiftOpen && pendingShift2TotalQty > 0 && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2.5 py-1.5 text-[10px] font-semibold text-amber-900 dark:text-amber-200">
                  Ada <strong>{pendingShift2TotalQty} pcs QRIS Transisi Shift 2</strong> siap ditautkan otomatis ke Shift 2. Biarkan Stok Awal = Stok Lalu agar hitungan Cash tetap klop.
                </div>
              )}
            </div>

            {/* Daftar Produk Full Tinggi */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
              {groupedModalRows.length === 0 ? (
                <p className="text-center py-8 text-xs font-bold text-slate-400">
                  Belum ada produk aktif. Tambahkan di tab Produk terlebih dahulu.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-2 items-start">
                  {groupedModalRows.map(group => (
                    <div
                      key={group.operator}
                      className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-2xs"
                    >
                      {/* Header Kolom Mirip Foto: VOUCHER | STOK LALU | STOK AWAL */}
                      <div className="grid grid-cols-12 items-center gap-1 px-2.5 py-1.5 bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200/80 dark:border-slate-700 text-[9px] font-black text-slate-500 uppercase tracking-wider">
                        <div className="col-span-6 flex items-center gap-1.5">
                          <ProviderLogo operator={group.operator} size="xs" className="w-3.5 h-3.5" />
                          <span>{group.operator}</span>
                        </div>
                        <div className="col-span-3 text-center leading-tight">STOK LALU</div>
                        <div className="col-span-3 text-right inline-flex items-center justify-end gap-0.5 leading-tight">
                          <Pencil className="w-2.5 h-2.5 text-blue-600" />
                          <span className="text-blue-700 dark:text-blue-300">STOK AWAL</span>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
                        {group.rows.map(({ product }) => {
                          const prevStock = Math.max(0, Number(product.currentStock) || 0);
                          const activeInitial = isShiftOpen
                            ? (activeShift?.initialStocks[product.id] ?? prevStock)
                            : (initialDraftStocks[product.id] ?? prevStock);
                          const isChanged = !isShiftOpen && activeInitial !== prevStock;
                          const transisiQty = !isShiftOpen ? (pendingShift2QtyByProduct[product.id] || 0) : 0;

                          return (
                            <div
                              key={product.id}
                              onClick={() => setSelectedInitialProductId(product.id)}
                              className={cn(
                                'grid grid-cols-12 items-center gap-1.5 px-2.5 py-2 cursor-pointer hover:bg-emerald-50/40 dark:hover:bg-slate-700/30 transition-colors',
                                isChanged && 'bg-amber-50/70 dark:bg-amber-950/25'
                              )}
                            >
                              <div className="col-span-6 flex items-center gap-2 min-w-0">
                                <ProviderLogo operator={product.operator} productName={product.name} size="xs" className="w-8 h-8 shrink-0" />
                                <div className="min-w-0">
                                  <p className="text-[11px] font-black text-slate-900 dark:text-white leading-tight break-words">
                                    {product.name}
                                  </p>
                                  <p className="text-[10px] font-bold text-blue-600 dark:text-blue-400 tabular-nums mt-0.5">
                                    {formatRupiah(product.sellingPrice).replace(',00', '')}
                                    {isChanged && (
                                      <span className="ml-1 text-[9px] font-black text-amber-600">
                                        ({activeInitial - prevStock > 0 ? `+${activeInitial - prevStock}` : activeInitial - prevStock})
                                      </span>
                                    )}
                                  </p>
                                  {transisiQty > 0 && (
                                    <p className="text-[9px] font-black text-amber-700 dark:text-amber-300 mt-0.5">
                                      QRIS Transisi: -{transisiQty} pcs • Est. Rak {Math.max(0, prevStock - transisiQty)}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="col-span-3 flex items-center justify-center gap-1 text-xs font-bold text-slate-400 tabular-nums">
                                <span>{isShiftOpen ? activeInitial : prevStock}</span>
                                <ArrowRight className="w-3 h-3 opacity-60" />
                              </div>

                              <div
                                className="col-span-3 flex items-center justify-end gap-1"
                                onClick={(e) => e.stopPropagation()}
                              >
                                {isShiftOpen ? (
                                  <>
                                    <span className="min-w-[38px] text-center px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-black text-blue-700 dark:text-blue-300 tabular-nums">
                                      {activeInitial}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setReviseTarget(product);
                                        setReviseNewStock(String(product.currentStock));
                                        setReviseReason('');
                                        setReviseReasonType('adjustment');
                                      }}
                                      className="p-1 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-900/40 cursor-pointer"
                                      title="Koreksi / Revisi Stok Awal (Wajib Alasan)"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                ) : (
                                  <input
                                    type="number"
                                    min={0}
                                    value={activeInitial}
                                    onChange={(e) => {
                                      const val = Math.max(0, parseInt(e.target.value, 10) || 0);
                                      setInitialDraftStocks(prev => ({ ...prev, [product.id]: val }));
                                    }}
                                    className={cn(
                                      'w-14 text-center rounded-xl px-1.5 py-1 text-xs font-black border outline-none tabular-nums',
                                      isChanged
                                        ? 'bg-amber-50 border-amber-400 text-amber-800'
                                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-300 focus:border-emerald-500'
                                    )}
                                  />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Alasan Selisih jika ada angka diubah sebelum buka toko */}
              {!isShiftOpen && initialStats.changedCount > 0 && (
                <div className="bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-700 rounded-2xl p-2.5 space-y-1">
                  <label className="block text-[9.5px] font-black text-amber-900 dark:text-amber-200 uppercase">
                    Wajib Alasan Penyesuaian ({initialStats.changedCount} produk diubah)
                  </label>
                  <input
                    type="text"
                    value={initialAdjustReason}
                    onChange={(e) => setInitialAdjustReason(e.target.value)}
                    placeholder="Contoh: Selisih hitung fisik rak pagi..."
                    className="w-full bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white outline-none"
                  />
                </div>
              )}
            </div>

            {/* BAR MENGAMBANG BAWAH MINIMALIS PUTIH (MIRIP FOTO REFERENSI) */}
            <div className="px-2.5 pb-2.5 pt-1 bg-slate-50 dark:bg-slate-900 shrink-0">
              <div className="bg-white dark:bg-slate-800 border border-slate-200/90 dark:border-slate-700 rounded-2xl px-2.5 py-2 shadow-lg flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center shrink-0">
                    <Database className="w-4 h-4" />
                  </div>

                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="shrink-0">
                      <p className="text-[8.5px] font-semibold text-slate-500 dark:text-slate-400 leading-tight">
                        Stok Shift Lalu
                      </p>
                      <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tabular-nums leading-tight">
                        {initialStats.totalPrev}
                      </p>
                    </div>

                    <div className="h-7 w-px bg-slate-200 dark:bg-slate-700 shrink-0" />

                    <div className="min-w-0">
                      <p className="text-[8.5px] font-semibold text-slate-500 dark:text-slate-400 leading-tight">
                        {isShiftOpen ? 'Stok Awal Shift' : 'Total Siap Jual'}
                      </p>
                      <p className="text-xs sm:text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums leading-tight whitespace-nowrap">
                        {initialStats.totalDraft}{' '}
                        <span className="text-[9.5px] font-bold">Pcs</span>
                        {initialStats.changedCount > 0 && (
                          <span className="ml-1 text-[8.5px] font-black text-amber-600">
                            ({initialStats.diff > 0 ? `+${initialStats.diff}` : initialStats.diff})
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                </div>

                {isShiftOpen ? (
                  <span className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[9.5px] font-black inline-flex items-center gap-1 shrink-0 whitespace-nowrap">
                    <Lock className="w-3 h-3" />
                    <span>Terkunci</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={activeProducts.length === 0}
                    onClick={() => {
                      if (initialStats.changedCount > 0 && !initialAdjustReason.trim()) {
                        showToast?.('Isi alasan penyesuaian stok awal terlebih dahulu.');
                        return;
                      }
                      setShowConfirmOpenShift(true);
                    }}
                    className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] sm:text-xs font-black inline-flex items-center gap-1.5 shadow-sm disabled:opacity-40 shrink-0 cursor-pointer active:scale-95 transition-all whitespace-nowrap"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Kunci Stok &amp; Buka</span>
                  </button>
                )}
              </div>
            </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* KONFIRMASI PILIH SHIFT & PENJAGA SAAT KLIK KUNCI STOK & BUKA TOKO */}
      {showConfirmOpenShift && (
        <div
          className="fixed inset-0 z-[135] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setShowConfirmOpenShift(false)}
        >
          <form
            onSubmit={handleConfirmOpenAndLock}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-md max-h-[88vh] border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl flex flex-col"
          >
            <div className="bg-gradient-to-r from-emerald-600 to-teal-700 px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-xs font-black uppercase tracking-wider truncate">Konfirmasi Buka Toko</h3>
                <p className="text-[10px] font-bold text-emerald-100 mt-0.5 truncate">Kunci stok awal &amp; aktifkan shift kasir</p>
              </div>
              <button type="button" onClick={() => setShowConfirmOpenShift(false)} className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              {isCashierMode ? (
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-3 py-2">
                    <p className="text-[9px] font-bold uppercase text-slate-400">Kasir Login</p>
                    <p className="text-xs font-black text-slate-900 dark:text-white truncate mt-0.5">{actorName}</p>
                  </div>
                  <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 px-3 py-2">
                    <p className="text-[9px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Shift Otomatis</p>
                    <p className="text-xs font-black text-emerald-700 dark:text-emerald-300 truncate mt-0.5">{loginShiftName}</p>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Pilih Shift</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setOpenShiftNum(1)}
                        className={cn(
                          'py-2 px-1 rounded-xl border text-[10px] font-black cursor-pointer',
                          openShiftNum === 1 ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600'
                        )}
                      >
                        Shift 1 (Pagi)
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpenShiftNum(2)}
                        className={cn(
                          'py-2 px-1 rounded-xl border text-[10px] font-black cursor-pointer',
                          openShiftNum === 2 ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600'
                        )}
                      >
                        Shift 2 (Siang)
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpenShiftNum(3)}
                        className={cn(
                          'py-2 px-1 rounded-xl border text-[10px] font-black cursor-pointer',
                          openShiftNum === 3 ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600'
                        )}
                      >
                        Shift 3 (Malam)
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Penjaga / Kasir Shift</label>
                    <select
                      value={openCashierName}
                      onChange={(e) => setOpenCashierName(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none"
                    >
                      {cashierOptions.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                </>
              )}
              <div className="text-[10px] font-semibold text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/35 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800">
                Stok awal dikunci sebanyak <strong>{initialStats.totalDraft} pcs</strong> ({activeProducts.length} produk).
                {initialStats.changedCount > 0 && ` Termasuk ${initialStats.changedCount} perubahan stok awal yang dicatat ke Notifikasi.`}
              </div>
            </div>
            <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-700 flex justify-end gap-2">
              <button type="button" onClick={() => setShowConfirmOpenShift(false)} className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-bold cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer">Mulai &amp; Kunci Stok</button>
            </div>
          </form>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* POPUP 2: TAMBAH STOK BARU (RESTOK MASUK)                       */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {activeModal === 'tambah' && (
        <div
          className="fixed inset-0 z-[125] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setActiveModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-[92vh] max-h-[92vh] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="bg-gradient-to-r from-blue-600 to-indigo-700 px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                  <ArrowDownToLine className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-black uppercase tracking-wider truncate">
                    Tambah Stok Baru (Restok)
                  </h3>
                  <p className="text-[10px] font-bold text-blue-100 mt-0.5 truncate">
                    {restokTarget
                      ? `Tambah stok untuk ${restokTarget.name}`
                      : 'Pilih produk yang ditambah stok baru'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {restokTarget ? (
              <form onSubmit={handleSubmitRestok} className="p-4 space-y-3 overflow-y-auto">
                <div className="flex items-center justify-between bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 rounded-2xl p-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ProviderLogo operator={restokTarget.operator} productName={restokTarget.name} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-900 dark:text-white truncate">{restokTarget.name}</p>
                      <p className="text-[10px] font-semibold text-slate-500">
                        Stok Saat Ini: <strong>{restokTarget.currentStock} pcs</strong>
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRestokTarget(null)}
                    className="text-[10px] font-black text-blue-600 hover:underline shrink-0 cursor-pointer"
                  >
                    Ganti Produk
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">
                      Jumlah Tambah (pcs)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={restokQty}
                      onFocus={() => {
                        if (restokQty === '0') setRestokQty('');
                      }}
                      onBlur={() => {
                        if (!restokQty) setRestokQty('0');
                      }}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^0-9]/g, '');
                        setRestokQty(raw ? String(parseInt(raw, 10)) : '');
                      }}
                      placeholder="0"
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-sm font-black text-slate-900 dark:text-white outline-none focus:border-blue-500 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">
                      Harga Modal Baru
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400 pointer-events-none select-none">
                        Rp
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={formatInputRupiah(restokCost)}
                        onFocus={() => {
                          if (restokCost === '0') setRestokCost('');
                        }}
                        onBlur={() => {
                          if (!restokCost) setRestokCost('0');
                        }}
                        onChange={(e) => {
                          const raw = e.target.value.replace(/[^0-9]/g, '');
                          setRestokCost(raw ? String(parseInt(raw, 10)) : '');
                        }}
                        placeholder="0"
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2 text-sm font-black text-slate-900 dark:text-white outline-none focus:border-blue-500 tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">
                    Catatan (Opsional)
                  </label>
                  <input
                    type="text"
                    value={restokNote}
                    onChange={(e) => setRestokNote(e.target.value)}
                    placeholder="Contoh: Kiriman siang dari Owner / Agen"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none"
                  />
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setRestokTarget(null)}
                    className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Kembali
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black cursor-pointer"
                  >
                    Simpan Tambah Stok
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 shrink-0">
                  {renderModalFilterBar('blue')}
                </div>
                <div className="flex-1 overflow-y-auto p-2.5">
                  <div className="grid grid-cols-1 gap-2 items-start">
                    {groupedModalRows.map(group => (
                      <div key={group.operator} className="space-y-1">
                        <div className="flex items-center gap-1.5 px-1">
                          <ProviderLogo operator={group.operator} size="xs" className="w-4 h-4" />
                          <span className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-200">
                            {group.operator}
                          </span>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-700/60 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden bg-white dark:bg-slate-800">
                          {group.rows.map(({ product, calc }) => (
                            <div key={product.id} className="px-3 py-2 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <ProviderLogo operator={product.operator} productName={product.name} size="xs" />
                                <div className="min-w-0">
                                  <p className="text-xs font-black text-slate-900 dark:text-white leading-tight break-words">{product.name}</p>
                                  <p className="text-[9.5px] font-semibold text-slate-500 tabular-nums">
                                    Stok Saat Ini: <strong className="text-slate-800 dark:text-slate-200">{product.currentStock} pcs</strong>
                                    {calc.incomingStock > 0 && (
                                      <span className="ml-1.5 text-emerald-600 font-black">(Masuk +{calc.incomingStock})</span>
                                    )}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setRestokTarget(product);
                                  setRestokQty('0');
                                  setRestokCost(String(product.costPrice));
                                  setRestokNote('');
                                }}
                                className="px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" /> Tambah
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* POPUP 3: ATUR STOK AKHIR (LIST MINIMALIS + KLIK DETAIL LENGKAP)*/}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {activeModal === 'akhir' && (
        <div
          className="fixed inset-0 z-[125] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setActiveModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-[92vh] max-h-[92vh] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="bg-gradient-to-r from-sky-600 to-indigo-700 px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-black uppercase tracking-wider truncate">
                    Atur Stok Akhir ({opnameTotals.filledCount}/{opnameRows.length})
                  </h3>
                  <p className="text-[10px] font-bold text-sky-100 mt-0.5 truncate">
                    {selectedEndRow
                      ? 'Detail stok awal, tambah stok, QRIS & sisa akhir'
                      : 'Isi angka sisa rak atau tap produk untuk rincian'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedEndRow ? (() => {
              const { product, calc } = selectedEndRow;
              const inputRaw = activeShift?.finalInputs[product.id];
              const numericInput =
                typeof inputRaw === 'number'
                  ? inputRaw
                  : inputRaw === '' || inputRaw === undefined
                    ? null
                    : parseInt(String(inputRaw), 10);
              const stepBase =
                numericInput !== null && !Number.isNaN(numericInput) ? numericInput : calc.maxAllowedFinal;
              const productQrisList = shiftQrisSales.filter(q => q.productId === product.id);

              return (
                <>
                  <div className="p-3 space-y-2.5 overflow-y-auto flex-1">
                    {/* Identitas Produk + Tombol Kembali ke Daftar */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <ProviderLogo operator={product.operator} productName={product.name} size="sm" />
                        <div className="min-w-0">
                          <span className="text-[9.5px] font-black uppercase text-sky-600 dark:text-sky-400">
                            {product.operator}
                          </span>
                          <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                            {product.name}
                          </h4>
                          <p className="text-[9.5px] font-bold text-slate-400 tabular-nums">
                            Harga Jual {formatRupiah(product.sellingPrice).replace(',00', '')}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedEndProductId(null)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" /> Daftar
                      </button>
                    </div>

                    {/* Rincian Stok Awal, Tambah Stok Baru, Penjualan QRIS, Maks Sisa */}
                    <div className="grid grid-cols-2 gap-1.5 text-center">
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 p-2">
                        <p className="text-[9px] font-bold uppercase text-slate-400">Stok Sebelumnya</p>
                        <p className="text-sm font-black text-slate-800 dark:text-white tabular-nums mt-0.5">
                          {calc.initialStock} pcs
                        </p>
                      </div>
                      <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/50 p-2">
                        <p className="text-[9px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Tambah Stok</p>
                        <p className="text-sm font-black text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                          {calc.incomingStock > 0 ? `Ada (+${calc.incomingStock})` : 'Tidak Ada'}
                        </p>
                      </div>
                      <div className="rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/50 p-2">
                        <p className="text-[9px] font-bold uppercase text-sky-700 dark:text-sky-300">Terjual QRIS</p>
                        <p className="text-sm font-black text-sky-700 dark:text-sky-300 tabular-nums mt-0.5">
                          {calc.qrisPcs > 0 ? `Ada (${calc.qrisPcs} pcs)` : 'Tidak Ada'}
                        </p>
                      </div>
                      <div className="rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/50 p-2">
                        <p className="text-[9px] font-bold uppercase text-blue-700 dark:text-blue-300">Maks Sisa Fisik</p>
                        <p className="text-sm font-black text-blue-700 dark:text-blue-300 tabular-nums mt-0.5">
                          {calc.maxAllowedFinal} pcs
                        </p>
                      </div>
                    </div>

                    {/* Rincian transaksi QRIS produk ini jika ada */}
                    {productQrisList.length > 0 && (
                      <div className="bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/60 rounded-xl px-3 py-2 space-y-1">
                        <p className="text-[9.5px] font-black uppercase text-sky-800 dark:text-sky-200">
                          Rincian QRIS Produk Ini ({calc.qrisPcs} pcs)
                        </p>
                        {productQrisList.map(q => (
                          <p key={q.id} className="text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                            • {q.qty}x ({formatRupiah(q.totalAmount).replace(',00', '')}) — {q.cashierName} ({formatTimeShort(q.timestamp)})
                          </p>
                        ))}
                      </div>
                    )}

                    {/* Kontrol Isi Stok Akhir */}
                    <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 p-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[10.5px] font-black uppercase text-slate-700 dark:text-slate-200">
                          Isi Stok Akhir (Sisa Rak Fisik)
                        </span>
                        {numericInput !== null && (
                          <button
                            type="button"
                            onClick={() => onUpdateFinalInput(product.id, '')}
                            className="text-[9.5px] font-bold text-slate-400 hover:text-rose-500 cursor-pointer"
                          >
                            Kosongkan
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onUpdateFinalInput(product.id, Math.max(0, stepBase - 1))}
                          className="w-11 h-11 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
                          aria-label="Kurangi stok akhir"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={inputRaw === undefined ? '' : inputRaw}
                          placeholder={String(calc.maxAllowedFinal)}
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v === '') onUpdateFinalInput(product.id, '');
                            else onUpdateFinalInput(product.id, Math.max(0, parseInt(v, 10) || 0));
                          }}
                          className={cn(
                            'flex-1 h-11 text-center rounded-xl px-3 text-lg font-black border outline-none tabular-nums',
                            calc.isOverMaxError
                              ? 'bg-rose-50 border-rose-500 text-rose-700 ring-2 ring-rose-200'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-sky-500'
                          )}
                        />
                        <button
                          type="button"
                          onClick={() => onUpdateFinalInput(product.id, stepBase + 1)}
                          className="w-11 h-11 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer active:scale-95 shrink-0"
                          aria-label="Tambah stok akhir"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onUpdateFinalInput(product.id, calc.maxAllowedFinal)}
                          className="px-2.5 py-1 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-[10px] font-black cursor-pointer"
                        >
                          Sisa Penuh ({calc.maxAllowedFinal})
                        </button>
                        {calc.maxAllowedFinal > 0 && (
                          <button
                            type="button"
                            onClick={() => onUpdateFinalInput(product.id, 0)}
                            className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-[10px] font-black cursor-pointer"
                          >
                            Habis (0)
                          </button>
                        )}
                      </div>

                      {calc.isOverMaxError ? (
                        <p className="text-[10.5px] font-black text-rose-600 flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          Tidak boleh melebihi {calc.maxAllowedFinal} pcs ({calc.qrisPcs} QRIS terjual).
                        </p>
                      ) : (
                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/80 dark:border-slate-700 text-[10.5px]">
                          <span className="font-bold text-slate-500">
                            Laku Cash: <strong className="text-emerald-600 tabular-nums">{calc.cashPcs} pcs</strong>
                          </span>
                          <span className="font-black text-slate-900 dark:text-white tabular-nums">
                            Total Omset: {formatRupiah(calc.totalOmset).replace(',00', '')}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Footer Navigasi Panah Kiri Kanan */}
                  <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={selectedEndIndex <= 0}
                      onClick={() => navigateEndDetail(-1)}
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-black inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-4 h-4" /> Sebelumnya
                    </button>
                    <span className="text-[10.5px] font-black text-slate-500 tabular-nums">
                      {selectedEndIndex + 1} / {filteredModalRows.length}
                    </span>
                    <button
                      type="button"
                      disabled={selectedEndIndex >= filteredModalRows.length - 1}
                      onClick={() => navigateEndDetail(1)}
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-black inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                    >
                      Berikutnya <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              );
            })() : (
              <>
                <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 shrink-0">
                  {renderModalFilterBar('blue')}
                </div>

                {/* Daftar Minimalis: Hanya Nama Produk + Kolom Isi Stok Akhir */}
                <div className="flex-1 overflow-y-auto p-2.5">
                  <div className="grid grid-cols-1 gap-2 items-start">
                    {groupedModalRows.map(group => (
                      <div key={group.operator} className="space-y-1">
                        <div className="flex items-center gap-1.5 px-1">
                          <ProviderLogo operator={group.operator} size="xs" className="w-4 h-4" />
                          <span className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-200">
                            {group.operator}
                          </span>
                        </div>
                        <div className="divide-y divide-slate-100 dark:divide-slate-700/60 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden bg-white dark:bg-slate-800">
                          {group.rows.map(({ product, calc }) => {
                            const inputRaw = activeShift?.finalInputs[product.id];
                            return (
                              <div
                                key={product.id}
                                onClick={() => setSelectedEndProductId(product.id)}
                                className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-sky-50/40 dark:hover:bg-slate-700/30 transition cursor-pointer"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <ProviderLogo operator={product.operator} productName={product.name} size="xs" />
                                  <div className="min-w-0">
                                    <p className="text-xs font-black text-slate-900 dark:text-white leading-tight break-words">
                                      {product.name}
                                    </p>
                                    <p className="text-[9px] font-semibold text-slate-400">
                                      Tap produk untuk rincian Awal / Tambah / QRIS
                                    </p>
                                  </div>
                                </div>

                                <div
                                  className="flex flex-col items-end shrink-0"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <input
                                    type="number"
                                    min={0}
                                    value={inputRaw === undefined ? '' : inputRaw}
                                    placeholder={String(calc.maxAllowedFinal)}
                                    onChange={(e) => {
                                      const v = e.target.value;
                                      if (v === '') onUpdateFinalInput(product.id, '');
                                      else onUpdateFinalInput(product.id, Math.max(0, parseInt(v, 10) || 0));
                                    }}
                                    className={cn(
                                      'w-20 text-center rounded-xl px-2 py-1.5 text-xs font-black border outline-none tabular-nums',
                                      calc.isOverMaxError
                                        ? 'bg-rose-50 border-rose-500 text-rose-700 ring-2 ring-rose-200'
                                        : inputRaw !== undefined && inputRaw !== ''
                                          ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-400 text-sky-800 dark:text-sky-200'
                                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-sky-500'
                                    )}
                                  />
                                  {calc.isOverMaxError && (
                                    <span className="text-[8px] font-black text-rose-600 mt-0.5">
                                      Maks {calc.maxAllowedFinal}
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/80 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
                  <span className="text-[10.5px] font-bold text-slate-500 tabular-nums">
                    {opnameTotals.filledCount} / {opnameRows.length} produk diisi
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                    >
                      Tutup
                    </button>
                    <button
                      type="button"
                      onClick={() => openModalWithReset('closing')}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer"
                    >
                      Lanjut Closing ▶
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* POPUP 4: CLOSING & SERAH TERIMA SHIFT                          */}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {activeModal === 'closing' && (
        <div
          className="fixed inset-0 z-[125] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setActiveModal(null)}
        >
          <form
            onSubmit={handleSubmitClosing}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-md h-[92vh] max-h-[92vh] border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl flex flex-col"
          >
            <div className="bg-gradient-to-r from-blue-600 to-indigo-700 px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-black uppercase tracking-wider truncate">
                    Closing {isCashierMode && loginShiftName ? loginShiftName : activeShift?.shiftName}
                  </h3>
                  <p className="text-[10px] font-bold text-blue-100 mt-0.5 truncate">
                    Rekap akhir, cek uang fisik, dan kunci shift
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setActiveModal(null)} className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 space-y-2.5 overflow-y-auto flex-1">
              {/* Peringatan keras jika ada input Atur Stok Akhir masih kosong */}
              {opnameTotals.filledCount < opnameRows.length && (
                <div className="bg-amber-50 dark:bg-amber-950/45 border-2 border-amber-400 dark:border-amber-600 rounded-2xl p-3 space-y-2 shadow-xs">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-black text-amber-900 dark:text-amber-200 leading-tight">
                        Stok Akhir Belum Lengkap ({opnameTotals.filledCount}/{opnameRows.length} terisi)
                      </p>
                      <p className="text-[10px] font-semibold text-amber-800/90 dark:text-amber-300/90 mt-0.5 leading-snug">
                        Masih ada <strong>{opnameRows.length - opnameTotals.filledCount} produk</strong> belum diisi sisa fisiknya. Harap isi semua di Atur Stok Akhir sebelum mengunci Closing agar setoran cash akurat.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openModalWithReset('akhir')}
                    className="w-full py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 shadow-xs cursor-pointer active:scale-[0.99]"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    <span>Isi Stok Akhir Dulu</span>
                  </button>
                </div>
              )}

              {opnameTotals.errorCount > 0 && (
                <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-700 rounded-xl p-2.5 flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black text-rose-700 dark:text-rose-300">
                    Ada {opnameTotals.errorCount} produk melebihi batas maksimal QRIS!
                  </span>
                  <button
                    type="button"
                    onClick={() => openModalWithReset('akhir')}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[9.5px] font-black shrink-0 cursor-pointer"
                  >
                    Perbaiki
                  </button>
                </div>
              )}

              {/* Ringkasan Hitungan Shift */}
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                  <p className="text-[9px] font-bold text-slate-400 uppercase">Terjual (Cash + QRIS)</p>
                  <p className="text-sm font-black text-slate-900 dark:text-white tabular-nums">{opnameTotals.totalSoldPcs} pcs</p>
                  <p className="text-[9px] text-slate-500">Cash {opnameTotals.totalCashPcs} • QRIS {opnameTotals.totalQrisPcs}</p>
                </div>
                <div className="bg-emerald-50 dark:bg-emerald-950/30 p-2.5 rounded-xl border border-emerald-200 dark:border-emerald-800/50">
                  <p className="text-[9px] font-bold text-emerald-700 dark:text-emerald-300 uppercase">Uang Cash Wajib Setor</p>
                  <p className="text-sm font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {formatRupiah(opnameTotals.totalCashAmount).replace(',00', '')}
                  </p>
                  <p className="text-[9px] text-emerald-600">QRIS: {formatRupiah(opnameTotals.totalQrisAmount).replace(',00', '')}</p>
                </div>
              </div>

              {/* Ringkasan Alur Stok Minimalis: Awal + Tambah = Total Stok -> Terjual -> Sisa */}
              <div className="bg-slate-50 dark:bg-slate-900/40 rounded-2xl p-2 border border-slate-200/80 dark:border-slate-700 space-y-1.5">
                <div className="grid grid-cols-5 gap-1 text-center items-center">
                  <div className="px-0.5">
                    <span className="text-[8.5px] font-bold text-slate-400 block leading-tight">Awal</span>
                    <strong className="text-xs font-black text-slate-800 dark:text-white tabular-nums">
                      {opnameTotals.totalInitial}
                    </strong>
                  </div>
                  <div className="px-0.5">
                    <span className="text-[8.5px] font-bold text-slate-400 block leading-tight">+ Tambah</span>
                    <strong className="text-xs font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                      +{opnameTotals.totalIncoming}
                    </strong>
                  </div>
                  <div className="px-1 py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700">
                    <span className="text-[8.5px] font-bold text-indigo-500 block leading-tight">Total Stok</span>
                    <strong className="text-xs font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                      {opnameTotals.totalInitial + opnameTotals.totalIncoming}
                    </strong>
                  </div>
                  <div className="px-0.5">
                    <span className="text-[8.5px] font-bold text-slate-400 block leading-tight">− Terjual</span>
                    <strong className="text-xs font-black text-amber-600 dark:text-amber-400 tabular-nums">
                      {opnameTotals.totalSoldPcs}
                    </strong>
                  </div>
                  <div className="px-1 py-1 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200/70 dark:border-blue-800/50">
                    <span className="text-[8.5px] font-bold text-blue-600 dark:text-blue-300 block leading-tight">Sisa</span>
                    <strong className="text-xs font-black text-blue-700 dark:text-blue-300 tabular-nums">
                      {opnameTotals.totalFinal}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Form Serah Terima */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[9.5px] font-black text-slate-600 dark:text-slate-300 mb-1">Kasir Menyerahkan</label>
                  <input
                    type="text"
                    readOnly
                    value={isCashierMode ? (actorName || activeShift?.openedBy || 'Kasir') : (activeShift?.openedBy || actorName)}
                    className="w-full bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-600 dark:text-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-[9.5px] font-black text-slate-600 dark:text-slate-300 mb-1">Diterima Oleh</label>
                  <select
                    value={closingCashierTo}
                    onChange={(e) => setClosingCashierTo(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none"
                  >
                    <option value="Tutup Toko (Malam)">Tutup Toko (Malam)</option>
                    {cashierOptions.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1 flex items-center gap-1">
                  <Banknote className="w-3.5 h-3.5 text-emerald-600" /> Uang Tunai Fisik di Laci
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400 pointer-events-none select-none">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formatInputRupiah(closingCashPhysical)}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^0-9]/g, '');
                      setClosingCashPhysical(raw ? String(parseInt(raw, 10)) : '');
                    }}
                    placeholder="0"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2 text-sm font-black text-slate-900 dark:text-white outline-none focus:border-emerald-500 tabular-nums"
                  />
                </div>
                {(() => {
                  const phys = Math.max(0, parseInt(closingCashPhysical.replace(/[^0-9]/g, ''), 10) || 0);
                  const diff = phys - opnameTotals.totalCashAmount;
                  return (
                    <p
                      className={cn(
                        'text-[10px] font-black mt-1 tabular-nums',
                        diff === 0 ? 'text-emerald-600' : diff > 0 ? 'text-blue-600' : 'text-rose-600'
                      )}
                    >
                      {diff === 0
                        ? '✓ Uang fisik Klop dengan hitungan sistem (Rp 0)'
                        : diff > 0
                          ? `Selisih Lebih +${formatRupiah(diff).replace(',00', '')}`
                          : `Selisih Kurang ${formatRupiah(diff).replace(',00', '')}`}
                    </p>
                  );
                })()}
              </div>

              <div>
                <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Catatan Shift (Opsional)</label>
                <input
                  type="text"
                  value={closingNote}
                  onChange={(e) => setClosingNote(e.target.value)}
                  placeholder="Contoh: Semua aman terkendali"
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none"
                />
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-700 flex justify-end gap-2 shrink-0">
              <button type="button" onClick={() => setActiveModal(null)} className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-bold cursor-pointer">Batal</button>
              <button
                type="submit"
                disabled={opnameTotals.filledCount < opnameRows.length || opnameTotals.errorCount > 0}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {opnameTotals.filledCount < opnameRows.length
                    ? `Belum Lengkap (${opnameTotals.filledCount}/${opnameRows.length})`
                    : 'Kunci & Simpan Closing'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL REVISI STOK MANUAL (WAJIB ALASAN + PEMISAHAN PENJUALAN VS AUDIT RUGI -> TERCATAT DI NOTIFIKASI) */}
      {reviseTarget && (() => {
        const parsedNewStk = Math.max(0, parseInt(reviseNewStock.replace(/[^0-9]/g, ''), 10) || 0);
        const stockDelta = parsedNewStk - reviseTarget.currentStock;
        const estLossModal = stockDelta < 0 ? Math.abs(stockDelta) * Math.max(0, Number(reviseTarget.costPrice) || 0) : 0;

        return (
          <div
            className="fixed inset-0 z-[135] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
            onClick={() => setReviseTarget(null)}
          >
            <form
              onSubmit={handleSubmitRevise}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-md max-h-[88vh] border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl flex flex-col"
            >
              <div className="bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h3 className="text-xs font-black uppercase tracking-wider truncate">Koreksi / Revisi Stok</h3>
                  <p className="text-[10px] font-bold text-amber-100 mt-0.5 truncate">Catat penyesuaian stok dengan alasan wajib</p>
                </div>
                <button type="button" onClick={() => setReviseTarget(null)} className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-3.5 space-y-2.5 overflow-y-auto">
                <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-xl p-2.5 text-[10.5px]">
                  <p className="font-black text-slate-900 dark:text-white">{reviseTarget.name}</p>
                  <p className="text-slate-500 mt-0.5">Stok sistem sekarang: <strong>{reviseTarget.currentStock} pcs</strong></p>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Stok Baru yang Benar (pcs)</label>
                  <input
                    type="number"
                    min={0}
                    value={reviseNewStock}
                    onChange={(e) => setReviseNewStock(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-black text-slate-900 dark:text-white outline-none tabular-nums"
                  />
                </div>

                {stockDelta < 0 && (
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300">
                      Kategori Pengurangan ({Math.abs(stockDelta)} pcs berkurang)
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setReviseReasonType('sale')}
                        className={cn(
                          'py-1.5 px-1.5 rounded-xl border text-[10px] font-black cursor-pointer transition-all',
                          reviseReasonType === 'sale'
                            ? 'bg-blue-600 border-blue-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        )}
                      >
                        Penjualan
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviseReasonType('audit_loss')}
                        className={cn(
                          'py-1.5 px-1.5 rounded-xl border text-[10px] font-black cursor-pointer transition-all',
                          reviseReasonType === 'audit_loss'
                            ? 'bg-rose-600 border-rose-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        )}
                      >
                        Hilang / Rusak
                      </button>
                      <button
                        type="button"
                        onClick={() => setReviseReasonType('adjustment')}
                        className={cn(
                          'py-1.5 px-1.5 rounded-xl border text-[10px] font-black cursor-pointer transition-all',
                          reviseReasonType === 'adjustment'
                            ? 'bg-amber-600 border-amber-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        )}
                      >
                        Salah Hitung
                      </button>
                    </div>
                    {reviseReasonType === 'audit_loss' && estLossModal > 0 && (
                      <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-2.5 py-1.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                        Potensi Rugi Modal (HPP): <strong>{formatRupiah(estLossModal).replace(',00', '')}</strong> akan dicatat di Notifikasi Audit.
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Alasan Koreksi (Wajib)</label>
                  <input
                    type="text"
                    required
                    value={reviseReason}
                    onChange={(e) => setReviseReason(e.target.value)}
                    placeholder="Contoh: Voucher sobek / salah hitung rak pagi"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none"
                  />
                </div>
              </div>
              <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-700 flex justify-end gap-2">
                <button type="button" onClick={() => setReviseTarget(null)} className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-bold cursor-pointer">Batal</button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black cursor-pointer">Simpan Koreksi</button>
              </div>
            </form>
          </div>
        );
      })()}

      {/* MODAL JUAL SUSULAN PASCA CLOSING */}
      {showSusulanModal && (
        <div
          className="fixed inset-0 z-[130] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setShowSusulanModal(false)}
        >
          <form
            onSubmit={handleSubmitSusulan}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-md max-h-[88vh] border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl flex flex-col"
          >
            <div className="bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-xs font-black uppercase tracking-wider truncate">Jual Susulan Pasca Closing</h3>
                <p className="text-[10px] font-bold text-amber-100 mt-0.5 truncate">Catat penjualan setelah tutup shift</p>
              </div>
              <button type="button" onClick={() => setShowSusulanModal(false)} className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3.5 space-y-2.5 overflow-y-auto">
              <div>
                <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Produk Terjual</label>
                <select
                  value={susulanProductId}
                  onChange={(e) => setSusulanProductId(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none"
                >
                  {activeProducts.map(p => (
                    <option key={p.id} value={p.id} disabled={p.currentStock <= 0}>
                      {p.name} — Sisa {p.currentStock} pcs ({formatRupiah(p.sellingPrice).replace(',00', '')})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Jumlah Terjual</label>
                <input
                  type="number"
                  min={1}
                  value={susulanQty}
                  onChange={(e) => setSusulanQty(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-black text-slate-900 dark:text-white outline-none tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Pembayaran</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSusulanMethod('CASH')}
                    className={cn(
                      'py-2 rounded-xl border text-xs font-black cursor-pointer',
                      susulanMethod === 'CASH' ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                    )}
                  >
                    Tunai (Cash)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSusulanMethod('QRIS')}
                    className={cn(
                      'py-2 rounded-xl border text-xs font-black cursor-pointer',
                      susulanMethod === 'QRIS' ? 'bg-sky-600 border-sky-600 text-white' : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                    )}
                  >
                    QRIS
                  </button>
                </div>
              </div>
              {susulanMethod === 'CASH' && (
                <div>
                  <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Lokasi Uang Tunai</label>
                  <div className="space-y-1.5 text-[10.5px]">
                    <label className="flex items-center gap-2 p-2 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                      <input type="radio" checked={susulanCashDest === 'TITIP_LACI'} onChange={() => setSusulanCashDest('TITIP_LACI')} />
                      <span>Titip di Laci (Akan diinfokan ke Kasir Pagi)</span>
                    </label>
                    <label className="flex items-center gap-2 p-2 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                      <input type="radio" checked={susulanCashDest === 'SETOR_OWNER'} onChange={() => setSusulanCashDest('SETOR_OWNER')} />
                      <span>Setor Terpisah ke Owner (Laci Pagi Tetap Bersih)</span>
                    </label>
                  </div>
                </div>
              )}
            </div>
            <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-700 flex justify-end gap-2">
              <button type="button" onClick={() => setShowSusulanModal(false)} className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-bold cursor-pointer">Batal</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black cursor-pointer">Simpan Jual Susulan</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default PaketDataStokTab;
