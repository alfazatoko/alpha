# Rencana Arsitektur: Kelola Aset Per-Aplikasi, Dompet Owner (Non Tunai) & Ambil Tunai Owner

> [!IMPORTANT]
> Dokumen ini adalah **blueprint & roadmap bertahap** (dikerjakan satu per satu). Belum ada perubahan kode pada proyek sebelum setiap tahap Anda setujui.

---

## 1. Ringkasan Tujuan & Keputusan Utama

Sistem pembukuan **Aset Saldo** ditingkatkan dari sebelumnya **1 keranjang gabungan (`Aset Bank`)** menjadi **Sistem Multi-Dompet Harian (*Daily Multi-Wallet Ledger*)** yang mencerminkan kondisi riil aplikasi di HP kasir dan laci fisik konter:

| Keputusan | Aturan Disepakati |
|---|---|
| **Dompet Operasional Kasir** | Dipisah per channel aktif: **Bank UOB (`BANK`)**, **DANA (`ewallet`)**, **Flip (`BANK_2`)**, **Order Kuota (`PPOB`)**, dan **Sinergi Pulsa (`PPOB_2`)** jika aktif *(mengikuti Custom Label per toko)*. |
| **Dompet Owner (Non Tunai / Penampung)** | Kategori dompet baru khusus menampung aliran dana digital dari **Tarik Tunai Nasabah**, **Transaksi Non-Tunai (`[NON_TUNAI]` / QRIS)**, **Admin Potong Dalam (`[ADMIN_DALAM]`)**, dan **Split Non-Tunai** — agar tidak mengacaukan saldo operasional kasir. |
| **Ambil Tunai oleh Owner** | Fitur pemotongan langsung **Uang Tunai di Laci Kasir** saat Owner mengambil cash yang menumpuk, lengkap dengan **riwayat catatan pengambilan** (waktu, nominal, kasir, catatan). |
| **Hak Akses Pindah Saldo** | **Kasir** bisa melakukan **Pindah Saldo antar aplikasi** sendiri (contoh: `Bank UOB → Order Kuota Rp 500.000`). |
| **Siklus Saldo** | **Harian** *(dimulai dari Operan Saldo Shift / Tambah Saldo hari berjalan, 100% sinkron dengan Audit Shift yang sudah ada)*. |

### Fitur Tambahan Zero-Error (Sudah Disetujui Masuk Plan)
1. **Kolom Opsional "Biaya Admin Pindah Saldo" (Default Rp 0):**
   - Jika `Rp 0` (misal Flip gratis atau kode unik Order Kuota masuk penuh ke saldo): pengirim `-Nominal`, penerima `+Nominal`.
   - Jika ada biaya admin transfer antar bank (misal `Rp 2.500`): pengirim `-(Nominal + 2.500)`, penerima `+Nominal`, dan biaya admin pindah tercatat rapi di mutasi agar saldo pengirim & penerima tetap 100% cocok dengan HP saat closing.
2. **Riwayat Mutasi Per-Aplikasi (Kroscek 1 Klik):**
   - Klik kartu dompet mana saja (`Bank UOB`, `DANA`, `Flip`, `Order Kuota`, atau `Dompet Owner`) di halaman Kelola Aset maupun Beranda → langsung menampilkan daftar mutasi khusus aplikasi tersebut hari ini (`+Modal/Operan`, `+Pindah Masuk`, `-Pindah Keluar`, `-Transaksi Jual`).
3. **Indikator Sisa Saldo Live di Form Transaksi:**
   - Saat kasir memilih sumber transaksi (`Bank UOB`, `DANA`, `Flip`, `Order Kuota`), tampil badge **Sisa Saldo Sistem** aplikasi tersebut secara real-time.
   - Jika nominal transaksi melebihi sisa saldo sistem, muncul **peringatan lembut** *(tidak memblokir simpan, hanya mengingatkan jika ada isi/pindah saldo yang lupa dicatat atau salah pilih aplikasi)*.
4. **Tetap Memakai Tabel `transactions` (Zero-Touch SQL, Realtime & Offline-Ready):**
   - Mutasi saldo dicatat di tabel `transactions` berawalan `Isi ...` (`admin_fee = 0`) sehingga otomatis realtime antar HP, jalan di Offline Queue, dan 100% aman dari perhitungan Omzet/Laba SQL.
5. **Kompatibel Otomatis dengan Data Operan & Tambah Saldo Lama:**
   - Data lama `Isi Saldo Bank` & `Operan Saldo` yang sudah menyebut nama aplikasi (`BANK`, `UOB`, `DANA`, `FLIP`, `ORDER KUOTA`) otomatis masuk ke dompet masing-masing; data lama tanpa nama aplikasi otomatis masuk ke baris **Saldo Umum** agar Total Aset Bank tetap 100% klop.

---

## 2. Alur Aliran Uang (Double-Entry Architecture)

```mermaid
flowchart LR
    OwnerTopup["Owner / Operan Shift"] -->|"Tambah Saldo (Pilih App)"| WalletApp
    subgraph WalletApp["Dompet Operasional Kasir (Per-Aplikasi)"]
        UOB["Bank UOB (BANK)"]
        DANA["DANA (ewallet)"]
        FLIP["Flip (BANK_2)"]
        OK["Order Kuota (PPOB)"]
        SIN["Sinergi Pulsa (PPOB_2)"]
        UOB <-->|"Pindah Saldo (Kasir/Owner)"| OK
        UOB <-->|"Pindah Saldo"| DANA
        UOB <-->|"Pindah Saldo"| FLIP
    end

    WalletApp -->|"Transaksi Jual (Potong Modal Riil = Pokok + Fee)"| Pembeli["Pembeli / Nasabah"]
    Pembeli -->|"Bayar Cash (Pokok + Admin)"| Laci["Laci Kasir (Tunai Fisik)"]
    Laci -->|"Tarik Tunai Nasabah (-Cash)"| Pembeli
    Laci -->|"Ambil Tunai Owner (-Cash)"| OwnerCash["Setoran Tunai ke Owner (Tercatat di Riwayat)"]

    Pembeli -->|"Tarik Tunai / QRIS / Non-Tunai"| DompetOwner["Dompet Owner (Non Tunai / Penampung)"]
    DompetOwner -.->|"Opsional: Topup/Pindah ke App Kasir"| WalletApp
```

---

## 3. Rumus Matematika & Verifikasi Ganda (Zero-Error Accounting)

Seluruh rumus mengacu pada **Single Source of Truth** harian per toko/kasir:

### A. Saldo Per-Aplikasi Operasional Kasir (misal: `Bank UOB`, `DANA`, `Flip`, `Order Kuota`)
$$\text{Saldo Akhir App } X = \text{Modal/Operan Masuk } X + \text{Pindah Masuk } X - \text{Pindah Keluar } X - \text{Biaya Admin Pindah } X - \text{Total Modal Riil Transaksi } X$$

- **Total Aset Bank (Operasional Kasir):**
  $$\text{Total Aset Bank} = \text{Saldo UOB} + \text{Saldo DANA} + \text{Saldo Flip} + \text{Saldo Order Kuota} + \text{Saldo Sinergi} + \text{Saldo Umum (data lama)}$$
- **Contoh Cek Ganda (Pindah Saldo):**
  - Awal: `Bank UOB = Rp 2.000.000`, `Order Kuota = Rp 300.000` → **Total Aset Bank = Rp 2.300.000**
  - Kasir pindah `Rp 500.000` dari `Bank UOB` ke `Order Kuota` (biaya admin pindah `Rp 0`):
    - `Bank UOB` = `Rp 1.500.000`
    - `Order Kuota` = `Rp 800.000`
    - **Total Aset Bank** = `1.500.000 + 800.000` = **Rp 2.300.000** *(Selisih = Rp 0, Omzet & Laba tidak berubah ✅)*
  - Kasir transaksi `Order Kuota` (OVO `100.000`, Fee App `700`, Admin `2.000`):
    - `Order Kuota` berkurang `100.700` → sisa **Rp 699.300**
    - `Laci Kasir` bertambah `102.000` (`100.700 + 1.300`)
    - `Laba Bersih` = **Rp 1.300** ✅

### B. Dompet Owner (Non Tunai / Saldo Penampung)
$$\text{Saldo Dompet Owner} = \text{Tarik Tunai Masuk} + \text{Transaksi Non-Tunai (QRIS)} + \text{Admin Potong Dalam (Digital)} - \text{Pindah/Topup dari Dompet Owner ke App Kasir}$$

- **Rincian sumber dana yang masuk otomatis ke Dompet Owner:**
  1. **Tarik Tunai Nasabah** (QRIS, EDC/ATM, Transfer Bank, DANA, GoPay) → sebesar `nominal` masuk digital.
  2. **Transaksi Digital / Aksesoris `[NON_TUNAI]`** (bayar via QRIS/Transfer) → sebesar `modalRiil + adminBersih`.
  3. **Admin Potong Dalam (`[ADMIN_DALAM]`) pada Transaksi Transfer Digital** → sebesar `adminBersih`.
  4. **Split Payment (`2X BAYAR`)** → porsi `nonTunaiAmount` (tercatat pada transaksi penyesuaian).
  5. *(Opsional / Info Terpisah)* **Voucher QRIS** dari modul Voucher Fisik.
- **Tidak tercampur** dengan saldo operasional kasir (`Bank UOB`, `DANA`, `Flip`, `Order Kuota`), sehingga saldo HP kasir tetap 100% akurat!

### C. Laci Kasir (Tunai Fisik) & Ambil Tunai oleh Owner
$$\text{Saldo Laci Kasir} = (\text{Modal Tunai} + \text{Penjualan Digital Tunai} + \text{Aksesoris Tunai} + \text{Admin Tunai} + \text{Voucher Tunai}) - (\text{Tarik Tunai Nasabah} + \text{Diambil Owner})$$

- **Contoh Cek Ganda (Ambil Tunai Owner):**
  - Laci Kasir sebelum diambil = **Rp 5.000.000**
  - Owner ambil tunai **Rp 3.000.000** (catatan: *"Setor tunai siang oleh Owner"*):
    - **Sisa Uang di Laci Kasir** = `5.000.000 - 3.000.000` = **Rp 2.000.000** ✅
    - **Riwayat Ambil Tunai Owner** mencatat: `Rp 3.000.000` (jam, tanggal, kasir jaga, catatan).
    - **Total Uang Tunai Hari Ini** = `Sisa Laci (Rp 2.000.000) + Diambil Owner (Rp 3.000.000) = Rp 5.000.000` *(tetap seimbang 100%, tidak mengurangi Laba/Omzet!)* ✅

---

## 4. Arsitektur Data & Keamanan Database (Zero-Touch SQL Strategy)

> [!TIP]
> Seluruh fitur baru tetap disimpan di tabel `transactions` yang sudah ada dengan **awalan kategori `Isi ...`** dan `admin_fee = 0`. Karena semua fungsi SQL Supabase (`supabase_profit_transaksi.sql` & `supabase_laporan_singkron.sql`) sudah mengecualikan `LOWER(kategori) LIKE 'isi%'`, maka **Omzet, Jumlah Transaksi, dan Laba SQL 100% aman tanpa risiko rusak**, sekaligus otomatis mendapat **Realtime Sync antar HP** dan **Offline Queue**!

| Jenis Mutasi | `kategori` di Database | Tag Teknis di `keterangan` | Label Tampilan UI |
|---|---|---|---|
| **Tambah Saldo Aplikasi** | `Isi Saldo Bank` | `[CH:BANK]` / `[CH:ewallet]` / `[CH:BANK_2]` / `[CH:PPOB]` / `[CH:PPOB_2]` | `Tambah Saldo • Bank UOB` |
| **Pindah Saldo Antar Aplikasi** | `Isi Pindah Saldo` | `[PINDAH:BANK->PPOB]` *(opsional `[ADMIN_PINDAH:2500]`)* | `Pindah Saldo • Bank UOB → Order Kuota` |
| **Ambil Uang Tunai Owner** | `Isi Ambil Tunai Owner` | `[AMBIL_OWNER]` | `Diambil Owner (Tunai)` |
| **Tambah Modal Tunai Laci** | `Isi Modal Tunai Kasir` | *(tetap seperti sekarang)* | `Modal Tunai Kasir` |
| **Operan Shift (Diterima)** | `Isi Saldo Bank` | Otomatis diberi tag `[CH:...]` sesuai nama aplikasi di item operan | `Operan Saldo • [Nama App]` |

*Kompatibilitas data lama:* Transaksi `Isi Saldo Bank` lama yang keterangannya sudah berisi nama aplikasi (`BANK`, `UOB`, `DANA`, `FLIP`, `ORDER KUOTA`) otomatis dikenali masuk ke dompet masing-masing. Jika ada data lama tanpa nama aplikasi, masuk ke baris **Saldo Umum** agar Total Aset Bank tetap 100% sama.

---

## 5. Rancangan Tampilan & Fitur Baru

### 5.1 Halaman **Kelola Aset** (`src/views/IsiSaldoView.tsx`)
1. **Ringkasan Kartu Dompet Live (Bagian Atas):**
   - **Grid Kartu Dompet Operasional** (Bank UOB, DANA, Flip, Order Kuota, + Sinergi jika aktif): menampilkan **Sisa Saldo Sistem** masing-masing secara real-time. Klik kartu mana saja → buka **Popup Riwayat Mutasi Khusus Aplikasi** tersebut (masuk, pindah, keluar transaksi).
   - **Kartu Dompet Owner (Non Tunai / Penampung):** menampilkan total dana penampung hari ini + rincian sumber (Tarik Tunai, QRIS/Non-Tunai, Admin Dalam).
   - **Kartu Laci Kasir & Diambil Owner:** menampilkan Sisa Cash di Laci + Total Cash yang sudah diambil Owner hari ini.
2. **3 Tab Aksi Utama (Bersih & Cepat di HP maupun PC):**
   - **Tab 1 — Tambah Saldo:** Pilih tujuan (`Bank UOB`, `DANA`, `Flip`, `Order Kuota`, atau `Modal Tunai Laci`), isi nominal & catatan → langsung masuk ke dompet pilihan.
   - **Tab 2 — Pindah Saldo (Kasir & Owner):** Pilih **Dari Aplikasi** (tampil sisa saldonya) → **Ke Aplikasi** (tampil sisa saldonya) + Nominal + kolom opsional **Biaya Admin Pindah** (default `0`). *(Mendukung juga pindah dari `Dompet Owner` → aplikasi kasir jika Owner topup dari saldo penampung).*
   - **Tab 3 — Ambil Tunai Owner:** Tampil **Sisa Uang Tunai Laci saat ini**, input **Nominal yang Diambil Owner**, catatan (misal *"Setoran Siang"*), preview **Sisa Laci Setelah Diambil**, serta **Daftar Riwayat Pengambilan Tunai Hari Ini** di bawahnya.

### 5.2 **Beranda Utama** (`src/views/BerandaView.tsx`)
- Kartu **Aset Bank** tetap menampilkan Total Gabungan, dan dapat diklik untuk memunculkan **Popup Ringkas Saldo Per-Aplikasi + Dompet Owner (Non Tunai)** (seperti popup rincian Admin Fee yang sudah ada).
- Popup **Rincian Laci (`KasSummary.tsx`)** menambahkan baris **"Diambil Owner (Setor Tunai)"** pada bagian **KAS KELUAR** sehingga kasir & owner langsung tahu kenapa sisa cash di laci berkurang.

### 5.3 **Closing & Deteksi Selisih Per-Aplikasi** (`src/components/SaldoRealClosingModal.tsx` & `src/views/LaporanView.tsx`)
- Saat modal **Update Saldo Closing** dibuka, baris-baris aplikasi aktif (`Bank UOB`, `DANA`, `Flip`, `Order Kuota`) langsung otomatis disiapkan beserta kolom **Saldo Sistem** di samping input **Saldo Real HP**.
- Begitu kasir mengetik angka Saldo Real HP pada tiap baris, langsung muncul status warna per aplikasi:
  - `KLOP ✅` (selisih Rp 0)
  - `KURANG -Rp 100.000 ❌` *(langsung tahu aplikasi mana yang lupa dicatat!)*
  - `LEBIH +Rp 50.000 ⚠️` *(langsung tahu aplikasi mana yang kelebihan/dobel catat!)*
- Saat **Operkan Saldo ke Shift Berikutnya** diklik & dikonfirmasi oleh kasir shift selanjutnya, setiap item langsung otomatis mengisi **Saldo Awal Per-Aplikasi** kasir baru!

---

## 6. Roadmap Pengerjaan Bertahap (Dikerjakan Satu per Satu)

Kita bagi menjadi **6 tahap terukur** agar setiap tahap bisa langsung diuji dan diverifikasi (*zero-error*) sebelum lanjut ke tahap berikutnya:

| Tahap | Fokus Pengerjaan | File Utama | Hasil yang Bisa Langsung Diuji |
|---|---|---|---|
| **Tahap 1** | **Pondasi Mesin Hitung Multi-Dompet** | `src/lib/categoryHelper.ts` | Helper `calculateWalletBalances(transactions, customLabels)` yang menghitung saldo per aplikasi (`BANK`, `ewallet`, `BANK_2`, `PPOB`, `PPOB_2`, `UMUM`), `Dompet Owner (Non Tunai)`, `Ambil Tunai Owner`, dan `Sisa Laci Kasir` + pembersihan tag teknis baru (`[CH:...]`, `[PINDAH:...]`, `[AMBIL_OWNER]`). |
| **Tahap 2** | **Upgrade Halaman Kelola Aset (Tambah Saldo per App & Pindah Saldo Antar App)** | `src/views/IsiSaldoView.tsx`, `src/App.tsx` | Kartu saldo live per aplikasi di Kelola Aset, Tab **Tambah Saldo** (wajib pilih aplikasi), dan Tab **Pindah Saldo** antar aplikasi (bisa dipakai kasir sendiri) + pemetaan otomatis saat **Terima Operan Shift**. |
| **Tahap 3** | **Fitur Ambil Tunai Owner + Riwayat Pengambilan** | `src/views/IsiSaldoView.tsx`, `src/components/KasSummary.tsx`, `src/App.tsx`, `src/views/BerandaView.tsx`, `src/views/LaporanView.tsx`, `src/views/RiwayatView.tsx` | Tab **Ambil Tunai Owner**, pemotongan otomatis **Laci Kasir**, daftar riwayat pengambilan tunai owner, dan baris khusus `Diambil Owner` di Rincian Laci & Tab Mutasi Saldo Riwayat. |
| **Tahap 4** | **Dompet Owner (Non Tunai / Saldo Penampung)** | `src/views/BerandaView.tsx`, `src/views/LaporanView.tsx`, `src/views/IsiSaldoView.tsx` | Kartu & popup rincian **Dompet Owner (Non Tunai)** (Tarik Tunai, QRIS/Non-Tunai, Admin Dalam, Split), serta opsi pindah saldo dari Dompet Owner ke aplikasi operasional kasir jika diperlukan. |
| **Tahap 5** | **Closing & Kroscek Selisih Per-Aplikasi** | `src/components/SaldoRealClosingModal.tsx`, `src/views/LaporanView.tsx` | Auto-prepopulate 4 aplikasi aktif, indikator selisih **per aplikasi** (`KLOP` / `KURANG` / `LEBIH`), dan rincian per aplikasi di pesan Closing WhatsApp & PDF. |
| **Tahap 6** | **Kroscek Cepat & Indikator Live di Form Kasir** | `src/components/TransactionForm.tsx`, `src/views/IsiSaldoView.tsx`, `src/views/BerandaView.tsx` | Popup **Mutasi Khusus per Aplikasi** saat kartu dompet diklik, serta badge **Sisa Saldo Live** (dan peringatan halus bila saldo kurang) saat kasir memilih aplikasi di Form Transaksi. |

---

## 7. Usulan Tambahan untuk Pertimbangan Anda (Mohon Konfirmasi Nanti Sebelum Eksekusi)

Sebelum mulai mengeksekusi **Tahap 1**, tinggal **3 poin kecil** ini untuk dikonfirmasi:

1. **Keamanan Tombol "Ambil Tunai Owner":**
   - Apakah pencatatan **Ambil Tunai Owner** boleh diinput oleh **Kasir & Owner**, atau **harus memasukkan PIN Owner** dulu (atau khusus akun Owner saja) supaya tidak disalahgunakan?
2. **Fitur "Setor Tunai Laci → Bank UOB / Aplikasi" (Opsional):**
   - Apakah di tab **Pindah Saldo** mau kita izinkan juga opsi **`Laci Kasir (Tunai) → Bank UOB / DANA`**? *(Efek: Laci Kasir `-X`, Bank UOB `+X`, total aset likuid tetap!)*
3. **Cek Detail Tarik Tunai Potong Dalam (`[ADMIN_DALAM]`):**
   - Pada kode saat ini, saat nasabah Tarik Tunai `[ADMIN_DALAM]` (misal nasabah transfer `Rp 505.000`, admin `Rp 5.000`), `t.nominal` tersimpan `505.000`, dan di Laci Kasir terpotong `505.000` (padahal secara fisik kasir hanya menyerahkan cash `500.000` ke nasabah). Apakah nanti sekalian kita audit/verifikasi bersama saat **Tahap 4**, atau biarkan sesuai kebiasaan input kasir Anda saat ini?

