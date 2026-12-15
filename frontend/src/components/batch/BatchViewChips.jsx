import { useState } from 'react';
import { useBatch } from '../../context/BatchContext';
import { batchColor, daysBetween, formatTgl } from '../../utils/batch';
import { formatKg } from '../../utils/format';
import Dialog from './Dialog';

const chipBase = 'shrink-0 whitespace-nowrap px-3.5 py-2 rounded-full text-sm font-medium border min-h-9 transition-colors';

function BatchChip({ batch, on, onClick }) {
  const c = batchColor(batch.nomor);
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={`${chipBase} ${on ? c.solid : c.soft}`}>
      <span className={`inline-block w-2 h-2 rounded-full mr-1.5 align-middle ${on ? 'bg-white' : c.dot}`} />
      Batch {batch.nomor}
    </button>
  );
}

/** Pilihan tampilan: batch aktif, gabungan, dan batch lama (sudah ditutup). */
export default function BatchViewChips() {
  const { aktif, tertutup, view, setView, viewBatch } = useBatch();
  const [pickOpen, setPickOpen] = useState(false);
  const aktifDesc = [...aktif].sort((a, b) => b.nomor - a.nomor);
  const viewClosed = viewBatch && viewBatch.status !== 'aktif';

  if (aktif.length === 0 && tertutup.length === 0) return null;

  return (
    <>
      <div className="flex gap-2 overflow-x-auto pb-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {aktifDesc.map((b) => (
          <BatchChip key={b.id} batch={b} on={view === b.id} onClick={() => setView(b.id)} />
        ))}
        {aktif.length > 1 && (
          <button type="button" onClick={() => setView('gab')} aria-pressed={view === 'gab'}
            className={`${chipBase} ${view === 'gab' ? 'bg-watermelon-500 text-white border-watermelon-500' : 'bg-surface-card text-text-secondary border-transparent'}`}>
            Gabungan
          </button>
        )}
        {viewClosed && <BatchChip batch={viewBatch} on onClick={() => setPickOpen(true)} />}
        {tertutup.length > 0 && (
          <button type="button" onClick={() => setPickOpen(true)}
            className={`${chipBase} bg-surface-card text-text-secondary border-transparent`}>
            📚 Lama ▾
          </button>
        )}
      </div>

      <Dialog open={pickOpen} onClose={() => setPickOpen(false)} labelledBy="pick-lama-title">
        <h3 id="pick-lama-title" className="text-lg font-bold text-text-primary">📚 Batch yang sudah ditutup</h3>
        <p className="text-xs text-text-muted mt-0.5">Pilih untuk melihat ringkasan akhirnya</p>
        <div className="mt-3 space-y-2">
          {tertutup.map((b) => (
            <button key={b.id} type="button" onClick={() => { setView(b.id); setPickOpen(false); }}
              className={`w-full text-left bg-surface-card border rounded-2xl px-4 py-3 ${view === b.id ? 'border-watermelon-500' : 'border-border'}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-text-primary">Batch {b.nomor}</span>
                <span className="text-xs text-text-muted">{formatTgl(b.tanggal_buka)} – {formatTgl(b.tanggal_tutup)}</span>
              </div>
              <div className="text-xs text-text-muted mt-0.5">
                {daysBetween(b.tanggal_buka, b.tanggal_tutup)} hari · Susut {formatKg(b.susut_kg)}
                {b.catatan ? ` · ${b.catatan}` : ''}
              </div>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setPickOpen(false)}
          className="w-full mt-3 py-3 rounded-xl bg-surface-card border border-border text-text-secondary font-semibold text-sm">
          Tutup
        </button>
      </Dialog>
    </>
  );
}
