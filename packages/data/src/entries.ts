import { entrySchema, type Entry } from '@tapago/core';

import { backend } from './backend';
import { decodeData, type DocData, type QueryResult, type QuerySpec } from './documents';
import { parseDocs } from './parse';
import type { Unsubscribe } from './types';
import { paths } from './writes';

export interface EntryPage {
  entries: Entry[];
  /** `false` quando o servidor confirmou que não há lançamentos mais antigos. */
  hasMore: boolean;
}

function newestFirst(uid: string, limit: number, after?: Date): QuerySpec {
  return {
    path: paths.entries(uid),
    orderBy: { field: 'at', direction: 'desc' },
    limit,
    after,
  };
}

function toPage({ docs, fromCache }: QueryResult, limit: number): EntryPage {
  return {
    entries: parseDocs(entrySchema, docs),
    // Sem internet, uma página incompleta pode ser só o que há no cache.
    hasMore: docs.length === limit || fromCache,
  };
}

/** Lançamentos sempre paginados, por causa da cota de leituras do Spark. */
export const entriesRepository = {
  /** A primeira página, em tempo real. */
  watchRecent(
    uid: string,
    limit: number,
    onChange: (page: EntryPage) => void,
    onError: (error: Error) => void,
  ): Unsubscribe {
    return backend.watchQuery(
      newestFirst(uid, limit),
      (result) => onChange(toPage(result, limit)),
      onError,
    );
  },

  /**
   * Todos os lançamentos desde `from`, em tempo real, para os rankings do período. O listener é
   * um só enquanto o Histórico está aberto: depois da primeira leitura, só as mudanças custam.
   */
  watchSince(
    uid: string,
    from: Date,
    onChange: (entries: Entry[]) => void,
    onError: (error: Error) => void,
  ): Unsubscribe {
    return backend.watchQuery(
      { path: paths.entries(uid), orderBy: { field: 'at', direction: 'desc' }, from },
      ({ docs }) => onChange(parseDocs(entrySchema, docs)),
      onError,
    );
  },

  /**
   * O livro-caixa inteiro, lido do servidor, para conferir o saldo. `complete` é falso sem
   * internet ou com algum documento ilegível: a soma não valeria.
   */
  async getAll(uid: string): Promise<{ entries: Entry[]; complete: boolean }> {
    const { docs, fromCache } = await backend.getQuery({
      path: paths.entries(uid),
      orderBy: { field: 'at', direction: 'desc' },
    });
    const entries = parseDocs(entrySchema, docs);
    return { entries, complete: !fromCache && entries.length === docs.length };
  },

  /** Um lançamento pelo id, ou `null` se não existe. */
  async get(uid: string, id: string): Promise<Entry | null> {
    const { data, exists } = await backend.getDoc(`${paths.entries(uid)}/${id}`);
    return exists ? { ...entrySchema.parse(decodeData(data as DocData)), id } : null;
  },

  /**
   * As recompensas avulsas resgatadas, da mais nova à mais antiga (R20). Só elas têm
   * `redeemedAt`, e ordenar por um campo deixa de fora quem não o tem: não se lê mais nada.
   */
  watchRedeemed(
    uid: string,
    limit: number,
    onChange: (page: EntryPage) => void,
    onError: (error: Error) => void,
  ): Unsubscribe {
    return backend.watchQuery(
      {
        path: paths.entries(uid),
        orderBy: { field: 'redeemedAt', direction: 'desc' },
        limit,
      },
      ({ docs }) =>
        onChange({ entries: parseDocs(entrySchema, docs), hasMore: docs.length === limit }),
      onError,
    );
  },

  /** Lançamentos anteriores a `before`, lidos uma vez. */
  async getOlder(uid: string, before: Date, limit: number): Promise<EntryPage> {
    return toPage(await backend.getQuery(newestFirst(uid, limit, before)), limit);
  },
};
