import {
  createDebtEntrySchema,
  createDebtExpenseSchema,
  debtIdParamSchema,
  forgiveDebtSchema,
  updateDebtSchema,
} from '@moneymap/shared';
import type { FastifyInstance } from 'fastify';
import { db } from '../../db/index.ts';
import { idempotencyKeyOf } from '../../lib/idempotency.ts';
import { scopeOf } from '../../lib/scoping.ts';
import { parse } from '../../lib/validate.ts';
import { getAuth, requireAuth } from '../../plugins/require-auth.ts';
import {
  createDebtEntry,
  createDebtExpense,
  deleteDebt,
  forgiveDebt,
  getDebtDetails,
  listDebts,
  updateDebt,
} from './debt.service.ts';

/** Долги (§8.12). */
export async function debtRoutes(app: FastifyInstance): Promise<void> {
  app.addHook('preHandler', requireAuth);

  app.get('/', async (request, reply) => {
    const scope = scopeOf(getAuth(request).userId);
    return reply.send(await listDebts(db, scope));
  });

  app.get('/:id', async (request, reply) => {
    const scope = scopeOf(getAuth(request).userId);
    const { id } = parse(debtIdParamSchema, request.params);
    return reply.send(await getDebtDetails(db, scope, id));
  });

  app.post('/entries', async (request, reply) => {
    const scope = scopeOf(getAuth(request).userId);
    const input = parse(createDebtEntrySchema, request.body);
    const debt = await createDebtEntry(db, scope, input, idempotencyKeyOf(request));
    return reply.code(201).send({ debt });
  });

  app.post('/expenses', async (request, reply) => {
    const scope = scopeOf(getAuth(request).userId);
    const input = parse(createDebtExpenseSchema, request.body);
    const transaction = await createDebtExpense(db, scope, input, idempotencyKeyOf(request));
    return reply.code(201).send({ transaction });
  });

  app.post('/:id/forgive', async (request, reply) => {
    const scope = scopeOf(getAuth(request).userId);
    const { id } = parse(debtIdParamSchema, request.params);
    const input = parse(forgiveDebtSchema, request.body);
    return reply.send({ debt: await forgiveDebt(db, scope, id, input) });
  });

  app.patch('/:id', async (request, reply) => {
    const scope = scopeOf(getAuth(request).userId);
    const { id } = parse(debtIdParamSchema, request.params);
    const input = parse(updateDebtSchema, request.body);
    return reply.send({ debt: await updateDebt(db, scope, id, input) });
  });

  app.delete('/:id', async (request, reply) => {
    const scope = scopeOf(getAuth(request).userId);
    const { id } = parse(debtIdParamSchema, request.params);
    await deleteDebt(db, scope, id);
    return reply.send({ ok: true });
  });
}
