const pool = require('../config/db');

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/**
 * Bangun kondisi SQL untuk filter batch dari query string `batch_id`.
 *   undefined / ''  → tanpa filter (semua data, termasuk data lama)
 *   'lama'          → hanya data lama (sebelum sistem batch, batch_id NULL)
 *   'aktif'         → gabungan semua batch yang masih aktif
 *   angka (id)      → satu batch
 * `col` adalah nama kolom lengkap, mis. 'bm.batch_id'. Parameter ditambahkan ke `params`.
 */
function batchCondition(col, batchId, params) {
  if (batchId === undefined || batchId === null || batchId === '') return null;
  if (batchId === 'lama') return `${col} IS NULL`;
  if (batchId === 'aktif') return `${col} IN (SELECT id FROM batch WHERE status = 'aktif')`;
  const id = Number(batchId);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'batch_id tidak valid');
  params.push(id);
  return `${col} = $${params.length}`;
}

/**
 * Tentukan batch_id final untuk transaksi yang dibuat atau diubah.
 *  - Transaksi baru: batch_id wajib dan batch harus aktif.
 *  - Edit: batch boleh tetap (meski sudah ditutup); pindah batch hanya ke batch aktif.
 */
async function resolveBatchId(requested, currentBatchId, db = pool) {
  const isCreate = currentBatchId === undefined;
  if (requested === undefined || requested === null || requested === '') {
    if (isCreate) throw new HttpError(400, 'Pilih batch terlebih dahulu');
    return currentBatchId;
  }
  const id = Number(requested);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'batch_id tidak valid');
  if (!isCreate && id === currentBatchId) return id;

  const { rows } = await db.query('SELECT status FROM batch WHERE id = $1', [id]);
  if (rows.length === 0) throw new HttpError(400, 'Batch tidak ditemukan');
  if (rows[0].status !== 'aktif') {
    throw new HttpError(400, 'Batch sudah ditutup. Transaksi hanya bisa dicatat atau dipindah ke batch aktif.');
  }
  return id;
}

/** Data lama (sebelum sistem batch) hanya boleh dilihat. */
function assertNotDataLama(row) {
  if (row.batch_id === null) {
    throw new HttpError(403, 'Data lama (sebelum sistem batch) hanya bisa dilihat');
  }
}

/** Kirim respons error: HttpError pakai status-nya, lainnya 500 dengan pesan umum. */
function sendError(res, err, fallbackMessage, logLabel) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  console.error(logLabel || fallbackMessage, err);
  return res.status(500).json({ error: fallbackMessage });
}

module.exports = { HttpError, batchCondition, resolveBatchId, assertNotDataLama, sendError };
