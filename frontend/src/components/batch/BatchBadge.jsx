import { batchColor } from '../../utils/batch';

/** Label kecil batch pada item transaksi. nomor null = data lama. */
export default function BatchBadge({ nomor }) {
  if (nomor === null || nomor === undefined) {
    return (
      <span className="inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-400/10 text-text-secondary border border-dashed border-text-muted whitespace-nowrap">
        🗄 Data lama
      </span>
    );
  }
  const c = batchColor(nomor);
  return (
    <span className={`inline-flex items-center text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${c.badge}`}>
      {c.emoji} B{nomor}
    </span>
  );
}
