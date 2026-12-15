const pool = require('../config/db');
const { HttpError, sendError } = require('../utils/batch');

const MAX_AKTIF = 2;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Tanggal dikirim sebagai teks 'YYYY-MM-DD' supaya tidak bergeser karena zona waktu.
// Susut batch tertutup dihitung ulang dari transaksinya, supaya tetap benar kalau
// transaksi di batch itu diedit setelah ditutup. Kolom susut_kg hanya catatan saat tutup.
const SELECT_BATCH = `
  SELECT b.id, b.nomor, b.catatan, b.status, b.created_at,
    to_char(b.tanggal_buka, 'YYYY-MM-DD') AS tanggal_buka,
    to_char(b.tanggal_tutup, 'YYYY-MM-DD') AS tanggal_tutup,
    CASE WHEN b.status = 'tutup' THEN GREATEST(
        (SELECT COALESCE(SUM(kg), 0) FROM barang_masuk WHERE batch_id = b.id AND deleted_at IS NULL)
      - (SELECT COALESCE(SUM(kg_terjual), 0) FROM penjualan WHERE batch_id = b.id AND deleted_at IS NULL), 0)
    ELSE 0 END::float AS susut_kg
  FROM batch b
`;

// GET /api/batch — semua batch, terbaru dulu
const getAll = async (req, res) => {
  try {
    const { rows } = await pool.query(`${SELECT_BATCH} ORDER BY b.nomor DESC`);
    res.json(rows);
  } catch (err) {
    sendError(res, err, 'Gagal mengambil data batch', 'Error getAll batch:');
  }
};

// POST /api/batch/buka — buka batch baru (maks. 2 aktif)
const buka = async (req, res) => {
  const { tanggal_buka, catatan } = req.body;
  if (!tanggal_buka || !DATE_RE.test(tanggal_buka)) {
    return res.status(400).json({ error: 'Tanggal buka wajib diisi' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Kunci tabel supaya dua permintaan bersamaan tidak bisa melewati batas 2 batch aktif
    await client.query('LOCK TABLE batch IN SHARE ROW EXCLUSIVE MODE');

    const aktif = await client.query("SELECT COUNT(*)::int AS n FROM batch WHERE status = 'aktif'");
    if (aktif.rows[0].n >= MAX_AKTIF) {
      throw new HttpError(400, `Maksimal ${MAX_AKTIF} batch aktif. Tutup salah satu batch dulu.`);
    }

    const next = await client.query('SELECT COALESCE(MAX(nomor), 0) + 1 AS nomor FROM batch');
    const { rows } = await client.query(
      'INSERT INTO batch (nomor, tanggal_buka, catatan) VALUES ($1, $2, $3) RETURNING id',
      [next.rows[0].nomor, tanggal_buka, catatan?.trim() || null]
    );
    await client.query('COMMIT');

    const created = await pool.query(`${SELECT_BATCH} WHERE b.id = $1`, [rows[0].id]);
    res.status(201).json(created.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    sendError(res, err, 'Gagal membuka batch', 'Error buka batch:');
  } finally {
    client.release();
  }
};

// PUT /api/batch/:id/tutup — tutup batch; sisa stok di sistem dicatat sebagai susut
const tutup = async (req, res) => {
  const { id } = req.params;
  const { tanggal_tutup } = req.body;
  if (!tanggal_tutup || !DATE_RE.test(tanggal_tutup)) {
    return res.status(400).json({ error: 'Tanggal tutup wajib diisi' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cur = await client.query(
      "SELECT id, status, to_char(tanggal_buka, 'YYYY-MM-DD') AS tanggal_buka FROM batch WHERE id = $1 FOR UPDATE",
      [id]
    );
    if (cur.rows.length === 0) throw new HttpError(404, 'Batch tidak ditemukan');
    if (cur.rows[0].status !== 'aktif') throw new HttpError(400, 'Batch ini sudah ditutup');
    if (tanggal_tutup < cur.rows[0].tanggal_buka) {
      throw new HttpError(400, 'Tanggal tutup tidak boleh sebelum tanggal buka');
    }

    const sisa = await client.query(
      `SELECT
         (SELECT COALESCE(SUM(kg), 0) FROM barang_masuk WHERE batch_id = $1 AND deleted_at IS NULL)
       - (SELECT COALESCE(SUM(kg_terjual), 0) FROM penjualan WHERE batch_id = $1 AND deleted_at IS NULL)
         AS sisa`,
      [id]
    );
    const susut = Math.max(parseFloat(sisa.rows[0].sisa) || 0, 0);

    await client.query(
      "UPDATE batch SET status = 'tutup', tanggal_tutup = $1, susut_kg = $2 WHERE id = $3",
      [tanggal_tutup, susut, id]
    );
    await client.query('COMMIT');

    const updated = await pool.query(`${SELECT_BATCH} WHERE b.id = $1`, [id]);
    res.json(updated.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    sendError(res, err, 'Gagal menutup batch', 'Error tutup batch:');
  } finally {
    client.release();
  }
};

module.exports = { getAll, buka, tutup, MAX_AKTIF };
