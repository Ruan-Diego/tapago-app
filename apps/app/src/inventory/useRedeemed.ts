import type { Entry } from '@tapago/core';
import { entriesRepository } from '@tapago/data';
import { useEffect, useState } from 'react';

const PAGE_SIZE = 20;

/** As recompensas avulsas resgatadas, da mais nova à mais antiga, 20 por vez (INV-03). */
export function useRedeemed(uid: string | undefined) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [page, setPage] = useState<{ entries: Entry[]; hasMore: boolean } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!uid) return;
    return entriesRepository.watchRedeemed(
      uid,
      limit,
      (next) => {
        setFailed(false);
        setPage(next);
      },
      (error) => {
        console.error('Falha ao ler as recompensas resgatadas.', error);
        setFailed(true);
      },
    );
  }, [uid, limit]);

  return { page, failed, loadMore: () => setLimit((current) => current + PAGE_SIZE) };
}
