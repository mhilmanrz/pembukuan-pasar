const pool = require('../config/db');
const { batchCondition, sendError } = require('../utils/batch');

/**
 * Mode batch laporan: GET /api/laporan?batch_id=<id|aktif>[&dari=&sampai=]
 * - Filter tanggal (dari/sampai) hanya menyaring omzet, modal, dan kas.
 * - Sisa stok, piutang, dan hutang ke pengirim selalu untuk seluruh batch.
 * - Batch yang sudah ditutup: sisa stok = 0 (sisa dicatat sebagai susut).
 */
const getLaporanBatch = async (req, res) => {
  const { batch_id, dari, sampai } = req.query;
  const params = [];
  const cond = (col) => batchCondition(col, batch_id, params);
  const bmB = cond('bm.batch_id');
  const pjB = cond('pj.batch_id');
  const hpB = cond('hp.batch_id');
  const bB = cond('b.id');

  const dateCond = (col) => {
    const parts = [];
    if (dari) { params.push(dari); parts.push(`${col} >= $${params.length}`); }
    if (sampai) { params.push(sampai); parts.push(`${col} <= $${params.length}`); }
    return parts.length ? parts.join(' AND ') : 'TRUE';
  };
  const bmD = dateCond('bm.tanggal');
  const pjD = dateCond('pj.tanggal');
  const hpD = dateCond('hp.tanggal');
  const payD = dateCond('p.tanggal_bayar');

  const query = `
    SELECT
      (SELECT COALESCE(SUM(bm.kg), 0) FROM barang_masuk bm WHERE bm.deleted_at IS NULL AND ${bmB}) AS kg_masuk,
      (SELECT COALESCE(SUM(bm.harga), 0) FROM barang_masuk bm WHERE bm.deleted_at IS NULL AND ${bmB}) AS modal_total,
      (SELECT COALESCE(SUM(bm.harga), 0) FROM barang_masuk bm WHERE bm.deleted_at IS NULL AND ${bmB} AND ${bmD}) AS modal,
      (SELECT COALESCE(SUM(pbm.jumlah_bayar), 0) FROM pembayaran_barang_masuk pbm
         JOIN barang_masuk bm ON bm.id = pbm.barang_masuk_id
         WHERE bm.deleted_at IS NULL AND ${bmB}) AS dibayar_bm,
      (SELECT COALESCE(SUM(pj.kg_terjual), 0) FROM penjualan pj WHERE pj.deleted_at IS NULL AND ${pjB}) AS kg_terjual,
      (SELECT COALESCE(SUM(pj.total_uang), 0) FROM penjualan pj WHERE pj.deleted_at IS NULL AND ${pjB}) AS uang_pj_total,
      (SELECT COALESCE(SUM(pj.total_uang), 0) FROM penjualan pj WHERE pj.deleted_at IS NULL AND ${pjB} AND ${pjD}) AS uang_pj,
      (SELECT COALESCE(SUM(hp.jumlah_total), 0) FROM hutang_piutang hp
         WHERE hp.deleted_at IS NULL AND hp.tipe = 'piutang' AND ${hpB}) AS piutang_total,
      (SELECT COALESCE(SUM(hp.jumlah_total), 0) FROM hutang_piutang hp
         WHERE hp.deleted_at IS NULL AND hp.tipe = 'piutang' AND ${hpB} AND ${hpD}) AS piutang,
      (SELECT COALESCE(SUM(hp.kg), 0) FROM hutang_piutang hp
         WHERE hp.deleted_at IS NULL AND hp.tipe = 'piutang' AND ${hpB}) AS kg_piutang,
      (SELECT COALESCE(SUM(p.jumlah_bayar), 0) FROM pembayaran p
         JOIN hutang_piutang hp ON hp.id = p.hutang_piutang_id
         WHERE hp.deleted_at IS NULL AND hp.tipe = 'piutang' AND ${hpB}) AS dibayar_piutang_total,
      (SELECT COALESCE(SUM(p.jumlah_bayar), 0) FROM pembayaran p
         JOIN hutang_piutang hp ON hp.id = p.hutang_piutang_id
         WHERE hp.deleted_at IS NULL AND hp.tipe = 'piutang' AND ${hpB} AND ${payD}) AS dibayar_piutang,
      (SELECT COALESCE(SUM(GREATEST(
          COALESCE((SELECT SUM(bm.kg) FROM barang_masuk bm WHERE bm.batch_id = b.id AND bm.deleted_at IS NULL), 0)
        - COALESCE((SELECT SUM(pj.kg_terjual) FROM penjualan pj WHERE pj.batch_id = b.id AND pj.deleted_at IS NULL), 0)
        , 0)), 0) FROM batch b WHERE b.status = 'tutup' AND ${bB}) AS susut_kg
  `;
  const { rows } = await pool.query(query, params);
  const r = Object.fromEntries(Object.entries(rows[0]).map(([k, v]) => [k, parseFloat(v)]));

  const omzet = r.uang_pj + r.piutang;
  const omzetTotal = r.uang_pj_total + r.piutang_total;
  res.json({
    mode: 'batch',
    sisa_stok_kg: r.kg_masuk - r.kg_terjual - r.susut_kg,
    omzet,
    modal: r.modal,
    keuntungan: omzet - r.modal,
    kas_diterima: r.uang_pj + r.dibayar_piutang,
    piutang_belum_tertagih: r.piutang_total - r.dibayar_piutang_total,
    hutang_belum_dibayar: r.modal_total - r.dibayar_bm,
    kg_masuk: r.kg_masuk,
    kg_terjual: r.kg_terjual,
    kg_piutang: r.kg_piutang,
    susut_kg: r.susut_kg,
    omzet_total: omzetTotal,
    modal_total: r.modal_total,
    keuntungan_total: omzetTotal - r.modal_total,
  });
};

// GET /api/laporan?dari=YYYY-MM-DD&sampai=YYYY-MM-DD
const getLaporan = async (req, res) => {
  try {
    if (req.query.batch_id !== undefined && req.query.batch_id !== '') {
      return await getLaporanBatch(req, res);
    }
    const { dari, sampai } = req.query;
    
    // Build date filter conditions
    let dateFilterBM = '';
    let dateFilterPJ = '';
    let dateFilterHP = '';
    const paramsBM = [];
    const paramsPJ = [];
    const paramsHP = [];
    
    if (dari && sampai) {
      dateFilterBM = 'WHERE deleted_at IS NULL AND tanggal BETWEEN $1 AND $2';
      paramsBM.push(dari, sampai);
      dateFilterPJ = 'WHERE deleted_at IS NULL AND tanggal BETWEEN $1 AND $2';
      paramsPJ.push(dari, sampai);
      dateFilterHP = 'WHERE deleted_at IS NULL AND tanggal BETWEEN $1 AND $2';
      paramsHP.push(dari, sampai);
    } else if (dari) {
      dateFilterBM = 'WHERE deleted_at IS NULL AND tanggal >= $1';
      paramsBM.push(dari);
      dateFilterPJ = 'WHERE deleted_at IS NULL AND tanggal >= $1';
      paramsPJ.push(dari);
      dateFilterHP = 'WHERE deleted_at IS NULL AND tanggal >= $1';
      paramsHP.push(dari);
    } else if (sampai) {
      dateFilterBM = 'WHERE deleted_at IS NULL AND tanggal <= $1';
      paramsBM.push(sampai);
      dateFilterPJ = 'WHERE deleted_at IS NULL AND tanggal <= $1';
      paramsPJ.push(sampai);
      dateFilterHP = 'WHERE deleted_at IS NULL AND tanggal <= $1';
      paramsHP.push(sampai);
    } else {
      dateFilterBM = 'WHERE deleted_at IS NULL';
      dateFilterPJ = 'WHERE deleted_at IS NULL';
      dateFilterHP = 'WHERE deleted_at IS NULL';
    }

    // Total kg barang masuk & total harga (modal)
    const totalBarangMasuk = await pool.query(
      `SELECT COALESCE(SUM(kg), 0) AS total, COALESCE(SUM(harga), 0) AS total_harga FROM barang_masuk ${dateFilterBM}`, paramsBM
    );

    // Total kg terjual
    const totalKgTerjual = await pool.query(
      `SELECT COALESCE(SUM(kg_terjual), 0) AS total FROM penjualan ${dateFilterPJ}`, paramsPJ
    );

    // Total uang penjualan
    const totalUangPenjualan = await pool.query(
      `SELECT COALESCE(SUM(total_uang), 0) AS total FROM penjualan ${dateFilterPJ}`, paramsPJ
    );

    // Hutang (kg & jumlah_total)
    const hutangData = await pool.query(
      `SELECT COALESCE(SUM(kg), 0) AS total_kg, COALESCE(SUM(jumlah_total), 0) AS total_jumlah 
       FROM hutang_piutang ${dateFilterHP ? dateFilterHP + " AND tipe='hutang'" : "WHERE tipe='hutang'"}`,
      paramsHP
    );

    // Piutang (kg & jumlah_total)
    const piutangData = await pool.query(
      `SELECT COALESCE(SUM(kg), 0) AS total_kg, COALESCE(SUM(jumlah_total), 0) AS total_jumlah 
       FROM hutang_piutang ${dateFilterHP ? dateFilterHP + " AND tipe='piutang'" : "WHERE tipe='piutang'"}`,
      paramsHP
    );

    // Total pembayaran terkait piutang (dalam rentang tanggal hutang_piutang)
    const pembayaranPiutang = await pool.query(
      `SELECT COALESCE(SUM(p.jumlah_bayar), 0) AS total 
       FROM pembayaran p 
       JOIN hutang_piutang hp ON p.hutang_piutang_id = hp.id 
       WHERE hp.tipe = 'piutang' AND hp.deleted_at IS NULL${dari && sampai ? ' AND hp.tanggal BETWEEN $1 AND $2' : dari ? ' AND hp.tanggal >= $1' : sampai ? ' AND hp.tanggal <= $1' : ''}`,
      dari && sampai ? [dari, sampai] : dari ? [dari] : sampai ? [sampai] : []
    );

    // Total pembayaran terkait hutang
    const pembayaranHutang = await pool.query(
      `SELECT COALESCE(SUM(p.jumlah_bayar), 0) AS total 
       FROM pembayaran p 
       JOIN hutang_piutang hp ON p.hutang_piutang_id = hp.id 
       WHERE hp.tipe = 'hutang' AND hp.deleted_at IS NULL${dari && sampai ? ' AND hp.tanggal BETWEEN $1 AND $2' : dari ? ' AND hp.tanggal >= $1' : sampai ? ' AND hp.tanggal <= $1' : ''}`,
      dari && sampai ? [dari, sampai] : dari ? [dari] : sampai ? [sampai] : []
    );

    // Total pembayaran terkait barang masuk (cicilan modal)
    const pembayaranBM = await pool.query(
      `SELECT COALESCE(SUM(pbm.jumlah_bayar), 0) AS total 
       FROM pembayaran_barang_masuk pbm 
       JOIN barang_masuk bm ON pbm.barang_masuk_id = bm.id 
       WHERE bm.deleted_at IS NULL${dari && sampai ? ' AND bm.tanggal BETWEEN $1 AND $2' : dari ? ' AND bm.tanggal >= $1' : sampai ? ' AND bm.tanggal <= $1' : ''}`,
      dari && sampai ? [dari, sampai] : dari ? [dari] : sampai ? [sampai] : []
    );

    const kgBarangMasuk = parseFloat(totalBarangMasuk.rows[0].total);
    const totalHargaBarangMasuk = parseFloat(totalBarangMasuk.rows[0].total_harga);
    const kgHutang = parseFloat(hutangData.rows[0].total_kg);
    const kgTerjual = parseFloat(totalKgTerjual.rows[0].total);
    const kgPiutang = parseFloat(piutangData.rows[0].total_kg);
    const uangPenjualan = parseFloat(totalUangPenjualan.rows[0].total);
    const jumlahPiutang = parseFloat(piutangData.rows[0].total_jumlah);
    const jumlahHutang = parseFloat(hutangData.rows[0].total_jumlah);
    const dibayarPiutang = parseFloat(pembayaranPiutang.rows[0].total);
    const dibayarHutang = parseFloat(pembayaranHutang.rows[0].total);
    const dibayarBM = parseFloat(pembayaranBM.rows[0].total);

    // Formulas from spec
    // kgPiutang is just a note, doesn't reduce stock
    const sisaStok = (kgBarangMasuk + kgHutang) - kgTerjual;
    const omzet = uangPenjualan + jumlahPiutang;
    const modal = totalHargaBarangMasuk;
    const keuntungan = omzet - modal;
    const kasDiterima = uangPenjualan + dibayarPiutang;
    const piutangBelumTertagih = jumlahPiutang - dibayarPiutang;
    const hutangBelumDibayar = (jumlahHutang - dibayarHutang) + (totalHargaBarangMasuk - dibayarBM);

    res.json({
      sisa_stok_kg: sisaStok,
      omzet,
      modal,
      keuntungan,
      kas_diterima: kasDiterima,
      piutang_belum_tertagih: piutangBelumTertagih,
      hutang_belum_dibayar: hutangBelumDibayar,
      // Detail breakdown
      detail: {
        total_kg_masuk: kgBarangMasuk,
        total_kg_hutang: kgHutang,
        total_kg_terjual: kgTerjual,
        total_kg_piutang: kgPiutang,
        total_uang_penjualan: uangPenjualan,
        total_jumlah_piutang: jumlahPiutang,
        total_jumlah_hutang: jumlahHutang,
        total_dibayar_piutang: dibayarPiutang,
        total_dibayar_hutang: dibayarHutang,
        total_dibayar_barang_masuk: dibayarBM,
        total_harga_barang_masuk: totalHargaBarangMasuk,
      },
    });
  } catch (err) {
    sendError(res, err, 'Gagal mengambil laporan', 'Error getLaporan:');
  }
};

// GET /api/laporan/grafik?periode=mingguan|bulanan|tahunan
const getGrafikPenjualan = async (req, res) => {
  try {
    const { periode = 'mingguan' } = req.query;

    let query;
    if (periode === 'mingguan') {
      // Last 12 weeks
      query = `
        SELECT 
          TO_CHAR(DATE_TRUNC('week', tanggal), 'DD Mon') AS label,
          DATE_TRUNC('week', tanggal) AS period_start,
          COALESCE(SUM(total_uang), 0) AS total_penjualan,
          COALESCE(SUM(kg_terjual), 0) AS total_kg
        FROM penjualan
        WHERE deleted_at IS NULL AND tanggal >= CURRENT_DATE - INTERVAL '12 weeks'
        GROUP BY DATE_TRUNC('week', tanggal)
        ORDER BY period_start ASC
      `;
    } else if (periode === 'bulanan') {
      // Last 12 months
      query = `
        SELECT 
          TO_CHAR(DATE_TRUNC('month', tanggal), 'Mon YYYY') AS label,
          DATE_TRUNC('month', tanggal) AS period_start,
          COALESCE(SUM(total_uang), 0) AS total_penjualan,
          COALESCE(SUM(kg_terjual), 0) AS total_kg
        FROM penjualan
        WHERE deleted_at IS NULL AND tanggal >= CURRENT_DATE - INTERVAL '12 months'
        GROUP BY DATE_TRUNC('month', tanggal)
        ORDER BY period_start ASC
      `;
    } else if (periode === 'tahunan') {
      // All years
      query = `
        SELECT 
          TO_CHAR(DATE_TRUNC('year', tanggal), 'YYYY') AS label,
          DATE_TRUNC('year', tanggal) AS period_start,
          COALESCE(SUM(total_uang), 0) AS total_penjualan,
          COALESCE(SUM(kg_terjual), 0) AS total_kg
        FROM penjualan
        WHERE deleted_at IS NULL
        GROUP BY DATE_TRUNC('year', tanggal)
        ORDER BY period_start ASC
      `;
    } else {
      return res.status(400).json({ error: 'Periode harus: mingguan, bulanan, atau tahunan' });
    }

    const result = await pool.query(query);
    res.json(result.rows.map(row => ({
      label: row.label.trim(),
      total_penjualan: parseFloat(row.total_penjualan),
      total_kg: parseFloat(row.total_kg),
    })));
  } catch (err) {
    console.error('Error getGrafikPenjualan:', err);
    res.status(500).json({ error: 'Gagal mengambil data grafik' });
  }
};

// GET /api/laporan/riwayat-pembayaran — All payments (piutang + barang masuk)
const getRiwayatPembayaran = async (req, res) => {
  try {
    const { dari, sampai, batch_id } = req.query;

    let dateFilter = '';
    const params = [];

    if (dari && sampai) {
      dateFilter = 'AND p.tanggal_bayar BETWEEN $1 AND $2';
      params.push(dari, sampai);
    } else if (dari) {
      dateFilter = 'AND p.tanggal_bayar >= $1';
      params.push(dari);
    } else if (sampai) {
      dateFilter = 'AND p.tanggal_bayar <= $1';
      params.push(sampai);
    }
    const paramsHP = [...params];
    const paramsBM = [...params];
    const hpBatch = batchCondition('hp.batch_id', batch_id, paramsHP);
    const bmBatch = batchCondition('bm.batch_id', batch_id, paramsBM);

    // Piutang payments
    const piutangQuery = `
      SELECT
        p.id, p.tanggal_bayar, p.jumlah_bayar, p.kg_bayar, p.created_at,
        'piutang' AS sumber,
        hp.nama AS nama_pihak,
        hp.id AS referensi_id,
        hp.batch_id, b.nomor AS batch_nomor
      FROM pembayaran p
      JOIN hutang_piutang hp ON p.hutang_piutang_id = hp.id
      LEFT JOIN batch b ON b.id = hp.batch_id
      WHERE hp.tipe = 'piutang' AND hp.deleted_at IS NULL ${dateFilter}${hpBatch ? ' AND ' + hpBatch : ''}
      ORDER BY p.tanggal_bayar DESC, p.created_at DESC
    `;

    // Barang masuk payments
    const bmQuery = `
      SELECT
        pbm.id, pbm.tanggal_bayar, pbm.jumlah_bayar, NULL AS kg_bayar, pbm.created_at,
        'stok_masuk' AS sumber,
        bm.nama_pengirim AS nama_pihak,
        bm.id AS referensi_id,
        bm.batch_id, b.nomor AS batch_nomor
      FROM pembayaran_barang_masuk pbm
      JOIN barang_masuk bm ON pbm.barang_masuk_id = bm.id
      LEFT JOIN batch b ON b.id = bm.batch_id
      WHERE bm.deleted_at IS NULL ${dateFilter.replace(/p\.tanggal_bayar/g, 'pbm.tanggal_bayar')}${bmBatch ? ' AND ' + bmBatch : ''}
      ORDER BY pbm.tanggal_bayar DESC, pbm.created_at DESC
    `;

    const [piutangRes, bmRes] = await Promise.all([
      pool.query(piutangQuery, paramsHP),
      pool.query(bmQuery, paramsBM),
    ]);

    // Merge and sort by tanggal_bayar DESC
    const all = [...piutangRes.rows, ...bmRes.rows];
    all.sort((a, b) => {
      const d = new Date(b.tanggal_bayar) - new Date(a.tanggal_bayar);
      return d !== 0 ? d : new Date(b.created_at) - new Date(a.created_at);
    });

    res.json(all);
  } catch (err) {
    sendError(res, err, 'Gagal mengambil riwayat pembayaran', 'Error getRiwayatPembayaran:');
  }
};

module.exports = { getLaporan, getGrafikPenjualan, getRiwayatPembayaran };
