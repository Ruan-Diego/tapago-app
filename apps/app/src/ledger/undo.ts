import { UNDO_WINDOW_MS } from '@tapago/core';
import { create } from 'zustand';

export interface PendingUndo {
  /** O lançamento. */
  id: string;
  /** Chamado uma vez só, se o usuário desfizer a tempo. */
  revert: () => void;
  /** O nome da atividade, para o leitor de tela dizer o que o botão desfaz. */
  name: string;
  text: string;
  /** Etiqueta em destaque, como "+R$ 10". */
  amount: string;
  /** Até quando vale, em milissegundos. */
  expiresAt: number;
}

/** Os registros que ainda podem ser desfeitos, do mais antigo ao mais novo. */
export const useUndo = create<{ pending: PendingUndo[] }>(() => ({ pending: [] }));

export function offerUndo(undo: Omit<PendingUndo, 'expiresAt'>) {
  const expiresAt = Date.now() + UNDO_WINDOW_MS;
  useUndo.setState(({ pending }) => ({ pending: [...pending, { ...undo, expiresAt }] }));
}

/** Tira um registro da fila. `false` se ele já tinha saído ou vencido. */
export function takeUndo(id: string): boolean {
  const { pending } = useUndo.getState();
  const found = pending.find((candidate) => candidate.id === id);
  if (!found) return false;
  useUndo.setState({ pending: pending.filter((candidate) => candidate.id !== id) });
  return found.expiresAt > Date.now();
}

/** Desfazer pelo aviso. Sai da fila antes de gravar: um toque duplo não estorna duas vezes. */
export function runUndo({ id, revert }: PendingUndo) {
  if (takeUndo(id)) revert();
}

export function dropExpired() {
  const now = Date.now();
  useUndo.setState(({ pending }) => ({
    pending: pending.filter((candidate) => candidate.expiresAt > now),
  }));
}

export function clearUndo() {
  useUndo.setState({ pending: [] });
}
