import { useEffect, useState } from 'react';
import { initializeDatabase } from '../services/database-service';

export function useDatabase() {
  const [state, setState] = useState<
    'loading' | 'ready' | 'failed' | 'preserve' | 'newer'
  >('loading');
  useEffect(() => {
    if (state !== 'loading') return;
    let active = true;
    initializeDatabase().then(
      () => {
        if (active) setState('ready');
      },
      (error: unknown) => {
        if (!active) return;
        const code = error instanceof Error ? error.message : '';
        setState(
          code === 'DB_MIGRATION_REQUIRED'
            ? 'preserve'
            : code === 'DB_VERSION_NEWER'
              ? 'newer'
              : 'failed',
        );
      },
    );
    return () => {
      active = false;
    };
  }, [state]);
  return { state, retry: () => setState('loading') };
}
