import { useEffect, useState } from 'react';
import { useBatch } from '../../context/BatchContext';
import { getLaporan } from '../../services/api';
import { batchColor, daysBetween, formatTgl, localToday, apiError } from '../../utils/batch';
import { formatKg, formatRupiah } from '../../utils/format';
import Dialog from './Dialog';

const MAX_AKTIF = 2;
const inputCls = 'w-full bg-surface-card border border-border rounded-xl px-3 py-3 text-base text-text-primary focus:outline-none focus:border-watermelon-500';

function BukaDialog({ open, onClose }) {
  const { batches, buka } = useBatch();
  const [tanggal, setTanggal] = useState(localToday());
  const [catatan, setCatatan] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const nextNo = batches.reduce((m, b) => Math.max(m, b.nomor), 0) + 1;
  const c = batchColor(nextNo);

  useEffect(() => { if (open) { setTanggal(localToday()); setCatatan(''); setErr(''); } }, [open]);

  const submit = async () => {
    setSaving(true); setErr('');
    try {
      await buka({ tanggal_buka: tanggal, catatan: catatan.trim() || null });
      onClose();
    } catch (e) {
      setErr(apiError(e, 'Gagal membuka batch'));
    } finally { setSaving(false); }
  };

  return (
    <Dialog open={open} onClose={onClose} labelledBy="buka-title">
      <h3 id="buka-title" className="text-lg font-bold text-text-primary">📗 Buka Batch Baru</h3>
      <p className="text-xs text-text-muted mt-0.5">Akan menjadi <b className="text-text-primary">Batch {nextNo}</b> · warna {c.emoji}</p>
      <label htmlFor="buka-tgl" className="block text-sm text-text-secondary mt-4 mb-1.5">Tanggal buka</label>
      <input id="buka-tgl" type="date" className={inputCls} value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
      <label htmlFor="buka-cat" className="block text-sm text-text-secondary mt-4 mb-1.5">Catatan (opsional)</label>
      <input id="buka-cat" className={inputCls} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Misal: semangka Jember" />
      {err && <p className="text-sm text-watermelon-400 mt-3">{err}</p>}
      <div className="grid grid-cols-2 gap-2.5 mt-5">
        <button type="button" onClick={onClose} className="py-3 rounded-xl bg-surface-card border border-border text-text-secondary font-semibold text-sm">Batal</button>
        <button type="button" onClick={submit} disabled={saving || !tanggal}
          className="py-3 rounded-xl bg-melon-500 text-white font-semibold text-sm disabled:opacity-50">
          {saving ? 'Membuka…' : '📗 Buka Batch'}
        </button>
      </div>
    </Dialog>
  );
}

function TutupDialog({ batch, onClose }) {
  const { tutup } = useBatch();
  const [lap, setLap] = useState(null);
  const [tanggal, setTanggal] = useState(localToday());
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!batch) return;
    setLap(null); setErr(''); setTanggal(localToday());
    getLaporan({ batch_id: batch.id })
      .then((r) => setLap(r.data))
      .catch((e) => setErr(apiError(e, 'Gagal memuat ringkasan batch')));
  }, [batch]);

  const submit = async () => {
    setSaving(true); setErr('');
    try {
      await tutup(batch.id, { tanggal_tutup: tanggal });
      onClose();
    } catch (e) {
      setErr(apiError(e, 'Gagal menutup batch'));
    } finally { setSaving(false); }
  };

  const sisa = lap ? Math.max(lap.sisa_stok_kg, 0) : 0;
  const pct = lap && lap.kg_masuk ? ((sisa / lap.kg_masuk) * 100).toFixed(1) : '0';
  const laba = lap ? lap.keuntungan_total : 0;
  const row = 'flex justify-between items-center py-0.5';

  return (
    <Dialog open={!!batch} onClose={onClose} labelledBy="tutup-title">
      {batch && (
        <>
          <h3 id="tutup-title" className="text-lg font-bold text-text-primary">📕 Tutup Batch {batch.nomor}</h3>
          <p className="text-xs text-text-muted mt-0.5">
            Dibuka {formatTgl(batch.tanggal_buka)} · berjalan {daysBetween(batch.tanggal_buka, localToday())} hari
          </p>
          {!lap && !err && <div className="h-40 mt-3 rounded-xl bg-surface-card animate-pulse" />}
          {lap && (
            <>
              <div className="bg-surface-card border border-border rounded-xl p-3 mt-3 text-sm">
                <div className={row}><span className="text-text-muted">Stok masuk</span><b>{formatKg(lap.kg_masuk)}</b></div>
                <div className={row}><span className="text-text-muted">Terjual</span><b>{formatKg(lap.kg_terjual)}</b></div>
                <div className={`${row} border-t border-border mt-1 pt-1.5`}>
                  <span className="text-text-muted">Sisa di sistem → <b className="text-amber-400">susut</b></span>
                  <b className="text-amber-400">{formatKg(sisa)} ({pct}%)</b>
                </div>
              </div>
              <div className="bg-surface-card border border-border rounded-xl p-3 mt-3 text-sm">
                <div className={row}><span className="text-text-muted">Omzet</span><b>{formatRupiah(lap.omzet_total)}</b></div>
                <div className={row}><span className="text-text-muted">Modal</span><b>{formatRupiah(lap.modal_total)}</b></div>
                <div className={`${row} border-t border-border mt-1 pt-1.5`}>
                  <span className="text-text-muted">Laba kotor</span>
                  <b className={laba >= 0 ? 'text-melon-400' : 'text-watermelon-400'}>{formatRupiah(laba)}</b>
                </div>
              </div>
              {(lap.piutang_belum_tertagih > 0 || lap.hutang_belum_dibayar > 0) && (
                <div className="mt-3 bg-amber-500/10 border border-amber-500/30 text-amber-400 rounded-xl p-3 text-xs">
                  Masih ada{' '}
                  {lap.piutang_belum_tertagih > 0 && `piutang ${formatRupiah(lap.piutang_belum_tertagih)}`}
                  {lap.piutang_belum_tertagih > 0 && lap.hutang_belum_dibayar > 0 && ' dan '}
                  {lap.hutang_belum_dibayar > 0 && `hutang ke pengirim ${formatRupiah(lap.hutang_belum_dibayar)}`}
                  {' '}di batch ini. Setelah ditutup, tagihan ini <b>tetap bisa dibayar</b>.
                </div>
              )}
              {sisa > 2000 && (
                <div className="mt-3 bg-rose-500/10 border border-rose-500/30 text-rose-300 rounded-xl p-3 text-xs">
                  Sisa {formatKg(sisa)} cukup besar. Yakin dagangan batch ini sudah habis?
                </div>
              )}
            </>
          )}
          <label htmlFor="tutup-tgl" className="block text-sm text-text-secondary mt-4 mb-1.5">Tanggal tutup</label>
          <input id="tutup-tgl" type="date" className={inputCls} value={tanggal} min={batch.tanggal_buka} onChange={(e) => setTanggal(e.target.value)} />
          {err && <p className="text-sm text-watermelon-400 mt-3">{err}</p>}
          <div className="grid grid-cols-2 gap-2.5 mt-5">
            <button type="button" onClick={onClose} className="py-3 rounded-xl bg-surface-card border border-border text-text-secondary font-semibold text-sm">Batal</button>
            <button type="button" onClick={submit} disabled={saving || !lap || !tanggal}
              className="py-3 rounded-xl bg-rose-500 text-white font-semibold text-sm disabled:opacity-50">
              {saving ? 'Menutup…' : '📕 Tutup Batch'}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}

/** Banner batch aktif di Beranda: tanggal, durasi, tombol tutup, dan buka batch baru. */
export default function BatchBanner() {
  const { aktif, loading, error } = useBatch();
  const [bukaOpen, setBukaOpen] = useState(false);
  const [tutupBatch, setTutupBatch] = useState(null);
  const penuh = aktif.length >= MAX_AKTIF;
  const today = localToday();

  if (loading) return <div className="h-24 rounded-2xl bg-surface-card animate-pulse mb-3" />;

  return (
    <>
      <div className="bg-surface-card border border-border rounded-2xl overflow-hidden mb-3">
        {error && <div className="px-4 py-3 text-sm text-watermelon-400 border-b border-border">{error}</div>}
        {aktif.map((b) => {
          const c = batchColor(b.nomor);
          return (
            <div key={b.id} className="flex items-center justify-between gap-2 px-4 py-3 border-b border-border">
              <div className="min-w-0">
                <div className="font-bold text-text-primary">
                  <span className={`inline-block w-2 h-2 rounded-full mr-1.5 align-middle ${c.dot}`} />
                  Batch {b.nomor}
                  {b.catatan && <span className="ml-1.5 text-xs font-normal text-text-muted">{b.catatan}</span>}
                </div>
                <div className="text-xs text-text-muted">
                  {formatTgl(b.tanggal_buka)} – Sekarang · {daysBetween(b.tanggal_buka, today)} hari
                </div>
              </div>
              <button type="button" onClick={() => setTutupBatch(b)}
                className="shrink-0 px-3 py-2 rounded-xl bg-rose-500/15 text-rose-400 border border-rose-500/25 text-xs font-semibold">
                📕 Tutup
              </button>
            </div>
          );
        })}
        {!error && aktif.length === 0 && (
          <div className="px-4 py-3 border-b border-border text-xs text-text-muted">Belum ada batch aktif. Buka batch saat truk datang.</div>
        )}
        <div className="p-2.5 text-center">
          <button type="button" onClick={() => setBukaOpen(true)} disabled={penuh}
            className="text-xs font-semibold px-3.5 py-2.5 rounded-xl border border-dashed bg-melon-500/10 text-melon-400 border-melon-500/40 disabled:bg-transparent disabled:text-text-muted disabled:border-border">
            {penuh ? 'Maksimal 2 batch aktif — tutup salah satu dulu' : '+ Buka Batch Baru'}
          </button>
        </div>
      </div>
      <BukaDialog open={bukaOpen} onClose={() => setBukaOpen(false)} />
      <TutupDialog batch={tutupBatch} onClose={() => setTutupBatch(null)} />
    </>
  );
}
