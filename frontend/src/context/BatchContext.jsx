import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { getBatchList, bukaBatch, tutupBatch } from '../services/api';
import { useAuth } from './AuthContext';

const BatchContext = createContext(null);
const LAST_KEY = 'pembukuan_last_batch';

export function BatchProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // view: id batch (angka) atau 'gab' (gabungan batch aktif)
  const [view, setViewState] = useState(null);
  // dateF: 'all' (seluruh batch) atau 'today' — hanya di Beranda
  const [dateF, setDateF] = useState('all');
  const [lastBatchId, setLastBatchIdState] = useState(() => {
    const v = Number(localStorage.getItem(LAST_KEY));
    return Number.isInteger(v) && v > 0 ? v : null;
  });

  const refresh = useCallback(async () => {
    if (!isAuthenticated) return [];
    try {
      const { data } = await getBatchList();
      setBatches(data);
      setError(null);
      return data;
    } catch (err) {
      console.error('Gagal memuat batch:', err);
      setError('Gagal memuat data batch');
      return null;
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => { refresh(); }, [refresh]);

  const aktif = useMemo(
    () => batches.filter((b) => b.status === 'aktif').sort((a, b) => a.nomor - b.nomor),
    [batches]
  );
  const tertutup = useMemo(
    () => batches.filter((b) => b.status !== 'aktif').sort((a, b) => b.nomor - a.nomor),
    [batches]
  );
  const byId = useCallback((id) => batches.find((b) => b.id === id) || null, [batches]);

  // Pastikan view selalu valid; default = batch terbaru (aktif bila ada).
  useEffect(() => {
    if (loading) return;
    const valid = view === 'gab' ? aktif.length > 1 : batches.some((b) => b.id === view);
    if (valid) return;
    const newest = aktif[aktif.length - 1] || tertutup[0] || null;
    setViewState(newest ? newest.id : null);
  }, [loading, view, batches, aktif, tertutup]);

  const setView = useCallback((v) => setViewState(v), []);

  const setLastBatchId = useCallback((id) => {
    setLastBatchIdState(id);
    if (id) localStorage.setItem(LAST_KEY, String(id));
  }, []);

  /** Batch default untuk form baru: terakhir dipakai bila masih aktif, selain itu batch aktif terbaru. */
  const defaultBatchId = useMemo(() => {
    if (lastBatchId && aktif.some((b) => b.id === lastBatchId)) return lastBatchId;
    return aktif.length ? aktif[aktif.length - 1].id : null;
  }, [lastBatchId, aktif]);

  const buka = useCallback(async (payload) => {
    const { data } = await bukaBatch(payload);
    await refresh();
    setViewState(data.id);
    return data;
  }, [refresh]);

  const tutup = useCallback(async (id, payload) => {
    const { data } = await tutupBatch(id, payload);
    await refresh();
    return data;
  }, [refresh]);

  // Parameter batch_id untuk API sesuai view
  const viewParam = view === 'gab' ? 'aktif' : view;
  const viewBatch = typeof view === 'number' ? byId(view) : null;

  const value = {
    batches, aktif, tertutup, loading, error, byId,
    view, setView, viewParam, viewBatch,
    dateF, setDateF,
    lastBatchId, setLastBatchId, defaultBatchId,
    buka, tutup, refresh,
  };
  return <BatchContext.Provider value={value}>{children}</BatchContext.Provider>;
}

export function useBatch() {
  const ctx = useContext(BatchContext);
  if (!ctx) throw new Error('useBatch must be used within a BatchProvider');
  return ctx;
}
