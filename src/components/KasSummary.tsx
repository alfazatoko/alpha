import React from 'react';
import { formatRupiah } from '../lib/utils';

export interface KasSummaryProps {
  kasModal: number;
  penjualanDigital: number;
  penjualanAksesoris: number;
  totalAdminFee: number;
  penjualanVoucherTunai?: number;
  penjualanPaketDataQris?: number;
  penjualanPosTunai?: number;
  penjualanPosQris?: number;
  
  tarikTunaiNasabah: number;
  setorKeAplikasi?: number;
  ambilTunaiOwner?: number;

  adminDalamNonTunai?: number;
  transaksiNonTunai: number;
  transaksiKhusus: number;
  
  filter?: 'all' | 'masuk' | 'keluar' | 'lainnya';
}

export const KasSummary: React.FC<KasSummaryProps> = ({
  kasModal,
  penjualanDigital,
  penjualanAksesoris,
  totalAdminFee,
  penjualanVoucherTunai = 0,
  penjualanPaketDataQris = 0,
  penjualanPosTunai = 0,
  penjualanPosQris = 0,
  tarikTunaiNasabah,
  setorKeAplikasi = 0,
  ambilTunaiOwner = 0,
  adminDalamNonTunai = 0,
  transaksiNonTunai,
  transaksiKhusus,
  filter = 'all'
}) => {
  const totalKasMasuk =
    kasModal + penjualanDigital + penjualanAksesoris + totalAdminFee + penjualanVoucherTunai + penjualanPosTunai;
  const totalKasLainnya =
    adminDalamNonTunai + transaksiKhusus + transaksiNonTunai + penjualanPaketDataQris + penjualanPosQris;
  const totalSaldoLaci = totalKasMasuk - tarikTunaiNasabah - setorKeAplikasi - ambilTunaiOwner;
  const totalDompetOwner = totalKasLainnya + tarikTunaiNasabah;

  return (
    <div className="space-y-4">
      {/* KAS MASUK SECTION */}
      {(filter === 'all' || filter === 'masuk') && (
      <div className="bg-white p-3 rounded-2xl shadow-sm border border-emerald-50 space-y-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
            <i className="fa-solid fa-arrow-down text-xs"></i>
          </div>
          <div>
            <h4 className="text-[12px] font-black text-emerald-900 uppercase leading-none">KAS MASUK</h4>
            <p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest">Uang masuk laci</p>
          </div>
        </div>

        <div className="space-y-0">
          {[
            { label: 'Modal Tunai Kasir', val: kasModal, alwaysShow: true },
            { label: 'Penjualan Digital', val: penjualanDigital, alwaysShow: false },
            { label: 'Penjualan Aksesoris', val: penjualanAksesoris, alwaysShow: false },
            { label: 'Total Admin Fee', val: totalAdminFee, alwaysShow: false },
            { label: 'Penjualan Paket Data', val: penjualanVoucherTunai, alwaysShow: false },
            { label: 'Penjualan POS Kasir', val: penjualanPosTunai, alwaysShow: false },
          ]
            .filter(item => item.alwaysShow || item.val !== 0)
            .map((item, idx) => (
            <div key={idx} className="flex justify-between items-center py-1.5 px-2 border-b border-gray-50 last:border-0">
              <p className="text-[10px] font-black text-gray-800 uppercase leading-none">{item.label}</p>
              <span className="text-[11px] font-black text-emerald-600 tabular-nums">{formatRupiah(item.val)}</span>
            </div>
          ))}
          <div className="flex justify-between items-center pt-2 mt-1 px-2 border-t border-emerald-100">
             <p className="text-[10px] font-black text-emerald-800 uppercase leading-none">TOTAL KAS MASUK</p>
             <span className="text-[12px] font-black text-emerald-700 tabular-nums">{formatRupiah(totalKasMasuk)}</span>
          </div>
        </div>
      </div>
      )}

      {/* KAS MASUK NON TUNAI (DOMPET OWNER) SECTION */}
      {(filter === 'all' || filter === 'lainnya') && (
      <div className="bg-white p-3 rounded-2xl shadow-sm border border-orange-50 space-y-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-orange-50 flex items-center justify-center text-orange-600">
            <i className="fa-solid fa-layer-group text-xs"></i>
          </div>
          <div>
            <h4 className="text-[11.5px] font-black text-orange-900 uppercase leading-none">KAS MASUK NON TUNAI (Dompet owner)</h4>
            <p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest mt-0.5">Pemasukan Non tunai Via Qris atau TF</p>
          </div>
        </div>

        <div className="space-y-0">
          {(() => {
            const nonTunaiItems = [
              { label: 'Admin Dalam/Non Tunai', val: adminDalamNonTunai },
              { label: 'Transaksi Khusus', val: transaksiKhusus },
              { label: 'Transaksi Non Tunai', val: transaksiNonTunai },
              { label: 'Penjualan Paket Data', val: penjualanPaketDataQris },
              { label: 'Penjualan POS Kasir', val: penjualanPosQris },
            ].filter(item => item.val !== 0);

            if (nonTunaiItems.length === 0) {
              return (
                <div className="py-2 px-2 text-center">
                  <p className="text-[9.5px] font-bold text-gray-400">Belum ada pemasukan non tunai</p>
                </div>
              );
            }

            return nonTunaiItems.map((item, idx) => (
              <div key={idx} className="flex justify-between items-center py-1.5 px-2 border-b border-gray-50 last:border-0">
                <p className="text-[10px] font-black text-gray-800 uppercase leading-none">{item.label}</p>
                <span className="text-[11px] font-black text-orange-600 tabular-nums">{formatRupiah(item.val)}</span>
              </div>
            ));
          })()}
          <div className="flex justify-between items-center pt-2 mt-1 px-2 border-t border-orange-100">
             <p className="text-[10px] font-black text-orange-800 uppercase leading-none">TOTAL KAS MASUK NON TUNAI</p>
             <span className="text-[12px] font-black text-orange-700 tabular-nums">{formatRupiah(totalKasLainnya)}</span>
          </div>
        </div>
      </div>
      )}

      {/* KAS KELUAR SECTION */}
      {(filter === 'all' || filter === 'keluar') && (
      <div className="bg-white p-3 rounded-2xl shadow-sm border border-red-50 space-y-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-red-50 flex items-center justify-center text-red-600">
            <i className="fa-solid fa-arrow-up text-xs"></i>
          </div>
          <div>
            <h4 className="text-[12px] font-black text-red-900 uppercase leading-none">KAS KELUAR</h4>
            <p className="text-[8px] text-gray-400 font-bold uppercase tracking-tight mt-0.5">Uang keluar laci Kasir &gt; Masuk ke Dompet Owner</p>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between items-center p-2 rounded-xl bg-red-50/30 border border-red-100">
            <div>
              <p className="text-[10px] font-black text-gray-800 uppercase tracking-tight leading-none">Tarik Tunai Nasabah</p>
              <p className="text-[8px] text-gray-400 font-bold uppercase tracking-tighter mt-0.5">Penarikan Tunai</p>
            </div>
            <span className="text-[11px] font-black text-red-600 tabular-nums">-{formatRupiah(tarikTunaiNasabah)}</span>
          </div>

          {setorKeAplikasi > 0 && (
            <div className="flex justify-between items-center p-2 rounded-xl bg-indigo-50/40 border border-indigo-100">
              <div>
                <p className="text-[10px] font-black text-gray-800 uppercase tracking-tight leading-none">Setor Tunai Laci → Aplikasi</p>
                <p className="text-[8px] text-gray-400 font-bold uppercase tracking-tighter mt-0.5">Dipindah ke Saldo Aplikasi</p>
              </div>
              <span className="text-[11px] font-black text-indigo-600 tabular-nums">-{formatRupiah(setorKeAplikasi)}</span>
            </div>
          )}

          {ambilTunaiOwner > 0 && (
            <div className="flex justify-between items-center p-2 rounded-xl bg-amber-50/60 border border-amber-200/80">
              <div>
                <p className="text-[10px] font-black text-amber-900 uppercase tracking-tight leading-none">Diambil Owner (Setor Tunai)</p>
                <p className="text-[8px] text-amber-700/80 font-bold uppercase tracking-tighter mt-0.5">Uang Laci Disetor ke Owner</p>
              </div>
              <span className="text-[11px] font-black text-amber-700 tabular-nums">-{formatRupiah(ambilTunaiOwner)}</span>
            </div>
          )}
        </div>
      </div>
      )}

      {/* TOTAL FINAL CARDS: 2 KOLOM SEJEJER (SALDO LACI KASIR & DOMPET OWNER) */}
      <div className="grid grid-cols-2 gap-2 mt-3">
        <div className="bg-[#051c5f] p-3 rounded-2xl text-white shadow-lg relative overflow-hidden border border-blue-400/20 flex flex-col justify-between">
          <div className="relative z-10 text-center">
            <span className="text-[8px] font-black uppercase tracking-[0.14em] text-blue-300 block">SALDO LACI KASIR</span>
            <h2 className="text-base sm:text-lg font-black text-green-400 tracking-tight mt-1 mb-1.5 drop-shadow-md tabular-nums truncate" title={formatRupiah(totalSaldoLaci)}>
              {formatRupiah(totalSaldoLaci)}
            </h2>
            <div className="pt-1.5 border-t border-white/10">
              <p className="text-[7px] font-bold text-blue-200/75 uppercase tracking-tighter leading-tight">
                KAS MASUK − KAS KELUAR
              </p>
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-slate-800 via-slate-900 to-zinc-900 p-3 rounded-2xl text-white shadow-lg relative overflow-hidden border border-amber-400/25 flex flex-col justify-between">
          <div className="relative z-10 text-center">
            <span className="text-[8px] font-black uppercase tracking-[0.14em] text-amber-300 block">DOMPET OWNER</span>
            <h2 className="text-base sm:text-lg font-black text-amber-300 tracking-tight mt-1 mb-1.5 drop-shadow-md tabular-nums truncate" title={formatRupiah(totalDompetOwner)}>
              {formatRupiah(totalDompetOwner)}
            </h2>
            <div className="pt-1.5 border-t border-white/10">
              <p className="text-[7px] font-bold text-slate-300/80 uppercase tracking-tighter leading-tight">
                NON TUNAI + TARIK TUNAI
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
