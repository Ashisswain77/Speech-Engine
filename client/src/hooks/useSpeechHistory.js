import { useEffect, useState } from 'react';
import { ttsService } from '../services/api';

export function useSpeechHistory(favoritesOnly = false) {
  const [items, setItems] = useState([]);
  const [isLoading, setLoading] = useState(true);
  const [fetchError, setError] = useState(null);
  const [page, setPage] = useState({ cursor: null });
  const [nextCursor, setNextCursor] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    ttsService.getHistory({ signal, cursor: page.cursor, favoritesOnly }).then((data) => {
      if (signal.aborted) return;
      if (!Array.isArray(data?.items)) throw new Error('Could not read speech history.');
      setItems((prev) => page.cursor ? [...prev, ...data.items] : data.items);
      setNextCursor(data.nextCursor);
    }).catch((err) => {
      if (signal.aborted) return;
      setError(err.status === 401 ? 'Your session has expired. Please log in again.' : err.message);
    }).finally(() => {
      if (!signal.aborted) {
        setLoading(false);
        setLoadingMore(false);
      }
    });
    return () => controller.abort();
  }, [page, favoritesOnly]);

  function retry() {
    setLoading(true);
    setError(null);
    setPage({ cursor: null });
  }
  function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setPage({ cursor: nextCursor });
  }
  return { items, setItems, isLoading, fetchError, retry, loadMore, loadingMore, hasMore: Boolean(nextCursor) };
}
