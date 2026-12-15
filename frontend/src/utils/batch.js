// Utilitas tampilan sistem batch.

/** Tanggal hari ini (zona waktu perangkat), format YYYY-MM-DD. */
export function localToday() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Jumlah hari dari a sampai b (inklusif). a dan b berformat YYYY-MM-DD. */
export function daysBetween(a, b) {
  const da = new Date(`${a}T00:00:00`);
  const db = new Date(`${b}T00:00:00`);
  return Math.round((db - da) / 86400000) + 1;
}

/** Format YYYY-MM-DD menjadi "4 Des 2026" tanpa geser zona waktu. */
export function formatTgl(s) {
  if (!s) return '-';
  return new Date(`${String(s).slice(0, 10)}T00:00:00`).toLocaleDateString('id-ID', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

// Warna batch: nomor ganjil hijau, genap biru. Kelas ditulis lengkap agar terdeteksi Tailwind.
const COLORS = {
  green: {
    emoji: '🟢',
    dot: 'bg-melon-500',
    solid: 'bg-melon-500 text-white border-melon-500',
    soft: 'bg-melon-500/15 text-melon-400 border-melon-500/40',
    badge: 'bg-melon-500/15 text-melon-400',
  },
  blue: {
    emoji: '🔵',
    dot: 'bg-blue-500',
    solid: 'bg-blue-500 text-white border-blue-500',
    soft: 'bg-blue-500/15 text-blue-400 border-blue-500/40',
    badge: 'bg-blue-500/15 text-blue-400',
  },
};

export function batchColor(nomor) {
  return nomor % 2 === 1 ? COLORS.green : COLORS.blue;
}

/** Ambil pesan error dari respons API. */
export function apiError(err, fallback = 'Terjadi kesalahan') {
  return err?.response?.data?.error || fallback;
}
