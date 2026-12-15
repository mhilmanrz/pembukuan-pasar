import { useBatch } from '../../context/BatchContext';
import { batchColor } from '../../utils/batch';
import BatchBadge from './BatchBadge';

/**
 * Pilihan batch di form transaksi.
 * - Transaksi baru: hanya batch aktif.
 * - Edit: batch aktif + batch asal transaksi (walau sudah ditutup).
 * Pilihan disembunyikan bila hanya ada satu opsi.
 */
export default function BatchSelector({ value, onChange, currentBatchId = null, isEdit = false }) {
  const { aktif, byId } = useBatch();
  const current = currentBatchId ? byId(currentBatchId) : null;
  const options = [...aktif];
  if (current && current.status !== 'aktif') options.push(current);
  const selected = value ? byId(value) : null;

  return (
    <div>
      {options.length > 1 ? (
        <>
          <label className="block text-sm font-medium text-text-secondary mb-1.5">Masuk ke batch</label>
          <div className="grid grid-cols-2 gap-2">
            {options.map((b) => {
              const c = batchColor(b.nomor);
              const on = value === b.id;
              return (
                <button key={b.id} type="button" onClick={() => onChange(b.id)} aria-pressed={on}
                  className={`py-3 rounded-xl text-sm font-semibold border min-h-11 transition-colors ${on ? c.solid : 'bg-surface-card text-text-secondary border-border'}`}>
                  {c.emoji} Batch {b.nomor}{b.status !== 'aktif' ? ' (ditutup)' : ''}
                </button>
              );
            })}
          </div>
          {!isEdit && <p className="text-xs text-text-muted mt-1.5">Otomatis memilih batch yang terakhir dipakai</p>}
        </>
      ) : selected ? (
        <p className="text-xs text-text-muted flex items-center gap-1.5">Masuk ke <BatchBadge nomor={selected.nomor} /></p>
      ) : null}

      {selected && selected.status !== 'aktif' && (
        <div className="mt-3 bg-amber-500/10 border border-amber-500/30 text-amber-400 rounded-xl p-3 text-xs">
          Transaksi ini ada di batch yang sudah ditutup. Perubahan akan mengubah angka akhir batch tersebut.
        </div>
      )}
    </div>
  );
}
