import { useEffect, useState } from 'react';
import { useBatch } from '../../context/BatchContext';

/**
 * State batch untuk form transaksi.
 * Form baru: default batch terakhir dipakai (atau batch aktif terbaru).
 * Edit: batch asal transaksi (diisi lewat setFromItem).
 */
export default function useFormBatch(isEdit) {
  const { defaultBatchId, aktif, loading, setLastBatchId } = useBatch();
  const [batchId, setBatchId] = useState(null);
  const [originalBatchId, setOriginalBatchId] = useState(undefined);

  useEffect(() => {
    if (!isEdit && batchId === null && defaultBatchId) setBatchId(defaultBatchId);
  }, [isEdit, batchId, defaultBatchId]);

  const setFromItem = (item) => {
    setOriginalBatchId(item.batch_id ?? null);
    setBatchId(item.batch_id ?? null);
  };

  const isDataLama = isEdit && originalBatchId === null;
  const noActive = !isEdit && !loading && aktif.length === 0;

  return {
    batchId, setBatchId, originalBatchId, setFromItem,
    isDataLama, noActive, batchLoading: loading,
    remember: () => { if (!isEdit && batchId) setLastBatchId(batchId); },
  };
}
