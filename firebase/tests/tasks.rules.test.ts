/** Tarefas do dia (R21): as escritas do app e o que as regras recusam. */
import { entrySchema, taskSchema, type Task } from '@tapago/core';
import { decodeData, encodeData, type WriteOp } from '@tapago/data/documents';
import {
  chargeTaskOps,
  closeTaskOp,
  completeTaskOps,
  createTaskOp,
  markDeletingOp,
  undoPenaltyOps,
  undoTaskOps,
  updateTaskOp,
} from '@tapago/data/writes';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  orderBy,
  query,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

let env: RulesTestEnvironment;

const day = '2026-12-10';
const at = new Date('2026-12-10T15:00:00Z');
const context = {
  uid: 'ana',
  at,
  deviceId: 'web-1',
  timeZone: 'America/Sao_Paulo',
  dayStartHour: 0,
};
/** Dois dias depois: os dias 10 e 11 já passaram. */
const later = { ...context, at: new Date('2026-12-12T15:00:00Z') };
const values = { name: 'Dentista', value: 2000, minutes: 60 };
const taskDoc = { ...values, day, status: 'open', openDay: day, createdAt: at };
const path = 'users/ana/tasks/t1';

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-tapago-tasks',
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});

afterAll(async () => {
  await env?.cleanup();
});

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (admin) => {
    const db = admin.firestore();
    for (const uid of ['ana', 'bia']) {
      await setDoc(doc(db, `users/${uid}`), { name: uid, balance: 0 });
      await setDoc(doc(db, `users/${uid}/tasks/t1`), taskDoc);
    }
  });
});

const as = (uid: string) => env.authenticatedContext(uid).firestore() as unknown as Firestore;

function commit(db: Firestore, ops: readonly WriteOp[]) {
  const batch = writeBatch(db);
  for (const op of ops) {
    const ref = doc(db, op.path);
    if (op.kind === 'delete') {
      batch.delete(ref);
      continue;
    }
    const data = encodeData(op.data, { increment, deleteField });
    if (op.kind === 'set') batch.set(ref, data);
    else if (op.kind === 'merge') batch.set(ref, data, { merge: true });
    else batch.update(ref, data);
  }
  return batch.commit();
}

async function read(db: Firestore, docPath: string) {
  const data = (await getDoc(doc(db, docPath))).data();
  return data && decodeData(data);
}

const task = async (db: Firestore): Promise<Task> => ({
  ...taskSchema.parse(await read(db, path)),
  id: 't1',
});

const balance = async (db: Firestore) => (await read(db, 'users/ana'))?.balance;

const entry = async (db: Firestore, id: string) => ({
  ...entrySchema.parse(await read(db, `users/ana/entries/${id}`)),
  id,
});

describe('o ciclo de uma tarefa', () => {
  it('criar, editar e fechar', async () => {
    const db = as('ana');
    await assertSucceeds(commit(db, [createTaskOp('ana', 't2', values, day, at)]));
    await assertSucceeds(commit(db, [updateTaskOp('ana', 't2', { ...values, value: 500 })]));
    await assertSucceeds(commit(db, [closeTaskOp('ana', 't2', 'dropped')]));
    await assertSucceeds(commit(db, [closeTaskOp('ana', 't1', 'late')]));
  });

  it('só as abertas aparecem na lista do app', async () => {
    const db = as('ana');
    await commit(db, [createTaskOp('ana', 't2', values, '2026-12-11', at)]);
    await commit(db, [closeTaskOp('ana', 't1', 'late')]);
    const open = await getDocs(query(collection(db, 'users/ana/tasks'), orderBy('openDay', 'asc')));
    expect(open.docs.map(({ id }) => id)).toEqual(['t2']);
  });

  it('feita no dia, paga uma vez só', async () => {
    const db = as('ana');
    const open = await task(db);
    await assertSucceeds(commit(db, completeTaskOps(context, open, 'e1')));
    expect(await balance(db)).toBe(2000);
    expect(await task(db)).toMatchObject({ status: 'done' });
    await assertFails(commit(db, completeTaskOps(context, open, 'e2')));
  });

  it('desconta cada dia uma vez só, do mais antigo ao mais novo', async () => {
    const db = as('ana');
    const open = await task(db);
    await assertSucceeds(commit(db, chargeTaskOps(later, open, '2026-12-10')));
    await assertSucceeds(commit(db, chargeTaskOps(later, open, '2026-12-11')));
    expect(await balance(db)).toBe(-4000);
    expect(await task(db)).toMatchObject({ status: 'open', chargedThrough: '2026-12-11' });
    expect(await read(db, 'users/ana/daily/2026-12-10')).toMatchObject({ lost: 2000 });

    // Outro aparelho, que não sabia do desconto.
    await assertFails(commit(db, chargeTaskOps(later, open, '2026-12-10')));
    await assertFails(commit(db, chargeTaskOps(later, open, '2026-12-11')));
    expect(await balance(db)).toBe(-4000);
  });

  it('com atraso, não paga nem desconta mais', async () => {
    const db = as('ana');
    const open = await task(db);
    await commit(db, chargeTaskOps(later, open, '2026-12-10'));
    await assertFails(commit(db, completeTaskOps(later, open, 'e1')));
    await assertSucceeds(commit(db, [closeTaskOp('ana', 't1', 'late')]));
    await assertFails(commit(db, chargeTaskOps(later, open, '2026-12-11')));
    expect(await balance(db)).toBe(-2000);
  });

  it('desfazer reabre no mesmo dia e pode ser feita de novo', async () => {
    const db = as('ana');
    await commit(db, completeTaskOps(context, await task(db), 'e1'));
    await assertSucceeds(commit(db, undoTaskOps(context, await entry(db, 'e1'))));
    expect(await balance(db)).toBe(0);
    expect(await task(db)).toMatchObject({ status: 'open', openDay: day });
    await assertSucceeds(commit(db, completeTaskOps(context, await task(db), 'e2')));
    expect(await balance(db)).toBe(2000);
  });

  it('desfazer dias depois só estorna', async () => {
    const db = as('ana');
    await commit(db, completeTaskOps(context, await task(db), 'e1'));
    await assertSucceeds(commit(db, undoTaskOps(later, await entry(db, 'e1'))));
    expect(await balance(db)).toBe(0);
    expect(await task(db)).toMatchObject({ status: 'dropped' });
  });

  it('desfazer um desconto devolve o valor, e o dia não é descontado de novo', async () => {
    const db = as('ana');
    const open = await task(db);
    await commit(db, chargeTaskOps(later, open, day));
    const penalty = await entry(db, `task_t1_${day}`);
    await assertSucceeds(commit(db, undoPenaltyOps(later, penalty)));
    expect(await balance(db)).toBe(0);
    expect(await read(db, `users/ana/daily/${day}`)).toMatchObject({ lost: 0 });
    await assertFails(commit(db, chargeTaskOps(later, open, day)));
    await assertFails(commit(db, undoPenaltyOps(later, penalty)));
  });

  it('é apagada ao excluir a conta, e só então', async () => {
    const db = as('ana');
    await assertFails(deleteDoc(doc(db, path)));
    await commit(db, [markDeletingOp('ana')]);
    await assertSucceeds(deleteDoc(doc(db, path)));
  });
});

describe('o que as regras recusam', () => {
  it('outro uid', async () => {
    const db = as('bia');
    await assertFails(getDoc(doc(db, path)));
    await assertFails(commit(db, [createTaskOp('ana', 't2', values, day, at)]));
    await assertFails(commit(db, [closeTaskOp('ana', 't1', 'late')]));
    await assertFails(commit(db, completeTaskOps(context, await task(as('ana')), 'e1')));
  });

  it.each([
    ['nome vazio', { name: '' }],
    ['valor zero', { value: 0 }],
    ['sem duração', { minutes: 0 }],
    ['dia inválido', { day: 'hoje', openDay: 'hoje' }],
    ['dia da lista diferente', { openDay: '2026-12-11' }],
    ['já feita', { status: 'done' }],
    ['já descontada', { chargedThrough: day }],
    ['campo a mais', { extra: 1 }],
  ])('tarefa com %s', async (_label, change) => {
    await assertFails(setDoc(doc(as('ana'), 'users/ana/tasks/t2'), { ...taskDoc, ...change }));
  });

  it('mudar o dia, reabrir uma encerrada ou editar uma feita', async () => {
    const db = as('ana');
    await assertFails(updateDoc(doc(db, path), { day: '2026-12-20', openDay: '2026-12-20' }));
    await commit(db, completeTaskOps(context, await task(db), 'e1'));
    await assertFails(updateDoc(doc(db, path), { value: 5 }));
    await assertFails(commit(db, [closeTaskOp('ana', 't1', 'late')]));
    await commit(db, undoTaskOps(later, await entry(db, 'e1')));
    await assertFails(updateDoc(doc(db, path), { status: 'open', openDay: day }));
  });

  it('marcar um dia como descontado sem o lançamento', async () => {
    await assertFails(updateDoc(doc(as('ana'), path), { chargedThrough: day }));
  });

  it('desfazer deixando a tarefa como feita', async () => {
    const db = as('ana');
    await commit(db, completeTaskOps(context, await task(db), 'e1'));
    const ops = undoTaskOps(context, await entry(db, 'e1'));
    await assertFails(commit(db, ops.slice(0, 3)));
  });

  async function chargeWith(change: Record<string, unknown>, entryPath?: string) {
    const db = as('ana');
    const ops = chargeTaskOps(later, await task(db), day).map((op, index) =>
      index === 0 && op.kind === 'set'
        ? { ...op, path: entryPath ?? op.path, data: { ...op.data, ...change } }
        : op,
    );
    return commit(db, ops);
  }

  it.each([
    ['outro valor', { value: 1 }, undefined],
    ['minutos', { minutes: 60 }, undefined],
    ['um dia diferente do id', { day: '2026-12-11' }, undefined],
    ['id solto', {}, 'users/ana/entries/x1'],
    ['um dia anterior ao da tarefa', { day: '2026-12-09' }, 'users/ana/entries/task_t1_2026-12-09'],
  ])('desconto com %s', async (_label, change, entryPath) => {
    await assertFails(chargeWith(change, entryPath));
  });

  it('pagar com outro valor ou sem fechar a tarefa', async () => {
    const db = as('ana');
    const open = await task(db);
    await assertFails(commit(db, completeTaskOps(context, { ...open, value: 9999 }, 'e1')));
    await assertFails(commit(db, completeTaskOps(context, open, 'e1').slice(0, 3)));
  });
});
