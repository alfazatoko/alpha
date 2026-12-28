# Rencana Final Arsitektur Dua Mode: Online (Pribadi) & Full Offline (Jualan + Lisensi)

> Dokumen ini sudah diperbarui dengan seluruh keputusan final yang disepakati (**rencana arsitektur — belum ada implementasi kode**). Semua celah keamanan, pemisahan data, cara uji `localhost`, dan alur rilis 2 APK sudah dikunci di rencana ini.

---

## 1. Kesepakatan Arsitektur Utama (1 Repo, 2 Edisi + 1 Panel Admin Web)

```mermaid
flowchart TD
    Repo["1 Repo & 1 Codebase Utama"] --> LocalDev["Mode Development (localhost:5175)"]
    LocalDev --> Switch["Switch Cepat: Online / Offline / Admin Lisensi"]

    Repo --> BuildOnline["Build 1: Edisi Pribadi (ONLINE)"]
    BuildOnline --> WebProd["Web: alfalia.web.app"]
    BuildOnline --> AdminURL["Admin: alfalia.web.app/adminlisensi (Whitelist Akun Google Kamu)"]
    BuildOnline --> ApkPribadi["APK Pribadi (appId: com.alfazacell.alpha)"]
    BuildOnline --> SupaTx["Database Transaksi Supabase Utama"]

    Repo --> BuildOffline["Build 2: Edisi Jualan (FULL OFFLINE)"]
    BuildOffline --> ApkJual["APK Jualan (appId & Nama Brand Terpisah)"]
    ApkJual --> Gate["Pintu Masuk: Kode Lisensi (1 HP = 1 Device ID)"]
    Gate --> LocalStore["Penyimpanan Lokal HP (IndexedDB + Backup/Restore File)"]
    Gate -. "Cek Status & Waktu Server Ringan" .-> SupaLic["Tabel / RPC Khusus Lisensi"]
```

---

## 2. Rincian Setiap Komponen yang Disepakati

### A. Panel Admin Lisensi (`https://alfalia.web.app/adminlisensi`)
* **Akses Eksklusif Akun Google Pemilik**:
  * Halaman hanya terbuka jika login menggunakan **email Google milikmu yang masuk whitelist Super Admin**.
  * Jika dibuka oleh email lain atau tanpa login, sistem menampilkan layar **Akses Ditolak / Harus Login Admin**.
  * Panel ini **hanya ada di build Web/Online** dan **tidak disertakan** di APK Jualan Offline.
* **Fitur Utama Admin Lisensi**:
  * **Buat Lisensi Baru**: pilih paket (*Trial*, *Bulanan*, *Tahunan*, *Beli Putus*), catat nama pembeli/toko, hasilkan kode lisensi siap salin/kirim ke WhatsApp.
  * **Blokir / Buka Blokir**: matikan atau aktifkan kembali akses aplikasi pembeli kapan saja.
  * **Perpanjang Masa Aktif**: tambah durasi sewa tanpa pembeli perlu instal ulang.
  * **Reset Device ID**: lepas ikatan `device_id` lama jika pembeli resmi ganti/rusak HP, supaya kode lisensi bisa dipakai di HP baru dan HP lama otomatis ditolak.
  * **Info Update APK (Opsional)**: mencatat versi APK Jualan terbaru bila ingin memunculkan pemberitahuan update di aplikasi pembeli.

### B. Pintu Masuk & Sistem Lisensi APK Jualan (Full Offline)
* **Tanpa Login Akun Google Cloud**:
  * Layar *ALPHA Cloud* (`GoogleAuthScreen`) **tidak dipakai** di versi Full Offline.
* **Urutan Masuk Pembeli**:
  1. **Layar Aktivasi Lisensi** *(hanya muncul jika belum aktif, terblokir, atau masa aktif habis)*:
     * Menampilkan **Device ID unik** perangkat tersebut + tombol salin.
     * Input **Kode Lisensi** -> validasi ke server.
  2. **Setup Toko Lokal** *(hanya saat pertama kali aktif)*:
     * Isi Nama Toko, Nama Owner, dan buat PIN Owner lokal.
  3. **Pemakaian Harian**:
     * Langsung ke layar **Pilih Owner / Kasir Lokal + PIN** (`LoginScreen`) lalu masuk ke Beranda & fitur kasir lengkap.
* **Keamanan & Antisipasi Celah Lisensi**:
  * **1 Lisensi = 1 Device ID**: saat pertama dipakai, kode otomatis mengunci `device_id` HP pertama; HP kedua otomatis ditolak.
  * **Grace Period (*Cek Berkala* 3–7 Hari)**: berjualan tetap jalan 100% offline setiap hari tanpa gangguan. Di latar belakang (saat HP terhubung internet), aplikasi mencocokkan status lisensi ke server. Jika status **Diblokir** atau melewati batas hari tanpa pernah cek online, aplikasi mengunci layar masuk.
  * **Anti-Akali Jam HP**: perhitungan masa berlaku memakai **waktu server** setiap sinkronisasi lisensi + menyimpan rekam waktu terakhir di HP agar mundurkan tanggal HP tetap terdeteksi.
  * **Data Toko Aman Saat Terblokir**: saat diblokir atau expired, hanya layar masuk yang dikunci — **data transaksi, produk, dan stok lokal pembeli tidak dihapus**, sehingga utuh kembali saat perpanjangan dibuka.
  * **Proteksi Database Pribadi**: akses cek lisensi dari APK Jualan dikunci ketat lewat *Row Level Security (RLS)* / *RPC khusus lisensi* agar APK pembeli **nol akses** ke tabel transaksi tokomu.

### C. Penyimpanan Lokal & Backup Mandiri (Versi Offline)
* **Database Lokal (`IndexedDB`) + Adapter Penyimpanan**:
  * Memisahkan jalur simpan/baca lewat `Storage Adapter`: mode `online` membaca/menulis ke Supabase, mode `offline` membaca/menulis penuh ke penyimpanan lokal perangkat.
* **Backup & Restore File Lokal**:
  * Menu **Export Backup (`.json`)** (bisa simpan ke HP atau Share ke WhatsApp/Google Drive pembeli) dan **Import Restore** agar data usaha pembeli aman saat ganti HP.
* **Fitur Cloud-Only Disembunyikan di Offline**:
  * Switch cabang real-time jarak jauh dan sinkronisasi cloud disembunyikan rapi di mode Offline agar tidak membingungkan pembeli.

### D. Cara Uji 2 Versi di `localhost` (`Jalankan_Alpha.bat`)
* **Tombol Switch Mode Khusus Development (`localhost:5175`)**:
  * Saat membuka `http://localhost:5175`, tersedia tombol **Switch Mode (`Online` ↔ `Offline`)** (atau parameter langsung `?mode=online` / `?mode=offline` serta jalur `/adminlisensi`).
  * Kamu bisa menguji tampilan Online pribadimu, tampilan Offline lengkap dengan gerbang lisensi, dan halaman Admin Lisensi dalam satu tempat.
  * **Keamanan Produksi**: tombol Switch Mode ini **hanya muncul di `localhost` (mode dev)** dan otomatis hilang di build produksi/APK asli.

### E. Alur Update Kode & Build 2 APK di GitHub Actions
* **Satu Sumber Kode**: revisi fitur kasir, nota print 58mm, voucher, laporan, atau perbaikan bug otomatis berlaku untuk kedua edisi.
* **2 Identitas Android Berbeda**: `appId` dan `appName` untuk **APK Pribadi** (`com.alfazacell.alpha`) dipisah dari **APK Jualan Offline**, sehingga keduanya bisa diinstal di satu HP secara bersamaan untuk testing.
* **Kontrol Rilis APK Jualan**: workflow GitHub Actions (`.github/workflows/master-deploy.yml`) tetap otomatis membangun web & APK Pribadi saat push ke `master`, sementara rilis **APK Jualan Offline** dapat dibangun berbarengan atau dipicu terpisah (*manual workflow / tag*) agar tidak mengganggu pembeli dengan update terlalu sering saat kamu sekadar revisi internal toko pribadimu.

---

## 3. Tahapan Eksekusi Saat Nanti Mulai Membangun Kode

1. **Tahap 1 — Struktur Config Mode & Switch `localhost`**
   * Menyiapkan sistem pembaca mode (`online` vs `offline`), identifikasi `localhost` mode switcher, serta rute `/adminlisensi`.
2. **Tahap 2 — Skema Tabel & Keamanan Lisensi + Panel `alfalia.web.app/adminlisensi`**
   * Menyiapkan tabel/RPC lisensi di Supabase dengan proteksi RLS ketat, whitelist email Google pemilik, dan halaman manajemen lisensi (Buat, Perpanjang, Blokir, Reset Device).
3. **Tahap 3 — Storage Adapter Lokal (`IndexedDB`) & Fitur Backup/Restore**
   * Membungkus operasi data (Transaksi, Stok/Voucher, Kasbon, Kontak, Pengaturan Toko, Riwayat, Absensi) agar mode Offline berjalan 100% lokal + menu Export/Import cadangan.
4. **Tahap 4 — Gerbang Aktivasi Lisensi, Device Binding & Alur Masuk Offline**
   * Membuat `Device ID` stabil, layar input kode lisensi, *grace period* + cek waktu server, lalu alur Setup Toko Lokal -> `LoginScreen` PIN tanpa Google Login.
5. **Tahap 5 — Konfigurasi Dual APK Build & Uji Lengkap**
   * Memisahkan `appId` / nama APK Online vs Offline di konfigurasi Capacitor & GitHub Actions, lalu menguji penuh Mode Online, Mode Offline (tanpa internet), blokir/reset device, dan panel `/adminlisensi`.

---

## 4. Yang Perlu Disiapkan Nanti Saat Mulai Tahap 1
1. **Nama Brand & `appId` APK Jualan** (misal nama aplikasi jualan & ID paket seperti `com.namabrand.pos`).
2. **Email Google Super Admin** yang diizinkan membuka `alfalia.web.app/adminlisensi`.
3. **Aturan Grace Period Offline** (rekomendasi awal: **7 hari** offline tanpa internet sebelum wajib verifikasi ulang singkat ke server).

