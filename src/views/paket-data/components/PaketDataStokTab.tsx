import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  Banknote,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Database,
  Lock,
  Minus,
  Moon,
  Pencil,
  Play,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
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
} from '../types';

interface PaketDataStokTabProps {
  isPc?: boolean;
  isWideLayout?: boolean;
  requestedModal?: 'awal' | 'tambah' | 'akhir' | null;
  onClearRequestedModal?: () => void;
  products: PaketDataProduct[];
  activeShift: PaketDataActiveShift | null;
  qrisSales: PaketDataQrisSale[];
  closings: PaketDataClosingRecord[];
  afterClosingSales: PaketDataAfterClosingSale[];
  pendingAbsen?: PaketDataPendingAbsen | null;
  pendingShift2Qris?: PaketDataQrisSale[];
  kasirList?: Record<string, { name?: string; role?: string }>;
  actorName: string;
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
  activeShift,
  qrisSales,
  closings,
  afterClosingSales,
  pendingAbsen = null,
  pendingShift2Qris = [],
  kasirList = {},
  actorName,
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

  // Modal utama KELOLA STOK
  const [activeModal, setActiveModal] = useState<KelolaModalType>(null);
  const [modalSearch, setModalSearch] = useState('');
  const [modalOperatorFilter, setModalOperatorFilter] = useState<string>('Semua');
  const [modalCategoryFilter, setModalCategoryFilter] = useState<'Semua' | PaketDataCategory>('Semua');

  // State khusus Popup 1: Atur Stok Awal + Kunci Stok & Buka Toko
  const [initialDraftStocks, setInitialDraftStocks] = useState<Record<string, number>>({});
  const [initialAdjustReason, setInitialAdjustReason] = useState('');
  const [showConfirmOpenShift, setShowConfirmOpenShift] = useState(false);
  const [openShiftNum, setOpenShiftNum] = useState<1 | 2>(1);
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
      setInitialDraftStocks(draft);
      setInitialAdjustReason('');
      setShowConfirmOpenShift(false);
      setOpenShiftNum(
        pendingAbsen
          ? /2|siang|sore|malam/i.test(pendingAbsen.shiftName)
            ? 2
            : 1
          : activeShift?.shiftNumber === 1 && activeShift?.date === todayStr
            ? 2
            : 1
      );
      setOpenCashierName(pendingAbsen?.cashierName || actorName || cashierOptions[0] || 'Owner');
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

  useEffect(() => {
    if (!requestedModal) return;
    openModalWithReset(requestedModal);
    onClearRequestedModal?.();
  }, [requestedModal]);

  const handleConfirmOpenAndLock = (e: React.FormEvent) => {
    e.preventDefault();
    if (initialStats.changedCount > 0 && !initialAdjustReason.trim()) {
      showToast?.('Karena ada selisih stok awal, mohon isi alasan penyesuaian.');
      return;
    }
    const shiftName = openShiftNum === 1 ? 'Shift 1 (Pagi)' : 'Shift 2 (Sore/Malam)';
    onOpenShift(
      shiftName,
      openShiftNum,
      openCashierName,
      initialStats.changedCount > 0 ? initialDraftStocks : undefined,
      initialAdjustReason
    );
    setShowConfirmOpenShift(false);
    setActiveModal(null);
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
      cashierFromName: activeShift.openedBy,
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

      {/* BAR STATUS SHIFT RINGKAS (TANPA 3 TOMBOL LAMA YANG MENUMPUK) */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={cn(
                'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
                isShiftOpen
                  ? 'bg-emerald-50 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-300'
                  : isShiftClosed
                    ? 'bg-amber-50 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300'
                    : 'bg-slate-100 dark:bg-slate-700 text-slate-500'
              )}
            >
              {isShiftOpen ? <Clock className="w-4 h-4" /> : isShiftClosed ? <Lock className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <p className="text-xs font-black text-slate-900 dark:text-white leading-tight">
                  {isShiftOpen
                    ? `${activeShift?.shiftName} Aktif`
                    : isShiftClosed
                      ? 'Status: SUDAH CLOSING'
                      : 'Toko Belum Dibuka'}
                </p>
                <span
                  className={cn(
                    'text-[8.5px] font-black uppercase px-2 py-0.5 rounded-full',
                    isShiftOpen
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                      : isShiftClosed
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                  )}
                >
                  Stok Per Toko
                </span>
              </div>
              <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                {isShiftOpen
                  ? `Penjaga: ${activeShift?.openedBy} • Tanggal ${activeShift?.date}`
                  : isShiftClosed && latestClosing
                    ? `Ditutup oleh ${latestClosing.cashierFromName} → ${latestClosing.cashierToName} (${latestClosing.date})`
                    : 'Klik tombol Atur Stok Awal di bawah untuk cek stok kemarin & buka toko.'}
              </p>
            </div>
          </div>

          {isShiftClosed && !pendingAbsen && (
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
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[10.5px] font-black inline-flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 transition-all"
            >
              <Moon className="w-3.5 h-3.5" />
              <span>+ Jual Susulan</span>
            </button>
          )}
        </div>

        {/* Kartu Ringkas Hasil Closing Terakhir jika Status CLOSED */}
        {isShiftClosed && latestClosing && (
          <div className="bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span className="text-[10.5px] font-black text-slate-800 dark:text-white">
                  Rekap {latestClosing.shiftName} ({latestClosing.isLocked ? 'Terkunci' : 'Dibuka Owner'})
                </span>
              </div>
              {latestClosing.isLocked && (
                <button
                  type="button"
                  onClick={() => onUnlockClosingForOwner(latestClosing.id)}
                  className="text-[9.5px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-900/40 px-2 py-0.5 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                >
                  <Unlock className="w-3 h-3" />
                  <span>Buka Revisi (Owner)</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
              <div className="bg-white dark:bg-slate-800 rounded-lg p-2 border border-slate-100 dark:border-slate-700">
                <p className="text-[8.5px] text-slate-400 font-bold uppercase">Terjual</p>
                <p className="text-xs font-black text-slate-900 dark:text-white tabular-nums">{latestClosing.totalSoldPcs} pcs</p>
                <p className="text-[8.5px] text-slate-500">Cash {latestClosing.totalCashPcs} • QRIS {latestClosing.totalQrisPcs}</p>
              </div>
              <div className="bg-white dark:bg-slate-800 rounded-lg p-2 border border-slate-100 dark:border-slate-700">
                <p className="text-[8.5px] text-slate-400 font-bold uppercase">Cash Wajib Setor</p>
                <p className="text-xs font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatRupiah(latestClosing.cashExpected).replace(',00', '')}
                </p>
                <p className="text-[8.5px] text-slate-500">Fisik: {formatRupiah(latestClosing.cashPhysical).replace(',00', '')}</p>
              </div>
              <div className="bg-white dark:bg-slate-800 rounded-lg p-2 border border-slate-100 dark:border-slate-700">
                <p className="text-[8.5px] text-slate-400 font-bold uppercase">Non-Tunai QRIS</p>
                <p className="text-xs font-black text-sky-600 dark:text-sky-400 tabular-nums">
                  {formatRupiah(latestClosing.qrisAmount).replace(',00', '')}
                </p>
                <p className="text-[8.5px] text-slate-500">{latestClosing.totalQrisPcs} pcs QRIS</p>
              </div>
              <div className="bg-white dark:bg-slate-800 rounded-lg p-2 border border-slate-100 dark:border-slate-700">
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
      </div>

      {/* MENU KATEGORI BARU: KELOLA STOK (4 TOMBOL MODERN, BERSIH TANPA LIST PRODUK) */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-xs space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase tracking-wide">
              KELOLA STOK
            </h3>
            <p className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400">
              Tap menu untuk membuka popup kelola stok (halaman tetap bersih &amp; cepat)
            </p>
          </div>
          <span className="text-[9.5px] font-black px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
            {activeProducts.length} produk
          </span>
        </div>

        <div className={cn('grid gap-2', isPc ? 'grid-cols-4' : 'grid-cols-2')}>
          {/* 1. Atur Stok Awal */}
          <button
            type="button"
            onClick={() => openModalWithReset('awal')}
            className={cn(
              'text-left rounded-2xl p-3 border transition-all cursor-pointer active:scale-[0.98] flex flex-col justify-between gap-2',
              !isShiftOpen
                ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700 hover:border-emerald-500'
                : 'bg-slate-50/80 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 hover:border-blue-400'
            )}
          >
            <div className="flex items-center justify-between gap-1">
              <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                {isShiftOpen ? <Lock className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
              </div>
              <span
                className={cn(
                  'px-2 py-0.5 rounded-full text-[8.5px] font-black',
                  isShiftOpen
                    ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                    : 'bg-emerald-600 text-white'
                )}
              >
                {isShiftOpen ? 'Terkunci' : 'Buka Toko'}
              </span>
            </div>
            <div>
              <p className="text-xs font-black text-slate-900 dark:text-white leading-tight">
                1. Atur Stok Awal
              </p>
              <p className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                {isShiftOpen ? 'Lihat / revisi stok awal shift' : 'Cocokkan stok lalu & buka toko'}
              </p>
            </div>
          </button>

          {/* 2. Tambah Stok Baru */}
          <button
            type="button"
            onClick={() => openModalWithReset('tambah')}
            className={cn(
              'text-left rounded-2xl p-3 border transition-all cursor-pointer active:scale-[0.98] flex flex-col justify-between gap-2',
              isShiftOpen
                ? 'bg-blue-50/70 dark:bg-blue-950/25 border-blue-200/80 dark:border-blue-800/60 hover:border-blue-400'
                : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700 opacity-65'
            )}
          >
            <div className="flex items-center justify-between gap-1">
              <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                <ArrowDownToLine className="w-4 h-4" />
              </div>
              {!isShiftOpen ? (
                <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[8.5px] font-black">
                  Buka Toko Dulu
                </span>
              ) : opnameTotals.totalIncoming > 0 ? (
                <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[8.5px] font-black tabular-nums">
                  +{opnameTotals.totalIncoming} pcs
                </span>
              ) : (
                <span className="px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 text-[8.5px] font-black">
                  Restok
                </span>
              )}
            </div>
            <div>
              <p className="text-xs font-black text-slate-900 dark:text-white leading-tight">
                2. Tambah Stok Baru
              </p>
              <p className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                {isShiftOpen ? 'Input stok masuk dari owner' : 'Kunci stok awal dulu untuk restok'}
              </p>
            </div>
          </button>

          {/* 3. Atur Stok Akhir */}
          <button
            type="button"
            onClick={() => openModalWithReset('akhir')}
            className={cn(
              'text-left rounded-2xl p-3 border transition-all cursor-pointer active:scale-[0.98] flex flex-col justify-between gap-2',
              isShiftOpen
                ? 'bg-sky-50/70 dark:bg-sky-950/25 border-sky-200/80 dark:border-sky-800/60 hover:border-sky-400'
                : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700 opacity-65'
            )}
          >
            <div className="flex items-center justify-between gap-1">
              <div className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-4 h-4" />
              </div>
              <span className="px-2 py-0.5 rounded-full bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300 text-[8.5px] font-black tabular-nums">
                {opnameTotals.filledCount}/{opnameRows.length}
              </span>
            </div>
            <div>
              <p className="text-xs font-black text-slate-900 dark:text-white leading-tight">
                3. Atur Stok Akhir
              </p>
              <p className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                Isi sisa rak &amp; detail per produk
              </p>
            </div>
          </button>

          {/* 4. Closing */}
          <button
            type="button"
            onClick={() => openModalWithReset('closing')}
            className={cn(
              'text-left rounded-2xl p-3 border transition-all cursor-pointer active:scale-[0.98] flex flex-col justify-between gap-2',
              isShiftOpen
                ? 'bg-indigo-50/70 dark:bg-indigo-950/25 border-indigo-200/80 dark:border-indigo-800/60 hover:border-indigo-400'
                : 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-700 opacity-65'
            )}
          >
            <div className="flex items-center justify-between gap-1">
              <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-[8.5px] font-black">
                {isShiftOpen ? 'Siap' : 'Tutup'}
              </span>
            </div>
            <div>
              <p className="text-xs font-black text-slate-900 dark:text-white leading-tight">
                4. Closing
              </p>
              <p className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                Rekap hitung akhir &amp; serah laci
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* KOLOM ESTIMASI HITUNGAN SHIFT + JUAL CEPAT QRIS SHIFT INI (TETAP ADA DI BAWAH) */}
      <div className={cn('grid gap-2.5 items-start', isPc ? 'grid-cols-2' : 'grid-cols-1')}>
        {/* Kartu Estimasi Hitungan Shift */}
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <h4 className="text-[11px] font-black text-slate-900 dark:text-white uppercase">
              Estimasi Hitungan Shift
            </h4>
            <span className="text-[9px] font-bold text-blue-600 dark:text-blue-400 tabular-nums">
              {isShiftOpen ? `${opnameTotals.filledCount}/${opnameRows.length} terisi` : 'Belum ada shift aktif'}
            </span>
          </div>

          {isShiftOpen ? (
            <div className="space-y-1.5 text-[10.5px]">
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-700/60">
                <span className="text-slate-500 font-semibold">Total Terjual</span>
                <span className="font-black text-slate-900 dark:text-white tabular-nums">
                  {opnameTotals.totalSoldPcs} pcs (Cash {opnameTotals.totalCashPcs} • QRIS {opnameTotals.totalQrisPcs})
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-700/60">
                <span className="text-slate-500 font-semibold">Uang Cash Wajib Setor</span>
                <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatRupiah(opnameTotals.totalCashAmount).replace(',00', '')}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-700/60">
                <span className="text-slate-500 font-semibold">Penjualan QRIS</span>
                <span className="font-black text-sky-600 dark:text-sky-400 tabular-nums">
                  {formatRupiah(opnameTotals.totalQrisAmount).replace(',00', '')}
                </span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-slate-700 dark:text-slate-200 font-black">Estimasi Laba Shift</span>
                <span className="font-black text-blue-600 dark:text-blue-400 tabular-nums">
                  {formatRupiah(opnameTotals.totalProfit).replace(',00', '')}
                </span>
              </div>
            </div>
          ) : (
            <div className="py-4 text-center bg-slate-50/70 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
              <p className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                Estimasi aktif setelah toko dibuka lewat menu <strong className="text-emerald-600">Atur Stok Awal</strong>.
              </p>
            </div>
          )}
        </div>

        {/* Kartu Jual Cepat QRIS Shift Ini */}
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-sky-600" />
              <h4 className="text-[11px] font-black text-slate-900 dark:text-white uppercase">
                Jual Cepat QRIS Shift Ini
              </h4>
            </div>
            <span className="text-[9.5px] font-black px-2 py-0.5 rounded-full bg-sky-50 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 tabular-nums">
              {shiftQrisSales.reduce((s, q) => s + q.qty, 0)} pcs
            </span>
          </div>

          {shiftQrisSales.length === 0 ? (
            <p className="text-[10px] font-semibold text-slate-400 text-center py-4 bg-slate-50/70 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
              Belum ada catatan penjualan QRIS pada shift ini.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-[240px] overflow-y-auto">
              {shiftQrisSales.map(q => (
                <div
                  key={q.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-sky-50/60 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-800/50"
                >
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-bold text-slate-900 dark:text-white truncate">
                      {q.qty}x {q.productName}
                    </p>
                    <p className="text-[8.5px] font-semibold text-slate-500 tabular-nums">
                      {formatRupiah(q.totalAmount).replace(',00', '')} • {q.cashierName}
                    </p>
                  </div>
                  {isShiftOpen && (
                    <button
                      type="button"
                      onClick={() => onCancelQrisSale(q)}
                      className="p-1.5 rounded-lg bg-white dark:bg-slate-800 text-rose-500 hover:bg-rose-50 border border-rose-100 cursor-pointer shrink-0"
                      title="Batalkan QRIS (Salah Input)"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════ */}
      {/* POPUP 1: ATUR STOK AWAL (HP FULL ATAS-BAWAH, TABLET MENYAMPING)*/}
      {/* ═══════════════════════════════════════════════════════════════ */}
      {activeModal === 'awal' && (
        <div
          className="fixed inset-0 z-[125] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-1.5 sm:p-2.5"
          onClick={() => setActiveModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'w-full h-[96vh] max-h-[96vh] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col',
              useWideModal ? 'max-w-4xl' : 'max-w-md'
            )}
          >
            {/* Header Ringkas */}
            <div className="px-3.5 py-2.5 bg-white dark:bg-slate-800 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  {isShiftOpen ? <Lock className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase truncate">
                    Atur Stok Awal {isShiftOpen && '(Terkunci)'}
                  </h3>
                  <p className="text-[9px] font-medium text-slate-500 truncate">
                    {isShiftOpen
                      ? 'Stok awal shift terkunci • klik pensil untuk koreksi darurat'
                      : 'Cocokkan stok lalu dengan rak fisik, lalu Kunci Stok & Buka Toko'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-500 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter Cari + Provider */}
            <div className="px-3 py-2 bg-white dark:bg-slate-800 border-b border-slate-100 dark:border-slate-700 shrink-0 space-y-2">
              {renderModalFilterBar('emerald')}
              {!isShiftOpen && pendingShift2TotalQty > 0 && (
                <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2.5 py-1.5 text-[10px] font-semibold text-amber-900 dark:text-amber-200">
                  Ada <strong>{pendingShift2TotalQty} pcs QRIS Transisi Shift 2</strong> siap ditautkan otomatis ke Shift 2. Biarkan Stok Awal = Stok Lalu agar hitungan Cash tetap klop.
                </div>
              )}
            </div>

            {/* Daftar Produk: HP 1 Kolom Full Tinggi, Tablet/PC 2 Kolom Menyamping */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
              {groupedModalRows.length === 0 ? (
                <p className="text-center py-8 text-xs font-bold text-slate-400">
                  Belum ada produk aktif. Tambahkan di tab Produk terlebih dahulu.
                </p>
              ) : (
                <div className={cn('grid gap-2.5 items-start', useWideModal ? 'grid-cols-2' : 'grid-cols-1')}>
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
                              className={cn(
                                'grid grid-cols-12 items-center gap-1.5 px-2.5 py-2',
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

                              <div className="col-span-3 flex items-center justify-end gap-1">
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
          </div>
        </div>
      )}

      {/* KONFIRMASI PILIH SHIFT & PENJAGA SAAT KLIK KUNCI STOK & BUKA TOKO */}
      {showConfirmOpenShift && (
        <div
          className="fixed inset-0 z-[135] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={() => setShowConfirmOpenShift(false)}
        >
          <form
            onSubmit={handleConfirmOpenAndLock}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-sm border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
              <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase">Konfirmasi Buka Toko</h3>
              <button type="button" onClick={() => setShowConfirmOpenShift(false)} className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Pilih Shift</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setOpenShiftNum(1)}
                    className={cn(
                      'py-2 rounded-xl border text-[10.5px] font-black cursor-pointer',
                      openShiftNum === 1 ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600'
                    )}
                  >
                    Shift 1 (Pagi)
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpenShiftNum(2)}
                    className={cn(
                      'py-2 rounded-xl border text-[10.5px] font-black cursor-pointer',
                      openShiftNum === 2 ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600'
                    )}
                  >
                    Shift 2 (Sore/Malam)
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
          className="fixed inset-0 z-[125] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-1.5 sm:p-2.5"
          onClick={() => setActiveModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'w-full h-[96vh] max-h-[96vh] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col',
              useWideModal ? 'max-w-4xl' : 'max-w-md'
            )}
          >
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <ArrowDownToLine className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase">
                    Tambah Stok Baru (Restok)
                  </h3>
                  <p className="text-[9.5px] font-medium text-slate-500">
                    {restokTarget
                      ? `Tambah stok untuk ${restokTarget.name}`
                      : 'Pilih produk yang ditambah stok baru dari owner / agen'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-500 flex items-center justify-center cursor-pointer"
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
                <div className="flex-1 overflow-y-auto p-3">
                  <div className={cn('grid gap-2.5 items-start', useWideModal ? 'grid-cols-2' : 'grid-cols-1')}>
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
          className="fixed inset-0 z-[125] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-1.5 sm:p-2.5"
          onClick={() => setActiveModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'w-full h-[96vh] max-h-[96vh] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col',
              useWideModal && !selectedEndRow ? 'max-w-4xl' : 'max-w-2xl'
            )}
          >
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                  <ClipboardCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase">
                    Atur Stok Akhir ({opnameTotals.filledCount}/{opnameRows.length})
                  </h3>
                  <p className="text-[9.5px] font-medium text-slate-500">
                    {selectedEndRow
                      ? 'Detail stok awal, tambah stok, QRIS, & atur sisa akhir'
                      : 'Isi angka sisa rak atau tap produk untuk rincian detailnya'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-500 flex items-center justify-center cursor-pointer"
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
                  <div className="p-4 space-y-3 overflow-y-auto flex-1">
                    {/* Identitas Produk + Tombol Kembali ke Daftar */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ProviderLogo operator={product.operator} productName={product.name} size="sm" />
                        <div className="min-w-0">
                          <span className="text-[9.5px] font-black uppercase text-sky-600 dark:text-sky-400">
                            {product.operator}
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
                        onClick={() => setSelectedEndProductId(null)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-black inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" /> Daftar
                      </button>
                    </div>

                    {/* Rincian Stok Awal, Tambah Stok Baru, Penjualan QRIS, Maks Sisa */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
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
                <div className="flex-1 overflow-y-auto p-3">
                  <div className={cn('grid gap-2.5 items-start', useWideModal ? 'grid-cols-2' : 'grid-cols-1')}>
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
          className="fixed inset-0 z-[125] bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-3"
          onClick={() => setActiveModal(null)}
        >
          <form
            onSubmit={handleSubmitClosing}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-800 rounded-3xl w-full max-w-md max-h-[92vh] border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl flex flex-col"
          >
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase">
                    Closing {activeShift?.shiftName}
                  </h3>
                  <p className="text-[9.5px] font-medium text-slate-500">
                    Rekap akhir, cek uang fisik, dan kunci shift
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setActiveModal(null)} className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto flex-1">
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
                    value={activeShift?.openedBy || actorName}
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
            className="fixed inset-0 z-[135] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3"
            onClick={() => setReviseTarget(null)}
          >
            <form
              onSubmit={handleSubmitRevise}
              onClick={(e) => e.stopPropagation()}
              className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-sm border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl"
            >
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
                <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase">Koreksi / Revisi Stok</h3>
                <button type="button" onClick={() => setReviseTarget(null)} className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3">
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
          className="fixed inset-0 z-[130] bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3"
          onClick={() => setShowSusulanModal(false)}
        >
          <form
            onSubmit={handleSubmitSusulan}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-800 rounded-2xl w-full max-w-sm border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl"
          >
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between">
              <h3 className="text-xs font-black text-slate-900 dark:text-white uppercase">Jual Susulan Pasca Closing</h3>
              <button type="button" onClick={() => setShowSusulanModal(false)} className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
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
