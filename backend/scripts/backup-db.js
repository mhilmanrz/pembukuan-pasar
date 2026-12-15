/**
 * Backup seluruh isi database ke satu file JSON.
 *
 *   npm run backup
 *
 * Memakai DATABASE_URL dari backend/.env. Hasil: backend/backups/backup-<tanggal>-<jam>.json
 * Skrip ini hanya MEMBACA database, tidak mengubah apa pun.
 * File backup berisi data asli (termasuk hash password user): simpan baik-baik, jangan dibagikan.
 */
const fs = require('fs');
const path = require('path');
const pool = require('../src/config/db');

async function backup() {
  const client = await pool.connect();
  try {
    // Snapshot konsisten: semua tabel dibaca pada titik waktu yang sama
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');

    const { rows: tables } = await client.query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `);

    const result = { dibuat: new Date().toISOString(), tabel: {} };
    for (const { table_name: t } of tables) {
      const { rows } = await client.query(
        `SELECT COALESCE(json_agg(row_to_json(x)), '[]'::json)::text AS data FROM "${t}" x`
      );
      result.tabel[t] = JSON.parse(rows[0].data);
      console.log(`  ✓ ${t.padEnd(26)} ${result.tabel[t].length} baris`);
    }
    await client.query('COMMIT');

    const dir = path.join(__dirname, '..', 'backups');
    fs.mkdirSync(dir, { recursive: true });
    const stamp = result.dibuat.replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
    const file = path.join(dir, `backup-${stamp}.json`);
    fs.writeFileSync(file, JSON.stringify(result, null, 1));
    console.log(`\n✅ Backup selesai: ${file}`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('❌ Backup gagal:', err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

backup();
