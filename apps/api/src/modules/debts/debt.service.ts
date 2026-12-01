import {
  abs,
  add,
  compare,
  convert,
  debtMoveLeavesAccount,
  debtProgress,
  divide,
  isNegative,
  isZero,
  negate,
  PIVOT_CURRENCY,
  toMoney,
  todayUtc,
  type CreateDebtEntryInput,
  type CreateDebtExpenseInput,
  type DebtAction,
  type DebtDetails,
  type DebtList,
  type DebtResponse,
  type ForgiveDebtInput,
  type TransactionResponse,
  type UpdateDebtInput,
} from '@moneymap/shared';
import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { Db, DbExecutor } from '../../db/index.ts';
import { accounts, categories, currencies, transactions, users } from '../../db/schema.ts';
import { badRequest, conflict, notFound } from '../../lib/errors.ts';
import type { Scope } from '../../lib/scoping.ts';
import { getRatesTo } from '../rates/rate.service.ts';
import { assertCurrencyExists } from '../reference/currency.service.ts';
import {
  createTransaction,
  findByIdempotencyKey,
  isUniqueViolation,
} from '../transactions/transaction.service.ts';

/**
 * Долги (§8.12).
 *
 * Долг — это счёт вида `debt` на человека и валюту, а выдача и возврат —
 * перевод между ним и обычным счётом. Отсюда бесплатно берётся главное:
 * переводы не попадают в доходы, расходы и бюджеты, а остаток долга считается
 * той же суммой операций, что и баланс счёта.
 *
 * От обычного перевода отличий два. Нога на обычном счёте необязательна:
 * деньги могли пройти мимо учёта. И обе ноги помнят долг и вид действия.
 */

/* ───────────────────────────────── чтение ───────────────────────────────── */

const movement = sql`coalesce((
  select sum(${transactions.amountAccount})
  from ${transactions}
  where ${transactions.accountId} = ${accounts.id}
    and ${transactions.deletedAt} is null
), 0)`;

const selection = {
  id: accounts.id,
  name: accounts.name,
  currencyCode: accounts.currencyCode,
  // Вложенность в другой sql обязательна: без неё Drizzle печатает колонки
  // без имени таблицы (см. account.service).
  balance: sql<string>`(${accounts.openingBalance} + (${movement}))`.as('balance'),
  dueOn: accounts.dueOn,
  createdAt: accounts.createdAt,
};

interface DebtRow {
  id: string;
  name: string;
  currencyCode: string;
  balance: string;
  dueOn: string | null;
  createdAt: Date;
}

function toResponse(row: DebtRow): DebtResponse {
  return {
    id: row.id,
    name: row.name,
    currencyCode: row.currencyCode,
    balance: row.balance,
    // У закрытого долга срока нет. В базе он остаётся: удаление последнего
    // возврата открывает долг заново, и срок должен вернуться вместе с ним.
    dueOn: isZero(row.balance) ? null : row.dueOn,
    createdAt: row.createdAt.toISOString(),
  };
}

const isDebt = eq(accounts.type, 'debt');

async function getDebt(db: DbExecutor, scope: Scope, id: string): Promise<DebtResponse> {
  const [row] = await db
    .select(selection)
    .from(accounts)
    .where(scope.own(accounts, isDebt, eq(accounts.id, id)))
    .limit(1);

  if (!row) throw notFound('errors.debtNotFound');
  return toResponse(row);
}

export async function listDebts(db: Db, scope: Scope): Promise<DebtList> {
  const rows = await db
    .select(selection)
    .from(accounts)
    .where(scope.own(accounts, isDebt))
    .orderBy(asc(accounts.createdAt));
  const debts = rows.map(toResponse);

  const [user] = await db
    .select({ baseCurrency: users.baseCurrency, decimals: currencies.decimals })
    .from(users)
    .leftJoin(currencies, eq(currencies.code, users.baseCurrency))
    .where(eq(users.id, scope.ownerId))
    .limit(1);
  const base = user?.baseCurrency ?? PIVOT_CURRENCY;
  const decimals = user?.decimals ?? 2;

  const open = debts.filter((debt) => !isZero(debt.balance));
  const codes = [...new Set(open.map((debt) => debt.currencyCode))];
  const rates = await getRatesTo(db, codes, base, todayUtc());

  let owedToMe = '0';
  let owedByMe = '0';
  const missing = new Set<string>();
  for (const debt of open) {
    const rate = rates.get(debt.currencyCode);
    // Без курса долг не подставляется нулём, а уезжает в missing — то же
    // правило, что у сводного баланса (§8.6).
    if (!rate) {
      missing.add(debt.currencyCode);
      continue;
    }
    const value = convert(abs(debt.balance), rate.rate, decimals);
    if (isNegative(debt.balance)) owedByMe = add(owedByMe, value);
    else owedToMe = add(owedToMe, value);
  }

  return { baseCurrency: base, owedToMe, owedByMe, missing: [...missing].sort(), debts };
}

export async function getDebtDetails(db: Db, scope: Scope, id: string): Promise<DebtDetails> {
  const debt = await getDebt(db, scope, id);

  // Вторая нога — та, что на обычном счёте. Её может не быть: деньги прошли
  // мимо учёта или счёт с тех пор удалили.
  const other = alias(transactions, 'other');
  const otherAccount = alias(accounts, 'other_account');

  const rows = await db
    .select({
      id: transactions.id,
      action: transactions.debtAction,
      amount: transactions.amountAccount,
      occurredOn: transactions.occurredOn,
      accountName: otherAccount.name,
      categoryKey: categories.defaultKey,
      note: transactions.note,
    })
    .from(transactions)
    .leftJoin(
      other,
      and(
        eq(other.transferGroupId, transactions.transferGroupId),
        ne(other.id, transactions.id),
        isNull(other.deletedAt),
      ),
    )
    .leftJoin(otherAccount, eq(otherAccount.id, other.accountId))
    .leftJoin(categories, eq(categories.id, transactions.categoryId))
    .where(scope.own(transactions, eq(transactions.accountId, id)))
    .orderBy(asc(transactions.occurredOn), asc(transactions.createdAt));

  return {
    debt,
    progress: debtProgress(rows.map((row) => row.amount)),
    entries: rows.reverse().map((row) => ({ ...row, action: row.action as DebtAction })),
  };
}

/* ──────────────────────────────── изменение ─────────────────────────────── */

/**
 * Долг под блокировкой до конца транзакции.
 *
 * «Не больше остатка» — проверка и запись: без блокировки два одновременных
 * возврата прочитают один и тот же остаток и оба пройдут.
 */
async function lockDebt(tx: DbExecutor, scope: Scope, id: string): Promise<DebtResponse> {
  const [locked] = await tx
    .select({ id: accounts.id })
    .from(accounts)
    .where(scope.own(accounts, isDebt, eq(accounts.id, id)))
    .for('update');

  if (!locked) throw notFound('errors.debtNotFound');
  return getDebt(tx, scope, id);
}

/**
 * Второй долг с тем же именем в той же валюте — почти всегда промах: человек
 * забыл, что уже завёл его, и остаток разошёлся бы на две строки.
 */
async function assertNameFree(
  tx: DbExecutor,
  scope: Scope,
  name: string,
  currencyCode: string,
  exceptId?: string,
): Promise<void> {
  // Имена сверяются под блокировкой пользователя: два одновременных
  // запроса иначе оба увидели бы, что имя свободно.
  await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, scope.ownerId))
    .for('no key update');

  // Регистр сравнивается здесь, а не через lower(): в локали C Postgres не
  // знает кириллицы, и «Саша» с «саша» для него разные имена.
  const rows = await tx
    .select({ name: accounts.name })
    .from(accounts)
    .where(
      scope.own(
        accounts,
        isDebt,
        eq(accounts.currencyCode, currencyCode),
        exceptId ? ne(accounts.id, exceptId) : undefined,
      ),
    );

  const wanted = name.toLowerCase();
  if (rows.some((row) => row.name.toLowerCase() === wanted)) throw conflict('errors.debtExists');
}

async function createDebt(
  tx: DbExecutor,
  scope: Scope,
  person: { name: string; currencyCode: string },
): Promise<DebtResponse> {
  const currency = await assertCurrencyExists(tx, person.currencyCode, 'person.currencyCode');
  await assertNameFree(tx, scope, person.name, currency);

  const [created] = await tx
    .insert(accounts)
    .values(scope.stamp({ name: person.name, type: 'debt' as const, currencyCode: currency }))
    .returning({ id: accounts.id });

  if (!created) throw new Error('Долг не создан');
  return getDebt(tx, scope, created.id);
}

/** Возврат не больше остатка и только в ту сторону, в которую есть долг. */
function assertRepayment(action: DebtAction, balance: string, amount: string): void {
  if (action !== 'returned' && action !== 'repaid') return;

  const open = !isZero(balance) && isNegative(balance) === (action === 'repaid');
  if (!open) throw badRequest('errors.debtNothingToReturn');
  if (compare(amount, abs(balance)) > 0) {
    throw badRequest('errors.debtOverpaid', [
      { path: 'amount', message: 'validation.debt.overpaid' },
    ]);
  }
}

async function debtByKey(db: DbExecutor, scope: Scope, key: string): Promise<DebtResponse | null> {
  const [existing] = await db
    .select({ debtId: transactions.debtId })
    .from(transactions)
    .where(scope.ownIncludingDeleted(transactions, eq(transactions.idempotencyKey, key)))
    .limit(1);

  return existing?.debtId ? getDebt(db, scope, existing.debtId) : null;
}

export async function createDebtEntry(
  db: Db,
  scope: Scope,
  input: CreateDebtEntryInput,
  idempotencyKey?: string,
): Promise<DebtResponse> {
  if (idempotencyKey) {
    const existing = await debtByKey(db, scope, idempotencyKey);
    if (existing) return existing;
  }

  try {
    return await db.transaction((tx) => writeEntry(tx, scope, input, idempotencyKey));
  } catch (error) {
    // Повтор, разошедшийся с первым запросом на миллисекунды. С новым
    // человеком он упирается не в ключ, а в занятое имя — отсюда оба случая.
    if (idempotencyKey) {
      const existing = await debtByKey(db, scope, idempotencyKey);
      if (existing) return existing;
    }
    if (isUniqueViolation(error)) throw conflict('errors.debtExists');
    throw error;
  }
}

async function writeEntry(
  tx: DbExecutor,
  scope: Scope,
  input: CreateDebtEntryInput,
  idempotencyKey?: string,
): Promise<DebtResponse> {
  const debt = input.person
    ? await createDebt(tx, scope, input.person)
    : await lockDebt(tx, scope, input.debtId as string);

  assertRepayment(input.action, debt.balance, input.amount);

  const [account] = input.accountId
    ? await tx
        .select({
          id: accounts.id,
          currencyCode: accounts.currencyCode,
          isArchived: accounts.isArchived,
        })
        .from(accounts)
        .where(scope.own(accounts, ne(accounts.type, 'debt'), eq(accounts.id, input.accountId)))
        .limit(1)
    : [];

  if (input.accountId && !account) throw notFound('errors.accountNotFound');
  if (account?.isArchived) throw badRequest('errors.accountArchived');

  const sameCurrency = !account || account.currencyCode === debt.currencyCode;
  if (!sameCurrency && !input.accountAmount) {
    throw badRequest('errors.currencyMismatch', [
      { path: 'accountAmount', message: 'validation.transfer.toAmountRequired' },
    ]);
  }
  const accountAmount = sameCurrency ? input.amount : (input.accountAmount as string);

  const leaves = debtMoveLeavesAccount(input.action);
  // Курс, как у перевода, несёт принимающая нога, и выводится он из двух
  // сумм: сколько ушло и сколько пришло (§7.2).
  const rate = sameCurrency
    ? '1'
    : toMoney(leaves ? divide(input.amount, accountAmount) : divide(accountAmount, input.amount));

  const common = {
    kind: 'transfer' as const,
    occurredOn: input.occurredOn,
    note: input.note ?? null,
    transferGroupId: crypto.randomUUID(),
    debtId: debt.id,
    debtAction: input.action,
  };

  await tx.insert(transactions).values([
    scope.stamp({
      ...common,
      accountId: debt.id,
      amountOriginal: input.amount,
      currencyOriginal: debt.currencyCode,
      amountAccount: leaves ? input.amount : negate(input.amount),
      fxRate: leaves ? rate : '1',
      // Нога долга есть всегда, поэтому ключ несёт она.
      idempotencyKey: idempotencyKey ?? null,
    }),
    ...(account
      ? [
          scope.stamp({
            ...common,
            accountId: account.id,
            amountOriginal: accountAmount,
            currencyOriginal: account.currencyCode,
            amountAccount: leaves ? negate(accountAmount) : accountAmount,
            fxRate: leaves ? '1' : rate,
            idempotencyKey: null,
          }),
        ]
      : []),
  ]);

  // Новый круг начинается без старого срока: долг закрыли, и дата, к которой
  // ждали прошлые деньги, к новым отношения не имеет.
  const dueOn = input.dueOn !== undefined ? input.dueOn : isZero(debt.balance) ? null : undefined;
  if (dueOn !== undefined) await setDue(tx, scope, debt.id, dueOn);

  return getDebt(tx, scope, debt.id);
}

async function setDue(
  tx: DbExecutor,
  scope: Scope,
  id: string,
  dueOn: string | null,
): Promise<void> {
  await tx
    .update(accounts)
    .set({
      dueOn,
      // Тот же срок повторно не напоминает о себе, сдвинутый — напоминает.
      dueNotifiedOn: sql`case when ${accounts.dueOn} is not distinct from ${dueOn}::date
        then ${accounts.dueNotifiedOn} end`,
      updatedAt: new Date(),
    })
    .where(scope.own(accounts, isDebt, eq(accounts.id, id)));
}

/**
 * За меня заплатили.
 *
 * Обычный расход, только «со счёта» человека: в отчёты и бюджеты он попадает
 * наравне с остальными, деньги на счетах не меняются, долг растёт.
 */
export async function createDebtExpense(
  db: Db,
  scope: Scope,
  { debtId, person, ...input }: CreateDebtExpenseInput,
  idempotencyKey?: string,
): Promise<TransactionResponse> {
  const write = (executor: DbExecutor, accountId: string) =>
    createTransaction(
      executor,
      scope,
      { ...input, accountId, kind: 'expense' },
      { idempotencyKey, debtAction: 'covered' },
    );

  if (!person) return write(db, debtId as string);

  // Повтор запроса с новым человеком упёрся бы в занятое им же имя, поэтому
  // ключ проверяется и до создания человека, и после отказа.
  const known = async () =>
    idempotencyKey ? findByIdempotencyKey(db, scope, idempotencyKey) : null;

  const existing = await known();
  if (existing) return existing;

  try {
    return await db.transaction(async (tx) => write(tx, (await createDebt(tx, scope, person)).id));
  } catch (error) {
    const won = await known();
    if (won) return won;
    throw error;
  }
}

/**
 * Остаток простили.
 *
 * Простил я — деньги, которые мне были должны, стали расходом. Простили
 * мне — стали доходом: я их потратил, а возвращать не придётся.
 */
export async function forgiveDebt(
  db: Db,
  scope: Scope,
  id: string,
  input: ForgiveDebtInput,
): Promise<DebtResponse> {
  return db.transaction(async (tx) => {
    const debt = await lockDebt(tx, scope, id);
    if (isZero(debt.balance)) throw badRequest('errors.debtNothingToReturn');

    await createTransaction(
      tx,
      scope,
      {
        accountId: debt.id,
        categoryId: input.categoryId ?? null,
        kind: isNegative(debt.balance) ? 'income' : 'expense',
        amount: abs(debt.balance),
        occurredOn: input.occurredOn,
        note: input.note,
      },
      { debtAction: 'forgiven' },
    );

    return getDebt(tx, scope, id);
  });
}

export async function updateDebt(
  db: Db,
  scope: Scope,
  id: string,
  input: UpdateDebtInput,
): Promise<DebtResponse> {
  return db.transaction(async (tx) => {
    const debt = await lockDebt(tx, scope, id);

    if (input.name !== undefined) {
      await assertNameFree(tx, scope, input.name, debt.currencyCode, id);
      await tx
        .update(accounts)
        .set({ name: input.name, updatedAt: new Date() })
        .where(scope.own(accounts, isDebt, eq(accounts.id, id)));
    }
    if (input.dueOn !== undefined) await setDue(tx, scope, id, input.dueOn);

    return getDebt(tx, scope, id);
  });
}

/**
 * Долг удаляется вместе с историей, как и счёт (§8.2): уходят обе ноги каждой
 * записи, и остатки счетов возвращаются к тому, какими были бы без неё.
 */
export async function deleteDebt(db: Db, scope: Scope, id: string): Promise<void> {
  const now = new Date();

  await db.transaction(async (tx) => {
    await lockDebt(tx, scope, id);
    await tx
      .update(transactions)
      .set({ deletedAt: now, updatedAt: now })
      .where(scope.own(transactions, eq(transactions.debtId, id)));
    await tx
      .update(accounts)
      .set({ deletedAt: now, updatedAt: now })
      .where(scope.own(accounts, isDebt, eq(accounts.id, id)));
  });
}
