# Rencana Final Modul "Paket Data" (Gabungan Versi 1 + Versi 2 + Versi 3)

> Dokumen ini mengunci arsitektur final modul **Paket Data** hasil penggabungan **Versi 1 (konsep asli)**, **Versi 2 (rumus opname QRIS, jual susulan, audit log)**, dan **Versi 3 (isolasi total dari aplikasi utama, 4 KPI padat, impor awal dari Voucher lama, serta input massal teks + AI)**.

---

## 1. Aturan Isolasi Total Selama Tahap Revisi & Pembuatan
* **Akses Khusus Owner Saja**:
  * Tombol **`Paket Data`** diletakkan sebagai **kolom ke-5** di bagian **Pengaturan Owner (`SDM & Karyawan`)** pada `BerandaView.tsx` (`Absen`, `Gajih`, `Izin`, `Catatan`, **`Paket Data`**) dan di nhóm *Menu Owner* pada `SidebarPC.tsx`.
  * Menu **Voucher** lama (`view-stok-voucher`) tetap 100% utuh dan tidak disentuh agar kasir yang berjaga tidak terganggu.
* **Terpisah 100% dari Aplikasi Utama**:
  * **Nol Pengaruh ke Aplikasi Utama**: Total penjualan tunai, QRIS, jual susulan, nilai aset, dan perubahan stok di modul **Paket Data** **hanya dihitung dan ditampilkan di dalam halaman Paket Data saja** — **tidak** menambah `Laci Kasir`, `Uang Masuk`, `LaporanView`, `RiwayatView`, maupun `VoucherView` selama tahap revisi ini.
  * **Penyimpanan Lokal Sekarang (`src/views/paket-data/`)**: Seluruh kode modul berada di folder tersendiri (`src/views/paket-data/`) dan data tahap revisi disimpan lokal per toko dengan prefix `alpha_paket_data_<storeId>_*` (produk, shift aktif, transaksi QRIS, riwayat closing, restok, jual susulan, dan log audit).
  * **Rencana Folder / Schema Terpisah di Database Supabase (Saat Siap Online)**:
    * Ketika nanti dinaikkan ke database online Supabase, data modul **Paket Data** akan ditempatkan pada **folder/schema tersendiri (`paket_data`)** atau kelompok tabel berawalan khusus `paket_data_*` agar **100% terpisah** dari tabel transaksi utama & Voucher lama:
      1. `paket_data.products` (`id, store_id, name, operator, category, cost_price, selling_price, current_stock, min_stock_level, is_hidden, created_at, updated_at`)
      2. `paket_data.stock_entries` *(riwayat tambah stok masuk)*
      3. `paket_data.qris_sales` *(penjualan cepat QRIS per shift sebelum closing)*
      4. `paket_data.shift_closings` *(rekap serah terima shift, kunci status `is_locked`, & item opname)*
      5. `paket_data.after_closing_sales` *(jual susulan malam & status titip laci / setor owner + flag banner pagi)*
      6. `paket_data.audit_logs` *(notifikasi perubahan produk, koreksi stok, closing, QRIS, stok kritis)*
    * Karena penyimpanan lokal sudah dibungkus lewat **Storage Adapter (`src/views/paket-data/storage.ts`)**, migrasi ke Supabase kelak cukup menyambungkan adapter tersebut ke schema `paket_data` tanpa membongkar ulang tampilan.
  * **Tombol Impor Awal *(Opsional untuk Tes)***: Di tab Produk tersedia tombol **"Impor Produk dari Voucher Lama"** (menyalin daftar produk *read-only* sebagai bahan uji coba awal tanpa mengubah data Voucher lama).

---

## 2. Arsitektur Navigasi & Tema (`HP Portrait` & `Tablet Landscape`)
* **6 Menu Utama Berjejer**:
  1. **Beranda**
  2. **Produk**
  3. **Stok**
  4. **Riwayat**
  5. **Laporan**
  6. **Notifikasi**
* **Desain & Tema Serasi Aplikasi Utama**:
  * Otomatis mengikuti tema aplikasi utama (`Light`, `Blue`, `Dark / Neon`) dengan gaya modern, minimalis, *tabular-nums* untuk semua nominal Rupiah & angka stok, serta tombol **`← Utama`** untuk kembali ke aplikasi utama.
  * **HP Portrait**: Bar navigasi 6 tab *sticky* horizontal di atas; kartu KPI ringkas `2 kolom`; mode tabel Excel mengunci kolom Nama Produk di kiri (*sticky*) saat digeser ke kanan.
  * **Tablet Landscape**: Ke-6 tab muat 1 baris penuh tanpa geser; kartu KPI melebarkan diri menjadi `4 kolom` sejajar; halaman Beranda & Stok menggunakan tata letak 2 panel (*split view*) agar minim scroll ke bawah.

---

## 3. Rincian Fungsi Setiap Menu (Dengan Double-Entry Matematika Ketat)

### Halaman Utama: Beranda (`Paket Data`)
* **Filter Kasir (Owner)** + **Ringkasan Penjualan Kasir Hari Ini** *(internal modul Paket Data)*.
* **Nilai Aset Global**: Total modal tertanam (`Σ (currentStock × costPrice)`) + total fisik voucher (`Σ currentStock` pcs).
* **Omset & Rincian Interaktif** *(bisa tap untuk buka daftar rincian voucher terjual hari ini, lengkap filter kasir)*:
  * Total Omset, Modal Terjual (HPP), Jumlah Terjual (pcs), Laba Bersih (`Omset - HPP`), Cash vs QRIS.
* **Widget Pantauan Cepat**:
  * **Produk Mau Habis**: Daftar otomatis produk dengan `stok <= minStockLevel`.
  * **Produk Terlaris**: Urutan penjualan terbanyak hari/periode terpilih.

### A. Menu Produk
* **Form Produk Baru & Edit**: Nama Produk, Operator/Kategori (*Telkomsel, Indosat, XL, Tri, Axis, Smartfren, dll.*), Harga Modal (`costPrice`), Harga Jual (`sellingPrice`), Stok Awal (`currentStock`), dan Batas Alert (`minStockLevel`).
* **2 Mode Tambah Produk**:
  1. **Tambah Manual** satu per satu.
  2. **Tambah Massal (Teks Instan + AI Foto)** dengan **Tabel Preview Wajib** (bisa centang, edit harga/operator, dan cek validasi sebelum disimpan):
     * **Tempel Teks / Daftar Harga WA / Excel**: parsing lokal cepat 0,1 detik + deteksi operator otomatis.
     * **Upload Foto Nota / Daftar Harga Agen**: diproses via AI ke dalam Tabel Preview yang sama.
* **2 Mode Tampilan**:
  1. **Kotak Pro (*Grid Cards*)**: kartu modern dengan badge warna operator, harga jual, dan indikator warna stok.
  2. **Mode Excel (*Tabel Padat*)**: baris-kolom bergaris tipis agar cepat mengecek banyak stok sekaligus.
* **Sembunyikan Produk Nonaktif (`isHidden`)**: produk tidak tampil di operasional/jual kasir, namun riwayat transaksi lamanya tetap utuh.
* **Tombol Impor Awal**: salin cepat produk dari daftar Voucher lama ke Paket Data (sekali klik).

### B. Menu Stok (Sistem Terpusat Per Toko)
* **Satu Data Stok Bersama Per Toko** (tidak terpisah per akun kasir).
* **Alur Harian & Ganti Shift**:
  1. **Buka Shift (Pagi)**: verifikasi stok awal (meneruskan stok akhir shift sebelumnya) & input **Tambah Stok Masuk**.
  2. **Jam Operasional + Jual Cepat QRIS (Anti-Dobel Potong)**:
     * Penjualan tunai berjalan bebas tanpa wajib input satu per satu saat ramai.
     * Untuk pembeli non-tunai/QRIS, kasir klik **Jual Cepat QRIS** → sistem mencatat ke daftar *Terjual QRIS Shift Ini* dan menampilkan lencana `QRIS: X` di baris produk **tanpa mengubah `Stok Awal`** (disertai tombol **Batal/Hapus QRIS** sebelum closing jika kasir salah tekan, dan tercatat ke Notifikasi).
  3. **Ganti Shift (Hitung Bersama)**: kasir memasukkan **Sisa Fisik Nyata** di rak.
     * **Rumus Wajib & Double-Entry**:
       * `Stok Tersedia = Stok Awal + Stok Masuk`
       * `Total Terjual = Stok Tersedia - Sisa Fisik`
       * `Terjual Cash = Total Terjual - Terjual QRIS`
       * **Proteksi Salah Input**: jika `Sisa Fisik > (Stok Tersedia - Terjual QRIS)`, kolom menyala merah dan menolak angka karena tidak mungkin sisa fisik melebihi batas stok setelah dikurangi QRIS.
  4. **Rekap & Serah Terima**: menampilkan rincian **Terjual Cash vs QRIS**, **Total Uang Tunai Fisik** yang diserahterimakan, mengunci catatan shift (*read-only*, hanya Owner yang dapat revisi), dan memperbarui stok toko menjadi `Sisa Fisik`.
  5. **Jual Susulan Pasca Closing Malam (`+ Jual Susulan`)**:
     * Saat toko berstatus sudah closing malam dan ada pembeli susulan, kasir input via **Jual Susulan** (pilih Cash atau QRIS + pilih keterangan *Titip di Laci* atau *Setor Terpisah ke Owner*).
     * Sistem langsung memotong `stok_akhir` hari tersebut supaya `stok_awal` besok pagi cocok persis, **dan menampilkan banner peringatan otomatis** di layar Stok kasir pagi keesokan harinya.

### C. Menu Riwayat
* **2 Tab Utama**: **Riwayat Penjualan** & **Riwayat Tambah Stok** (lengkap dengan filter Tanggal/Bulan/Tahun + filter Kasir untuk Owner).
* **4 Kartu KPI Ringkas di Bagian Atas** *(padat untuk `2×2` HP & `4×1` Tablet agar tidak menenggelamkan daftar riwayat)*:
  1. **Total VC Terjual**: `X pcs` *(rincian: `Cash X • QRIS Y`)*
  2. **Total Omset**: `Rp ...` *(Owner: `Modal Rp ... • Laba Rp ... (+X%)` | Kasir: `Cash Rp ... • QRIS Rp ...`)*
  3. **Cash Laci & Status**: `Rp ...` *(status shift: `Klop` atau nominal selisih)*
  4. **Non-Tunai & Restok**: `QRIS Rp ...` *(rincian: `Restok Masuk X pcs • Rp ...`)*

### D. Menu Laporan (Internal Paket Data)
* Filter tanggal/rentang periode + filter kasir (Owner).
* **5 Blok Laporan Inti Bisnis Voucher / Paket Data**:
  1. **Performa per Operator / Provider** (qty, omset, HPP, kontribusi laba).
  2. **Analisis Arus Kas per Shift** (Pagi, Siang, Malam, Susulan: Cash vs QRIS).
  3. **Perputaran Stok (*Fast Moving* vs *Dead Stock* 14–30 hari)**.
  4. **Laporan Belanja Modal (Restok)** vs Omset Masuk.
  5. **Ekspor Cepat**: Salin Ringkasan WhatsApp & Unduh Excel/CSV.

### E. Menu Notifikasi (Audit Log Aktivitas)
* Rekam jejak otomatis dengan format standar `[Kategori] Pelaku → Detail Perubahan (Sebelum → Sesudah)`:
  * Tambah/Edit/Hide Produk, Tambah Stok, Revisi/Koreksi Stok (wajib isi *Alasan Koreksi* saat edit stok manual di luar Restok/Closing), Jual QRIS & Batal QRIS, Closing Shift, Jual Susulan, dan Alert Stok Kritis.
* Filter berdasarkan **Kategori Log** dan **Tanggal Harian** untuk telusur riwayat hari sebelumnya.

---

## 4. Tahapan Eksekusi Pembuatan
1. **Tahap 1 — Pondasi Terisolasi, Tombol ke-5 Owner, Beranda & Menu Produk**:
   * Tambah tombol kolom ke-5 **`Paket Data`** di `Pengaturan Owner (SDM & Karyawan)` (`BerandaView.tsx`) & Menu Owner PC (`SidebarPC.tsx`) dengan isolasi penuh dari aplikasi utama.
   * Bangun kerangka `PaketDataView` (6 menu sticky header, sinkron tema utama Light/Blue/Dark, layout responsif HP + Tablet Landscape).
   * Bangun **Beranda Paket Data** + **Menu Produk** (Manual, Import dari Voucher Lama, Massal Teks + AI Preview, Grid Pro vs Tabel Excel, Hide Nonaktif).
2. **Tahap 2 — Menu Stok Per Toko, QRIS Anti-Dobel, Closing Shift, Jual Susulan & Audit Notifikasi**:
   * Implementasi siklus lengkap Pagi (Stok Awal + Restok) → Siang/Malam (Jual Cepat QRIS + Batal QRIS, Opname Bersama dengan validasi rumus ketat, Lock Shift) → Jual Susulan Malam + Banner Besok Pagi + Audit Log Notifikasi lengkap.
3. **Tahap 3 — Menu Riwayat (4 KPI Padat) & Menu Laporan (5 Modul + Ekspor WA/CSV) + Uji Menyeluruh**:
   * Verifikasi rumus akuntansi *double-entry* (`Stok Awal + Masuk - Sisa Fisik = Cash + QRIS`, `Laba = Omset - Modal`), cek tampilan HP portrait & Tablet landscape, dan verifikasi `tsc` + build.

