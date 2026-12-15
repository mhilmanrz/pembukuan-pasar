import { useNavigate } from 'react-router-dom';

/** Ditampilkan di form saat transaksi tidak bisa dicatat (belum ada batch aktif / data lama). */
export default function NoBatchNotice({ message, onClose }) {
  const navigate = useNavigate();
  return (
    <div className="text-center py-6">
      <span className="text-4xl block mb-3">📗</span>
      <p className="text-sm text-text-secondary">{message}</p>
      <div className="grid grid-cols-2 gap-2.5 mt-5">
        <button type="button" onClick={onClose} className="py-3 rounded-xl bg-surface-elevated border border-border text-text-secondary font-semibold text-sm">Kembali</button>
        <button type="button" onClick={() => navigate('/')} className="py-3 rounded-xl bg-melon-500 text-white font-semibold text-sm">Ke Beranda</button>
      </div>
    </div>
  );
}
