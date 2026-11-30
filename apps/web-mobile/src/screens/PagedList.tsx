import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import type { AuthSession } from '../services/auth.client';
import type { PageResult } from '../services/erp.client';
import { messageFrom, MiniButton, screenStyles } from './shared';

export function usePagedList<T>(session: AuthSession, fetchPage: (session: AuthSession, page: number) => Promise<PageResult<T>>) {
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<PageResult<T>>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const version = useRef(0);
  const inFlight = useRef(false);
  const currentQuery = useRef({ session, page, fetchPage });

  const load = useCallback(async (showLoading = true) => {
    if (!showLoading && inFlight.current) return;
    const { session, page, fetchPage } = currentQuery.current;
    const current = ++version.current;
    inFlight.current = true;
    if (showLoading) setLoading(true);
    try {
      const next = await fetchPage(session, page);
      if (version.current !== current) return;
      if (page > Math.max(1, next.totalPages)) {
        setPage(Math.max(1, next.totalPages));
        return;
      }
      setResult(next);
      setError('');
    } catch (cause) {
      if (version.current === current) setError(messageFrom(cause));
    } finally {
      if (version.current === current) {
        inFlight.current = false;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    currentQuery.current = { session, page, fetchPage };
    void load();
    return () => { version.current++; };
  }, [load, session, page, fetchPage]);

  function navigate(target: number) {
    if (target === page) void load();
    else setPage(target);
  }

  return { items: result?.items ?? [], total: result?.total ?? 0, summary: result?.summary,
    page: result?.page ?? 1, totalPages: result?.totalPages ?? 0, setPage: navigate, loading, error, setError, load };
}

type Controls = { page: number; totalPages: number; loading: boolean; setPage: (page: number) => void };

export function PageControls({ page, totalPages, loading, setPage }: Controls) {
  if (totalPages < 2) return null;
  return <View style={screenStyles.actions}>
    <MiniButton label="Anterior" disabled={loading || page <= 1} onPress={() => setPage(page - 1)} />
    <Text style={screenStyles.rowDetail}>Página {page} de {totalPages}</Text>
    <MiniButton label="Siguiente" disabled={loading || page >= totalPages} onPress={() => setPage(page + 1)} />
  </View>;
}
