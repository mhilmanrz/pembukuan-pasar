const pool = require('../config/db');
const { batchCondition, resolveBatchId, assertNotDataLama, sendError } = require('../utils/batch');

// GET /api/penjualan
const getAll = async (req, res) => {
  try {
    const { dari, sampai, status, batch_id } = req.query;
    let query = `SELECT pj.*, b.nomor AS batch_nomor, b.status AS batch_status
      FROM penjualan pj LEFT JOIN batch b ON b.id = pj.batch_id WHERE `;
    const conditions = [];
    const params = [];

    if (status === 'deleted') {
      conditions.push('pj.deleted_at IS NOT NULL');
    } else {
      conditions.push('pj.deleted_at IS NULL');
    }

    const batchCond = batchCondition('pj.batch_id', batch_id, params);
    if (batchCond) conditions.push(batchCond);

    if (dari && sampai) {
      conditions.push(`pj.tanggal BETWEEN $${params.length + 1} AND $${params.length + 2}`);
      params.push(dari, sampai);
    } else if (dari) {
      conditions.push(`pj.tanggal >= $${params.length + 1}`);
      params.push(dari);
    } else if (sampai) {
      conditions.push(`pj.tanggal <= $${params.length + 1}`);
      params.push(sampai);
    }

    query += conditions.join(' AND ');
    query += ' ORDER BY pj.tanggal DESC, pj.created_at DESC';
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) {
    sendError(res, err, 'Gagal mengambil data penjualan', 'Error getAll penjualan:');
  }
};

// GET /api/penjualan/:id
const getById = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `SELECT pj.*, b.nomor AS batch_nomor, b.status AS batch_status
       FROM penjualan pj LEFT JOIN batch b ON b.id = pj.batch_id
       WHERE pj.id = $1 AND pj.deleted_at IS NULL`, [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Data tidak ditemukan' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error getById penjualan:', err);
    res.status(500).json({ error: 'Gagal mengambil data penjualan' });
  }
};

// POST /api/penjualan
const create = async (req, res) => {
  try {
    const { tanggal, sesi, kg_terjual, total_uang, batch_id } = req.body;
    if (!tanggal || !sesi || !kg_terjual || total_uang === undefined) {
      return res.status(400).json({ error: 'Semua field wajib diisi' });
    }
    if (!['siang', 'malam'].includes(sesi)) {
      return res.status(400).json({ error: 'Sesi harus siang atau malam' });
    }
    if (parseFloat(kg_terjual) <= 0) return res.status(400).json({ error: 'Kg terjual harus lebih dari 0' });
    if (parseFloat(total_uang) < 0) return res.status(400).json({ error: 'Total uang tidak boleh negatif' });
    const batchId = await resolveBatchId(batch_id, undefined);
    const result = await pool.query(
      'INSERT INTO penjualan (tanggal, sesi, kg_terjual, total_uang, batch_id) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [tanggal, sesi, kg_terjual, total_uang, batchId]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    sendError(res, err, 'Gagal menambah penjualan', 'Error create penjualan:');
  }
};

// PUT /api/penjualan/:id
const update = async (req, res) => {
  try {
    const { id } = req.params;
    const { tanggal, sesi, kg_terjual, total_uang, batch_id } = req.body;
    if (sesi && !['siang', 'malam'].includes(sesi)) {
      return res.status(400).json({ error: 'Sesi harus siang atau malam' });
    }
    if (kg_terjual !== undefined && parseFloat(kg_terjual) <= 0) return res.status(400).json({ error: 'Kg terjual harus lebih dari 0' });
    if (total_uang !== undefined && parseFloat(total_uang) < 0) return res.status(400).json({ error: 'Total uang tidak boleh negatif' });
    const cur = await pool.query('SELECT batch_id FROM penjualan WHERE id = $1', [id]);
    if (cur.rows.length === 0) return res.status(404).json({ error: 'Data tidak ditemukan' });
    assertNotDataLama(cur.rows[0]);
    const batchId = await resolveBatchId(batch_id, cur.rows[0].batch_id);
    const result = await pool.query(
      'UPDATE penjualan SET tanggal=$1, sesi=$2, kg_terjual=$3, total_uang=$4, batch_id=$5 WHERE id=$6 RETURNING *',
      [tanggal, sesi, kg_terjual, total_uang, batchId, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Data tidak ditemukan' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    sendError(res, err, 'Gagal mengupdate penjualan', 'Error update penjualan:');
  }
};

// DELETE /api/penjualan/:id
const remove = async (req, res) => {
  try {
    const { id } = req.params;
    const cur = await pool.query('SELECT batch_id FROM penjualan WHERE id = $1', [id]);
    if (cur.rows.length === 0) return res.status(404).json({ error: 'Data tidak ditemukan' });
    assertNotDataLama(cur.rows[0]);
    const result = await pool.query('UPDATE penjualan SET deleted_at = NOW() WHERE id=$1 RETURNING *', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Data tidak ditemukan' });
    }
    res.json({ message: 'Data berhasil dipindahkan ke tempat sampah' });
  } catch (err) {
    sendError(res, err, 'Gagal menghapus penjualan', 'Error delete penjualan:');
  }
};

// PUT /api/penjualan/:id/restore
const restore = async (req, res) => {
  try {
    const { id } = req.params;
    const cur = await pool.query('SELECT batch_id FROM penjualan WHERE id = $1', [id]);
    if (cur.rows.length === 0) return res.status(404).json({ error: 'Data tidak ditemukan' });
    assertNotDataLama(cur.rows[0]);
    const result = await pool.query('UPDATE penjualan SET deleted_at = NULL WHERE id=$1 RETURNING *', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Data tidak ditemukan' });
    }
    res.json({ message: 'Data berhasil dipulihkan' });
  } catch (err) {
    sendError(res, err, 'Gagal memulihkan penjualan', 'Error restore penjualan:');
  }
};

module.exports = { getAll, getById, create, update, remove, restore };
