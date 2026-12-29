import React, { useEffect, useState } from 'react';
import {
  Bot,
  Check,
  Download,
  FileSpreadsheet,
  ImagePlus,
  ListPlus,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import { formatInputRupiah, parseNominal } from '../../../lib/utils';
import {
  PAKET_DATA_CATEGORIES,
  PAKET_DATA_OPERATOR_ORDER,
  normalizePaketDataCategory,
  parseBulkProductsText,
  parseBulkProductsWithAI,
  readLegacyVoucherProductsForImport,
} from '../storage';
import type {
  BulkParsedProductDraft,
  PaketDataCategory,
  PaketDataOperator,
  PaketDataProduct,
} from '../types';

export type ProductModalMode = 'choice' | 'form' | 'bulk' | null;

const OPERATORS: PaketDataOperator[] = PAKET_DATA_OPERATOR_ORDER;

const CATEGORIES: PaketDataCategory[] = PAKET_DATA_CATEGORIES;

interface PaketDataProductModalsProps {
  storeId: string;
  products: PaketDataProduct[];
  mode: ProductModalMode;
  editingProduct?: PaketDataProduct | null;
  onChangeMode: (nextMode: ProductModalMode, editTarget?: PaketDataProduct | null) => void;
  onAddProduct: (item: Omit<PaketDataProduct, 'id' | 'storeId' | 'createdAt' | 'updatedAt'>) => void;
  onBulkAddProducts: (items: Omit<PaketDataProduct, 'id' | 'storeId' | 'createdAt' | 'updatedAt'>[]) => void;
  onUpdateProduct: (product: PaketDataProduct, note?: string) => void;
  showToast?: (msg: string) => void;
}

export const PaketDataProductModals: React.FC<PaketDataProductModalsProps> = ({
  storeId,
  products,
  mode,
  editingProduct = null,
  onChangeMode,
  onAddProduct,
  onBulkAddProducts,
  onUpdateProduct,
  showToast,
}) => {
  // Form Manual
  const [formName, setFormName] = useState('');
  const [formOperator, setFormOperator] = useState<PaketDataOperator>('Telkomsel');
  const [formCategory, setFormCategory] = useState<PaketDataCategory>('Voucher');
  const [formCostPrice, setFormCostPrice] = useState('0');
  const [formSellingPrice, setFormSellingPrice] = useState('0');
  const [formStock, setFormStock] = useState('0');
  const [formMinStock, setFormMinStock] = useState('5');
  const [formIsHidden, setFormIsHidden] = useState(false);

  // Input Massal (Teks / AI)
  const [bulkRawText, setBulkRawText] = useState('');
  const [bulkImageBase64, setBulkImageBase64] = useState<string | undefined>(undefined);
  const [bulkImageMime, setBulkImageMime] = useState<string | undefined>(undefined);
  const [bulkImagePreview, setBulkImagePreview] = useState<string | undefined>(undefined);
  const [bulkDrafts, setBulkDrafts] = useState<BulkParsedProductDraft[]>([]);
  const [isAiParsing, setIsAiParsing] = useState(false);
  const [bulkError, setBulkError] = useState('');

  useEffect(() => {
    if (mode === 'form') {
      if (editingProduct) {
        setFormName(editingProduct.name);
        setFormOperator(editingProduct.operator);
        setFormCategory(normalizePaketDataCategory(editingProduct.category));
        setFormCostPrice(String(editingProduct.costPrice));
        setFormSellingPrice(String(editingProduct.sellingPrice));
        setFormStock(String(editingProduct.currentStock));
        setFormMinStock(String(editingProduct.minStockLevel));
        setFormIsHidden(Boolean(editingProduct.isHidden));
      } else {
        setFormName('');
        setFormOperator('Telkomsel');
        setFormCategory('Voucher');
        setFormCostPrice('0');
        setFormSellingPrice('0');
        setFormStock('0');
        setFormMinStock('5');
        setFormIsHidden(false);
      }
    } else if (mode === 'bulk') {
      setBulkError('');
    }
  }, [mode, editingProduct]);

  if (!mode) return null;

  const closeAll = () => onChangeMode(null, null);

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim();
    if (!cleanName) {
      showToast?.('Nama produk wajib diisi!');
      return;
    }
    const costPrice = Math.max(0, parseInt(formCostPrice.replace(/[^0-9]/g, ''), 10) || 0);
    const sellingPrice = Math.max(0, parseInt(formSellingPrice.replace(/[^0-9]/g, ''), 10) || 0);
    const currentStock = Math.max(0, parseInt(formStock.replace(/[^0-9]/g, ''), 10) || 0);
    const minStockLevel = Math.max(1, parseInt(formMinStock.replace(/[^0-9]/g, ''), 10) || 5);

    if (editingProduct) {
      onUpdateProduct({
        ...editingProduct,
        name: cleanName,
        operator: formOperator,
        category: formCategory,
        costPrice,
        sellingPrice,
        currentStock,
        minStockLevel,
        isHidden: formIsHidden,
      });
    } else {
      onAddProduct({
        name: cleanName,
        operator: formOperator,
        category: formCategory,
        costPrice,
        sellingPrice,
        currentStock,
        minStockLevel,
        isHidden: formIsHidden,
      });
    }
    closeAll();
  };

  const handleImportFromLegacyVoucher = () => {
    const legacyItems = readLegacyVoucherProductsForImport(storeId);
    if (legacyItems.length === 0) {
      showToast?.('Data produk Voucher lama tidak ditemukan di perangkat ini.');
      return;
    }
    const existingNames = new Set(products.map(p => p.name.trim().toLowerCase()));
    const freshItems = legacyItems.filter(item => !existingNames.has(item.name.trim().toLowerCase()));
    if (freshItems.length === 0) {
      showToast?.('Semua produk dari Voucher lama sudah ada di daftar Paket Data.');
      return;
    }
    onBulkAddProducts(freshItems);
    showToast?.(`Berhasil menyalin ${freshItems.length} produk dari Voucher lama ke Paket Data (terisolasi).`);
  };

  const handleParseBulkInstant = () => {
    setBulkError('');
    if (!bulkRawText.trim()) {
      setBulkError('Tempel daftar harga teks atau tabel terlebih dahulu.');
      return;
    }
    const parsed = parseBulkProductsText(bulkRawText);
    if (parsed.length === 0) {
      setBulkError('Format baris belum terbaca otomatis. Coba gunakan tombol Proses via AI.');
      return;
    }
    setBulkDrafts(parsed);
  };

  const handleParseBulkAI = async () => {
    setBulkError('');
    if (!bulkRawText.trim() && !bulkImageBase64) {
      setBulkError('Isi teks daftar produk atau unggah foto nota/daftar harga terlebih dahulu.');
      return;
    }
    setIsAiParsing(true);
    try {
      const parsed = await parseBulkProductsWithAI(bulkRawText, bulkImageBase64, bulkImageMime);
      if (parsed.length === 0) {
        setBulkError('AI tidak menemukan baris produk yang valid.');
      } else {
        setBulkDrafts(parsed);
      }
    } catch (err: any) {
      setBulkError(err?.message || 'Gagal memproses dengan AI. Periksa koneksi internet.');
    } finally {
      setIsAiParsing(false);
    }
  };

  const handleBulkImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const parts = result.split(',');
      if (parts.length === 2) {
        setBulkImageBase64(parts[1]);
        setBulkImageMime(file.type || 'image/jpeg');
        setBulkImagePreview(result);
        setBulkError('');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBulkDrafts = () => {
    const selected = bulkDrafts.filter(d => d.selected && d.name.trim());
    if (selected.length === 0) {
      setBulkError('Centang minimal 1 produk untuk disimpan.');
      return;
    }
    onBulkAddProducts(
      selected.map(d => ({
        name: d.name.trim(),
        operator: d.operator,
        category: d.category,
        costPrice: Math.max(0, Number(d.costPrice) || 0),
        sellingPrice: Math.max(0, Number(d.sellingPrice) || 0),
        currentStock: Math.max(0, Number(d.currentStock) || 0),
        minStockLevel: Math.max(1, Number(d.minStockLevel) || 5),
        isHidden: false,
      }))
    );
    setBulkRawText('');
    setBulkDrafts([]);
    setBulkImageBase64(undefined);
    setBulkImagePreview(undefined);
    closeAll();
  };

  return (
    <>
      {/* POPUP 3 PILIHAN TAMBAH PRODUK */}
      {mode === 'choice' && (
        <div
          className="fixed inset-0 z-[130] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={closeAll}
        >
          <div
            className="w-full max-w-md max-h-[88vh] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl overflow-hidden shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-gradient-to-r from-blue-600 to-indigo-700 px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-xs font-black uppercase tracking-wider truncate">
                  Tambah Produk Paket Data
                </h3>
                <p className="text-[10px] font-bold text-blue-100 mt-0.5 truncate">
                  Pilih metode penambahan produk ke daftar
                </p>
              </div>
              <button
                type="button"
                onClick={closeAll}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Tutup pilihan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 space-y-2">
              <button
                type="button"
                onClick={() => onChangeMode('form', null)}
                className="w-full text-left p-3 rounded-2xl bg-blue-50/70 dark:bg-blue-950/30 hover:bg-blue-100/80 dark:hover:bg-blue-900/40 border border-blue-200/80 dark:border-blue-800/50 flex items-center gap-3 transition cursor-pointer active:scale-[0.99]"
              >
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                  <Plus className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-900 dark:text-white">Tambah Manual</p>
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                    Input satu produk beserta harga modal, jual, dan stok awal.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onChangeMode('bulk', null)}
                className="w-full text-left p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/40 border border-indigo-200/80 dark:border-indigo-800/50 flex items-center gap-3 transition cursor-pointer active:scale-[0.99]"
              >
                <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
                  <ListPlus className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-900 dark:text-white">Input Massal (Teks / AI)</p>
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                    Tempel daftar harga WA/Excel atau foto nota agen lewat AI.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  closeAll();
                  handleImportFromLegacyVoucher();
                }}
                className="w-full text-left p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-700/60 border border-slate-200 dark:border-slate-700 flex items-center gap-3 transition cursor-pointer active:scale-[0.99]"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Download className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-slate-900 dark:text-white">Impor dari Voucher Lama</p>
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                    Salin daftar produk dari modul Voucher lama (tetap terisolasi).
                  </p>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT MANUAL */}
      {mode === 'form' && (
        <div
          className="fixed inset-0 z-[130] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={closeAll}
        >
          <form
            onSubmit={handleSubmitForm}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl w-full max-w-md max-h-[88vh] overflow-hidden shadow-2xl flex flex-col"
          >
            <div className="bg-gradient-to-r from-blue-600 to-indigo-700 px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-xs font-black uppercase tracking-wider truncate">
                  {editingProduct ? 'Edit Produk Paket Data' : 'Tambah Produk Baru'}
                </h3>
                <p className="text-[10px] font-bold text-blue-100 mt-0.5 truncate">
                  Isi detail nama, harga modal, harga jual &amp; stok
                </p>
              </div>
              <button
                type="button"
                onClick={closeAll}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 space-y-2.5 flex-1 overflow-y-auto">
              <div>
                <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Nama Produk</label>
                <input
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Contoh: TSEL 5GB 7Hr"
                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Provider / Operator</label>
                  <select
                    value={formOperator}
                    onChange={(e) => setFormOperator(e.target.value as PaketDataOperator)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none"
                  >
                    {OPERATORS.map(op => <option key={op} value={op}>{op}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Kategori</label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as PaketDataCategory)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none"
                  >
                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Harga Modal</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400 pointer-events-none select-none">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatInputRupiah(formCostPrice)}
                      onFocus={() => {
                        if (formCostPrice === '0') setFormCostPrice('');
                      }}
                      onBlur={() => {
                        if (!formCostPrice) setFormCostPrice('0');
                      }}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^0-9]/g, '');
                        setFormCostPrice(raw ? String(parseInt(raw, 10)) : '');
                      }}
                      placeholder="0"
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs font-black text-slate-900 dark:text-white outline-none focus:border-blue-500 tabular-nums"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Harga Jual</label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400 pointer-events-none select-none">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatInputRupiah(formSellingPrice)}
                      onFocus={() => {
                        if (formSellingPrice === '0') setFormSellingPrice('');
                      }}
                      onBlur={() => {
                        if (!formSellingPrice) setFormSellingPrice('0');
                      }}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/[^0-9]/g, '');
                        setFormSellingPrice(raw ? String(parseInt(raw, 10)) : '');
                      }}
                      placeholder="0"
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs font-black text-slate-900 dark:text-white outline-none focus:border-blue-500 tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Stok Saat Ini (Pcs)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formStock}
                    onFocus={() => {
                      if (formStock === '0') setFormStock('');
                    }}
                    onBlur={() => {
                      if (!formStock) setFormStock('0');
                    }}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/[^0-9]/g, '');
                      setFormStock(raw ? String(parseInt(raw, 10)) : '');
                    }}
                    placeholder="0"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-black text-slate-900 dark:text-white outline-none focus:border-blue-500 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black text-slate-600 dark:text-slate-300 mb-1">Batas Alert Menipis</label>
                  <input
                    type="number"
                    min={1}
                    value={formMinStock}
                    onChange={(e) => setFormMinStock(e.target.value)}
                    placeholder="5"
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formIsHidden}
                  onChange={(e) => setFormIsHidden(e.target.checked)}
                  className="w-4 h-4 rounded accent-blue-600"
                />
                <span className="text-[10.5px] font-bold text-slate-700 dark:text-slate-200">
                  Sembunyikan produk ini dari daftar jual kasir (nonaktif sementara)
                </span>
              </label>
            </div>

            <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-700 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeAll}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black cursor-pointer"
              >
                Simpan Produk
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL INPUT MASSAL (TEKS INSTAN + AI FOTO) — RAMPING MAX-W-MD */}
      {mode === 'bulk' && (
        <div
          className="fixed inset-0 z-[130] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={closeAll}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl w-full max-w-md h-[92vh] max-h-[92vh] flex flex-col shadow-2xl overflow-hidden"
          >
            <div className="bg-gradient-to-r from-indigo-600 to-blue-700 px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-xs font-black uppercase tracking-wider truncate">Input Produk Massal (Teks / AI)</h3>
                <p className="text-[10px] font-bold text-indigo-100 mt-0.5 truncate">Tempel daftar harga atau foto nota, lalu cek preview</p>
              </div>
              <button
                type="button"
                onClick={closeAll}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              <div className="space-y-2">
                <div>
                  <label className="block text-[9.5px] font-black text-slate-600 dark:text-slate-300 uppercase mb-1">
                    Tempel Teks Daftar Harga / Salinan Excel
                  </label>
                  <textarea
                    rows={3}
                    value={bulkRawText}
                    onChange={(e) => setBulkRawText(e.target.value)}
                    placeholder={'Contoh:\nTSEL 3GB 5Hr = 14000 / 16000 (10)\nISAT 5GB 7Hr = 15000 / 18000 (5)'}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 text-[11px] font-semibold text-slate-800 dark:text-white outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[9.5px] font-black text-slate-600 dark:text-slate-300 uppercase mb-1">
                    Foto Nota / Daftar Harga (Opsional)
                  </label>
                  <label className="min-h-[60px] border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl flex items-center justify-center gap-2 p-2 cursor-pointer hover:border-blue-400 transition-colors bg-slate-50/70 dark:bg-slate-900/50">
                    {bulkImagePreview ? (
                      <img src={bulkImagePreview} alt="Preview Nota" className="max-h-16 rounded-lg object-contain" />
                    ) : (
                      <>
                        <ImagePlus className="w-4 h-4 text-blue-500 shrink-0" />
                        <span className="text-[10px] font-bold text-slate-500">Pilih Foto Daftar Harga</span>
                      </>
                    )}
                    <input type="file" accept="image/*" onChange={handleBulkImageChange} className="hidden" />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={handleParseBulkInstant}
                  className="px-2.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Ekstrak Instan</span>
                </button>
                <button
                  type="button"
                  disabled={isAiParsing}
                  onClick={handleParseBulkAI}
                  className="px-2.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-[10px] font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  {isAiParsing ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" /> : <Bot className="w-3.5 h-3.5 shrink-0" />}
                  <span className="truncate">{isAiParsing ? 'Proses AI...' : 'Ekstrak AI (Teks/Foto)'}</span>
                </button>
              </div>

              {bulkError && (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-900/30 border border-rose-200 dark:border-rose-700 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                  {bulkError}
                </div>
              )}

              {/* PREVIEW HASIL PARSING (KARTU VERTIKAL RAMPING) */}
              {bulkDrafts.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[10px] font-black text-slate-700 dark:text-slate-200 uppercase">
                      Preview ({bulkDrafts.filter(d => d.selected).length}/{bulkDrafts.length} dipilih)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const allSelected = bulkDrafts.every(d => d.selected);
                        setBulkDrafts(prev => prev.map(d => ({ ...d, selected: !allSelected })));
                      }}
                      className="text-[10px] font-black text-blue-600 cursor-pointer"
                    >
                      Pilih / Batal Semua
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {bulkDrafts.map(d => (
                      <div key={d.tempId} className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-1.5 text-[10px]">
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={d.selected}
                            onChange={(e) => setBulkDrafts(prev => prev.map(x => x.tempId === d.tempId ? { ...x, selected: e.target.checked } : x))}
                            className="w-4 h-4 accent-blue-600 shrink-0"
                          />
                          <input
                            type="text"
                            value={d.name}
                            onChange={(e) => setBulkDrafts(prev => prev.map(x => x.tempId === d.tempId ? { ...x, name: e.target.value } : x))}
                            className="flex-1 min-w-0 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-[11px] font-black text-slate-900 dark:text-white"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            value={d.operator}
                            onChange={(e) => setBulkDrafts(prev => prev.map(x => x.tempId === d.tempId ? { ...x, operator: e.target.value as PaketDataOperator } : x))}
                            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-[10px] font-bold"
                          >
                            {OPERATORS.map(op => <option key={op} value={op}>{op}</option>)}
                          </select>
                          <select
                            value={normalizePaketDataCategory(d.category)}
                            onChange={(e) => setBulkDrafts(prev => prev.map(x => x.tempId === d.tempId ? { ...x, category: e.target.value as PaketDataCategory } : x))}
                            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-[10px] font-bold"
                          >
                            {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <div className="relative">
                            <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[8.5px] font-black text-slate-400 pointer-events-none select-none">
                              Rp
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              title="Harga Modal"
                              value={formatInputRupiah(String(d.costPrice))}
                              onChange={(e) => setBulkDrafts(prev => prev.map(x => x.tempId === d.tempId ? { ...x, costPrice: parseNominal(e.target.value) } : x))}
                              className="w-full text-right bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-5 pr-1.5 py-1 text-[10px] font-bold tabular-nums"
                            />
                          </div>
                          <div className="relative">
                            <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[8.5px] font-black text-slate-400 pointer-events-none select-none">
                              Rp
                            </span>
                            <input
                              type="text"
                              inputMode="numeric"
                              title="Harga Jual"
                              value={formatInputRupiah(String(d.sellingPrice))}
                              onChange={(e) => setBulkDrafts(prev => prev.map(x => x.tempId === d.tempId ? { ...x, sellingPrice: parseNominal(e.target.value) } : x))}
                              className="w-full text-right bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-5 pr-1.5 py-1 text-[10px] font-bold tabular-nums"
                            />
                          </div>
                          <input
                            type="number"
                            title="Stok Awal"
                            value={d.currentStock}
                            onChange={(e) => setBulkDrafts(prev => prev.map(x => x.tempId === d.tempId ? { ...x, currentStock: Number(e.target.value) || 0 } : x))}
                            className="w-full text-center bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-1 text-[10px] font-black tabular-nums"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="px-4 py-3 border-t border-slate-100 dark:border-slate-700 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeAll}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
              {bulkDrafts.length > 0 && (
                <button
                  type="button"
                  onClick={handleSaveBulkDrafts}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Simpan {bulkDrafts.filter(d => d.selected).length} Produk</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default PaketDataProductModals;

