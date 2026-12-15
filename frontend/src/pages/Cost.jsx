import PageHeader from '../components/PageHeader';

/** Menu pengeluaran (Cost) — dikerjakan di Tahap 4. */
export default function Cost() {
  return (
    <div>
      <PageHeader title="Cost" subtitle="Pengeluaran per batch" />
      <div className="text-center pt-14 text-text-muted">
        <span className="text-5xl block">💸</span>
        <p className="mt-3">Menu ini dikerjakan di <b className="text-text-primary">Tahap 4</b>.</p>
        <p className="text-xs mt-1.5">Kuli bongkar/muat · Gaji penjaga (bulanan) · Sewa lapak</p>
      </div>
    </div>
  );
}
