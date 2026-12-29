import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronRight,
  Cloud,
  CloudOff,
  ImagePlus,
  Lock,
  Palette,
  RefreshCw,
  RotateCcw,
  Settings,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import type { PaketDataLogoSlot } from "../types";
import { loadPaketDataCustomLogos, savePaketDataCustomLogo } from "../storage";
import { enqueuePaketDataSync, type PaketDataSyncStatus } from "../supabaseSync";
import OperatorLogo, { DEFAULT_OPERATOR_LOGO_ASSETS } from "./OperatorLogo";

interface PaketDataSettingTabProps {
  storeId: string;
  storeName: string;
  googleUid?: string;
  kasirRole: "owner" | "kasir";
  syncStatus?: PaketDataSyncStatus;
  onForceSyncCloud?: () => Promise<void>;
  onUploadLocalToCloud?: () => Promise<void>;
  showToast: (msg: string, type?: "success" | "error" | "info" | "warning") => void;
  onConfirm: (title: string, msg: string, onYes: () => void) => void;
}

const PROVIDER_SLOTS: {
  slot: PaketDataLogoSlot;
  label: string;
  sampleOperator: string;
  aliases: string;
}[] = [
  { slot: "telkomsel", label: "Telkomsel (TSEL)", sampleOperator: "Telkomsel", aliases: "Telkomsel, TSEL, Simpati, Kartu AS" },
  { slot: "byu", label: "by.U", sampleOperator: "by.U", aliases: "by.U, byU" },
  { slot: "indosat", label: "Indosat Ooredoo", sampleOperator: "Indosat", aliases: "Indosat, ISAT" },
  { slot: "im3", label: "IM3", sampleOperator: "IM3", aliases: "IM3, Mentari, Freedom" },
  { slot: "xl", label: "XL Axiata", sampleOperator: "XL", aliases: "XL, Xtra Combo" },
  { slot: "axis", label: "AXIS", sampleOperator: "AXIS", aliases: "AXIS, Bronet, Owsem" },
  { slot: "tri", label: "Tri (3)", sampleOperator: "Tri", aliases: "Tri, Three, 3, AON" },
  { slot: "smartfren", label: "Smartfren", sampleOperator: "Smartfren", aliases: "Smartfren, SF" },
  { slot: "lainnya", label: "Lainnya / Umum", sampleOperator: "Lainnya", aliases: "Provider lainnya & fallback" },
];

/**
 * Mengubah gambar upload menjadi lingkaran 192x192 terkompresi agar ringan di localStorage.
 */
async function compressCircularLogoFile(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("File gambar tidak dapat dibaca."));
      el.src = objectUrl;
    });

    const size = 192;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas tidak tersedia di browser ini.");

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = ((img.naturalWidth || img.width) - minSide) / 2;
    const sy = ((img.naturalHeight || img.height) - minSide) / 2;
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
    ctx.restore();

    const webp = canvas.toDataURL("image/webp", 0.86);
    if (webp.startsWith("data:image/webp")) return webp;
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const PaketDataSettingTab: React.FC<PaketDataSettingTabProps> = ({
  storeId,
  storeName,
  googleUid,
  kasirRole,
  syncStatus,
  onForceSyncCloud,
  onUploadLocalToCloud,
  showToast,
  onConfirm,
}) => {
  const isOwner = kasirRole === "owner";
  const [customLogos, setCustomLogos] = useState<Partial<Record<PaketDataLogoSlot, string>>>(() =>
    loadPaketDataCustomLogos(storeId),
  );
  const [showLogoModal, setShowLogoModal] = useState(false);
  const [busySlot, setBusySlot] = useState<PaketDataLogoSlot | null>(null);
  const [targetSlot, setTargetSlot] = useState<PaketDataLogoSlot | null>(null);
  const [isSyncBusy, setIsSyncBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setCustomLogos(loadPaketDataCustomLogos(storeId));
  }, [storeId]);

  const customCount = PROVIDER_SLOTS.filter((item) => Boolean(customLogos[item.slot])).length;

  const handlePickFile = (slot: PaketDataLogoSlot) => {
    if (!isOwner) {
      showToast("Hanya Owner yang dapat mengubah logo provider.", "warning");
      return;
    }
    setTargetSlot(slot);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const slot = targetSlot;
    if (!file || !slot) return;

    if (!file.type.startsWith("image/")) {
      showToast("Pilih file gambar (PNG, JPG, WebP, SVG).", "error");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      showToast("Ukuran gambar maksimal 4 MB.", "error");
      return;
    }

    setBusySlot(slot);
    try {
      const compressed = await compressCircularLogoFile(file);
      const next = savePaketDataCustomLogo(storeId, slot, compressed);
      enqueuePaketDataSync(
        storeId,
        [{ kind: "UPSERT_STORE_SETTINGS", customLogos: next, hasCustomLogos: true }],
        googleUid
      );
      setCustomLogos(next);
      const meta = PROVIDER_SLOTS.find((s) => s.slot === slot);
      showToast(`Logo ${meta?.label || slot} berhasil diperbarui.`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Gagal memproses gambar.", "error");
    } finally {
      setBusySlot(null);
      setTargetSlot(null);
    }
  };

  const handleResetSlot = (slot: PaketDataLogoSlot, label: string) => {
    if (!isOwner) return;
    onConfirm(
      "Reset Logo Provider",
      `Kembalikan logo "${label}" ke tampilan bawaan aplikasi?`,
      () => {
        const next = savePaketDataCustomLogo(storeId, slot, null);
        enqueuePaketDataSync(
          storeId,
          [{ kind: "UPSERT_STORE_SETTINGS", customLogos: next, hasCustomLogos: true }],
          googleUid
        );
        setCustomLogos(next);
        showToast(`Logo ${label} dikembalikan ke bawaan.`, "info");
      },
    );
  };

  const handleResetAll = () => {
    if (!isOwner || customCount === 0) return;
    onConfirm(
      "Reset Semua Logo Kustom",
      `Kembalikan seluruh ${customCount} logo kustom di ${storeName} ke logo bawaan?`,
      () => {
        let next = customLogos;
        for (const item of PROVIDER_SLOTS) {
          if (next[item.slot]) {
            next = savePaketDataCustomLogo(storeId, item.slot, null);
          }
        }
        enqueuePaketDataSync(
          storeId,
          [{ kind: "UPSERT_STORE_SETTINGS", customLogos: next, hasCustomLogos: true }],
          googleUid
        );
        setCustomLogos(next);
        showToast("Semua logo provider dikembalikan ke bawaan.", "info");
      },
    );
  };

  return (
    <div className="space-y-3 pb-10">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Halaman Setting Tetap Bersih: Daftar Menu Pengaturan Ringkas */}
      <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5 shadow-xs space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0 border border-indigo-100 dark:border-indigo-800">
            <Settings className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white uppercase tracking-wide">
              Pengaturan Paket Data
            </h2>
            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Toko {storeName} • {isOwner ? "Mode Owner (Penuh)" : "Mode Kasir (Lihat Saja)"}
            </p>
          </div>
        </div>

        {/* Tombol Menu 1: Atur Logo Provider -> Buka Popup */}
        <button
          type="button"
          onClick={() => setShowLogoModal(true)}
          className="w-full text-left rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/30 p-3 flex items-center justify-between gap-3 transition-all cursor-pointer active:scale-[0.99]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Palette className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                  Atur Logo Provider
                </span>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200">
                  {customCount}/{PROVIDER_SLOTS.length} Kustom
                </span>
              </div>
              <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate mt-0.5">
                Upload &amp; ubah logo Telkomsel, XL, AXIS, IM3, by.U, Tri, Smartfren
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center -space-x-1.5">
              {(["Telkomsel", "XL", "AXIS", "IM3"] as const).map((op) => (
                <OperatorLogo
                  key={op}
                  operator={op}
                  size="xs"
                  className="w-6 h-6 ring-2 ring-white dark:ring-slate-800"
                />
              ))}
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400" />
          </div>
        </button>

        {/* Kartu Status & Sinkronisasi Database Online Supabase (Schema: paket_data) */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-3 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  syncStatus?.state === "error"
                    ? "bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300"
                    : syncStatus?.state === "offline"
                      ? "bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-300"
                      : "bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-300"
                }`}
              >
                {syncStatus?.state === "offline" ? (
                  <CloudOff className="w-4 h-4" />
                ) : (
                  <Cloud className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-black text-slate-900 dark:text-white">
                    Database Online Supabase
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[9px] font-black ${
                      syncStatus?.state === "synced"
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : syncStatus?.state === "syncing"
                          ? "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                          : syncStatus?.state === "offline"
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                            : syncStatus?.state === "error"
                              ? "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                              : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {syncStatus?.state === "synced"
                      ? "Tersinkron"
                      : syncStatus?.state === "syncing"
                        ? "Menyinkronkan..."
                        : syncStatus?.state === "offline"
                          ? "Mode Offline"
                          : syncStatus?.state === "error"
                            ? "Perlu Cek API/SQL"
                            : "Siap"}
                  </span>
                </div>
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  Folder schema terpisah: <strong className="text-slate-700 dark:text-slate-200">paket_data</strong>
                  {syncStatus?.pendingCount ? ` • ${syncStatus.pendingCount} antrean kirim` : ""}
                  {syncStatus?.lastSyncedAt
                    ? ` • Terakhir: ${new Date(syncStatus.lastSyncedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}`
                    : ""}
                </p>
              </div>
            </div>
          </div>

          {syncStatus?.state === "error" && syncStatus.errorMessage && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-2.5 py-2 text-[10px] font-semibold text-rose-700 dark:text-rose-300 break-words">
              {syncStatus.errorMessage}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={isSyncBusy || !onForceSyncCloud}
              onClick={async () => {
                if (!onForceSyncCloud) return;
                setIsSyncBusy(true);
                try {
                  await onForceSyncCloud();
                } finally {
                  setIsSyncBusy(false);
                }
              }}
              className="py-2 px-3 rounded-xl bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white text-[10.5px] font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncBusy ? "animate-spin" : ""}`} />
              <span>Sinkronkan Sekarang</span>
            </button>

            {isOwner && (
              <button
                type="button"
                disabled={isSyncBusy || !onUploadLocalToCloud}
                onClick={() => {
                  if (!onUploadLocalToCloud) return;
                  onConfirm(
                    "Upload Data Lokal ke Cloud",
                    `Unggah seluruh produk, stok, riwayat closing, QRIS, dan logo toko "${storeName}" dari perangkat ini ke schema paket_data Supabase?`,
                    async () => {
                      setIsSyncBusy(true);
                      try {
                        await onUploadLocalToCloud();
                      } finally {
                        setIsSyncBusy(false);
                      }
                    }
                  );
                }}
                className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-black inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                <span>Upload Data Lokal ke Cloud</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* POPUP ATUR LOGO PROVIDER */}
      {showLogoModal && (
        <div
          className="fixed inset-0 z-[130] bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-4 animate-in fade-in duration-150"
          onClick={() => setShowLogoModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-[92vh] max-h-[92vh] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header Popup */}
            <div className="bg-gradient-to-r from-blue-600 to-indigo-700 px-4 py-3.5 text-white flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-white/15 text-white flex items-center justify-center shrink-0">
                  <Palette className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="text-xs font-black uppercase tracking-wider truncate">
                      Atur Logo Provider
                    </h3>
                    <span className="px-1.5 py-0.2 rounded-full text-[8.5px] font-black bg-white/20 text-white">
                      {customCount}/{PROVIDER_SLOTS.length} Kustom
                    </span>
                  </div>
                  <p className="text-[10px] font-bold text-blue-100 mt-0.5 truncate">
                    Toko {storeName} • Seragam di Produk, Stok &amp; Jual Cepat
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {isOwner && customCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="px-2 py-1 rounded-full bg-white/15 hover:bg-white/25 text-white text-[9.5px] font-black inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowLogoModal(false)}
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Tutup popup logo provider"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Isi Popup */}
            <div className="p-3 sm:p-4 overflow-y-auto space-y-3">
              {!isOwner && (
                <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl px-3.5 py-2.5 flex items-center gap-2 text-amber-800 dark:text-amber-200 text-[10.5px] font-semibold">
                  <Lock className="w-4 h-4 shrink-0 text-amber-600" />
                  <span>Mode Kasir aktif: Daftar logo bersifat lihat saja. Masuk sebagai Owner untuk mengubah logo.</span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-2">
                {PROVIDER_SLOTS.map((item) => {
                  const isCustom = Boolean(customLogos[item.slot]);
                  const hasDefaultImg = Boolean(DEFAULT_OPERATOR_LOGO_ASSETS[item.slot]);
                  const isBusy = busySlot === item.slot;

                  return (
                    <div
                      key={item.slot}
                      className={`bg-white dark:bg-slate-800 rounded-2xl border p-3 shadow-2xs transition-all flex items-center justify-between gap-2.5 ${
                        isCustom
                          ? "border-indigo-300 dark:border-indigo-700 ring-1 ring-indigo-100 dark:ring-indigo-900/40"
                          : "border-slate-200 dark:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <OperatorLogo operator={item.sampleOperator} size="md" className="w-11 h-11 shrink-0" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 flex-wrap">
                            <span className="text-xs font-black text-slate-900 dark:text-white truncate">{item.label}</span>
                            {isCustom ? (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[9px] font-black">
                                <Sparkles className="w-2.5 h-2.5" />
                                Kustom
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-300 text-[9px] font-semibold">
                                {hasDefaultImg ? "Bawaan" : "Ikon"}
                              </span>
                            )}
                          </div>
                          <p className="text-[9.5px] text-slate-400 truncate mt-0.5">{item.aliases}</p>
                        </div>
                      </div>

                      {isOwner && (
                        <div className="flex items-center gap-1 shrink-0">
                          {isCustom && (
                            <button
                              type="button"
                              title={`Reset logo ${item.label}`}
                              onClick={() => handleResetSlot(item.slot, item.label)}
                              className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-rose-50 hover:border-rose-200 text-slate-500 hover:text-rose-600 transition-colors cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handlePickFile(item.slot)}
                            className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[10px] font-black flex items-center gap-1 shadow-xs transition-colors cursor-pointer"
                          >
                            <ImagePlus className="w-3 h-3" />
                            <span>{isBusy ? "..." : isCustom ? "Ganti" : "Upload"}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
