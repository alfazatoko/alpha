import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { formatRupiah, formatInputRupiah, cn } from '../lib/utils';
import type { TransferSystemId } from '../lib/categoryHelper';

export interface WalletClosingChannelInfo {
  id: TransferSystemId;
  label: string;
  saldoAkhir: number;
}

export interface ClosingInputRow {
  nominal: number;
  keterangan: string;
  channelId?: TransferSystemId;
}

export interface SaldoRealClosingModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSaldoBank: number;
  isSaving: boolean;
  kasirRole?: string;
  quickOptions: string[];
  kasirList?: Record<string, any>;
  initialCatatan: string;
  onCatatanChange?: (val: string) => void;
  onSave: (
    finalRows: ClosingInputRow[],
    options: { isOperkan: boolean; targetKasirId: string; replaceExisting?: boolean },
    catatan: string,
    andShareWA: boolean
  ) => void;
  onOpenManageClosingOptions: () => void;
  onOpenKasirPenerimaSheet: () => void;
  targetKasirId: string;
  setTargetKasirId: (id: string) => void;
  isOperkanSaldo: boolean;
  setIsOperkanSaldo: (val: boolean) => void;
  walletMode?: boolean;
  walletChannels?: WalletClosingChannelInfo[];
  existingClosingTotal?: number;
  existingClosingMap?: Record<string, number>;
}

interface InternalClosingRow {
  nominal: string;
  keterangan: string;
  channelId?: TransferSystemId;
}

export const SaldoRealClosingModal: React.FC<SaldoRealClosingModalProps> = React.memo(({
  isOpen,
  onClose,
  currentSaldoBank,
  isSaving,
  kasirRole,
  quickOptions,
  kasirList,
  initialCatatan,
  onCatatanChange,
  onSave,
  onOpenManageClosingOptions,
  onOpenKasirPenerimaSheet,
  targetKasirId,
  setTargetKasirId,
  isOperkanSaldo,
  setIsOperkanSaldo,
  walletMode = false,
  walletChannels = [],
  existingClosingTotal = 0,
  existingClosingMap = {},
}) => {
  const [rows, setRows] = useState<InternalClosingRow[]>([
    { nominal: '', keterangan: '' },
    { nominal: '', keterangan: '' },
  ]);
  const [catatan, setCatatan] = useState(initialCatatan || '');
  const [showCatatanInput, setShowCatatanInput] = useState(Boolean(initialCatatan && initialCatatan.trim()));
  const [confirmSelisih, setConfirmSelisih] = useState(false);
  const [walletViewFilter, setWalletViewFilter] = useState<'all' | 'nonzero'>('all');
  const [replaceExisting, setReplaceExisting] = useState(true);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wasOpenRef = useRef(false);

  // Sync initial note, prefill existing closing rows & sort active wallets (saldo != 0 first) when modal opens
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setCatatan(initialCatatan || '');
      setShowCatatanInput(Boolean(initialCatatan && initialCatatan.trim()));
      setConfirmSelisih(false);
      setWalletViewFilter('all');
      setReplaceExisting(existingClosingTotal > 0);

      if (walletMode && walletChannels.length > 0) {
        const sortedChannels = [...walletChannels].sort((a, b) => {
          const aExisting = existingClosingMap[a.id] || 0;
          const bExisting = existingClosingMap[b.id] || 0;
          const aActive = a.saldoAkhir !== 0 || aExisting > 0 ? 1 : 0;
          const bActive = b.saldoAkhir !== 0 || bExisting > 0 ? 1 : 0;
          return bActive - aActive;
        });

        setRows(
          sortedChannels.map(ch => {
            const existingVal = existingClosingMap[ch.id] || 0;
            return {
              nominal: existingVal > 0 ? formatInputRupiah(String(existingVal)) : '',
              keterangan: ch.label,
              channelId: ch.id,
            };
          })
        );
      } else {
        // Mode standar: jika sudah ada data closing hari ini, prefill dari map/channels
        const prefilled: InternalClosingRow[] = [];
        walletChannels.forEach(ch => {
          const existingVal = existingClosingMap[ch.id] || 0;
          if (existingVal > 0) {
            prefilled.push({
              nominal: formatInputRupiah(String(existingVal)),
              keterangan: ch.label,
              channelId: ch.id,
            });
          }
        });
        if (prefilled.length > 0) {
          setRows(prefilled);
        } else {
          setRows([
            { nominal: '', keterangan: '' },
            { nominal: '', keterangan: '' },
          ]);
        }
      }
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initialCatatan, walletMode, walletChannels, existingClosingTotal, existingClosingMap]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, []);

  // Combined quick chip list for Mode OFF: all active 10 wallet IDs + custom quickOptions not already represented
  const standardQuickChips: { label: string; channelId?: TransferSystemId }[] = React.useMemo(() => {
    const seen = new Set<string>();
    const list: { label: string; channelId?: TransferSystemId }[] = [];
    walletChannels.forEach(ch => {
      const key = ch.label.trim().toLowerCase();
      if (key && !seen.has(key)) {
        seen.add(key);
        list.push({ label: ch.label, channelId: ch.id });
      }
    });
    quickOptions.forEach(opt => {
      const key = opt.trim().toLowerCase();
      if (key && !seen.has(key)) {
        seen.add(key);
        list.push({ label: opt });
      }
    });
    return list;
  }, [walletChannels, quickOptions]);

  // Keyboard shortcut (1..9) for Mode OFF
  useEffect(() => {
    if (!isOpen || walletMode) return;
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < standardQuickChips.length) {
        e.preventDefault();
        toggleRowOption(standardQuickChips[idx].label, standardQuickChips[idx].channelId);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isOpen, walletMode, standardQuickChips, rows]);

  if (!isOpen) return null;

  const parseRowNominal = (raw: string) => parseInt(raw.replace(/\./g, ''), 10) || 0;
  const totalNominal = rows.reduce((sum, r) => sum + parseRowNominal(r.nominal), 0);
  const selisihLive = totalNominal - currentSaldoBank;
  const isKlopLive = totalNominal > 0 && selisihLive === 0;
  const isSurplusLive = totalNominal > 0 && selisihLive > 0;
  const isAllEmpty = rows.every(r => !r.nominal);

  const channelSystemMap = new Map<TransferSystemId, number>(
    walletChannels.map(ch => [ch.id, ch.saldoAkhir])
  );

  const mismatchApps: { label: string; diff: number; isMissingInput: boolean }[] = [];
  if (walletMode) {
    walletChannels.forEach(ch => {
      const matchedRow = rows.find(r => r.channelId === ch.id);
      const raw = matchedRow?.nominal || '';
      const val = parseRowNominal(raw);
      const isEmpty = raw.trim() === '';
      if (isEmpty && ch.saldoAkhir === 0) return;
      const diff = val - ch.saldoAkhir;
      if (diff !== 0) {
        mismatchApps.push({
          label: ch.label,
          diff,
          isMissingInput: isEmpty && ch.saldoAkhir !== 0,
        });
      }
    });
    rows
      .filter(r => !r.channelId && parseRowNominal(r.nominal) > 0)
      .forEach((r, idx) => {
        const val = parseRowNominal(r.nominal);
        mismatchApps.push({
          label: r.keterangan.trim() || `Tambahan #${idx + 1}`,
          diff: val,
          isMissingInput: false,
        });
      });
  }
  const hasAnyPerAppMismatch = walletMode && mismatchApps.length > 0;

  const nonZeroWalletCount = walletChannels.filter(ch => {
    const rowVal = parseRowNominal(rows.find(r => r.channelId === ch.id)?.nominal || '');
    return ch.saldoAkhir !== 0 || rowVal > 0;
  }).length;

  const visibleRowsWithIndex = rows
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => {
      if (!walletMode || walletViewFilter === 'all' || !row.channelId) return true;
      const sysBal = channelSystemMap.get(row.channelId) ?? 0;
      const valNum = parseRowNominal(row.nominal);
      return sysBal !== 0 || valNum > 0;
    });

  const toggleRowOption = (opt: string, channelId?: TransferSystemId) => {
    setRows(prev => {
      const existingIndex = prev.findIndex(r =>
        (channelId && r.channelId === channelId) ||
        r.keterangan.trim().toLowerCase() === opt.trim().toLowerCase()
      );
      if (existingIndex !== -1) {
        const next = [...prev];
        next.splice(existingIndex, 1);
        if (next.length === 0) return [{ nominal: '', keterangan: '' }, { nominal: '', keterangan: '' }];
        if (next.length === 1) return [...next, { nominal: '', keterangan: '' }];
        return next;
      } else {
        const next = [...prev];
        const emptyIndex = next.findIndex(r => r.keterangan === '' && (!r.nominal || r.nominal === '0' || r.nominal === ''));
        if (emptyIndex !== -1) {
          next[emptyIndex] = { ...next[emptyIndex], keterangan: opt, channelId };
        } else {
          next.push({ nominal: '', keterangan: opt, channelId });
        }
        return next;
      }
    });
  };

  const handleKetChange = (index: number, val: string) => {
    setRows(prev => {
      const next = [...prev];
      const matched = walletChannels.find(ch => ch.label.trim().toLowerCase() === val.trim().toLowerCase());
      next[index] = {
        ...next[index],
        keterangan: val,
        channelId: matched ? matched.id : next[index].channelId,
      };
      return next;
    });
  };

  const handleNominalChange = (index: number, val: string) => {
    const formatted = formatInputRupiah(val);
    setRows(prev => {
      const next = [...prev];
      next[index] = { ...next[index], nominal: formatted };
      return next;
    });
    if (confirmSelisih) setConfirmSelisih(false);
  };

  const handleMatchRowToBook = (index: number, bookVal: number) => {
    const formatted = bookVal > 0 ? formatInputRupiah(String(bookVal)) : '';
    setRows(prev => {
      const next = [...prev];
      next[index] = { ...next[index], nominal: formatted };
      return next;
    });
    if (confirmSelisih) setConfirmSelisih(false);
  };

  const handleFillEmptyWithBook = () => {
    setRows(prev =>
      prev.map(r => {
        if (!r.channelId || r.nominal.trim() !== '') return r;
        const sysBal = channelSystemMap.get(r.channelId) ?? 0;
        if (sysBal <= 0) return r;
        return { ...r, nominal: formatInputRupiah(String(sysBal)) };
      })
    );
    if (confirmSelisih) setConfirmSelisih(false);
  };

  const handleAddRow = (focusNext = false) => {
    setRows(prev => [...prev, { nominal: '', keterangan: '' }]);
    if (focusNext) {
      setTimeout(() => {
        const nextEl = document.getElementById(`closing-ket-${rows.length}`);
        nextEl?.focus();
      }, 50);
    }
  };

  const handleRemoveRow = (index: number) => {
    setRows(prev => {
      const next = [...prev];
      next.splice(index, 1);
      return next.length > 0 ? next : [{ nominal: '', keterangan: '' }];
    });
    if (confirmSelisih) setConfirmSelisih(false);
  };

  const handleCatatanInput = (val: string) => {
    setCatatan(val);
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      onCatatanChange?.(val);
    }, 400);
  };

  const handleSaveSubmit = (andShareWA = false) => {
    const finalRows: ClosingInputRow[] = rows
      .map(r => {
        const matched = !r.channelId
          ? walletChannels.find(ch => ch.label.trim().toLowerCase() === r.keterangan.trim().toLowerCase())
          : undefined;
        return {
          nominal: parseRowNominal(r.nominal),
          keterangan: r.keterangan.trim(),
          channelId: r.channelId || matched?.id,
        };
      })
      .filter(r => r.nominal > 0);

    if (finalRows.length === 0) {
      alert('Silakan isi minimal 1 saldo aplikasi!');
      return;
    }

    if (isOperkanSaldo && !targetKasirId) {
      alert('Pilih kasir penerima terlebih dahulu!');
      return;
    }

    const effectiveOldTotal = replaceExisting ? 0 : existingClosingTotal;
    const effectiveTotal = totalNominal + effectiveOldTotal;
    const selisih = effectiveTotal - currentSaldoBank;
    const needsSelisihConfirm = walletMode
      ? (selisih !== 0 || hasAnyPerAppMismatch)
      : selisih < 0;

    if (needsSelisihConfirm && !confirmSelisih) {
      setConfirmSelisih(true);
      return;
    }

    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    onCatatanChange?.(catatan);

    onSave(
      finalRows,
      {
        isOperkan: isOperkanSaldo,
        targetKasirId,
        replaceExisting: existingClosingTotal > 0 ? replaceExisting : false,
      },
      catatan,
      andShareWA
    );

    setConfirmSelisih(false);
  };

  const hasEmptyPositiveBook = walletMode && rows.some(r => r.channelId && r.nominal.trim() === '' && (channelSystemMap.get(r.channelId) ?? 0) > 0);

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-150">
      <div
        className="absolute inset-0 bg-slate-950/75"
        onClick={() => !isSaving && onClose()}
      />

      <div className="bg-white dark:bg-slate-800 rounded-2xl sm:rounded-3xl w-full max-w-xl sm:max-w-2xl overflow-hidden shadow-2xl relative z-10 border border-slate-100 dark:border-slate-700/80 flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-150">

        {/* HEADER */}
        <div className="px-3.5 sm:px-5 py-2.5 sm:py-3 border-b border-emerald-500/20 flex justify-between items-center bg-gradient-to-r from-emerald-600 via-teal-600 to-cyan-700 text-white shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center border border-white/20 shrink-0">
              <i className="fa-solid fa-scale-balanced text-sm"></i>
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-xs sm:text-sm uppercase tracking-wider leading-tight truncate">
                Update Saldo Closing
              </h3>
              <p className="text-[9px] sm:text-[10px] text-emerald-100 font-medium truncate">
                Sinkronisasi 10 dompet aplikasi • cepat &amp; akurat
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleSaveSubmit(true)}
              disabled={isSaving || isAllEmpty}
              className="w-8 h-8 flex items-center justify-center rounded-full bg-emerald-500 hover:bg-emerald-400 active:scale-95 transition-all text-white border border-white/25 shadow-sm disabled:opacity-40 cursor-pointer"
              title="Simpan & Bagikan WA"
            >
              <i className="fa-brands fa-whatsapp text-sm"></i>
            </button>

            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="w-8 h-8 flex items-center justify-center rounded-full bg-white/15 hover:bg-white/25 active:scale-95 transition-all text-white border border-white/20 cursor-pointer"
              title="Tutup"
            >
              <i className="fa-solid fa-xmark text-xs"></i>
            </button>
          </div>
        </div>

        {/* STICKY LIVE SUMMARY BAR (SELALU TERLIHAT SAAT SCROLL) */}
        <div className="px-3 sm:px-4 py-2 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-700/80 grid grid-cols-3 gap-2 shrink-0">
          <div className="bg-white dark:bg-slate-800 rounded-xl px-2.5 py-1.5 border border-slate-200/80 dark:border-slate-700">
            <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400 block">Buku (Sistem)</span>
            <span className="text-[11px] sm:text-xs font-black text-slate-800 dark:text-slate-100 tabular-nums truncate block">
              {formatRupiah(currentSaldoBank)}
            </span>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-xl px-2.5 py-1.5 border border-emerald-200/80 dark:border-emerald-800/60">
            <span className="text-[8.5px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">Real HP (Input)</span>
            <span className="text-[11px] sm:text-xs font-black text-emerald-700 dark:text-emerald-300 tabular-nums truncate block">
              {formatRupiah(totalNominal)}
            </span>
          </div>

          <div className={cn(
            "rounded-xl px-2.5 py-1.5 border flex flex-col justify-center",
            totalNominal === 0
              ? "bg-slate-100/80 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500"
              : isKlopLive
                ? "bg-emerald-600 border-emerald-500 text-white"
                : isSurplusLive
                  ? "bg-blue-600 border-blue-500 text-white"
                  : "bg-rose-600 border-rose-500 text-white"
          )}>
            <span className={cn(
              "text-[8.5px] font-black uppercase tracking-wider block",
              totalNominal === 0 ? "text-slate-400" : "text-white/85"
            )}>
              Status Selisih
            </span>
            <span className="text-[11px] sm:text-xs font-black tabular-nums truncate block">
              {totalNominal === 0
                ? 'Menunggu...'
                : isKlopLive
                  ? '✓ KLOP (Rp 0)'
                  : `${selisihLive > 0 ? '+' : ''}${formatRupiah(selisihLive)}`}
            </span>
          </div>
        </div>

        {/* BODY */}
        <div
          className="p-2.5 sm:p-4 overflow-y-auto custom-scrollbar flex-1 space-y-2.5 overscroll-contain"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          <datalist id="aplikasi-suggestions">
            {standardQuickChips.map(opt => (
              <option key={opt.label} value={opt.label} />
            ))}
          </datalist>

          {/* BANNER MODE PENYIMPANAN KETIKA SUDAH ADA CLOSING HARI INI */}
          {existingClosingTotal > 0 && (
            <div className="p-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 space-y-2">
              <div className="flex items-start justify-between gap-2 text-[10px] font-bold text-amber-900 dark:text-amber-200 leading-snug">
                <div className="flex items-start gap-2">
                  <i className="fa-solid fa-clock-rotate-left text-amber-600 mt-0.5 shrink-0"></i>
                  <span>
                    Hari ini sudah tersimpan closing <b>{formatRupiah(existingClosingTotal)}</b>. Data terakhir sudah diisikan agar mudah diperiksa.
                  </span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setReplaceExisting(true)}
                  className={cn(
                    "py-1.5 px-2 rounded-xl text-[9.5px] font-black uppercase tracking-wider border transition-all cursor-pointer",
                    replaceExisting
                      ? "bg-amber-600 border-amber-600 text-white shadow-xs"
                      : "bg-white dark:bg-slate-800 border-amber-200 text-amber-800 dark:text-amber-300"
                  )}
                >
                  Perbarui / Timpa
                </button>
                <button
                  type="button"
                  onClick={() => setReplaceExisting(false)}
                  className={cn(
                    "py-1.5 px-2 rounded-xl text-[9.5px] font-black uppercase tracking-wider border transition-all cursor-pointer",
                    !replaceExisting
                      ? "bg-slate-800 border-slate-800 text-white shadow-xs"
                      : "bg-white dark:bg-slate-800 border-amber-200 text-amber-800 dark:text-amber-300"
                  )}
                >
                  + Tambah Sesi Baru
                </button>
              </div>
            </div>
          )}

          {/* CONTROLS BAR */}
          {walletMode ? (
            <div className="flex items-center justify-between gap-2 flex-wrap">
              {/* Filter Semua vs Ada Saldo */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setWalletViewFilter('all')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[9.5px] font-black uppercase tracking-wider transition-all cursor-pointer",
                    walletViewFilter === 'all'
                      ? "bg-white dark:bg-slate-800 text-slate-800 dark:text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  Semua ({walletChannels.length})
                </button>
                <button
                  type="button"
                  onClick={() => setWalletViewFilter('nonzero')}
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[9.5px] font-black uppercase tracking-wider transition-all cursor-pointer",
                    walletViewFilter === 'nonzero'
                      ? "bg-emerald-600 text-white shadow-xs"
                      : "text-slate-500 hover:text-slate-700"
                  )}
                >
                  Ada Saldo ({nonZeroWalletCount})
                </button>
              </div>

              {/* Tombol Cepat Samakan yang Kosong */}
              {hasEmptyPositiveBook && (
                <button
                  type="button"
                  onClick={handleFillEmptyWithBook}
                  className="px-2.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
                  title="Isi otomatis dompet yang masih kosong sesuai saldo buku"
                >
                  <i className="fa-solid fa-wand-magic-sparkles text-[9px]"></i>
                  <span>Isi Kosong = Buku</span>
                </button>
              )}
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="text-[9px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Pilih Cepat (10 Dompet Aktif):
                  </span>
                  {kasirRole === 'owner' && (
                    <button
                      type="button"
                      onClick={onOpenManageClosingOptions}
                      className="text-[8.5px] font-bold text-emerald-600 hover:text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 flex items-center gap-1 transition-all cursor-pointer"
                      title="Atur Pilihan Cepat (Khusus Owner)"
                    >
                      <i className="fa-solid fa-pen-to-square text-[7.5px]" /> Atur
                    </button>
                  )}
                </div>
                <span className="text-[8.5px] font-bold text-slate-400 italic">
                  Ketuk pasang / lepas
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {standardQuickChips.map((chip, idx) => {
                  const isSelected = rows.some(r =>
                    (chip.channelId && r.channelId === chip.channelId) ||
                    r.keterangan.trim().toLowerCase() === chip.label.trim().toLowerCase()
                  );
                  return (
                    <button
                      key={`${chip.channelId || 'custom'}-${chip.label}`}
                      type="button"
                      onClick={() => toggleRowOption(chip.label, chip.channelId)}
                      className={cn(
                        "px-2.5 py-1 rounded-xl border text-[9.5px] font-black uppercase tracking-wider transition-all flex items-center gap-1 active:scale-95 cursor-pointer",
                        isSelected
                          ? "bg-emerald-600 border-emerald-600 text-white shadow-xs"
                          : "bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-500"
                      )}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-black/10 dark:bg-white/15 flex items-center justify-center text-[8px]">
                        {idx + 1}
                      </span>
                      <span>{chip.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* DAFTAR INPUT DOMPET */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {walletMode ? 'Input Saldo Riil Per Dompet:' : 'Daftar Saldo Riil Aplikasi:'}
              </span>
              <span className="text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                {rows.filter(r => parseRowNominal(r.nominal) > 0).length} Terisi
              </span>
            </div>

            <div className="space-y-1.5">
              {visibleRowsWithIndex.map(({ row, index }, visiblePos) => {
                if (walletMode && row.channelId) {
                  const sysBal = channelSystemMap.get(row.channelId) ?? 0;
                  const valNum = parseRowNominal(row.nominal);
                  const isEmpty = row.nominal.trim() === '';
                  const diff = valNum - sysBal;

                  let statusChip: React.ReactNode;
                  if (isEmpty && sysBal === 0) {
                    statusChip = (
                      <span className="px-2 py-0.5 rounded-full text-[8.5px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-400">
                        Kosong (Rp 0)
                      </span>
                    );
                  } else if (isEmpty && sysBal !== 0) {
                    statusChip = (
                      <span className="px-2 py-0.5 rounded-full text-[8.5px] font-black bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                        Belum diisi • Kurang {formatRupiah(sysBal)}
                      </span>
                    );
                  } else if (diff === 0) {
                    statusChip = (
                      <span className="px-2 py-0.5 rounded-full text-[8.5px] font-black bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                        ✓ KLOP (Rp 0)
                      </span>
                    );
                  } else if (diff > 0) {
                    statusChip = (
                      <span className="px-2 py-0.5 rounded-full text-[8.5px] font-black bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                        LEBIH +{formatRupiah(diff)}
                      </span>
                    );
                  } else {
                    statusChip = (
                      <span className="px-2 py-0.5 rounded-full text-[8.5px] font-black bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                        KURANG {formatRupiah(diff)}
                      </span>
                    );
                  }

                  return (
                    <div
                      key={row.channelId}
                      className={cn(
                        "p-2.5 rounded-2xl border transition-all space-y-1.5",
                        !isEmpty && diff === 0
                          ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50/45 dark:bg-emerald-950/20"
                          : diff !== 0 && (!isEmpty || sysBal !== 0)
                            ? "border-amber-300 dark:border-amber-800 bg-amber-50/35 dark:bg-amber-950/20"
                            : "border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/40"
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[9px] font-black text-slate-400">#{visiblePos + 1}</span>
                            <span className="text-xs font-black text-slate-800 dark:text-slate-100 uppercase truncate">
                              {row.keterangan}
                            </span>
                            <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-[8px] font-bold text-slate-500 uppercase">
                              {row.channelId}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                              Buku: <b className="text-slate-700 dark:text-slate-200">{formatRupiah(sysBal)}</b>
                            </span>
                            {sysBal > 0 && diff !== 0 && (
                              <button
                                type="button"
                                onClick={() => handleMatchRowToBook(index, sysBal)}
                                className="px-2 py-0.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[8.5px] font-black uppercase tracking-wider active:scale-95 transition-all cursor-pointer"
                                title="Isi otomatis sama dengan saldo buku"
                              >
                                = Buku
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="w-[144px] sm:w-[168px] relative shrink-0">
                          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] font-black text-slate-400 select-none">Rp</span>
                          <input
                            id={`closing-nom-${index}`}
                            data-closing-vis={visiblePos}
                            type="text"
                            inputMode="numeric"
                            value={row.nominal}
                            onChange={(e) => handleNominalChange(index, e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                const nextEl = document.querySelector(`[data-closing-vis="${visiblePos + 1}"]`) as HTMLElement | null;
                                nextEl?.focus();
                              }
                            }}
                            className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-7 pr-7 py-2 text-xs sm:text-sm font-black text-right text-slate-900 dark:text-white tabular-nums outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all"
                            placeholder="0"
                          />
                          {row.nominal !== '' && (
                            <button
                              type="button"
                              onClick={() => handleNominalChange(index, '')}
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center text-[10px] cursor-pointer"
                              title="Kosongkan angka"
                              tabIndex={-1}
                            >
                              <i className="fa-solid fa-xmark"></i>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-end">
                        {statusChip}
                      </div>
                    </div>
                  );
                }

                // Mode Standar / Baris Tambahan Custom
                return (
                  <div
                    key={`${index}-${row.channelId || 'custom'}`}
                    className="p-2 rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/40 hover:border-emerald-300/70 transition-all flex items-center gap-1.5"
                  >
                    <span className="w-4 text-center text-[9px] font-black text-slate-400 shrink-0">#{visiblePos + 1}</span>

                    <div className="flex-[4] min-w-0">
                      <input
                        id={`closing-ket-${index}`}
                        type="text"
                        list="aplikasi-suggestions"
                        value={row.keterangan}
                        onChange={(e) => handleKetChange(index, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            document.getElementById(`closing-nom-${index}`)?.focus();
                          }
                        }}
                        className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-slate-900 dark:text-white outline-none focus:border-emerald-500 transition-all"
                        placeholder="Nama Dompet / Aplikasi"
                      />
                    </div>

                    <div className="flex-[5] min-w-0 relative">
                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[9.5px] font-black text-slate-400 select-none">Rp</span>
                      <input
                        id={`closing-nom-${index}`}
                        type="text"
                        inputMode="numeric"
                        value={row.nominal}
                        onChange={(e) => handleNominalChange(index, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const nextKet = document.getElementById(`closing-ket-${index + 1}`);
                            if (nextKet) nextKet.focus();
                            else handleAddRow(true);
                          }
                        }}
                        className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-6 pr-6 py-1.5 text-xs font-black text-right text-slate-900 dark:text-white tabular-nums outline-none focus:border-emerald-500 transition-all"
                        placeholder="0"
                      />
                      {row.nominal !== '' && (
                        <button
                          type="button"
                          onClick={() => handleNominalChange(index, '')}
                          className="absolute right-1 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full text-slate-400 hover:text-rose-600 flex items-center justify-center text-[9px] cursor-pointer"
                          tabIndex={-1}
                        >
                          <i className="fa-solid fa-xmark"></i>
                        </button>
                      )}
                    </div>

                    <div className="w-6 shrink-0 flex items-center justify-center">
                      {rows.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => handleRemoveRow(index)}
                          className="w-6 h-6 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center transition-all cursor-pointer"
                          title="Hapus baris"
                        >
                          <i className="fa-solid fa-trash-can text-[9.5px]"></i>
                        </button>
                      ) : (
                        <div className="w-6"></div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {!walletMode && (
              <button
                type="button"
                onClick={() => handleAddRow(false)}
                className="w-full py-1.5 rounded-xl border border-dashed border-emerald-200 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400 font-black text-[10px] uppercase tracking-wider hover:bg-emerald-50 dark:hover:bg-emerald-950/20 transition-all flex items-center justify-center gap-1 cursor-pointer"
              >
                <i className="fa-solid fa-plus text-[9px]"></i> Tambah Baris Dompet
              </button>
            )}
          </div>

          {/* CATATAN KASIR / PESAN CLOSING */}
          {!showCatatanInput ? (
            <button
              type="button"
              onClick={() => setShowCatatanInput(true)}
              className="w-full py-2 px-3 rounded-xl border border-dashed border-amber-300 dark:border-amber-700/80 bg-amber-50/60 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300 text-[10px] font-bold flex items-center justify-between hover:bg-amber-100/60 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-1.5">
                <i className="fa-solid fa-note-sticky text-amber-600 text-[10px]"></i>
                <span>+ Catatan Kasir / Pesan Closing</span>
              </div>
              {catatan.trim() ? (
                <span className="text-[8.5px] px-1.5 py-0.5 rounded bg-amber-200/70 text-amber-900 font-black">Terisi</span>
              ) : (
                <span className="text-[8.5px] text-amber-600/70 italic">Opsional</span>
              )}
            </button>
          ) : (
            <div className="p-2.5 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 rounded-2xl space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[9.5px] font-black uppercase tracking-wider text-amber-900 dark:text-amber-300 flex items-center gap-1">
                  <i className="fa-solid fa-note-sticky text-amber-600 text-[9px]"></i>
                  Catatan Kasir / Pesan Closing
                </label>
                <button
                  type="button"
                  onClick={() => setShowCatatanInput(false)}
                  className="w-5 h-5 rounded flex items-center justify-center text-amber-600 hover:text-amber-800 text-[10px] cursor-pointer"
                  title="Sembunyikan Catatan"
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>
              <textarea
                value={catatan}
                onChange={(e) => handleCatatanInput(e.target.value)}
                rows={2}
                placeholder="Tulis pesan kendala shift, selisih uang, atau info operan saldo..."
                className="w-full bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-700/70 rounded-xl p-2 text-[11px] text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-amber-500 resize-none font-medium"
              />
            </div>
          )}

          {/* OPERKAN SALDO */}
          <div className="p-2.5 bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 rounded-2xl space-y-1.5">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isOperkanSaldo}
                onChange={(e) => {
                  setIsOperkanSaldo(e.target.checked);
                  if (!e.target.checked) setTargetKasirId('');
                }}
                className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500 cursor-pointer"
              />
              <span className="text-[10px] font-black text-blue-900 dark:text-blue-200 uppercase tracking-wider">
                Operkan Saldo Ini ke Kasir Selanjutnya
              </span>
            </label>

            {isOperkanSaldo && (
              <div className="pt-1.5 border-t border-blue-200/60 dark:border-blue-800/60">
                <label className="block text-[8.5px] font-black text-blue-700 dark:text-blue-300 uppercase tracking-wider mb-1">
                  Pilih Kasir Penerima (Shift Selanjutnya)
                </label>
                <button
                  type="button"
                  onClick={onOpenKasirPenerimaSheet}
                  className="w-full bg-white dark:bg-slate-800 border border-blue-300 dark:border-blue-700 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-slate-800 dark:text-white text-left flex justify-between items-center hover:bg-slate-50 cursor-pointer"
                >
                  {targetKasirId ? (
                    <div className="flex items-center gap-2">
                      <div className="w-5 h-5 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center text-white text-[9px] font-black uppercase">
                        {((kasirList && kasirList[targetKasirId]?.name) || targetKasirId).charAt(0)}
                      </div>
                      <span>{(kasirList && kasirList[targetKasirId]?.name) || targetKasirId}</span>
                    </div>
                  ) : (
                    <span className="opacity-70">-- Pilih Kasir Penerima --</span>
                  )}
                  <i className="fa-solid fa-chevron-down text-[9px] opacity-50"></i>
                </button>
              </div>
            )}
          </div>

          {/* PERINGATAN SELISIH PER-APLIKASI */}
          {walletMode && hasAnyPerAppMismatch && !isAllEmpty && (
            <div className="p-2.5 rounded-2xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[10px] font-bold text-amber-800 dark:text-amber-200 flex items-start gap-2 leading-snug">
              <i className="fa-solid fa-triangle-exclamation text-amber-600 mt-0.5 shrink-0"></i>
              <span>
                Beda di {mismatchApps.length} dompet: {mismatchApps.map(m => `${m.label} (${m.diff > 0 ? '+' : ''}${formatRupiah(m.diff)})`).join(', ')}.
              </span>
            </div>
          )}
        </div>

        {/* FOOTER */}
        <div className="p-2.5 sm:p-3 border-t border-slate-100 dark:border-slate-700/80 bg-white dark:bg-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => handleSaveSubmit(false)}
            disabled={isSaving || isAllEmpty}
            className={cn(
              "w-full text-white rounded-xl py-2.5 text-xs font-black uppercase tracking-wider shadow-sm transition-all active:scale-[0.98] disabled:opacity-50 flex justify-center items-center gap-1.5 cursor-pointer",
              confirmSelisih
                ? "bg-gradient-to-r from-rose-600 to-red-600 shadow-rose-500/20"
                : "bg-gradient-to-r from-emerald-600 to-teal-600 shadow-emerald-500/20 hover:from-emerald-700 hover:to-teal-700"
            )}
          >
            {isSaving ? (
              <><i className="fa-solid fa-spinner fa-spin text-xs"></i> MENYIMPAN...</>
            ) : confirmSelisih ? (
              <><i className="fa-solid fa-triangle-exclamation text-xs"></i> TETAP SIMPAN (ADA SELISIH)</>
            ) : existingClosingTotal > 0 && replaceExisting ? (
              <><i className="fa-solid fa-rotate text-xs"></i> PERBARUI SALDO CLOSING</>
            ) : (
              <><i className="fa-solid fa-floppy-disk text-xs"></i> SIMPAN SALDO CLOSING</>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
});

SaldoRealClosingModal.displayName = 'SaldoRealClosingModal';
