-- ==============================================================================
-- SKEMA DATABASE KHUSUS MODUL PAKET DATA — ALFAZA POS
-- Folder / Schema terpisah total: `paket_data`
-- Tidak tercampur dengan tabel utama (public.transactions, voucher_*, absensi, dll).
-- Jalankan 1x di Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==============================================================================

-- 1. BUAT SCHEMA KHUSUS (FOLDER DATABASE TERSENDIRI)
CREATE SCHEMA IF NOT EXISTS paket_data;

-- 2. HAK AKSES SCHEMA KE ROLE SUPABASE API (anon, authenticated, service_role)
GRANT USAGE ON SCHEMA paket_data TO anon, authenticated, service_role;

-- 3. TABEL MASTER PRODUK PAKET DATA PER TOKO
CREATE TABLE IF NOT EXISTS paket_data.products (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  user_id TEXT,
  name TEXT NOT NULL,
  operator TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Voucher',
  cost_price NUMERIC NOT NULL DEFAULT 0,
  selling_price NUMERIC NOT NULL DEFAULT 0,
  current_stock INTEGER NOT NULL DEFAULT 0,
  min_stock_level INTEGER NOT NULL DEFAULT 5,
  is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pd_products_store ON paket_data.products(store_id);
CREATE INDEX IF NOT EXISTS idx_pd_products_store_op ON paket_data.products(store_id, operator);

-- 4. TABEL SHIFT AKTIF / STATUS BUKA-TUTUP TOKO PER TOKO (1 BARIS PER STORE)
CREATE TABLE IF NOT EXISTS paket_data.active_shifts (
  store_id TEXT PRIMARY KEY,
  id TEXT NOT NULL,
  user_id TEXT,
  status TEXT NOT NULL DEFAULT 'OPEN',
  shift_number INTEGER NOT NULL DEFAULT 1,
  shift_name TEXT NOT NULL,
  date TEXT NOT NULL,
  opened_at TEXT NOT NULL,
  opened_by TEXT NOT NULL,
  initial_stocks JSONB NOT NULL DEFAULT '{}'::jsonb,
  incoming_stocks JSONB NOT NULL DEFAULT '{}'::jsonb,
  final_inputs JSONB NOT NULL DEFAULT '{}'::jsonb,
  closed_at TEXT,
  closing_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. TABEL RIWAYAT TAMBAH STOK / RESTOK MASUK
CREATE TABLE IF NOT EXISTS paket_data.stock_entries (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  user_id TEXT,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  operator TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 0,
  cost_price NUMERIC NOT NULL DEFAULT 0,
  total_cost NUMERIC NOT NULL DEFAULT 0,
  previous_stock INTEGER NOT NULL DEFAULT 0,
  new_stock INTEGER NOT NULL DEFAULT 0,
  cashier_name TEXT NOT NULL,
  note TEXT,
  date TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pd_stock_entries_store_date ON paket_data.stock_entries(store_id, date DESC);

-- 6. TABEL TRANSAKSI JUAL CEPAT QRIS & QRIS TRANSISI SHIFT 2
CREATE TABLE IF NOT EXISTS paket_data.qris_sales (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  user_id TEXT,
  shift_id TEXT NOT NULL,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  operator TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1,
  selling_price NUMERIC NOT NULL DEFAULT 0,
  cost_price NUMERIC NOT NULL DEFAULT 0,
  total_amount NUMERIC NOT NULL DEFAULT 0,
  total_cost NUMERIC NOT NULL DEFAULT 0,
  cashier_name TEXT NOT NULL,
  date TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pd_qris_store_date ON paket_data.qris_sales(store_id, date DESC);
CREATE INDEX IF NOT EXISTS idx_pd_qris_shift ON paket_data.qris_sales(store_id, shift_id);

-- 7. TABEL REKAP & SERAH TERIMA CLOSING SHIFT
CREATE TABLE IF NOT EXISTS paket_data.shift_closings (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  user_id TEXT,
  shift_number INTEGER NOT NULL DEFAULT 1,
  shift_name TEXT NOT NULL,
  date TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  cashier_from_name TEXT NOT NULL,
  cashier_to_name TEXT NOT NULL,
  total_initial_stock INTEGER NOT NULL DEFAULT 0,
  total_incoming_stock INTEGER NOT NULL DEFAULT 0,
  total_final_stock INTEGER NOT NULL DEFAULT 0,
  total_sold_pcs INTEGER NOT NULL DEFAULT 0,
  total_cash_pcs INTEGER NOT NULL DEFAULT 0,
  total_qris_pcs INTEGER NOT NULL DEFAULT 0,
  total_omset NUMERIC NOT NULL DEFAULT 0,
  total_modal_hpp NUMERIC NOT NULL DEFAULT 0,
  total_laba_bersih NUMERIC NOT NULL DEFAULT 0,
  qris_amount NUMERIC NOT NULL DEFAULT 0,
  cash_expected NUMERIC NOT NULL DEFAULT 0,
  cash_physical NUMERIC NOT NULL DEFAULT 0,
  cash_difference NUMERIC NOT NULL DEFAULT 0,
  is_locked BOOLEAN NOT NULL DEFAULT TRUE,
  note TEXT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pd_closings_store_date ON paket_data.shift_closings(store_id, date DESC);

-- 8. TABEL JUAL SUSULAN PASCA CLOSING
CREATE TABLE IF NOT EXISTS paket_data.after_closing_sales (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  user_id TEXT,
  closing_id TEXT,
  product_id TEXT NOT NULL,
  product_name TEXT NOT NULL,
  operator TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1,
  selling_price NUMERIC NOT NULL DEFAULT 0,
  cost_price NUMERIC NOT NULL DEFAULT 0,
  total_amount NUMERIC NOT NULL DEFAULT 0,
  total_cost NUMERIC NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL,
  cash_destination TEXT NOT NULL,
  cashier_name TEXT NOT NULL,
  date TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  acknowledged_by_morning_cashier BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pd_susulan_store_date ON paket_data.after_closing_sales(store_id, date DESC);

-- 9. TABEL AUDIT LOG AKTIVITAS & NOTIFIKASI
CREATE TABLE IF NOT EXISTS paket_data.audit_logs (
  id TEXT PRIMARY KEY,
  store_id TEXT NOT NULL,
  user_id TEXT,
  category TEXT NOT NULL,
  product_id TEXT,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  date TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pd_logs_store_date ON paket_data.audit_logs(store_id, date DESC);

-- 10. TABEL PENGATURAN KHUSUS PAKET DATA (LOGO PROVIDER CUSTOM & PENDING ABSEN)
CREATE TABLE IF NOT EXISTS paket_data.store_settings (
  store_id TEXT PRIMARY KEY,
  user_id TEXT,
  custom_logos JSONB NOT NULL DEFAULT '{}'::jsonb,
  pending_absen JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. BERI HAK AKSES KE SEMUA TABEL DALAM SCHEMA paket_data
GRANT ALL ON ALL TABLES IN SCHEMA paket_data TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA paket_data TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA paket_data GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA paket_data GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;

-- 12. AKTIFKAN ROW LEVEL SECURITY (RLS) + POLICY AKSES APLIKASI (MULTI-PERANGKAT KASIR & OWNER)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'products',
    'active_shifts',
    'stock_entries',
    'qris_sales',
    'shift_closings',
    'after_closing_sales',
    'audit_logs',
    'store_settings'
  ]
  LOOP
    EXECUTE format('ALTER TABLE paket_data.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "Allow all paket_data_%s" ON paket_data.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "Allow all paket_data_%s" ON paket_data.%I FOR ALL USING (true) WITH CHECK (true);',
      tbl,
      tbl
    );
  END LOOP;
END $$;

-- 13. AKTIFKAN REALTIME UNTUK SEMUA TABEL DI SCHEMA paket_data
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'products',
    'active_shifts',
    'stock_entries',
    'qris_sales',
    'shift_closings',
    'after_closing_sales',
    'audit_logs',
    'store_settings'
  ]
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'paket_data'
        AND tablename = tbl
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE paket_data.%I;', tbl);
    END IF;
  END LOOP;
END $$;

-- 14. EXPOSE SCHEMA `paket_data` KE POSTGREST API (OTOMATIS JIKA ROLE MENGIZINKAN)
DO $$
BEGIN
  EXECUTE 'ALTER ROLE authenticator SET pgrst.db_schemas = ''public, storage, graphql_public, paket_data'';';
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Jika schema paket_data belum muncul di Data API, tambahkan manual di Supabase Dashboard -> Settings -> Data API -> Exposed schemas.';
END $$;

-- 15. MUAT ULANG KONFIGURASI & CACHE SCHEMA POSTGREST
NOTIFY pgrst, 'reload config';
NOTIFY pgrst, 'reload schema';

