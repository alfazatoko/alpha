import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  FileSpreadsheet,
  LayoutGrid,
  ListFilter,
  Package,
  Pencil,
  RotateCcw,
  Search,
  Table2,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { formatRupiah, cn } from '../../../lib/utils';
import ProviderLogo from './OperatorLogo';
import {
  PAKET_DATA_CATEGORIES,
  PAKET_DATA_OPERATOR_ORDER,
  buildProductStockHistory,
  normalizePaketDataCategory,
} from '../storage';
import type {
  PaketDataActiveShift,
  PaketDataAfterClosingSale,
  PaketDataAuditLog,
  PaketDataCategory,
  PaketDataClosingRecord,
  PaketDataProduct,
  PaketDataQrisSale,
  PaketDataStockEntry,
} from '../types';

const OPERATORS = PAKET_DATA_OPERATOR_ORDER;

type ProductSortMode =
  | 'price_asc'
  | 'price_desc'
  | 'gb_asc'
  | 'gb_desc'
  | 'name_asc'
  | 'name_desc'
  | 'stock_asc'
  | 'stock_desc';

const SORT_OPTIONS: { id: ProductSortMode; label: string; shortLabel: string }[] = [
  { id: 'price_asc', label: 'Harga: Murah → Mahal', shortLabel: 'Termurah' },
  { id: 'price_desc', label: 'Harga: Mahal → Murah', shortLabel: 'Termahal' },
  { id: 'gb_asc', label: 'Kuota: GB Kecil → Besar', shortLabel: 'GB Kecil' },
  { id: 'gb_desc', label: 'Kuota: GB Besar → Kecil', shortLabel: 'GB Besar' },
  { id: 'name_asc', label: 'Nama: A → Z', shortLabel: 'A - Z' },
  { id: 'name_desc', label: 'Nama: Z → A', shortLabel: 'Z - A' },
  { id: 'stock_asc', label: 'Stok: Paling Sedikit', shortLabel: 'Stok Min' },
  { id: 'stock_desc', label: 'Stok: Paling Banyak', shortLabel: 'Stok Max' },
];

const SORT_STORAGE_KEY = 'alpha_paket_data_product_sort_v1';

/** Ekstrak ukuran kuota dalam satuan MB untuk pengurutan GB kecil ↔ besar. */
function extractQuotaMb(name: string): number | null {
  const match = name.match(/(\d+(?:[.,]\d+)?)\s*(tb|gb|mb|g\b)/i);
  if (!match) return null;
  const val = parseFloat(match[1].replace(',', '.'));
  if (!Number.isFinite(val)) return null;
  const unit = match[2].toLowerCase();
  if (unit === 'tb') return val * 1024 * 1024;
  if (unit === 'gb' || unit === 'g') return val * 1024;
  return val;
}

/** Ekstrak masa aktif dalam hari untuk pembanding tambahan ketika kuota sama. */
function extractDaysCount(name: string): number {
  const match = name.match(/(\d+)\s*(?:h|hr|hari|d)\b/i);
  return match ? parseInt(match[1], 10) || 0 : Number.MAX_SAFE_INTEGER;
}

function getOperatorBrandStyle(operator: string): {
  pricePill: string;
  stockTint: string;
} {
  const op = operator.toLowerCase();
  if (op.includes('byu') || op.includes('by.u')) {
    return {
      pricePill: 'bg-sky-500 text-white',
      stockTint: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/60',
    };
  }
  if (op.includes('telkomsel') || op.includes('tsel')) {
    return {
      pricePill: 'bg-rose-600 text-white',
      stockTint: 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/60',
    };
  }
  if (op.includes('xl')) {
    return {
      pricePill: 'bg-blue-600 text-white',
      stockTint: 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-800/60',
    };
  }
  if (op.includes('axis')) {
    return {
      pricePill: 'bg-purple-700 text-white',
      stockTint: 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200/80 dark:border-purple-800/60',
    };
  }
  if (op.includes('im3') || op.includes('indosat')) {
    return {
      pricePill: 'bg-amber-500 text-white',
      stockTint: 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/60',
    };
  }
  if (op.includes('tri') || op === '3') {
    return {
      pricePill: 'bg-slate-900 dark:bg-slate-700 text-white',
      stockTint: 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    };
  }
  if (op.includes('smartfren')) {
    return {
      pricePill: 'bg-pink-600 text-white',
      stockTint: 'bg-pink-50 dark:bg-pink-950/50 text-pink-700 dark:text-pink-300 border-pink-200/80 dark:border-pink-800/60',
    };
  }
  return {
    pricePill: 'bg-indigo-600 text-white',
    stockTint: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800/60',
  };
}

function sortProductsInsideCategory(items: PaketDataProduct[], mode: ProductSortMode): PaketDataProduct[] {
  const copy = [...items];
  copy.sort((a, b) => {
    switch (mode) {
      case 'price_asc':
        if (a.sellingPrice !== b.sellingPrice) return a.sellingPrice - b.sellingPrice;
        return a.name.localeCompare(b.name, 'id', { numeric: true, sensitivity: 'base' });
      case 'price_desc':
        if (a.sellingPrice !== b.sellingPrice) return b.sellingPrice - a.sellingPrice;
        return a.name.localeCompare(b.name, 'id', { numeric: true, sensitivity: 'base' });
      case 'gb_asc': {
        const qa = extractQuotaMb(a.name);
        const qb = extractQuotaMb(b.name);
        if (qa !== null && qb !== null && qa !== qb) return qa - qb;
        if (qa !== null && qb === null) return -1;
        if (qa === null && qb !== null) return 1;
        const da = extractDaysCount(a.name);
        const db = extractDaysCount(b.name);
        if (da !== db) return da - db;
        if (a.sellingPrice !== b.sellingPrice) return a.sellingPrice - b.sellingPrice;
        return a.name.localeCompare(b.name, 'id', { numeric: true, sensitivity: 'base' });
      }
      case 'gb_desc': {
        const qa = extractQuotaMb(a.name);
        const qb = extractQuotaMb(b.name);
        if (qa !== null && qb !== null && qa !== qb) return qb - qa;
        if (qa !== null && qb === null) return -1;
        if (qa === null && qb !== null) return 1;
        const da = extractDaysCount(a.name);
        const db = extractDaysCount(b.name);
        if (da !== db) return db - da;
        if (a.sellingPrice !== b.sellingPrice) return b.sellingPrice - a.sellingPrice;
        return a.name.localeCompare(b.name, 'id', { numeric: true, sensitivity: 'base' });
      }
      case 'name_desc':
        return b.name.localeCompare(a.name, 'id', { numeric: true, sensitivity: 'base' });
      case 'stock_asc':
        if (a.currentStock !== b.currentStock) return a.currentStock - b.currentStock;
        return a.sellingPrice - b.sellingPrice;
      case 'stock_desc':
        if (a.currentStock !== b.currentStock) return b.currentStock - a.currentStock;
        return a.sellingPrice - b.sellingPrice;
      case 'name_asc':
      default:
        return a.name.localeCompare(b.name, 'id', { numeric: true, sensitivity: 'base' });
    }
  });
  return copy;
}

interface PaketDataProdukTabProps {
  isPc?: boolean;
  isExternalModalOpen?: boolean;
  products: PaketDataProduct[];
  stockEntries?: PaketDataStockEntry[];
  closings?: PaketDataClosingRecord[];
  qrisSales?: PaketDataQrisSale[];
  afterClosingSales?: PaketDataAfterClosingSale[];
  auditLogs?: PaketDataAuditLog[];
  activeShift?: PaketDataActiveShift | null;
  onOpenEditProduct: (product: PaketDataProduct) => void;
  onUpdateProduct: (product: PaketDataProduct, note?: string) => void;
  onDeleteProduct: (product: PaketDataProduct) => void;
}

export const PaketDataProdukTab: React.FC<PaketDataProdukTabProps> = ({
  isPc = false,
  isExternalModalOpen = false,
  products,
  stockEntries = [],
  closings = [],
  qrisSales = [],
  afterClosingSales = [],
  auditLogs = [],
  activeShift = null,
  onOpenEditProduct,
  onUpdateProduct,
  onDeleteProduct,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [operatorFilter, setOperatorFilter] = useState<string>('Semua');
  const [selectedStatuses, setSelectedStatuses] = useState<Array<'ready' | 'low' | 'hidden'>>(['ready']);
  const [selectedCategories, setSelectedCategories] = useState<PaketDataCategory[]>([]);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [viewMode, setViewMode] = useState<'card' | 'table'>('card');
  const [sortMode, setSortMode] = useState<ProductSortMode>(() => {
    try {
      const saved = localStorage.getItem(SORT_STORAGE_KEY) as ProductSortMode | null;
      return saved && SORT_OPTIONS.some(o => o.id === saved) ? saved : 'price_asc';
    } catch {
      return 'price_asc';
    }
  });
  const [showSortMenu, setShowSortMenu] = useState(false);
  const sortMenuRef = useRef<HTMLDivElement | null>(null);

  // Detail Produk
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SORT_STORAGE_KEY, sortMode);
    } catch {
      // Abaikan jika storage penuh
    }
  }, [sortMode]);

  useEffect(() => {
    if (!showSortMenu) return;
    const handleOutside = (e: MouseEvent) => {
      if (sortMenuRef.current && !sortMenuRef.current.contains(e.target as Node)) {
        setShowSortMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showSortMenu]);

  const toggleStatusCheck = (status: 'ready' | 'low' | 'hidden') => {
    setSelectedStatuses(prev => {
      if (prev.includes(status)) {
        const next = prev.filter(s => s !== status);
        return next.length === 0 ? ['ready'] : next;
      }
      if (status === 'ready') return ['ready'];
      return [...prev.filter(s => s !== 'ready'), status];
    });
  };

  const toggleCategoryCheck = (cat: PaketDataCategory) => {
    setSelectedCategories(prev =>
      prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
    );
  };

  const isDefaultStatus = selectedStatuses.length === 1 && selectedStatuses[0] === 'ready';
  const activeFilterCount = (isDefaultStatus ? 0 : selectedStatuses.length) + selectedCategories.length;

  // Filter & kelompokkan per Provider terlebih dahulu, lalu urutkan produk di dalam masing-masing kategori
  const groupedByProvider = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = products.filter(p => {
      const matchReady = selectedStatuses.includes('ready') && !p.isHidden;
      const matchLow = selectedStatuses.includes('low') && !p.isHidden && p.currentStock <= p.minStockLevel;
      const matchHidden = selectedStatuses.includes('hidden') && Boolean(p.isHidden);
      if (!matchReady && !matchLow && !matchHidden) return false;
      if (operatorFilter !== 'Semua' && p.operator !== operatorFilter) return false;
      if (selectedCategories.length > 0 && !selectedCategories.includes(normalizePaketDataCategory(p.category))) {
        return false;
      }
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.operator.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    const buckets = new Map<(typeof PAKET_DATA_OPERATOR_ORDER)[number], PaketDataProduct[]>();
    filtered.forEach(p => {
      const op = p.operator || 'Lainnya';
      const arr = buckets.get(op) || [];
      arr.push(p);
      buckets.set(op, arr);
    });

    return PAKET_DATA_OPERATOR_ORDER.filter(op => (buckets.get(op)?.length || 0) > 0).map(op => ({
      operator: op,
      items: sortProductsInsideCategory(buckets.get(op) || [], sortMode),
    }));
  }, [products, searchQuery, operatorFilter, selectedCategories, selectedStatuses, sortMode]);

  const sortedFilteredProducts = useMemo(
    () => groupedByProvider.flatMap(g => g.items),
    [groupedByProvider]
  );

  const selectedIndex = useMemo(() => {
    if (!selectedProductId) return -1;
    return sortedFilteredProducts.findIndex(p => p.id === selectedProductId);
  }, [selectedProductId, sortedFilteredProducts]);

  const selectedProduct = selectedIndex >= 0 ? sortedFilteredProducts[selectedIndex] : null;
  const hiddenCount = useMemo(() => products.filter(p => p.isHidden).length, [products]);
  const lowStockCount = useMemo(
    () => products.filter(p => !p.isHidden && p.currentStock <= p.minStockLevel).length,
    [products]
  );

  const navigateDetail = (delta: number) => {
    if (selectedIndex < 0) return;
    const nextIdx = selectedIndex + delta;
    if (nextIdx >= 0 && nextIdx < sortedFilteredProducts.length) {
      setSelectedProductId(sortedFilteredProducts[nextIdx].id);
    }
  };

  useEffect(() => {
    if (!selectedProductId || isExternalModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        navigateDetail(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        navigateDetail(1);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setSelectedProductId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedProductId, selectedIndex, sortedFilteredProducts, isExternalModalOpen]);

  return (
    <div className="space-y-3 pb-4">
      {/* Toolbar Atas */}
      <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl p-2 sm:p-2.5 space-y-2 shadow-xs">
        <div className="flex items-center gap-1.5 flex-nowrap">
          {/* Pencarian + Ikon Filter Urutan di Kolom Cari */}
          <div ref={sortMenuRef} className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari produk..."
              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-7 sm:pl-8 pr-9 sm:pr-24 py-1.5 text-[10.5px] sm:text-xs font-bold text-slate-800 dark:text-white outline-none focus:border-blue-500"
            />
            <button
              type="button"
              onClick={() => setShowSortMenu(prev => !prev)}
              title="Urutkan produk per kategori"
              className={cn(
                'absolute right-1 top-1/2 -translate-y-1/2 h-6 px-1.5 sm:px-2 rounded-lg border inline-flex items-center gap-1 text-[9px] font-black transition-all cursor-pointer',
                showSortMenu
                  ? 'bg-blue-600 border-blue-600 text-white'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-200 hover:border-blue-400'
              )}
            >
              <ArrowUpDown className="w-3 h-3 shrink-0" />
              <span className="hidden sm:inline truncate max-w-[68px]">
                {SORT_OPTIONS.find(o => o.id === sortMode)?.shortLabel}
              </span>
            </button>

            {showSortMenu && (
              <div className="absolute right-0 top-full mt-1.5 z-40 w-52 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl p-1.5 space-y-0.5">
                <p className="px-2 py-1 text-[9px] font-black text-slate-400 uppercase tracking-wider">
                  Urutkan Dalam Kategori
                </p>
                {SORT_OPTIONS.map(opt => {
                  const selected = sortMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSortMode(opt.id);
                        setShowSortMenu(false);
                      }}
                      className={cn(
                        'w-full px-2.5 py-1.5 rounded-xl text-left text-[10.5px] font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer',
                        selected
                          ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-black'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/50'
                      )}
                    >
                      <span>{opt.label}</span>
                      {selected && <Check className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Switcher Kotak Pro vs Mode Excel */}
          <div className="flex items-center gap-0.5 sm:gap-1 bg-slate-100 dark:bg-slate-900 p-0.5 sm:p-1 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('card')}
              className={cn(
                'px-2 sm:px-2.5 py-1 rounded-lg text-[9.5px] sm:text-[10px] font-black inline-flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap',
                viewMode === 'card'
                  ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              )}
            >
              <LayoutGrid className="w-3 h-3 shrink-0" />
              <span>Kotak Pro</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={cn(
                'px-2 sm:px-2.5 py-1 rounded-lg text-[9.5px] sm:text-[10px] font-black inline-flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap',
                viewMode === 'table'
                  ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-300 shadow-xs'
                  : 'text-slate-500 dark:text-slate-400'
              )}
            >
              <Table2 className="w-3 h-3 shrink-0" />
              <span>Excel</span>
            </button>
          </div>
        </div>

        {/* Baris 2: 1 Tombol Filter (Garis 3 Datar -> Popup Ceklis) + Provider */}
        <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setShowFilterModal(true)}
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[9.5px] font-black whitespace-nowrap shrink-0 cursor-pointer transition-all',
              activeFilterCount > 0
                ? 'bg-blue-600 border-blue-600 text-white shadow-2xs'
                : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-300'
            )}
          >
            <ListFilter className="w-3.5 h-3.5 shrink-0" />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-white text-blue-700 text-[8.5px] font-black tabular-nums leading-none">
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* Tombol Semua + Nama-Nama Provider */}
          {['Semua', ...OPERATORS].map(op => (
            <button
              key={op}
              type="button"
              onClick={() => setOperatorFilter(op)}
              className={cn(
                'px-2.5 py-1 rounded-full text-[9.5px] font-black whitespace-nowrap border transition-all shrink-0 cursor-pointer',
                operatorFilter === op
                  ? 'bg-blue-600 border-blue-600 text-white shadow-2xs'
                  : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-blue-300'
              )}
            >
              {op}
            </button>
          ))}
        </div>
      </div>

      {/* Daftar Produk Dikelompokkan & Diurutkan Per Provider (Hanya Jual, Modal, Stok) */}
      {sortedFilteredProducts.length === 0 ? (
        <div className="bg-white dark:bg-slate-800/80 border border-dashed border-slate-200 dark:border-slate-700 rounded-2xl p-8 text-center">
          <FileSpreadsheet className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-xs font-black text-slate-600 dark:text-slate-300">Belum Ada Produk Ditampilkan</p>
          <p className="text-[10px] font-medium text-slate-400 mt-1">
            Klik tombol <strong className="text-blue-600">+ Produk</strong> di bar bawah untuk Tambah Manual, Input Massal (Teks / AI), atau Impor dari Voucher Lama.
          </p>
        </div>
      ) : viewMode === 'card' ? (
        <div className="space-y-3">
          {groupedByProvider.map(group => (
            <div key={group.operator} className="space-y-1.5">
              {/* Header Grup Provider */}
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5">
                  <ProviderLogo operator={group.operator} size="sm" />
                  <h4 className="text-[11px] font-black text-slate-800 dark:text-slate-100 uppercase tracking-wide">
                    {group.operator}
                  </h4>
                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-full bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300 tabular-nums">
                    {group.items.length} produk
                  </span>
                </div>
              </div>

              {/* Daftar Kartu Produk Modern 2 Kolom per Baris (HP 2 Kolom, Tablet/PC 3-4 Kolom) */}
              <div className={cn('grid gap-2', isPc ? 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4' : 'grid-cols-2')}>
                {group.items.map(p => {
                  const isEmpty = p.currentStock <= 0;
                  const isLow = p.currentStock <= p.minStockLevel;
                  const brand = getOperatorBrandStyle(p.operator);

                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedProductId(p.id)}
                      className={cn(
                        'w-full text-left bg-white dark:bg-slate-800/95 border rounded-2xl p-2 sm:p-2.5 shadow-xs flex flex-col justify-between gap-2 transition-all hover:border-blue-400 active:scale-[0.98] cursor-pointer',
                        p.isHidden
                          ? 'border-slate-200 dark:border-slate-700 opacity-60'
                          : isEmpty
                            ? 'border-rose-200/80 dark:border-rose-800/50'
                            : isLow
                              ? 'border-amber-300 dark:border-amber-700/70'
                              : 'border-slate-200/90 dark:border-slate-700'
                      )}
                    >
                      {/* Baris Atas Kartu: Logo Provider Kiri + Nama Operator & Nama Produk Kanan */}
                      <div className="flex items-start gap-2 min-w-0">
                        <ProviderLogo
                          operator={p.operator}
                          productName={p.name}
                          size="sm"
                          className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[10px] sm:text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate leading-tight">
                              {p.operator}
                            </span>
                            {p.isHidden && (
                              <span className="text-[7.5px] font-black px-1 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 shrink-0">
                                Hide
                              </span>
                            )}
                          </div>
                          <h4 className="text-[11.5px] sm:text-[13px] font-black text-slate-900 dark:text-white leading-snug break-words line-clamp-2 mt-0.5">
                            {p.name}
                          </h4>
                        </div>
                      </div>

                      {/* Baris Bawah Kartu: Pill Stok Kiri + Pill Harga Jual Warna Brand Kanan */}
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full border text-[9px] sm:text-[10px] font-extrabold tabular-nums whitespace-nowrap shrink-0',
                            isEmpty
                              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800/60 text-rose-600 dark:text-rose-300'
                              : isLow
                                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-700 dark:text-amber-300'
                                : brand.stockTint
                          )}
                        >
                          <Package className="w-2.5 h-2.5 shrink-0 opacity-85" />
                          <span>Stok: {p.currentStock}</span>
                        </span>

                        <span
                          className={cn(
                            'inline-flex items-center gap-1 px-2 sm:px-2.5 py-0.5 rounded-full text-[9.5px] sm:text-[10.5px] font-black tabular-nums whitespace-nowrap shadow-2xs shrink-0',
                            brand.pricePill
                          )}
                        >
                          <Tag className="w-2.5 h-2.5 shrink-0 opacity-90" />
                          <span>{formatRupiah(p.sellingPrice).replace(',00', '')}</span>
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* MODE EXCEL (URUT PER PROVIDER, HANYA JUAL, MODAL, STOK, KLIK BARIS -> DETAIL MODAL) */
        <div className="bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-700 text-[9.5px] font-black text-slate-600 dark:text-slate-300 uppercase">
                  <th className="sticky left-0 z-10 bg-slate-50 dark:bg-slate-900 px-2.5 py-2 border-r border-slate-200 dark:border-slate-700 min-w-[155px]">
                    Nama Produk
                  </th>
                  <th className="px-2.5 py-2 border-r border-slate-200 dark:border-slate-700 whitespace-nowrap">Provider</th>
                  <th className="px-2.5 py-2 border-r border-slate-200 dark:border-slate-700 text-right whitespace-nowrap">Harga Jual</th>
                  <th className="px-2.5 py-2 border-r border-slate-200 dark:border-slate-700 text-right whitespace-nowrap">Harga Modal</th>
                  <th className="px-2.5 py-2 text-center whitespace-nowrap">Stok</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70 text-[10.5px]">
                {groupedByProvider.map(group => (
                  <React.Fragment key={group.operator}>
                    <tr className="bg-slate-100/80 dark:bg-slate-900/60">
                      <td
                        colSpan={5}
                        className="px-2.5 py-1 text-[9.5px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-wider"
                      >
                        {group.operator} ({group.items.length})
                      </td>
                    </tr>
                    {group.items.map(p => {
                      const isLow = p.currentStock <= p.minStockLevel;
                      return (
                        <tr
                          key={p.id}
                          onClick={() => setSelectedProductId(p.id)}
                          className={cn(
                            'hover:bg-blue-50/50 dark:hover:bg-slate-700/30 transition-colors cursor-pointer',
                            p.isHidden && 'opacity-55'
                          )}
                        >
                          <td className="sticky left-0 z-10 bg-white dark:bg-slate-800 px-2.5 py-2 border-r border-slate-200 dark:border-slate-700 font-black text-xs sm:text-[13px] text-slate-900 dark:text-white">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate max-w-[175px]">{p.name}</span>
                              {p.isHidden && (
                                <span className="text-[8px] font-black px-1 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                                  Hide
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-2.5 py-2 border-r border-slate-100 dark:border-slate-700/60 font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {p.operator}
                          </td>
                          <td className="px-2.5 py-2 border-r border-slate-100 dark:border-slate-700/60 text-right font-black text-blue-600 dark:text-blue-400 tabular-nums whitespace-nowrap">
                            {formatRupiah(p.sellingPrice).replace(',00', '')}
                          </td>
                          <td className="px-2.5 py-2 border-r border-slate-100 dark:border-slate-700/60 text-right font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                            {formatRupiah(p.costPrice).replace(',00', '')}
                          </td>
                          <td className="px-2.5 py-2 text-center tabular-nums whitespace-nowrap">
                            <span
                              className={cn(
                                'inline-flex items-baseline font-black px-2 py-0.5 rounded-full',
                                p.currentStock <= 0
                                  ? 'bg-rose-100 text-rose-700'
                                  : isLow
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-emerald-100 text-emerald-700'
                              )}
                            >
                              <span className="text-xs sm:text-[13px] font-black leading-none">{p.currentStock}</span>
                              <span className="text-[8px] font-bold opacity-80 ml-0.5">pcs</span>
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL DETAIL PRODUK (GAYA KARTU MODERN + NAVIGASI PANAH KANAN KIRI) */}
      {selectedProduct && (() => {
        const profit = selectedProduct.sellingPrice - selectedProduct.costPrice;
        const isEmpty = selectedProduct.currentStock <= 0;
        const isLow = selectedProduct.currentStock <= selectedProduct.minStockLevel;
        const productStockHistory = buildProductStockHistory(selectedProduct, {
          stockEntries,
          closings,
          qrisSales,
          afterClosingSales,
          auditLogs,
          activeShift,
        });

        return (
          <div
            className="fixed inset-0 z-[125] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
            onClick={() => setSelectedProductId(null)}
          >
            <div
              className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl w-full max-w-md h-[92vh] max-h-[92vh] overflow-hidden shadow-2xl flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header Ringkas Seragam Rincian Aset Bank */}
              <div className="bg-gradient-to-r from-blue-600 to-indigo-700 px-4 py-3 flex items-center justify-between gap-2 text-white shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="bg-white rounded-xl p-0.5 shrink-0">
                    <ProviderLogo operator={selectedProduct.operator} productName={selectedProduct.name} size="xs" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs font-black uppercase tracking-wider truncate">
                      {selectedProduct.operator} • Detail Produk
                    </h3>
                    <p className="text-[10px] font-bold text-blue-100 truncate">
                      {selectedProduct.category || 'Voucher'} • Min. Alert {selectedProduct.minStockLevel} pcs
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedProductId(null)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="Tutup detail produk"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-2.5 space-y-2 overflow-y-auto flex-1">
                {/* KARTU 1: INFORMASI NAMA, OPERATOR, MIN. ALERT STOK */}
                <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-2xl px-3 divide-y divide-slate-100 dark:divide-slate-700/70 shadow-2xs">
                  <div className="py-1.5 flex items-center justify-between gap-3">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Nama Produk</span>
                    <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white text-right leading-tight">
                      {selectedProduct.name}
                    </span>
                  </div>
                  <div className="py-1.5 flex items-center justify-between gap-3">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Operator</span>
                    <span className="text-xs font-black text-slate-900 dark:text-white text-right">
                      {selectedProduct.operator}
                    </span>
                  </div>
                  <div className="py-1.5 flex items-center justify-between gap-3">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Min. Alert Stok</span>
                    <span className="text-xs font-black text-indigo-600 dark:text-indigo-400 tabular-nums text-right">
                      {selectedProduct.minStockLevel} Pcs
                    </span>
                  </div>
                </div>

                {/* KARTU 2: STOK SAAT INI (ANGKA DI TENGAH FULL ATAS-BAWAH + STATUS DI KANAN) */}
                <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-2xl px-3.5 py-2 grid grid-cols-3 items-center gap-2 shadow-2xs">
                  <p className="text-[10.5px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider leading-tight">
                    STOK SAAT INI
                  </p>

                  <div className="flex items-baseline justify-center gap-1 py-0.5">
                    <span
                      className={cn(
                        'text-4xl font-black tabular-nums leading-none',
                        isEmpty || isLow
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-900 dark:text-white'
                      )}
                    >
                      {selectedProduct.currentStock}
                    </span>
                    <span className="text-[10.5px] font-bold text-slate-400 uppercase">pcs</span>
                  </div>

                  <div className="flex justify-end">
                    <span
                      className={cn(
                        'px-2.5 py-0.5 rounded-full text-[10px] font-black border shrink-0 whitespace-nowrap',
                        isEmpty || isLow
                          ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-300'
                          : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-300'
                      )}
                    >
                      {isEmpty ? 'Stok Habis' : isLow ? 'Stok Menipis' : 'Stok Aman'}
                    </span>
                  </div>
                </div>

                {/* KARTU 3: HARGA (MODAL, JUAL, UNTUNG 1 BARIS 3 KOTAK) */}
                <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-2.5 space-y-1.5 shadow-2xs">
                  <h4 className="text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-wider leading-none">
                    HARGA
                  </h4>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700 rounded-xl px-2 py-1.5">
                      <p className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase">MODAL</p>
                      <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white tabular-nums mt-0.5 whitespace-nowrap">
                        {formatRupiah(selectedProduct.costPrice).replace(',00', '')}
                      </p>
                    </div>
                    <div className="bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700 rounded-xl px-2 py-1.5">
                      <p className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase">JUAL</p>
                      <p className="text-xs sm:text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5 whitespace-nowrap">
                        {formatRupiah(selectedProduct.sellingPrice).replace(',00', '')}
                      </p>
                    </div>
                    <div className="bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-700 rounded-xl px-2 py-1.5">
                      <p className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase">UNTUNG</p>
                      <p
                        className={cn(
                          'text-xs sm:text-sm font-black tabular-nums mt-0.5 whitespace-nowrap',
                          profit >= 0 ? 'text-cyan-500 dark:text-cyan-400' : 'text-rose-600 dark:text-rose-400'
                        )}
                      >
                        {formatRupiah(profit).replace(',00', '')}
                      </p>
                    </div>
                  </div>
                </div>

                {/* KARTU 4: RIWAYAT TRANSAKSI STOK */}
                <div className="bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-2.5 space-y-1 shadow-2xs">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                    <h4 className="text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                      RIWAYAT TRANSAKSI STOK
                    </h4>
                  </div>

                  {productStockHistory.length === 0 ? (
                    <p className="text-center text-[11px] italic text-slate-500 dark:text-slate-400 py-1.5">
                      Belum ada riwayat stok untuk produk ini.
                    </p>
                  ) : (
                    <div className="max-h-28 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-700/70">
                      {productStockHistory.map(ev => {
                        const toneClasses: Record<typeof ev.badgeTone, string> = {
                          emerald: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300',
                          blue: 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300',
                          sky: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300',
                          amber: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300',
                          indigo: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300',
                          rose: 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300',
                          slate: 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200',
                        };
                        const jam = (() => {
                          try {
                            return new Date(ev.timestamp).toLocaleTimeString('id-ID', {
                              hour: '2-digit',
                              minute: '2-digit',
                            });
                          } catch {
                            return '';
                          }
                        })();

                        return (
                          <div key={ev.id} className="py-1.5 flex items-start justify-between gap-2 text-[10px]">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span
                                  className={cn(
                                    'px-1.5 py-0.2 rounded text-[8.5px] font-black shrink-0',
                                    toneClasses[ev.badgeTone]
                                  )}
                                >
                                  {ev.badgeText}
                                </span>
                                <p className="font-bold text-slate-800 dark:text-slate-100 leading-tight truncate">
                                  {ev.title}
                                </p>
                              </div>
                              <p className="text-[9.5px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5 break-words">
                                {ev.detail}
                              </p>
                              <p className="text-[8.5px] text-slate-400 leading-tight mt-0.5">
                                {ev.date} {jam} • {ev.actorName}
                              </p>
                            </div>
                            {ev.amountText && (
                              <span className="font-black text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap shrink-0">
                                {ev.amountText}
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {selectedProduct.isHidden && (
                  <div className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 text-[10px] font-bold text-amber-800 dark:text-amber-300">
                    Produk ini sedang disembunyikan dari daftar jual kasir.
                  </div>
                )}

                {/* Tombol Edit, Sembunyikan, Hapus */}
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenEditProduct(selectedProduct)}
                    className="py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[10.5px] font-black inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProduct(
                        { ...selectedProduct, isHidden: !selectedProduct.isHidden },
                        selectedProduct.isHidden ? 'Tampilkan produk kembali' : 'Sembunyikan produk dari daftar jual'
                      )
                    }
                    className="py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 text-slate-800 dark:text-white text-[10.5px] font-black inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all"
                  >
                    {selectedProduct.isHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{selectedProduct.isHidden ? 'Tampilkan' : 'Sembunyikan'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteProduct(selectedProduct);
                      setSelectedProductId(null);
                    }}
                    className="py-1.5 rounded-xl bg-rose-50 dark:bg-rose-900/40 border border-rose-200/70 dark:border-rose-800/40 hover:bg-rose-100 text-rose-600 dark:text-rose-300 text-[10.5px] font-black inline-flex items-center justify-center gap-1 cursor-pointer active:scale-95 transition-all"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                </div>
              </div>

              {/* Footer Navigasi Panah Kiri Kanan */}
              <div className="px-3.5 py-2 bg-white dark:bg-slate-800 border-t border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  disabled={selectedIndex <= 0}
                  onClick={() => navigateDetail(-1)}
                  className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[10.5px] font-black inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed active:scale-95 transition-all"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Sebelumnya</span>
                </button>
                <span className="text-[10.5px] font-black text-slate-500 tabular-nums">
                  {selectedIndex + 1} / {sortedFilteredProducts.length}
                </span>
                <button
                  type="button"
                  disabled={selectedIndex >= sortedFilteredProducts.length - 1}
                  onClick={() => navigateDetail(1)}
                  className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[10.5px] font-black inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed active:scale-95 transition-all"
                >
                  <span>Berikutnya</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* POPUP FILTER CEKLIS (STATUS STOK + JENIS PRODUK) */}
      {showFilterModal && (
        <div
          className="fixed inset-0 z-[130] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setShowFilterModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88vh] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="bg-gradient-to-r from-blue-600 to-indigo-700 px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                  <ListFilter className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-black uppercase tracking-wider truncate">
                    Filter Daftar Produk
                  </h3>
                  <p className="text-[10px] font-bold text-blue-100 mt-0.5 truncate">
                    Ceklis status stok &amp; jenis produk
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowFilterModal(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Tutup filter"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {/* Kelompok 1: Status Stok */}
              <div className="space-y-1.5">
                <p className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Status Stok
                </p>
                <div className="space-y-1.5">
                  {[
                    { id: 'ready' as const, label: 'Semua Stok Ready', sub: 'Produk aktif tersedia dijual' },
                    { id: 'low' as const, label: `Stok Mau Habis (${lowStockCount})`, sub: 'Stok di bawah batas minimal alert' },
                    { id: 'hidden' as const, label: `Produk Non Aktif (${hiddenCount})`, sub: 'Produk yang disembunyikan' },
                  ].map(item => {
                    const checked = selectedStatuses.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleStatusCheck(item.id)}
                        className={cn(
                          'w-full px-3 py-2 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer',
                          checked
                            ? 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-400 dark:border-blue-600'
                            : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700'
                        )}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-black text-slate-900 dark:text-white leading-tight">{item.label}</p>
                          <p className="text-[9.5px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">{item.sub}</p>
                        </div>
                        <span
                          className={cn(
                            'w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors',
                            checked
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600'
                          )}
                        >
                          {checked && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Kelompok 2: Jenis Kategori */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Jenis Produk
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedCategories([])}
                    className={cn(
                      'text-[9.5px] font-black px-2 py-0.5 rounded-full cursor-pointer',
                      selectedCategories.length === 0
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300'
                        : 'text-blue-600 hover:underline'
                    )}
                  >
                    Semua Jenis
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {PAKET_DATA_CATEGORIES.map(cat => {
                    const checked = selectedCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleCategoryCheck(cat)}
                        className={cn(
                          'px-3 py-2 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all cursor-pointer',
                          checked
                            ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-600'
                            : 'bg-slate-50/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700'
                        )}
                      >
                        <span className="text-xs font-black text-slate-900 dark:text-white">{cat}</span>
                        <span
                          className={cn(
                            'w-4 h-4 rounded border flex items-center justify-center shrink-0',
                            checked
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600'
                          )}
                        >
                          {checked && <Check className="w-3 h-3 stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedStatuses(['ready']);
                  setSelectedCategories([]);
                }}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-black inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={() => setShowFilterModal(false)}
                className="flex-1 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black cursor-pointer"
              >
                Terapkan ({sortedFilteredProducts.length} produk)
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default PaketDataProdukTab;
