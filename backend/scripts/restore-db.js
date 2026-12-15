/**
 * Kembalikan isi database dari file backup JSON (hasil `npm run backup`).
 *
 *   npm run restore -- backups/backup-XXXX.json --yakin
 *
 * PERHATIAN: isi tabel yang ada di file backup akan DIHAPUS lalu diganti isi backup.
 * Semua dijalankan dalam satu transaksi: kalau ada error, database tidak berubah sama sekali.
 * Tabel yang tidak ada di backup (mis. tabel baru dari migrasi setelah backup) dibiarkan.
 * Kolom yang tidak ada di backup diisi NULL (mis. batch_id untuk data lama).
 */
const fs = require('fs');
const path = require('path');
const pool = require('../src/config/db');

async function restore() {
  const args = process.argv.slice(2);
  const fileArg = args.find((a) => !a.startsWith('--'));
  if (!fileArg) {
    console.error('Pakai: npm run restore -- <file-backup.json> --yakin');
    process.exit(1);
  }
  const file = path.resolve(process.cwd(), fileArg);
  const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
  const names = Object.keys(backup.tabel || {});
  console.log(`File backup : ${file}`);
  console.log(`Dibuat      : ${backup.dibuat}`);
  for (const t of names) console.log(`  ${t.padEnd(26)} ${backup.tabel[t].length} baris`);

  if (!args.includes('--yakin')) {
    console.log('\nBelum dijalankan. Tambahkan --yakin untuk benar-benar mengganti isi database dengan backup ini.');
    process.exit(0);
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: existing } = await client.query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    `);
    const exists = new Set(existing.map((r) => r.table_name));
    const tables = names.filter((t) => {
      if (!exists.has(t)) console.warn(`  ! tabel ${t} tidak ada di database, dilewati`);
      return exists.has(t);
    });

    // Urutkan supaya tabel induk diisi sebelum tabel yang mereferensikannya
    const { rows: fks } = await client.query(`
      SELECT tc.table_name AS child, ccu.table_name AS parent
      FROM information_schema.table_constraints tc
      JOIN information_schema.constraint_column_usage ccu
        ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
      WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = 'public'
    `);
    const order = [];
    const seen = new Set();
    const visit = (t, stack = new Set()) => {
      if (seen.has(t) || stack.has(t)) return;
      stack.add(t);
      fks.filter((f) => f.child === t && f.parent !== t && tables.includes(f.parent))
        .forEach((f) => visit(f.parent, stack));
      seen.add(t);
      order.push(t);
    };
    tables.forEach((t) => visit(t));

    // Kosongkan semua tabel dalam backup sekaligus (tanpa CASCADE ke tabel lain)
    if (order.length) {
      await client.query(`TRUNCATE ${order.map((t) => `"${t}"`).join(', ')}`);
    }

    for (const t of order) {
      const rows = backup.tabel[t];
      if (rows.length) {
        await client.query(
          `INSERT INTO "${t}" SELECT * FROM json_populate_recordset(NULL::"${t}", $1::json)`,
          [JSON.stringify(rows)]
        );
      }
      // Setel ulang penghitung id (SERIAL) agar data baru tidak bentrok
      const { rows: seqs } = await client.query(`
        SELECT column_name, pg_get_serial_sequence('"' || table_name || '"', column_name) AS seq
        FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = $1
      `, [t]);
      for (const { column_name: col, seq } of seqs) {
        if (!seq) continue;
        await client.query(
          `SELECT setval($1, COALESCE((SELECT MAX("${col}") FROM "${t}"), 0) + 1, false)`, [seq]
        );
      }
      console.log(`  ✓ ${t.padEnd(26)} ${rows.length} baris`);
    }

    await client.query('COMMIT');
    console.log('\n✅ Restore selesai.');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('❌ Restore gagal, database tidak diubah:', err.message);
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}

restore();
