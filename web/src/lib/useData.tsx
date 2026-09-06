import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { message, request } from './api';
import { t } from './i18n';

/** What the server has under these addresses. `waiting` is what to show until it is here, or why it is not. */
export function useData<T extends unknown[]>(...paths: { [K in keyof T]: string }): { data: T | null; setData: (change: (data: T) => T) => void; waiting: ReactNode } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = paths.join(' ');
  const load = useCallback(() => {
    setError(null);
    Promise.all(key.split(' ').map((path) => request('GET', path))).then((all) => setData(all as T), (reason: unknown) => setError(message(reason)));
  }, [key]);
  useEffect(load, [load]);
  return {
    data,
    setData: useCallback((change) => setData((now) => now && change(now)), []),
    waiting: (
      <div className="grid h-full min-h-60 place-content-center justify-items-center gap-3 text-sm text-[var(--color-fg-muted)]">
        {error === null ? <Loader2 className="size-5 animate-spin" aria-label={t('Loading…')} /> : <><p role="alert">{error}</p><Button variant="outline" size="sm" onClick={load}>{t('Try again')}</Button></>}
      </div>
    ),
  };
}
