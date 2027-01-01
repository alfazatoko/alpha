import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../lib/utils';
import { supabase } from '../lib/supabase';
import { isChannelPpob, resolveSystemId } from '../lib/categoryHelper';

export interface SmartFilterChip {
  id: string;
  label: string;
  keywords: string[];
  matchType: 'token' | 'number' | 'substring';
}

export interface KontakItem {
  id: string;
  nama: string;
  nomor: string;
  keterangan: string;
  photoUrl?: string;
  kasir?: string;
}

const OPERATOR_DEFS: Array<{ id: string; label: string; keywords: string[] }> = [
  { id: 'TELKOMSEL', label: 'Telkomsel', keywords: ['telkomsel', 'tsel', 'simpati', 'as '] },
  { id: 'XL', label: 'XL', keywords: ['xl'] },
  { id: 'AXIS', label: 'Axis', keywords: ['axis'] },
  { id: 'INDOSAT', label: 'Indosat / IM3', keywords: ['im3', 'indosat', 'isat', 'ooredoo'] },
  { id: 'TRI', label: 'Tri', keywords: ['tri', 'three'] },
  { id: 'SMARTFREN', label: 'Smartfren', keywords: ['smartfren', 'smart'] },
  { id: 'BYU', label: 'By.U', keywords: ['by.u', 'byu'] },
];

const KNOWN_BRAND_DEFS: Array<{ id: string; label: string; keywords: string[] }> = [
  { id: 'BRI', label: 'BRI', keywords: ['bri'] },
  { id: 'BCA', label: 'BCA', keywords: ['bca'] },
  { id: 'BNI', label: 'BNI', keywords: ['bni'] },
  { id: 'MANDIRI', label: 'Mandiri', keywords: ['mandiri'] },
  { id: 'BSI', label: 'BSI', keywords: ['bsi'] },
  { id: 'BTN', label: 'BTN', keywords: ['btn'] },
  { id: 'DANA', label: 'DANA', keywords: ['dana'] },
  { id: 'GOPAY', label: 'GoPay', keywords: ['gopay', 'go pay'] },
  { id: 'OVO', label: 'OVO', keywords: ['ovo'] },
  { id: 'SHOPEE', label: 'ShopeePay', keywords: ['shopee', 'spay'] },
  { id: 'LINKAJA', label: 'LinkAja', keywords: ['linkaja', 'link aja'] },
  { id: 'MAXIM', label: 'Maxim', keywords: ['maxim'] },
  { id: 'PDAM', label: 'PDAM', keywords: ['pdam'] },
  { id: 'BPJS', label: 'BPJS', keywords: ['bpjs'] },
  { id: 'QRIS', label: 'QRIS', keywords: ['qris'] },
];

const STOP_WORDS = new Set([
  'isi', 'dan', 'ke', 'di', 'pulsa', 'token', 'listrik', 'pln', 'transfer',
  'bank', 'bayar', 'tagihan', 'topup', 'top', 'up', 'paket', 'data', 'promo',
  'kuota', 'reguler', 'biasa', 'nominal', 'harga', 'rp', 'k', 'rb', 'ribu'
]);

const expandSubTujuanSynonyms = (subTujuan: string): string[] => {
  const upper = (subTujuan || '').trim().toUpperCase();
  if (!upper || upper === 'LAINNYA' || upper === 'LAIN NYA' || upper === 'TAGIHAN LAIN') return [];
  if (upper.includes('PULSA')) return ['pulsa'];
  if (upper.includes('TOKEN') || upper.includes('PLN') || upper.includes('LISTRIK')) {
    return ['token', 'pln', 'listrik'];
  }
  if (upper.includes('LINKAJA') || upper.includes('LINK AJA')) return ['linkaja', 'link aja'];
  if (upper.includes('SHOPEE')) return ['shopee', 'spay'];
  if (upper.includes('GOPAY') || upper.includes('GO PAY')) return ['gopay', 'go pay'];
  if (upper.includes('MAXIM')) return ['maxim'];
  if (upper.includes('PDAM')) return ['pdam'];
  if (upper.includes('BPJS')) return ['bpjs'];
  if (upper.includes('DANA')) return ['dana'];
  if (upper.includes('OVO')) return ['ovo'];
  if (upper.includes('QRIS')) return ['qris'];
  if (upper.includes('DATA') || upper.includes('KUOTA') || upper.includes('PAKET')) {
    return ['data', 'kuota', 'paket'];
  }

  const cleaned = upper
    .replace(/\b(BANK|TOPUP|TOP|UP|TRANSFER|BAYAR|TAGIHAN|E-WALLET|EWALLET)\b/g, '')
    .trim()
    .toLowerCase();
  return cleaned ? [cleaned] : [upper.toLowerCase()];
};

const matchesWordBoundary = (text: string, keyword: string): boolean => {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return false;
  if (kw.includes(' ')) return text.includes(kw);
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`, 'i').test(text);
};

export const getMatchingPresetsForContext = (
  presets: any[] | undefined,
  kategori: string,
  subTujuan: string,
  customLabels?: Record<string, any>
): any[] => {
  if (!Array.isArray(presets) || presets.length === 0) return [];
  const safeKat = (kategori || '').trim();
  const safeKatSysId = resolveSystemId(safeKat, customLabels);

  const byCategory = presets.filter((p) => {
    if (!p || String(p.id || '').startsWith('_') || typeof p.keterangan !== 'string' || !p.keterangan.trim()) {
      return false;
    }
    const pCat = (p.kategori || 'Order Kuota').trim();
    const pSysId = resolveSystemId(pCat, customLabels);
    return pCat.toLowerCase() === safeKat.toLowerCase() || (pSysId !== 'OTHER' && pSysId === safeKatSysId);
  });

  if (byCategory.length === 0) return [];

  const synonyms = expandSubTujuanSynonyms(subTujuan);
  if (synonyms.length === 0) return byCategory;

  const bySub = byCategory.filter((p) => {
    const ketLower = String(p.keterangan || '').toLowerCase();
    return synonyms.some((syn) => matchesWordBoundary(ketLower, syn) || ketLower.includes(syn));
  });

  return bySub;
};

const extractNominalChips = (items: any[]): SmartFilterChip[] => {
  const counts = new Map<number, number>();
  items.forEach((p) => {
    const ket = String(p.keterangan || '');
    const nums = ket.match(/\b(\d{1,4})\b/g) || [];
    const seenInItem = new Set<number>();
    nums.forEach((raw) => {
      const n = parseInt(raw, 10);
      if (isNaN(n) || n <= 0) return;
      if (!seenInItem.has(n)) {
        seenInItem.add(n);
        counts.set(n, (counts.get(n) || 0) + 1);
      }
    });
  });

  const sorted = Array.from(counts.keys()).sort((a, b) => a - b).slice(0, 10);
  return sorted.map((n) => ({
    id: `NUM_${n}`,
    label: n >= 1000 ? `${n / 1000}Jt` : `${n}K`,
    keywords: [String(n)],
    matchType: 'number',
  }));
};

export const getSmartFilterChips = (contextPresets: any[], subTujuan: string): SmartFilterChip[] => {
  if (!contextPresets || contextPresets.length === 0) return [];
  const upperSub = (subTujuan || '').toUpperCase();
  const isPulsaOrData =
    upperSub.includes('PULSA') ||
    upperSub.includes('DATA') ||
    upperSub.includes('PAKET') ||
    upperSub.includes('KUOTA') ||
    contextPresets.some((p) => /pulsa|paket\s*data/i.test(String(p.keterangan || '')));
  const isToken =
    upperSub.includes('TOKEN') ||
    upperSub.includes('PLN') ||
    upperSub.includes('LISTRIK') ||
    contextPresets.every((p) => /token|pln|listrik/i.test(String(p.keterangan || '')));

  // 1. Jika Pulsa / Data -> tampilkan operator yang tersedia di preset
  if (isPulsaOrData && !isToken) {
    const opChips: SmartFilterChip[] = [];
    OPERATOR_DEFS.forEach((op) => {
      const hasMatch = contextPresets.some((p) => {
        const ket = String(p.keterangan || '').toLowerCase();
        return op.keywords.some((kw) => matchesWordBoundary(ket, kw));
      });
      if (hasMatch) {
        opChips.push({
          id: `OP_${op.id}`,
          label: op.label,
          keywords: op.keywords,
          matchType: 'token',
        });
      }
    });
    if (opChips.length > 0) return opChips;
  }

  // 2. Jika Token / PLN -> tampilkan filter nominal token
  if (isToken) {
    const numChips = extractNominalChips(contextPresets);
    if (numChips.length > 0) return numChips;
  }

  // 3. Cek brand/bank/ewallet yang ada di preset
  const brandChips: SmartFilterChip[] = [];
  KNOWN_BRAND_DEFS.forEach((b) => {
    const hasMatch = contextPresets.some((p) => {
      const ket = String(p.keterangan || '').toLowerCase();
      return b.keywords.some((kw) => matchesWordBoundary(ket, kw));
    });
    if (hasMatch) {
      brandChips.push({
        id: `BR_${b.id}`,
        label: b.label,
        keywords: b.keywords,
        matchType: 'token',
      });
    }
  });
  if (brandChips.length >= 2) return brandChips.slice(0, 8);

  // 4. Jika semua item hampir sama (misal Maxim isi 10, 15, 20, 40, 50) -> filter nominal
  const numChips = extractNominalChips(contextPresets);
  if (numChips.length >= 2) return numChips;

  // 5. Fallback: ekstrak kata kunci unik teratas dari preset
  const wordCounts = new Map<string, number>();
  contextPresets.forEach((p) => {
    const words = String(p.keterangan || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
    const unique = new Set(words);
    unique.forEach((w) => wordCounts.set(w, (wordCounts.get(w) || 0) + 1));
  });

  return Array.from(wordCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([w]) => ({
      id: `KW_${w.toUpperCase()}`,
      label: w.toUpperCase(),
      keywords: [w],
      matchType: 'token',
    }));
};

const matchesChip = (preset: any, chip: SmartFilterChip): boolean => {
  const ketLower = String(preset?.keterangan || '').toLowerCase();
  if (chip.matchType === 'number') {
    const num = chip.keywords[0];
    return new RegExp(`(^|[^0-9])${num}($|[^0-9])`).test(ketLower);
  }
  if (chip.matchType === 'token') {
    return chip.keywords.some((kw) => matchesWordBoundary(ketLower, kw));
  }
  return chip.keywords.some((kw) => ketLower.includes(kw.toLowerCase()));
};

interface PresetPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (preset: any) => void;
  onManual: () => void;
  presets: any[];
  kategori: string;
  subTujuan: string;
  customLabels?: Record<string, any>;
  isCurrentNominalAdmin: boolean;
  contextTitle?: string;
}

export const PresetPickerModal: React.FC<PresetPickerModalProps> = ({
  isOpen,
  onClose,
  onSelect,
  onManual,
  presets,
  kategori,
  subTujuan,
  customLabels,
  isCurrentNominalAdmin,
  contextTitle,
}) => {
  const [query, setQuery] = useState('');
  const [activeChipId, setActiveChipId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setActiveChipId(null);
      setTimeout(() => searchRef.current?.focus(), 80);
    }
  }, [isOpen, subTujuan, kategori]);

  const contextPresets = useMemo(
    () => getMatchingPresetsForContext(presets, kategori, subTujuan, customLabels),
    [presets, kategori, subTujuan, customLabels]
  );

  const smartChips = useMemo(
    () => getSmartFilterChips(contextPresets, subTujuan),
    [contextPresets, subTujuan]
  );

  const activeChip = useMemo(
    () => smartChips.find((c) => c.id === activeChipId) || null,
    [smartChips, activeChipId]
  );

  const shouldShowResults = Boolean(query.trim()) || Boolean(activeChip);

  const filteredResults = useMemo(() => {
    if (!shouldShowResults) return [];
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return contextPresets.filter((p) => {
      if (activeChip && !matchesChip(p, activeChip)) return false;
      if (words.length > 0) {
        const ketLower = String(p.keterangan || '').toLowerCase();
        if (!words.every((w) => ketLower.includes(w))) return false;
      }
      return true;
    });
  }, [contextPresets, query, activeChip, shouldShowResults]);

  const isPulsaContext = /pulsa|data|paket|kuota/i.test(subTujuan || '');
  const isTokenContext = /token|pln|listrik/i.test(subTujuan || '');

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100001] flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-[380px] rounded-[24px] overflow-hidden shadow-2xl border border-slate-100 flex flex-col max-h-[82vh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0066ff] to-[#1e40af] px-4 py-3 flex items-center justify-between text-white shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <i className="fa-solid fa-bolt text-amber-300 text-xs"></i>
              <h4 className="text-[12px] font-black uppercase tracking-wider leading-none">
                Pilih Preset
              </h4>
            </div>
            <p className="text-[9.5px] font-bold text-blue-100 truncate mt-1 uppercase">
              {contextTitle || `${kategori}${subTujuan ? ` > ${subTujuan}` : ''}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors shrink-0"
            aria-label="Tutup popup preset"
          >
            <i className="fa-solid fa-xmark text-xs"></i>
          </button>
        </div>

        {/* Search Input */}
        <div className="p-3 pb-2 border-b border-slate-100 shrink-0 space-y-2.5 bg-slate-50/70">
          <div className="flex items-center gap-2 bg-white border border-blue-200 focus-within:border-[#0066ff] focus-within:ring-2 focus-within:ring-blue-100 rounded-xl px-3 py-2 transition-all">
            <i className="fa-solid fa-magnifying-glass text-[#0066ff] text-xs shrink-0"></i>
            <input
              ref={searchRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isPulsaContext
                  ? 'Cari pulsa... (cth: telkomsel 10, xl 25)'
                  : isTokenContext
                  ? 'Cari token... (cth: 20, 50, 100)'
                  : 'Ketik pencarian preset...'
              }
              className="w-full text-[11.5px] font-bold text-slate-800 placeholder:text-slate-400 outline-none bg-transparent"
            />
            {(query || activeChipId) && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveChipId(null);
                  searchRef.current?.focus();
                }}
                className="text-[10px] font-black text-slate-400 hover:text-rose-500 px-1"
                aria-label="Bersihkan pencarian"
              >
                <i className="fa-solid fa-circle-xmark"></i>
              </button>
            )}
          </div>

          {/* Smart Filter Chips */}
          {smartChips.length > 0 && (
            <div>
              <div className="text-[9px] font-black text-slate-400 uppercase tracking-wider mb-1.5 px-0.5">
                {isPulsaContext
                  ? 'Filter Operator'
                  : isTokenContext
                  ? 'Filter Nominal Token'
                  : 'Filter Cepat'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {smartChips.map((chip) => {
                  const isActive = activeChipId === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setActiveChipId(isActive ? null : chip.id)}
                      className={cn(
                        'px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-tight border transition-all active:scale-95 cursor-pointer',
                        isActive
                          ? 'bg-[#0066ff] border-[#0066ff] text-white shadow-sm'
                          : 'bg-white border-purple-200 text-purple-700 hover:bg-purple-50'
                      )}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5 min-h-[160px] max-h-[45vh]">
          {contextPresets.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-2">
                <i className="fa-solid fa-box-open text-lg"></i>
              </div>
              <p className="text-[11px] font-black text-slate-600">
                Belum ada preset untuk layanan ini
              </p>
              <p className="text-[9.5px] font-bold text-slate-400 mt-0.5">
                Silakan lanjut input manual di form transaksi.
              </p>
            </div>
          ) : !shouldShowResults ? (
            <div className="flex flex-col items-center justify-center py-7 text-center px-3">
              <div className="w-10 h-10 rounded-2xl bg-blue-50 text-[#0066ff] flex items-center justify-center mb-2 border border-blue-100">
                <i className="fa-solid fa-magnifying-glass text-sm"></i>
              </div>
              <p className="text-[11px] font-black text-slate-700">
                {smartChips.length > 0
                  ? 'Pilih filter cepat atau ketik di pencarian'
                  : 'Ketik kata kunci di kolom pencarian'}
              </p>
              <p className="text-[9.5px] font-bold text-slate-400 mt-1">
                {contextPresets.length} pilihan preset tersedia (disembunyikan agar tampilan rapi)
              </p>
            </div>
          ) : filteredResults.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <p className="text-[11px] font-black text-slate-600">
                Tidak ada preset yang cocok
              </p>
              <p className="text-[9.5px] font-bold text-slate-400 mt-0.5">
                Coba ubah kata kunci atau ganti filter cepat.
              </p>
            </div>
          ) : (
            filteredResults.map((p) => {
              const pCat = p.kategori || 'Order Kuota';
              const pKet = p.keterangan || '';
              const pModal = Number(p.modal) || 0;
              const pJual = Number(p.jual) || 0;
              const pSysId = resolveSystemId(pCat, customLabels);
              const isPpob =
                isChannelPpob(pSysId, customLabels) ||
                pCat.toLowerCase() === 'order kuota' ||
                pCat.toLowerCase() === 'sinergi pulsa';
              const hasPrice = pModal > 0 && pJual > 0;
              const adm = Math.max(0, pJual - pModal);

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelect(p)}
                  className="w-full text-left bg-white hover:bg-blue-50 active:scale-[0.99] border border-slate-200 hover:border-blue-300 rounded-xl px-3 py-2 flex items-center justify-between gap-2 transition-all shadow-xs cursor-pointer"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-black text-slate-800 uppercase tracking-tight truncate">
                      {pKet}
                    </div>
                    {isPpob && hasPrice && (
                      <div className="text-[9.5px] font-bold text-purple-700 mt-0.5">
                        {isCurrentNominalAdmin
                          ? `Nom: Rp ${pModal.toLocaleString('id-ID')} • Adm: Rp ${adm.toLocaleString('id-ID')}`
                          : `Modal: Rp ${pModal.toLocaleString('id-ID')} • Jual: Rp ${pJual.toLocaleString('id-ID')}`}
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 flex items-center gap-1">
                    {isPpob && hasPrice && (
                      <span className="text-[10px] font-black text-[#0066ff] bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-lg tabular-nums">
                        Rp {pJual.toLocaleString('id-ID')}
                      </span>
                    )}
                    <i className="fa-solid fa-chevron-right text-[9px] text-slate-300"></i>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-3 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[9px] font-bold text-slate-400">
            {shouldShowResults ? `${filteredResults.length} hasil ditampilkan` : `${contextPresets.length} preset siap dicari`}
          </span>
          <button
            type="button"
            onClick={onManual}
            className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-[10px] font-black text-slate-700 uppercase tracking-wider transition-colors cursor-pointer"
          >
            Lewati / Manual
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

interface KontakPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (formattedPenerima: string) => void;
  onClear?: () => void;
  currentValue?: string;
  activeStoreId?: string | null;
}

export const formatPenerimaLabel = (nama: string, nomor?: string, keterangan?: string): string => {
  const n = (nama || '').trim();
  const no = (nomor || '').trim();
  const ket = (keterangan || '').trim();
  const base = [n, no].filter(Boolean).join(' - ');
  return ket ? `${base} (${ket})` : base;
};

export const KontakPickerModal: React.FC<KontakPickerModalProps> = ({
  isOpen,
  onClose,
  onSelect,
  onClear,
  currentValue,
  activeStoreId,
}) => {
  const [kontakList, setKontakList] = useState<KontakItem[]>([]);
  const [search, setSearch] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [newNama, setNewNama] = useState('');
  const [newNomor, setNewNomor] = useState('');
  const [newKet, setNewKet] = useState('');
  const [formErr, setFormErr] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const storageKey = activeStoreId && activeStoreId !== 'all'
    ? `alphaPro_${activeStoreId}_kontak_list`
    : 'alphaPro_kontak_list';

  useEffect(() => {
    if (!isOpen) return;
    setSearch('');
    setIsAdding(false);
    setNewNama('');
    setNewNomor('');
    setNewKet('');
    setFormErr('');

    // 1. Load cepat dari localStorage
    try {
      const saved = localStorage.getItem(storageKey);
      const parsed = saved ? JSON.parse(saved) : [];
      setKontakList(Array.isArray(parsed) ? parsed : []);
    } catch {
      setKontakList([]);
    }

    // 2. Refresh dari Supabase jika store aktif valid
    if (activeStoreId && activeStoreId !== 'all') {
      supabase
        .from('contacts')
        .select('*')
        .eq('store_id', activeStoreId)
        .then(({ data, error }) => {
          if (!error && Array.isArray(data) && data.length > 0) {
            const mapped: KontakItem[] = data.map((c: any) => ({
              id: String(c.id),
              nama: c.nama || '',
              nomor: c.nomor || '',
              keterangan: c.keterangan || '',
              photoUrl: c.photo_url || '',
              kasir: c.kasir || '',
            }));
            setKontakList(mapped);
            localStorage.setItem(storageKey, JSON.stringify(mapped));
          }
        });
    }

    setTimeout(() => searchRef.current?.focus(), 80);
  }, [isOpen, storageKey, activeStoreId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...kontakList].sort((a, b) =>
      String(a.nama || '').localeCompare(String(b.nama || ''), 'id')
    );
    if (!q) return sorted;
    return sorted.filter(
      (k) =>
        String(k.nama || '').toLowerCase().includes(q) ||
        String(k.nomor || '').toLowerCase().includes(q) ||
        String(k.keterangan || '').toLowerCase().includes(q)
    );
  }, [kontakList, search]);

  const handleSaveAndSelect = async (saveToBook: boolean) => {
    const n = newNama.trim();
    const no = newNomor.trim();
    const ket = newKet.trim();
    if (!n && !no) {
      setFormErr('Isi minimal Nama atau No. HP / Rekening');
      return;
    }

    const formatted = formatPenerimaLabel(n, no, ket);
    if (!saveToBook) {
      onSelect(formatted);
      onClose();
      return;
    }

    setIsSaving(true);
    try {
      const kasirName = localStorage.getItem('alphaPro_username') || '';
      const newRecord: KontakItem = {
        id: Date.now().toString(),
        nama: n || no,
        nomor: no,
        keterangan: ket,
        photoUrl: '',
        kasir: kasirName,
      };
      const updated = [newRecord, ...kontakList];
      setKontakList(updated);
      localStorage.setItem(storageKey, JSON.stringify(updated));
      window.dispatchEvent(new Event('alphaSyncUpdate'));

      if (activeStoreId && activeStoreId !== 'all') {
        await supabase.from('contacts').upsert([
          {
            id: newRecord.id,
            store_id: activeStoreId,
            nama: newRecord.nama,
            nomor: newRecord.nomor,
            keterangan: newRecord.keterangan,
            photo_url: '',
            kasir: newRecord.kasir || '',
            updated_at: new Date().toISOString(),
          },
        ]);
      }

      onSelect(formatted);
      onClose();
    } catch (e) {
      console.error('Gagal simpan kontak:', e);
      onSelect(formatted);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100001] flex items-center justify-center p-3 sm:p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-[380px] rounded-[24px] overflow-hidden shadow-2xl border border-slate-100 flex flex-col max-h-[82vh] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-3 flex items-center justify-between text-white shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <i className="fa-solid fa-address-book text-xs"></i>
              <h4 className="text-[12px] font-black uppercase tracking-wider leading-none">
                {isAdding ? 'Tambah Penerima / Kontak' : 'Pilih Kontak Penerima'}
              </h4>
            </div>
            <p className="text-[9.5px] font-bold text-emerald-50 mt-1">
              {isAdding
                ? 'Simpan ke buku kontak atau pakai sekali'
                : 'Klik kontak untuk mengisi rincian penerima'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors shrink-0"
            aria-label="Tutup popup kontak"
          >
            <i className="fa-solid fa-xmark text-xs"></i>
          </button>
        </div>

        {isAdding ? (
          <div className="p-3.5 space-y-2.5 overflow-y-auto">
            {formErr && (
              <div className="text-[10px] font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-1.5">
                {formErr}
              </div>
            )}
            <div>
              <label className="block text-[9.5px] font-black text-slate-500 uppercase tracking-wider mb-1">
                Nama Penerima
              </label>
              <input
                type="text"
                value={newNama}
                onChange={(e) => {
                  setNewNama(e.target.value);
                  setFormErr('');
                }}
                placeholder="cth: Budi Santoso"
                className="w-full text-[11.5px] font-bold text-slate-800 border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 rounded-xl px-3 py-2 outline-none"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-[9.5px] font-black text-slate-500 uppercase tracking-wider mb-1">
                No. HP / No. Rekening / ID Meter
              </label>
              <input
                type="text"
                value={newNomor}
                onChange={(e) => {
                  setNewNomor(e.target.value);
                  setFormErr('');
                }}
                placeholder="cth: 081234567890 / 123456789"
                className="w-full text-[11.5px] font-bold text-slate-800 border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 rounded-xl px-3 py-2 outline-none"
              />
            </div>
            <div>
              <label className="block text-[9.5px] font-black text-slate-500 uppercase tracking-wider mb-1">
                Keterangan Tambahan (Opsional)
              </label>
              <input
                type="text"
                value={newKet}
                onChange={(e) => setNewKet(e.target.value)}
                placeholder="cth: BCA / DANA / PLN Rumah"
                className="w-full text-[11.5px] font-bold text-slate-800 border border-slate-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100 rounded-xl px-3 py-2 outline-none"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleSaveAndSelect(false)}
                disabled={isSaving}
                className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black uppercase tracking-wider transition-colors cursor-pointer"
              >
                Pakai Sekali
              </button>
              <button
                type="button"
                onClick={() => handleSaveAndSelect(true)}
                disabled={isSaving}
                className="flex-[1.3] py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider shadow-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                {isSaving ? 'Menyimpan...' : 'Simpan & Pilih'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="w-full py-1.5 text-[10px] font-bold text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              ← Kembali ke daftar kontak
            </button>
          </div>
        ) : (
          <>
            {/* Search & Add */}
            <div className="p-3 pb-2 border-b border-slate-100 bg-slate-50/70 shrink-0 flex items-center gap-2">
              <div className="flex-1 flex items-center gap-2 bg-white border border-slate-200 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-100 rounded-xl px-2.5 py-2 transition-all">
                <i className="fa-solid fa-magnifying-glass text-emerald-500 text-xs shrink-0"></i>
                <input
                  ref={searchRef}
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama, no. HP, atau rekening..."
                  className="w-full text-[11px] font-bold text-slate-800 placeholder:text-slate-400 outline-none bg-transparent"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="text-slate-400 hover:text-rose-500 text-[10px]"
                  >
                    <i className="fa-solid fa-circle-xmark"></i>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsAdding(true);
                  setNewNama(search.trim());
                }}
                className="px-2.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-[10px] font-black uppercase tracking-tight flex items-center gap-1 shadow-xs shrink-0 cursor-pointer"
                title="Tambah kontak baru"
              >
                <i className="fa-solid fa-plus text-[9px]"></i>
                <span>Baru</span>
              </button>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5 min-h-[160px] max-h-[45vh]">
              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-emerald-500 flex items-center justify-center mb-2">
                    <i className="fa-solid fa-user-plus text-sm"></i>
                  </div>
                  <p className="text-[11px] font-black text-slate-600">
                    {search ? 'Kontak tidak ditemukan' : 'Belum ada kontak tersimpan'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAdding(true);
                      setNewNama(search.trim());
                    }}
                    className="mt-2 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[10px] font-black uppercase cursor-pointer"
                  >
                    + Tambah Kontak Baru
                  </button>
                </div>
              ) : (
                filtered.map((k) => {
                  const formatted = formatPenerimaLabel(k.nama, k.nomor, k.keterangan);
                  const initial = (k.nama || '?').trim().charAt(0).toUpperCase();
                  const isSelected = Boolean(currentValue && currentValue.trim() === formatted);
                  return (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => {
                        onSelect(formatted);
                        onClose();
                      }}
                      className={cn(
                        'w-full text-left rounded-xl px-2.5 py-2 border flex items-center gap-2.5 transition-all cursor-pointer active:scale-[0.99]',
                        isSelected
                          ? 'bg-emerald-50 border-emerald-400'
                          : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/40'
                      )}
                    >
                      <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 font-black text-[11px] flex items-center justify-center shrink-0">
                        {initial}
                      </div>
                      <div className="min-w-0 flex-1 leading-tight">
                        <div className="text-[11px] font-black text-slate-800 truncate">
                          {k.nama || '-'}
                        </div>
                        <div className="text-[10px] font-bold text-slate-500 truncate mt-0.5">
                          {[k.nomor, k.keterangan].filter(Boolean).join(' • ') || 'Tanpa nomor'}
                        </div>
                      </div>
                      {isSelected ? (
                        <i className="fa-solid fa-circle-check text-emerald-500 text-xs shrink-0"></i>
                      ) : (
                        <i className="fa-solid fa-chevron-right text-[9px] text-slate-300 shrink-0"></i>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="px-3 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[9px] font-bold text-slate-400">
                {filtered.length} kontak
              </span>
              <div className="flex items-center gap-2">
                {currentValue && onClear && (
                  <button
                    type="button"
                    onClick={() => {
                      onClear();
                      onClose();
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 text-[9.5px] font-black uppercase cursor-pointer"
                  >
                    Hapus
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-1 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-600 text-[9.5px] font-black uppercase cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
};

interface RincianPenerimaFieldProps {
  value: string;
  onChange: (val: string) => void;
  onOpenKontak: () => void;
  compact?: boolean;
}

export const RincianPenerimaField: React.FC<RincianPenerimaFieldProps> = ({
  value,
  onChange,
  onOpenKontak,
  compact = false,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const showSecondRow = Boolean(value.trim()) || isEditing;

  const handleOpenManual = () => {
    setIsEditing(true);
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  return (
    <div
      className={cn(
        'bg-white rounded-xl border transition-all overflow-hidden',
        showSecondRow
          ? 'border-emerald-300/90 ring-1 ring-emerald-100'
          : 'border-slate-200/90 hover:border-blue-300'
      )}
    >
      {/* Baris 1: selalu tampil (minimalis 1 baris saat kosong) */}
      <div
        className={cn(
          'flex items-center justify-between gap-2 px-2.5',
          compact ? 'py-1.5' : 'py-1.5',
          showSecondRow && 'border-b border-slate-100 bg-emerald-50/40'
        )}
      >
        <button
          type="button"
          onClick={handleOpenManual}
          className="flex-1 flex items-center gap-1.5 min-w-0 text-left cursor-pointer"
        >
          <i className="fa-solid fa-user text-[9px] text-emerald-600 shrink-0"></i>
          <span className="text-[10.5px] font-black text-[#0c1f44] whitespace-nowrap">
            Rincian Penerima
          </span>
          {!showSecondRow && (
            <span className="text-[9.5px] font-bold text-slate-400 truncate">
              • opsional
            </span>
          )}
        </button>

        <div className="flex items-center gap-1 shrink-0">
          {value.trim() && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setIsEditing(false);
              }}
              className="w-5 h-5 rounded-md bg-rose-50 hover:bg-rose-100 text-rose-500 flex items-center justify-center transition-colors cursor-pointer"
              title="Hapus penerima"
              aria-label="Hapus penerima"
            >
              <i className="fa-solid fa-xmark text-[9px]"></i>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenKontak}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 text-emerald-700 text-[9px] font-black transition-colors cursor-pointer"
            title="Pilih dari Kontak"
            aria-label="Buka kontak penerima"
          >
            <i className="fa-solid fa-address-book text-[10px]"></i>
          </button>
        </div>
      </div>

      {/* Baris 2: hanya muncul saat user menulis atau setelah pilih kontak */}
      {showSecondRow && (
        <div className="px-2.5 py-1.5 flex items-center gap-2 bg-white">
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={() => {
              if (!value.trim()) setIsEditing(false);
            }}
            placeholder="Nama - No. HP / Rekening..."
            className="w-full text-[11px] font-bold text-slate-700 placeholder:text-slate-400 bg-transparent outline-none p-0 min-h-[18px]"
          />
        </div>
      )}
    </div>
  );
};

