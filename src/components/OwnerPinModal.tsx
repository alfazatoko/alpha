import React, { useState, useEffect, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { formatRupiah } from '../lib/utils';

interface OwnerPinModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  amountPreview?: number;
  targetKasirLabel?: string;
  googleUid?: string;
  kasirList?: Record<string, any>;
  onClose: () => void;
  onVerified: () => void;
}

export const OwnerPinModal: React.FC<OwnerPinModalProps> = ({
  open,
  title,
  subtitle,
  amountPreview,
  targetKasirLabel,
  googleUid,
  kasirList,
  onClose,
  onVerified
}) => {
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinError, setPinError] = useState('');
  const [isChecking, setIsChecking] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setPinInput('');
      setPinError('');
      setShowPin(false);
      setIsChecking(false);
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isChecking) return;

    if (!pinInput.trim()) {
      setPinError('Masukkan PIN Owner terlebih dahulu!');
      return;
    }

    // 1. Cek cache lokal (localStorage / kasirList['owner'])
    const localPin =
      (googleUid ? localStorage.getItem(`alphaPro_${googleUid}_ownerPin`) : null) ||
      kasirList?.['owner']?.pin ||
      '0000';

    if (pinInput === localPin) {
      setPinInput('');
      setPinError('');
      onVerified();
      return;
    }

    // 2. Fallback verifikasi langsung ke Supabase owner_security jika online
    if (googleUid && navigator.onLine) {
      try {
        setIsChecking(true);
        const { data, error } = await supabase
          .from('owner_security')
          .select('pin')
          .eq('user_id', googleUid)
          .maybeSingle();

        if (!error && data?.pin) {
          localStorage.setItem(`alphaPro_${googleUid}_ownerPin`, data.pin);
          if (pinInput === data.pin) {
            setPinInput('');
            setPinError('');
            setIsChecking(false);
            onVerified();
            return;
          }
        }
      } catch (err) {
        console.warn('Fallback cloud PIN check error:', err);
      } finally {
        setIsChecking(false);
      }
    }

    setPinError('PIN Owner salah! Pastikan PIN sesuai pengaturan akun Owner.');
  };

  return (
    <div className="fixed inset-0 z-[260] flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="w-full max-w-sm bg-white dark:bg-slate-800 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        <div className="bg-gradient-to-r from-amber-600 to-orange-600 px-5 py-4 flex items-center justify-between text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <i className="fa-solid fa-shield-halved text-base"></i>
            </div>
            <div className="min-w-0">
              <h3 className="text-xs font-black uppercase tracking-wider truncate">{title}</h3>
              {subtitle && (
                <p className="text-[10px] font-bold text-amber-100 truncate mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={isChecking}
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <i className="fa-solid fa-xmark text-sm"></i>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {(amountPreview !== undefined || targetKasirLabel) && (
            <div className="p-3 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-1">
              {amountPreview !== undefined && (
                <div className="flex items-center justify-between text-xs font-black text-slate-800 dark:text-slate-100">
                  <span className="text-[10px] uppercase tracking-wider text-amber-800 dark:text-amber-300">Nominal:</span>
                  <span className="text-sm text-rose-600 dark:text-rose-400 tabular-nums">{formatRupiah(amountPreview)}</span>
                </div>
              )}
              {targetKasirLabel && (
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-slate-300">
                  <span>Kasir Jaga:</span>
                  <span className="font-black text-slate-800 dark:text-white">{targetKasirLabel}</span>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-[9px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-widest mb-1.5">
              Masukkan PIN Owner
            </label>
            <div className="relative">
              <input
                ref={inputRef}
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                maxLength={30}
                value={pinInput}
                onChange={e => {
                  setPinInput(e.target.value);
                  if (pinError) setPinError('');
                }}
                placeholder="••••••"
                className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 pr-11 text-center text-sm font-black tracking-[0.25em] text-slate-900 dark:text-white outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
              />
              <button
                type="button"
                onClick={() => setShowPin(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
                tabIndex={-1}
              >
                <i className={showPin ? 'fa-solid fa-eye-slash text-sm' : 'fa-solid fa-eye text-sm'}></i>
              </button>
            </div>
            {pinError && (
              <p className="mt-1.5 text-[10px] font-black text-rose-600 dark:text-rose-400 flex items-center gap-1">
                <i className="fa-solid fa-circle-exclamation"></i> {pinError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={isChecking}
              onClick={onClose}
              className="py-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-black uppercase tracking-wider transition-all cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isChecking || !pinInput.trim()}
              className="py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black uppercase tracking-wider shadow-md shadow-amber-600/20 transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1.5"
            >
              {isChecking ? (
                <i className="fa-solid fa-circle-notch fa-spin"></i>
              ) : (
                <i className="fa-solid fa-check"></i>
              )}
              {isChecking ? 'Cek PIN...' : 'Verifikasi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

