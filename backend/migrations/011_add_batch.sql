-- Migration: Sistem Batch
-- Description: Satu batch = satu "buku" untuk sekelompok stok (bisa beberapa pengirim).
--   Maksimal 2 batch aktif sekaligus (dicek di server).
--   Transaksi baru wajib punya batch_id. Transaksi lama (batch_id NULL) = "Data lama"
--   dan TIDAK diubah oleh migrasi ini: hanya tabel & kolom baru yang ditambahkan.

CREATE TABLE IF NOT EXISTS batch (
  id SERIAL PRIMARY KEY,
  nomor INTEGER UNIQUE NOT NULL,
  catatan TEXT,
  tanggal_buka DATE NOT NULL,
  tanggal_tutup DATE,
  status VARCHAR(10) NOT NULL DEFAULT 'aktif' CHECK (status IN ('aktif', 'tutup')),
  susut_kg NUMERIC(10,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT NOW()
);

ALTER TABLE barang_masuk   ADD COLUMN IF NOT EXISTS batch_id INTEGER REFERENCES batch(id);
ALTER TABLE penjualan      ADD COLUMN IF NOT EXISTS batch_id INTEGER REFERENCES batch(id);
ALTER TABLE hutang_piutang ADD COLUMN IF NOT EXISTS batch_id INTEGER REFERENCES batch(id);

CREATE INDEX IF NOT EXISTS idx_barang_masuk_batch   ON barang_masuk (batch_id);
CREATE INDEX IF NOT EXISTS idx_penjualan_batch      ON penjualan (batch_id);
CREATE INDEX IF NOT EXISTS idx_hutang_piutang_batch ON hutang_piutang (batch_id);
