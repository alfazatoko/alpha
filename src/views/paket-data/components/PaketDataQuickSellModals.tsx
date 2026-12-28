import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  Moon,
  Plus,
  QrCode,
  Search,
  ShoppingCart,
  X,
} from 'lucide-react';
import { cn, formatRupiah } from '../../../lib/utils';
import ProviderLogo from './OperatorLogo';
import { PAKET_DATA_OPERATOR_ORDER, sortPaketDataProducts } from '../storage';
import type {
  PaketDataOperator,
  PaketDataProduct,
} from '../types';

export type QuickSellModalType = 'qris' | 'qris-shift2' | 'susulan' | null;

interface PaketDataQuickSellModalsProps {
  activeModal: QuickSellModalType;
  onClose: () => void;
  isWideLayout?: boolean;
  products: PaketDataProduct[];
  onAddQrisSale?: (product: PaketDataProduct, qty: number) => void;
  onAddQrisSaleBatch?: (
    items: Array<{ product: PaketDataProduct; qty: number }>,
    targetMode?: 'active' | 'pending_shift2'
  ) => void;
  onAddAfterClosingSale?: (params: {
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
  showToast?: (msg: string) => void;
}

const groupByOperator = (list: PaketDataProduct[]) => {
  const buckets = new Map<PaketDataOperator, PaketDataProduct[]>();
  list.forEach(p => {
    const arr = buckets.get(p.operator) || [];
    arr.push(p);
    buckets.set(p.operator, arr);
  });
  return PAKET_DATA_OPERATOR_ORDER.filter(op => (buckets.get(op)?.length || 0) > 0).map(op => ({
    operator: op,
    items: buckets.get(op) || [],
  }));
};

export const PaketDataQuickSellModals: React.FC<PaketDataQuickSellModalsProps> = ({
  activeModal,
  onClose,
  isWideLayout = false,
  products,
  onAddQrisSale,
  onAddQrisSaleBatch,
  onAddAfterClosingSale,
  onAddAfterClosingSaleBatch,
  showToast,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [search, setSearch] = useState('');
  const [operatorFilter, setOperatorFilter] = useState<string>('Semua');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [susulanPay, setSusulanPay] = useState<'CASH' | 'QRIS'>('CASH');
  const [susulanDest, setSusulanDest] = useState<'TITIP_LACI' | 'SETOR_OWNER'>('TITIP_LACI');

  useEffect(() => {
    if (!activeModal) return;
    setStep(1);
    setSearch('');
    setOperatorFilter('Semua');
    setCart({});
    setSusulanPay('CASH');
    setSusulanDest('TITIP_LACI');
  }, [activeModal]);

  const activeProducts = useMemo(
    () => sortPaketDataProducts(products.filter(p => !p.isHidden)),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeProducts.filter(p => {
      if (operatorFilter !== 'Semua' && p.operator !== operatorFilter) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.operator.toLowerCase().includes(q);
    });
  }, [activeProducts, search, operatorFilter]);

  const groupedProducts = useMemo(() => groupByOperator(filteredProducts), [filteredProducts]);

  const cartItems = useMemo(() => {
    return Object.entries(cart)
      .map(([id, qty]) => {
        const product = activeProducts.find(p => p.id === id);
        if (!product || qty <= 0) return null;
        return { product, qty, subtotal: qty * product.sellingPrice };
      })
      .filter((x): x is { product: PaketDataProduct; qty: number; subtotal: number } => Boolean(x));
  }, [cart, activeProducts]);

  const totals = useMemo(
    () => ({
      qty: cartItems.reduce((a, b) => a + b.qty, 0),
      amount: cartItems.reduce((a, b) => a + b.subtotal, 0),
    }),
    [cartItems]
  );

  if (!activeModal) return null;

  const isQris = activeModal === 'qris' || activeModal === 'qris-shift2';
  const isShift2Transition = activeModal === 'qris-shift2';

  const adjustCartQty = (productId: string, delta: number, maxStock?: number) => {
    setCart(prev => {
      const cur = prev[productId] || 0;
      let nextQty = cur + delta;
      if (maxStock !== undefined) {
        nextQty = Math.min(maxStock, nextQty);
      }
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: nextQty };
    });
  };

  const handleClose = () => {
    setCart({});
    onClose();
  };

  const handleSubmit = () => {
    if (cartItems.length === 0) return;

    if (isQris) {
      const targetMode = isShift2Transition ? 'pending_shift2' : 'active';
      if (onAddQrisSaleBatch) {
        onAddQrisSaleBatch(
          cartItems.map(({ product, qty }) => ({ product, qty })),
          targetMode
        );
      } else if (onAddQrisSale) {
        cartItems.forEach(({ product, qty }) => onAddQrisSale(product, qty));
      }
      handleClose();
      return;
    }

    for (const item of cartItems) {
      if (item.qty > item.product.currentStock) {
        showToast?.(`Stok "${item.product.name}" hanya tersisa ${item.product.currentStock} pcs.`);
        return;
      }
    }
    if (onAddAfterClosingSaleBatch) {
      onAddAfterClosingSaleBatch({
        items: cartItems.map(({ product, qty }) => ({ product, qty })),
        paymentMethod: susulanPay,
        cashDestination: susulanDest,
      });
    } else if (onAddAfterClosingSale) {
      cartItems.forEach(({ product, qty }) =>
        onAddAfterClosingSale({
          product,
          qty,
          paymentMethod: susulanPay,
          cashDestination: susulanDest,
        })
      );
    }
    handleClose();
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-1.5 sm:p-2.5"
      onClick={handleClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={cn(
          'w-full h-[96vh] max-h-[96vh] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl overflow-hidden shadow-2xl flex flex-col',
          isWideLayout ? 'max-w-4xl' : 'max-w-md'
        )}
      >
        {/* Header Modal */}
        <div className="px-4 py-3 bg-white dark:bg-slate-800 border-b border-slate-100 dark:border-slate-700 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div
              className={cn(
                'w-8 h-8 rounded-xl text-white flex items-center justify-center shrink-0',
                isQris ? 'bg-sky-600' : 'bg-amber-500'
              )}
            >
              {isQris ? <ShoppingCart className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </div>
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase">
                  {isShift2Transition ? 'Jual QRIS Shift 2' : isQris ? 'Jual Cepat QRIS' : 'Jual Pasca Closing'}
                </h3>
                <span
                  className={cn(
                    'px-1.5 py-0.2 rounded-full text-[8.5px] font-black',
                    isShift2Transition
                      ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200'
                      : isQris
                        ? 'bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300'
                        : 'bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300'
                  )}
                >
                  {isShift2Transition ? `Transisi • ${step}/2` : `Langkah ${step}/2`}
                </span>
              </div>
              <p className="text-[9.5px] font-medium text-slate-500">
                {step === 1
                  ? isShift2Transition
                    ? 'Pastikan barang sudah dihitung di Stok Akhir Shift Pagi agar tidak selisih'
                    : isQris
                      ? 'Pilih 1 atau lebih produk ke keranjang'
                      : 'Pilih 1 atau lebih produk (otomatis potong stok akhir)'
                  : isShift2Transition
                    ? 'Disimpan terpisah ke Shift 2 tanpa mengganggu closing Shift Pagi'
                    : isQris
                      ? 'Cek ringkasan item sebelum Simpan Jual'
                      : 'Cek ringkasan & pilih metode bayar Cash / QRIS'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-500 flex items-center justify-center cursor-pointer"
            aria-label={isQris ? 'Tutup Jual Cepat' : 'Tutup Jual Pasca Closing'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 1 ? (
          <>
            {/* Filter Sticky: Pencarian + Provider */}
            <div className="px-3 py-2 bg-white dark:bg-slate-800 border-b border-slate-100 dark:border-slate-700 space-y-2 shrink-0">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={isQris ? 'Cari produk (misal: 5gb, tsel)...' : 'Cari produk (misal: 5gb, xl)...'}
                  className={cn(
                    'w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-8 pr-3 py-1.5 text-xs font-bold text-slate-900 dark:text-white outline-none',
                    isQris ? 'focus:border-sky-500' : 'focus:border-amber-500'
                  )}
                />
              </div>

              <div className="flex items-center gap-1 overflow-x-auto hide-scrollbar pb-0.5">
                {['Semua', ...PAKET_DATA_OPERATOR_ORDER].map(op => (
                  <button
                    key={op}
                    type="button"
                    onClick={() => setOperatorFilter(op)}
                    className={cn(
                      'px-2.5 py-1 rounded-full text-[9.5px] font-black whitespace-nowrap border shrink-0 cursor-pointer',
                      operatorFilter === op
                        ? isQris
                          ? 'bg-sky-600 border-sky-600 text-white'
                          : 'bg-amber-500 border-amber-500 text-white'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    )}
                  >
                    {op}
                  </button>
                ))}
              </div>
            </div>

            {/* Daftar Produk Full Height */}
            <div className="flex-1 overflow-y-auto p-2.5">
              {groupedProducts.length === 0 ? (
                <p className="text-center py-8 text-xs font-bold text-slate-400">
                  Produk tidak ditemukan
                </p>
              ) : (
                <div className={cn('grid gap-2.5 items-start', isWideLayout ? 'grid-cols-2' : 'grid-cols-1')}>
                  {groupedProducts.map(group => (
                    <div key={group.operator} className="space-y-1">
                      <div className="flex items-center gap-1.5 px-1">
                        <ProviderLogo operator={group.operator} size="xs" className="w-3.5 h-3.5" />
                        <span className="text-[10px] font-black uppercase text-slate-700 dark:text-slate-200">
                          {group.operator}
                        </span>
                      </div>
                      <div className="border border-slate-200 dark:border-slate-700 rounded-2xl divide-y divide-slate-100 dark:divide-slate-700/70 overflow-hidden bg-white dark:bg-slate-800 shadow-2xs">
                        {group.items.map(p => {
                          const qty = cart[p.id] || 0;
                          const maxStock = isQris ? undefined : p.currentStock;
                          const disabled = !isQris && p.currentStock <= 0;
                          return (
                            <div
                              key={p.id}
                              onClick={() => {
                                if (!disabled) adjustCartQty(p.id, 1, maxStock);
                              }}
                              className={cn(
                                'px-3 py-2 flex items-center justify-between gap-2 transition select-none',
                                disabled ? 'opacity-40 cursor-not-allowed' : 'cursor-pointer',
                                qty > 0
                                  ? isQris
                                    ? 'bg-sky-50/90 dark:bg-sky-950/35'
                                    : 'bg-amber-50/90 dark:bg-amber-950/35'
                                  : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/40'
                              )}
                            >
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <ProviderLogo operator={p.operator} productName={p.name} size="xs" />
                                <div className="min-w-0">
                                  <p className="text-xs font-black text-slate-900 dark:text-white leading-tight break-words">
                                    {p.name}
                                  </p>
                                  <p className="text-[9.5px] font-semibold text-slate-500 tabular-nums">
                                    {formatRupiah(p.sellingPrice).replace(',00', '')} •{' '}
                                    {isQris ? `Stok ${p.currentStock} pcs` : `Sisa ${p.currentStock} pcs`}
                                  </p>
                                </div>
                              </div>

                              {qty > 0 ? (
                                <div
                                  className="flex items-center gap-1 shrink-0"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    onClick={() => adjustCartQty(p.id, -1, maxStock)}
                                    className={cn(
                                      'w-7 h-7 rounded-lg bg-white dark:bg-slate-800 border flex items-center justify-center cursor-pointer active:scale-95',
                                      isQris
                                        ? 'border-sky-300 dark:border-sky-700 text-sky-700 dark:text-sky-300'
                                        : 'border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
                                    )}
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <span
                                    className={cn(
                                      'w-6 text-center text-xs font-black tabular-nums',
                                      isQris ? 'text-sky-700 dark:text-sky-200' : 'text-amber-700 dark:text-amber-200'
                                    )}
                                  >
                                    {qty}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={maxStock !== undefined && qty >= maxStock}
                                    onClick={() => adjustCartQty(p.id, 1, maxStock)}
                                    className={cn(
                                      'w-7 h-7 rounded-lg text-white flex items-center justify-center cursor-pointer disabled:opacity-40 active:scale-95',
                                      isQris ? 'bg-sky-600' : 'bg-amber-500'
                                    )}
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <span className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-200 text-[9.5px] font-black shrink-0 inline-flex items-center gap-0.5">
                                  <Plus className="w-3 h-3" /> {disabled ? 'Habis' : 'Pilih'}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sticky Footer Langkah 1 */}
            <div className="px-3.5 py-2.5 bg-white dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 space-y-2 shrink-0">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="font-bold text-slate-500">
                  {cartItems.length > 0
                    ? `${cartItems.length} produk • ${totals.qty} pcs`
                    : 'Tap produk untuk memasukkan ke keranjang'}
                </span>
                <span
                  className={cn(
                    'font-black tabular-nums',
                    isQris ? 'text-sky-700 dark:text-sky-300' : 'text-amber-700 dark:text-amber-300'
                  )}
                >
                  {formatRupiah(totals.amount).replace(',00', '')}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={cartItems.length === 0}
                  onClick={() => setStep(2)}
                  className={cn(
                    'flex-1 py-2 px-4 rounded-xl text-white text-xs font-black inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer active:scale-[0.99]',
                    isQris ? 'bg-sky-600 hover:bg-sky-700' : 'bg-amber-500 hover:bg-amber-600'
                  )}
                >
                  <span>Lanjut Bayar</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* LANGKAH 2: RINGKASAN + PEMBAYARAN */}
            <div className="p-3.5 overflow-y-auto flex-1">
              <div className={cn('grid gap-3 items-start', isWideLayout ? 'grid-cols-2' : 'grid-cols-1')}>
                <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
                  <div className="px-3 py-2 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-700 flex items-center justify-between text-[10px] font-black uppercase text-slate-500">
                    <span>Ringkasan Item ({totals.qty} pcs)</span>
                    <span>Subtotal</span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-700/70">
                    {cartItems.map(({ product, qty, subtotal }) => (
                      <div key={product.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-black text-slate-900 dark:text-white truncate">{product.name}</p>
                          <p className="text-[9.5px] font-semibold text-slate-400 tabular-nums">
                            {qty}x {formatRupiah(product.sellingPrice).replace(',00', '')}
                          </p>
                        </div>
                        <span className="font-black text-slate-900 dark:text-white tabular-nums shrink-0">
                          {formatRupiah(subtotal).replace(',00', '')}
                        </span>
                      </div>
                    ))}
                  </div>
                  {!isQris && (
                    <div className="px-3 py-2 bg-amber-50/70 dark:bg-amber-950/30 border-t border-amber-200/70 dark:border-amber-800/50 flex items-center justify-between">
                      <span className="text-[11px] font-bold text-amber-900 dark:text-amber-200">Total Tagihan</span>
                      <span className="text-base font-black text-amber-800 dark:text-amber-100 tabular-nums">
                        {formatRupiah(totals.amount).replace(',00', '')}
                      </span>
                    </div>
                  )}
                </div>

                {isQris ? (
                  <div className="bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800 rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase text-sky-800 dark:text-sky-200 inline-flex items-center gap-1.5">
                        <QrCode className="w-3.5 h-3.5" /> Metode Pembayaran: QRIS
                      </span>
                      <span
                        className={cn(
                          'px-2 py-0.5 rounded-full text-white text-[9px] font-black',
                          isShift2Transition ? 'bg-amber-600' : 'bg-sky-600'
                        )}
                      >
                        {isShift2Transition ? 'Shift 2 (Transisi)' : 'Shift Aktif'}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between pt-1">
                      <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300">Total Bayar QRIS</span>
                      <span className="text-lg font-black text-sky-800 dark:text-sky-100 tabular-nums">
                        {formatRupiah(totals.amount).replace(',00', '')}
                      </span>
                    </div>
                    <p className="text-[9.5px] font-medium text-sky-700/85 dark:text-sky-300/85">
                      {isShift2Transition
                        ? 'Pastikan barang ini sudah dihitung di Stok Akhir Shift Pagi agar tidak selisih.'
                        : 'Penjualan Cash saat shift buka tetap dihitung otomatis dari sisa stok fisik saat closing agar tidak dobel hitung.'}
                    </p>
                  </div>
                ) : (
                  <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-3.5 space-y-2.5">
                    <p className="text-[10px] font-black uppercase text-slate-500">Pilih Metode Pembayaran</p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setSusulanPay('CASH')}
                        className={cn(
                          'py-2 rounded-xl text-[11px] font-black border inline-flex items-center justify-center gap-1.5 cursor-pointer',
                          susulanPay === 'CASH'
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        )}
                      >
                        <Banknote className="w-3.5 h-3.5" />
                        <span>Tunai (Cash)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSusulanPay('QRIS')}
                        className={cn(
                          'py-2 rounded-xl text-[11px] font-black border inline-flex items-center justify-center gap-1.5 cursor-pointer',
                          susulanPay === 'QRIS'
                            ? 'bg-sky-600 border-sky-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        )}
                      >
                        <QrCode className="w-3.5 h-3.5" />
                        <span>Non-Tunai (QRIS)</span>
                      </button>
                    </div>

                    {susulanPay === 'CASH' && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setSusulanDest('TITIP_LACI')}
                          className={cn(
                            'py-1.5 px-2 rounded-xl text-[10px] font-bold border cursor-pointer',
                            susulanDest === 'TITIP_LACI'
                              ? 'bg-amber-100 dark:bg-amber-900/50 border-amber-400 text-amber-900 dark:text-amber-200'
                              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500'
                          )}
                        >
                          Titip di Laci
                        </button>
                        <button
                          type="button"
                          onClick={() => setSusulanDest('SETOR_OWNER')}
                          className={cn(
                            'py-1.5 px-2 rounded-xl text-[10px] font-bold border cursor-pointer',
                            susulanDest === 'SETOR_OWNER'
                              ? 'bg-amber-100 dark:bg-amber-900/50 border-amber-400 text-amber-900 dark:text-amber-200'
                              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500'
                          )}
                        >
                          Setor Terpisah ke Owner
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Sticky Footer Langkah 2 */}
            <div className="px-3.5 py-2.5 bg-white dark:bg-slate-800 border-t border-slate-200 dark:border-slate-700 flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-black inline-flex items-center gap-1 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Ubah</span>
              </button>
              <button
                type="button"
                onClick={handleClose}
                className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-900/40 text-rose-600 dark:text-rose-300 text-xs font-black cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                className={cn(
                  'flex-1 py-2 px-3 rounded-xl text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.99]',
                  isQris ? 'bg-sky-600 hover:bg-sky-700' : 'bg-amber-500 hover:bg-amber-600'
                )}
              >
                <Check className="w-4 h-4" />
                <span>Simpan Jual</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default PaketDataQuickSellModals;

