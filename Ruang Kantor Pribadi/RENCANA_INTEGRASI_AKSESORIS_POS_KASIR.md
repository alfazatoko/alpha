# Rencana Integrasi Tombol Aksesoris ↔ POS Kasir, Laci Kasir & Riwayat Per Kategori

> Dokumen ini berisi rencana arsitektur dan alur kerja (**tanpa membuat kode terlebih dahulu**) sesuai kesepakatan desain agar pencatatan **POS Kasir**, **Form Transaksi**, **Laci Kasir**, dan **Rekap Kategori** berjalan rapi tanpa duplikasi omset.

---

## 1. Konsep Utama: Jembatan Form Transaksi ke POS Kasir

```mermaid
flowchart TD
    Owner["Pengaturan Owner: Hubungkan Aksesoris ke POS Kasir"]
    Owner -->|"OFF (Mode Manual)"| Manual["Input Sub-Kategori Manual -> Catat ke Transaksi Utama (Label: Aksesoris)"]
    Owner -->|"ON (Terhubung POS)"| SearchPOS["Cari Barang POS di Kotak Metode / Dana Masuk & Popup Aksesoris"]
    SearchPOS -->|"stok <= 0"| Lock["Tampil tapi Terkunci (STOK HABIS)"]
    SearchPOS -->|"stok > 0"| FormQty["Pilih Barang + Qty (- 1 +) + Cash / QRIS"]
    FormQty -->|"Simpan (Jembatan)"| SavePOS["Simpan 1x ke pos_transactions (Tanda: VIA FORM TRANSAKSI) + Kurangi Stok POS"]
    SavePOS --> Laci["Masuk Perhitungan Laci Kasir (Kategori: POS KASIR)"]
    SavePOS --> Laporan["Masuk Rekap Per Kategori & Riwayat (Kategori: POS KASIR)"]
```

### Aturan Inti
* **Tanpa Pencatatan Ganda di Transaksi Utama**: Ketika mode **`ON`**, Form Transaksi hanya bertindak sebagai **jembatan penghubung**. Penjualan produk POS **hanya tercatat di `pos_transactions`** (Riwayat & Laporan POS Kasir) dengan penanda **`VIA FORM TRANSAKSI`**, dan **tidak** membuat catatan transaksi ganda di tabel transaksi utama (`transactions`).
* **Stok Otomatis Berkurang**: Setiap penyimpanan otomatis mengurangi `stok` produk terkait pada `pos_products` (cache lokal maupun database Supabase).
* **Sinkron dengan Laci Kasir & Rekap Kategori**: Total penjualan POS Kasir (baik yang diinput langsung dari halaman POS Kasir maupun lewat jembatan Form Transaksi) tetap ikut terhitung ke **Laci Kasir** dan **Rekap Penjualan Per Kategori** dengan label **`POS KASIR`** sejajar dengan **`VOUCHER`**.

---

## 2. Pengaturan `ON / OFF` Khusus Mode Owner
* **Lokasi**: Di halaman Pengaturan/Akun khusus **Owner** (`src/views/AkunView.tsx`, di dalam `financialSettings` per-toko agar otomatis sinkron ke seluruh perangkat Kasir).
* **Opsi Pengaturan**:
  * **`Hubungkan Aksesoris ke Produk POS Kasir`: `ON` / `OFF`** *(hanya dapat diubah oleh Owner)*.
* **Perilaku Saat `OFF`**:
  * Tombol **Aksesoris** tetap membuka popup sub-kategori manual seperti sekarang, memakai label **`Aksesoris`**, dan tersimpan di transaksi utama seperti biasa.

---

## 3. Tampilan Pencarian POS Saat Mode `ON` (`src/components/TransactionForm.tsx`)

Pencarian produk POS (`pos_products`) muncul langsung di **2 tempat**:
1. **Kotak `Metode / Dana Masuk` di Form Transaksi**:
   * Menampilkan **kolom pencarian cepat barang POS** (cari berdasarkan nama barang atau barcode).
   * Hasil pencarian menampilkan **Nama Produk**, **Harga Jual**, **Sisa Stok**, dan status kunci **`STOK HABIS`** jika `stok <= 0`.
   * Setelah dipilih: tampil nama produk terpilih, pengatur **`Qty (- 1 +)`**, harga otomatis terisi ke `Nominal` (`harga × qty`), serta tombol **`CASH / LACI`** atau **`NON TUNAI / QRIS`** dan tombol **`PILIH`** untuk membuka popup lengkap.
2. **Popup `Pilih Jenis Aksesoris`**:
   * Tepat di bawah keterangan *"Silakan pilih sub-kategori aksesoris"* tersedia **kolom pencarian & daftar produk POS**.
   * Produk dengan **`stok <= 0`** tetap tampil agar kasir tahu barang terdaftar di sistem, namun **tombolnya dikunci (`disabled`)** dengan penanda **`STOK HABIS`**.
   * Tetap disediakan akses ke sub-kategori manual bila sewaktu-waktu ada transaksi aksesoris non-POS.
3. **Penyimpanan Jembatan (`Via Form Transaksi`)**:
   * Saat klik **SIMPAN**, sistem membuat record di **`pos_transactions`** (mencatat `items` termasuk `harga_modal` dan `qty`, `metodeBayar`, `kasir`, serta penanda **`VIA FORM TRANSAKSI`**), memotong `stok` di `pos_products`, memutar suara transaksi, lalu mereset form siap untuk transaksi berikutnya.

---

## 4. Aturan Laci Kasir & Rincian Laci (`src/App.tsx`, `src/views/BerandaView.tsx`, `src/components/KasSummary.tsx`)

1. **Rumus Saldo `Laci Kasir` Harian**:
   * Penjualan **POS Kasir metode `TUNAI`** pada hari berjalan (gabungan input dari halaman `PosKasirView` langsung **dan** dari jembatan `Via Form Transaksi`, menyesuaikan filter toko/kasir) otomatis **menambah total saldo `Laci Kasir`**.
   * Penjualan **POS Kasir metode `QRIS`** dicatat ke kelompok **Non Tunai (Kas Lainnya)** agar hitungan uang fisik di laci tidak tercampur nominal QRIS.
2. **Tampilan Modal Rincian Laci Kasir (`KasSummary.tsx`)**:
   * Di blok **KAS MASUK**, baris rincian menampilkan:
     * `Modal Tunai Kasir`
     * `Penjualan Digital`
     * `Total Admin Fee`
     * **`VOUCHER`** *(Penjualan Voucher Tunai)*
     * **`POS KASIR`** *(Penjualan POS Kasir Tunai — gabungan POS langsung & via Form Transaksi)*
   * **Aturan Teks Dinamis (`POS KASIR` vs `Aksesoris`)**:
     * Saat **terhubung ke POS (`ON`)** (atau ada transaksi POS Kasir): memakai kategori/teks **`POS KASIR`** (baris `Penjualan Aksesoris` hanya tampil jika memang ada transaksi Aksesoris manual bernilai > 0).
     * Saat **tidak terhubung ke POS (`OFF`)**: tetap memakai teks **`Penjualan Aksesoris`** seperti sekarang.

---

## 5. Halaman Riwayat & Penjualan Per Kategori (`src/views/RiwayatView.tsx` & `src/views/LaporanView.tsx`)

1. **`Rekap per Kategori` (`src/views/LaporanView.tsx`)**:
   * Menambahkan baris rekap kategori **`VOUCHER`** dan **`POS KASIR`** (menghitung total qty/transaksi & nominal penjualan POS Kasir pada rentang tanggal terpilih, lengkap dengan laba berdasarkan selisih harga jual dan `harga_modal`).
   * Jika mode terhubung POS **`ON`**: tampil **`POS KASIR`** (label `Aksesoris` hanya tampil bila terdapat transaksi historis/manual Aksesoris > 0 agar riwayat lama tetap terjaga).
   * Jika mode **`OFF`**: tetap memakai teks **`Aksesoris`**.
2. **Filter & Tampilan di `src/views/RiwayatView.tsx`**:
   * Daftar filter chip kategori disesuaikan agar memuat **`VOUCHER`** dan **`POS KASIR`** saat mode **`ON`**, serta tetap memakai **`Aksesoris`** saat mode **`OFF`**.
   * Saat filter **`POS KASIR`** dipilih di Riwayat, dapat langsung menampilkan daftar transaksi POS di rentang tanggal tersebut dengan badge penanda apakah transaksi berasal dari **`POS KASIR`** langsung atau **`VIA FORM TRANSAKSI`**.

---

## 6. Tahapan Implementasi Nanti & Poin Konfirmasi Akhir

1. **Tahap 1**: Tambah setting Owner **`Hubungkan Aksesoris ke Produk POS Kasir` (`ON / OFF`)** di `AkunView.tsx` + sinkronisasi `App.tsx`.
2. **Tahap 2**: Tambah kolom pencarian produk POS, kunci **`STOK HABIS`**, **`Qty (- 1 +)`**, pemotongan stok otomatis, dan jembatan simpan ke `pos_transactions` (`VIA FORM TRANSAKSI`) di `TransactionForm.tsx` & `PosKasirView.tsx` / `LaporanPosView.tsx`.
3. **Tahap 3**: Hubungkan penjualan POS Kasir (Tunai → Laci Kasir, QRIS → Kas Lainnya) dan perbarui tampilan rincian **`VOUCHER`** & **`POS KASIR`** di `BerandaView.tsx` & `KasSummary.tsx`.
4. **Tahap 4**: Selaraskan kategori **`VOUCHER`** & **`POS KASIR`** (serta fallback **`Aksesoris`** saat `OFF`) di `RiwayatView.tsx` & `LaporanView.tsx`, lalu uji coba lengkap (`tsc` & build).

### Konfirmasi Singkat Sebelum Memulai Kode
1. **Laci Kasir**: Setuju ya, hanya POS metode **TUNAI** yang menambah fisik **`Laci Kasir`**, sedangkan POS metode **QRIS** masuk ke **Non Tunai (Kas Lainnya)**?
2. **Riwayat POS di `RiwayatView.tsx`**: Saat chip filter **`POS KASIR`** diklik di halaman Riwayat, setuju langsung menampilkan daftar transaksi POS Kasir hari/tanggal terpilih lengkap dengan tanda **`VIA FORM TRANSAKSI`** vs **`POS KASIR`**?

