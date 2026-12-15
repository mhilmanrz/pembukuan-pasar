import { useState, useEffect } from 'react';
import { getGrafikPenjualan } from '../services/api';
import { formatRupiah, formatKg } from '../utils/format';
import { useAuth } from '../context/AuthContext';
import { useBatch } from '../context/BatchContext';
import { localToday, daysBetween, formatTgl } from '../utils/batch';
import PageHeader from '../components/PageHeader';
import BatchBanner from '../components/batch/BatchBanner';
import BatchViewChips from '../components/batch/BatchViewChips';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
} from 'recharts';
import { getLaporan } from '../services/api';

const periodeOptions = [
  { val: 'mingguan', label: 'Mingguan' },
  { val: 'bulanan', label: 'Bulanan' },
  { val: 'tahunan', label: 'Tahunan' },
];

const CustomTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-surface-elevated border border-border rounded-xl px-4 py-3 shadow-xl">
        <p className="text-xs text-text-muted mb-1">{label}</p>
        {payload.map((entry, index) => (
          <p key={index} className="text-sm font-semibold" style={{ color: entry.color }}>
            {entry.name === 'total_penjualan'
              ? `Penjualan: ${formatRupiah(entry.value)}`
              : `Terjual: ${formatKg(entry.value)}`}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

function StatCard({ label, value, icon, color, wide, tag, loading }) {
  return (
    <div className={`bg-gradient-to-br ${color} rounded-2xl p-4 shadow-lg ${wide ? 'col-span-2' : 'col-span-1'}`}>
      {wide ? (
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-white/80 font-medium">{label}</p>
            <p className="text-2xl font-bold text-white mt-1">
              {loading ? <span className="inline-block w-24 h-8 bg-white/20 rounded-lg animate-pulse" /> : value}
            </p>
          </div>
          <span className="text-4xl opacity-80">{icon}</span>
        </div>
      ) : (
        <div className="flex flex-col h-full gap-2">
          <span className="text-2xl opacity-80 mb-1">{icon}</span>
          <div className="mt-auto">
            <p className="text-[11px] text-white/80 font-medium leading-tight mb-0.5">
              {label}
              {tag && <span className="ml-1 text-[10px] px-1.5 py-px rounded-md bg-white/20 font-semibold">{tag}</span>}
            </p>
            <p className="text-[15px] sm:text-base font-bold text-white whitespace-nowrap overflow-hidden text-ellipsis">
              {loading ? <span className="inline-block w-16 h-5 bg-white/20 rounded-lg animate-pulse" /> : value}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

const dateChip = (on) => `shrink-0 px-3.5 py-2 rounded-full text-sm font-medium min-h-9 ${on ? 'bg-surface-elevated text-white' : 'bg-surface-card text-text-secondary'}`;

export default function Dashboard() {
  const { logout } = useAuth();
  const { view, viewParam, viewBatch, dateF, setDateF, batches, loading: batchLoading } = useBatch();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [chartData, setChartData] = useState([]);
  const [chartLoading, setChartLoading] = useState(true);
  const [periode, setPeriode] = useState('mingguan');

  const isClosed = !!viewBatch && viewBatch.status !== 'aktif';
  const isGab = view === 'gab';
  const today = localToday();
  const useToday = dateF === 'today' && !isClosed;

  useEffect(() => {
    if (viewParam === null || viewParam === undefined) { setLoading(false); return undefined; }
    let cancelled = false;
    setLoading(true);
    setError('');
    const params = { batch_id: viewParam };
    if (useToday) { params.dari = today; params.sampai = today; }
    getLaporan(params)
      .then((res) => { if (!cancelled) setData(res.data); })
      .catch((err) => { if (!cancelled) { console.error('Gagal memuat laporan', err); setError('Gagal memuat ringkasan'); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [viewParam, useToday, today, batches]);

  const subtitle = isGab
    ? 'Gabungan batch aktif'
    : viewBatch
      ? `Batch ${viewBatch.nomor} · ${viewBatch.status === 'aktif'
        ? `hari ke-${daysBetween(viewBatch.tanggal_buka, today)}`
        : `ditutup ${formatTgl(viewBatch.tanggal_tutup)}`}`
      : 'Ringkasan pembukuan Pasar';
  const show = loading || !data;
  const pct = data && data.kg_masuk ? ((data.susut_kg / data.kg_masuk) * 100).toFixed(1) : '0';

  useEffect(() => {
    fetchGrafik();
  }, [periode]);

  const fetchGrafik = async () => {
    setChartLoading(true);
    try {
      const res = await getGrafikPenjualan({ periode });
      setChartData(res.data);
    } catch (err) {
      console.error('Gagal memuat grafik:', err);
    } finally {
      setChartLoading(false);
    }
  };

  return (
    <div>
      <PageHeader 
        title="Beranda"
        subtitle={subtitle}
        action={
          <button
            onClick={logout}
            className="flex items-center justify-center w-10 h-10 rounded-xl bg-surface-card border border-border text-text-muted hover:text-watermelon-400 hover:bg-watermelon-500/10 transition-colors"
            title="Keluar"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15.75 9V5.25A2.25 2.25 0 0013.5 3h-6a2.25 2.25 0 00-2.25 2.25v13.5A2.25 2.25 0 007.5 21h6a2.25 2.25 0 002.25-2.25V15m3 0l3-3m0 0l-3-3m3 3H9" />
            </svg>
          </button>
        }
      />

      <BatchBanner />
      <BatchViewChips />

      {!batchLoading && viewParam == null ? (
        <div className="text-center py-12 text-text-muted">
          <span className="text-5xl block mb-3">🍉</span>
          <p>Belum ada batch. Tekan <b className="text-text-primary">+ Buka Batch Baru</b> untuk mulai mencatat.</p>
        </div>
      ) : (
        <>
          {!isClosed && (
            <div className="flex gap-2 mt-1.5">
              <button type="button" className={dateChip(dateF === 'all')} aria-pressed={dateF === 'all'} onClick={() => setDateF('all')}>Seluruh batch</button>
              <button type="button" className={dateChip(dateF === 'today')} aria-pressed={dateF === 'today'} onClick={() => setDateF('today')}>Hari Ini</button>
            </div>
          )}

          {error && <p className="text-sm text-watermelon-400 mt-3">{error}</p>}

          {isClosed && data && (
            <div className="bg-surface-card border border-border rounded-xl p-3 mt-3 text-sm space-y-1">
              <div className="flex justify-between"><span className="text-text-muted">Stok masuk</span><b>{formatKg(data.kg_masuk)}</b></div>
              <div className="flex justify-between"><span className="text-text-muted">Terjual</span><b>{formatKg(data.kg_terjual)}</b></div>
              <div className="flex justify-between"><span className="text-text-muted">Susut</span><b className="text-amber-400">{formatKg(data.susut_kg)} ({pct}%)</b></div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 mt-3">
            {!isClosed && (
              <StatCard wide loading={show} icon="🍉" color="from-melon-600 to-melon-800"
                label={`Sisa Stok${useToday ? ' (seluruh batch)' : ''}`} value={formatKg(data?.sisa_stok_kg ?? 0)} />
            )}
            <StatCard loading={show} icon="📈" color="from-watermelon-600 to-watermelon-800" label="Omzet" value={formatRupiah(data?.omzet ?? 0)} />
            <StatCard loading={show} icon="💰" color="from-indigo-600 to-indigo-800" label="Modal" value={formatRupiah(data?.modal ?? 0)} />
            <StatCard loading={show && !isGab} icon="📊" color="from-teal-600 to-teal-800" label="Laba Kotor"
              tag={isGab ? null : isClosed ? 'final' : 'sementara'}
              value={isGab ? '—' : formatRupiah(data?.keuntungan ?? 0)} />
            <StatCard loading={show} icon="💵" color="from-emerald-600 to-emerald-800" label="Kas Diterima" value={formatRupiah(data?.kas_diterima ?? 0)} />
            <StatCard loading={show} icon="📤" color="from-amber-600 to-amber-800" label="Piutang Belum Tertagih" value={formatRupiah(data?.piutang_belum_tertagih ?? 0)} />
            <StatCard loading={show} icon="📥" color="from-rose-600 to-rose-800" label="Hutang ke Pengirim" value={formatRupiah(data?.hutang_belum_dibayar ?? 0)} />
          </div>
          {useToday && (
            <p className="text-xs text-text-muted mt-2.5">
              Filter "Hari Ini" hanya menyaring omzet, modal &amp; kas. Sisa stok, piutang &amp; hutang tetap untuk seluruh batch.
            </p>
          )}
        </>
      )}

      {/* Grafik Penjualan */}
      <div className="mt-8 bg-surface-card border border-border rounded-2xl p-5">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold text-text-primary">📈 Grafik Penjualan</h2>
        </div>
        <div className="flex gap-2 mb-5">
          {periodeOptions.map((opt) => (
            <button
              key={opt.val}
              onClick={() => setPeriode(opt.val)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-all duration-200 ${
                periode === opt.val
                  ? 'bg-watermelon-500 text-white shadow-lg shadow-watermelon-500/25'
                  : 'bg-surface-elevated text-text-secondary hover:text-text-primary'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {chartLoading ? (
          <div className="h-64 flex items-center justify-center">
            <div className="w-8 h-8 border-2 border-watermelon-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-64 flex flex-col items-center justify-center text-text-muted">
            <span className="text-4xl mb-3">📭</span>
            <p className="text-sm">Belum ada data penjualan</p>
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <p className="text-xs text-text-muted mb-3 font-medium">Penjualan (Rp)</p>
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={chartData} margin={{ top: 5, right: 5, left: -15, bottom: 5 }}>
                  <defs>
                    <linearGradient id="gradientPenjualan" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={{ stroke: '#334155' }} tickLine={false} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false}
                    tickFormatter={(v) => v >= 1000000 ? `${(v / 1000000).toFixed(0)}jt` : v >= 1000 ? `${(v / 1000).toFixed(0)}rb` : v} />
                  <Tooltip content={<CustomTooltip />} />
                  <Area type="monotone" dataKey="total_penjualan" stroke="#ef4444" strokeWidth={2.5}
                    fill="url(#gradientPenjualan)" dot={{ r: 4, fill: '#ef4444', stroke: '#1e293b', strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: '#ef4444', stroke: '#fff', strokeWidth: 2 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div>
              <p className="text-xs text-text-muted mb-3 font-medium">Kg Terjual</p>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={chartData} margin={{ top: 5, right: 5, left: -15, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="label" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={{ stroke: '#334155' }} tickLine={false} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="total_kg" fill="#22c55e" radius={[6, 6, 0, 0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
