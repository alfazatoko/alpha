import React, { useEffect, useState } from 'react';
import { Calendar, Check, X } from 'lucide-react';
import { cn, getLocalDateString } from '../../../lib/utils';

export interface PaketDataDateRangeValue {
  mode: 'today' | 'range' | 'all';
  startDate: string;
  endDate: string;
}

interface PaketDataDateRangeFilterProps {
  value: PaketDataDateRangeValue;
  onChange: (next: PaketDataDateRangeValue) => void;
}

export const shiftPaketDataDaysAgo = (days: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const formatShortDate = (isoDate: string): string => {
  if (!isoDate || isoDate.length < 10) return isoDate;
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
};

export const matchPaketDataDateRange = (
  dateStr: string,
  range: PaketDataDateRangeValue,
  todayStr: string
): boolean => {
  if (range.mode === 'all') return true;
  if (range.mode === 'today') return dateStr === todayStr;
  if (range.startDate && dateStr < range.startDate) return false;
  if (range.endDate && dateStr > range.endDate) return false;
  return true;
};

export const formatPaketDataDateRangeLabel = (
  range: PaketDataDateRangeValue,
  todayStr: string
): string => {
  if (range.mode === 'all') return 'Semua Periode';
  if (range.mode === 'today') return `Hari Ini (${todayStr})`;
  if (range.startDate === range.endDate) return `Tanggal ${range.startDate}`;
  return `${range.startDate} s/d ${range.endDate}`;
};

export const PaketDataDateRangeFilter: React.FC<PaketDataDateRangeFilterProps> = ({
  value,
  onChange,
}) => {
  const todayStr = getLocalDateString();
  const [showPopup, setShowPopup] = useState(false);
  const [draftStart, setDraftStart] = useState(value.startDate || todayStr);
  const [draftEnd, setDraftEnd] = useState(value.endDate || todayStr);

  useEffect(() => {
    if (!showPopup) return;
    setDraftStart(value.startDate || todayStr);
    setDraftEnd(value.endDate || todayStr);
  }, [showPopup, value.startDate, value.endDate, todayStr]);

  const filterButtonLabel = (() => {
    if (value.mode === 'all') return 'Semua Tanggal';
    if (value.mode === 'range') {
      if (value.startDate === value.endDate) return formatShortDate(value.startDate);
      return `${formatShortDate(value.startDate)} - ${formatShortDate(value.endDate)}`;
    }
    return 'Filter Tanggal';
  })();

  const applyRange = (start: string, end: string) => {
    const cleanStart = start || todayStr;
    const cleanEnd = end || cleanStart;
    const orderedStart = cleanStart <= cleanEnd ? cleanStart : cleanEnd;
    const orderedEnd = cleanStart <= cleanEnd ? cleanEnd : cleanStart;
    onChange({
      mode: 'range',
      startDate: orderedStart,
      endDate: orderedEnd,
    });
    setShowPopup(false);
  };

  return (
    <>
      <div className="inline-flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() =>
            onChange({
              mode: 'today',
              startDate: todayStr,
              endDate: todayStr,
            })
          }
          className={cn(
            'px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl text-[9.5px] sm:text-[10px] font-black transition cursor-pointer whitespace-nowrap border',
            value.mode === 'today'
              ? 'bg-blue-600 border-blue-600 text-white shadow-2xs'
              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
          )}
        >
          Hari Ini
        </button>

        <button
          type="button"
          onClick={() => setShowPopup(true)}
          className={cn(
            'px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-xl text-[9.5px] sm:text-[10px] font-black inline-flex items-center gap-1 transition cursor-pointer whitespace-nowrap border',
            value.mode !== 'today'
              ? 'bg-blue-600 border-blue-600 text-white shadow-2xs'
              : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-300'
          )}
        >
          <Calendar className="w-3 h-3 shrink-0" />
          <span>{filterButtonLabel}</span>
        </button>
      </div>

      {showPopup && (
        <div
          className="fixed inset-0 z-[135] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setShowPopup(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[88vh] bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="bg-gradient-to-r from-blue-600 to-indigo-700 px-4 py-3.5 flex items-center justify-between gap-2 text-white shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-black uppercase tracking-wider truncate">
                    Pilih Rentang Tanggal
                  </h3>
                  <p className="text-[10px] font-bold text-blue-100 mt-0.5 truncate">
                    Pilih cepat atau tentukan rentang tanggal
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPopup(false)}
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Tutup Filter Tanggal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              {/* Pilihan Cepat */}
              <div>
                <p className="text-[9.5px] font-black text-slate-400 uppercase mb-1.5">Pilihan Cepat</p>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onChange({ mode: 'today', startDate: todayStr, endDate: todayStr });
                      setShowPopup(false);
                    }}
                    className="py-1.5 px-2 rounded-xl bg-slate-50 dark:bg-slate-900 hover:bg-blue-50 border border-slate-200 dark:border-slate-700 text-[10px] font-black text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Hari Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => applyRange(shiftPaketDataDaysAgo(6), todayStr)}
                    className="py-1.5 px-2 rounded-xl bg-slate-50 dark:bg-slate-900 hover:bg-blue-50 border border-slate-200 dark:border-slate-700 text-[10px] font-black text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    7 Hari
                  </button>
                  <button
                    type="button"
                    onClick={() => applyRange(shiftPaketDataDaysAgo(29), todayStr)}
                    className="py-1.5 px-2 rounded-xl bg-slate-50 dark:bg-slate-900 hover:bg-blue-50 border border-slate-200 dark:border-slate-700 text-[10px] font-black text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    30 Hari
                  </button>
                  <button
                    type="button"
                    onClick={() => applyRange(`${todayStr.slice(0, 7)}-01`, todayStr)}
                    className="py-1.5 px-2 rounded-xl bg-slate-50 dark:bg-slate-900 hover:bg-blue-50 border border-slate-200 dark:border-slate-700 text-[10px] font-black text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Bulan Ini
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChange({ mode: 'all', startDate: '', endDate: '' });
                      setShowPopup(false);
                    }}
                    className="col-span-2 py-1.5 px-2 rounded-xl bg-slate-50 dark:bg-slate-900 hover:bg-blue-50 border border-slate-200 dark:border-slate-700 text-[10px] font-black text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    Semua Tanggal
                  </button>
                </div>
              </div>

              {/* Rentang Manual Dari -> Sampai */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-700 grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[9.5px] font-black text-slate-500 uppercase mb-1">
                    Dari Tanggal
                  </label>
                  <input
                    type="date"
                    value={draftStart}
                    onChange={(e) => setDraftStart(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 text-[11px] font-bold text-slate-900 dark:text-white outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[9.5px] font-black text-slate-500 uppercase mb-1">
                    Sampai Tanggal
                  </label>
                  <input
                    type="date"
                    value={draftEnd}
                    onChange={(e) => setDraftEnd(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 text-[11px] font-bold text-slate-900 dark:text-white outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>

            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-900/60 border-t border-slate-100 dark:border-slate-700 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowPopup(false)}
                className="px-3.5 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => applyRange(draftStart, draftEnd)}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer active:scale-95"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Terapkan</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default PaketDataDateRangeFilter;

