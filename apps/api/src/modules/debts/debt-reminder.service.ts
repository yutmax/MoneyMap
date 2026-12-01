import { abs, dateIn, isNegative, isZero, timeIn } from '@moneymap/shared';
import { and, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import type { Db } from '../../db/index.ts';
import { accounts, notifications, transactions, users } from '../../db/schema.ts';

/** Раньше этого часа по местному времени не беспокоим. */
const FROM_TIME = '09:00';

/**
 * Напоминания о сроке возврата долга (§8.12).
 *
 * Срабатывает в день срока и один раз на срок: `dueNotifiedOn` хранит дату,
 * о которой уже сказали, и сдвинутый срок напомнит о себе снова. Если сервер
 * в нужный день не работал, напоминание придёт позже, а не пропадёт.
 *
 * Строка захватывается условным обновлением до вставки уведомления — по той
 * же причине, что у напоминаний о сверке: дубль хуже пропуска.
 */
export async function fireDueDebts(db: Db, now: Date = new Date()): Promise<{ fired: number }> {
  const movement = sql`coalesce((
    select sum(${transactions.amountAccount})
    from ${transactions}
    where ${transactions.accountId} = ${accounts.id}
      and ${transactions.deletedAt} is null
  ), 0)`;

  const rows = await db
    .select({
      id: accounts.id,
      userId: accounts.userId,
      name: accounts.name,
      currencyCode: accounts.currencyCode,
      dueOn: accounts.dueOn,
      balance: sql<string>`(${accounts.openingBalance} + (${movement}))`,
      timezone: users.timezone,
    })
    .from(accounts)
    .innerJoin(users, eq(users.id, accounts.userId))
    .where(
      and(
        eq(accounts.type, 'debt'),
        isNull(accounts.deletedAt),
        isNotNull(accounts.dueOn),
        or(isNull(accounts.dueNotifiedOn), sql`${accounts.dueNotifiedOn} <> ${accounts.dueOn}`),
      ),
    );

  let fired = 0;

  for (const row of rows) {
    const dueOn = row.dueOn as string;
    const zone = row.timezone ?? 'UTC';
    if (isZero(row.balance)) continue;
    if (dateIn(zone, now) < dueOn || timeIn(zone, now) < FROM_TIME) continue;

    const [claimed] = await db
      .update(accounts)
      .set({ dueNotifiedOn: dueOn })
      .where(
        and(
          eq(accounts.id, row.id),
          eq(accounts.dueOn, dueOn),
          or(isNull(accounts.dueNotifiedOn), sql`${accounts.dueNotifiedOn} <> ${dueOn}::date`),
        ),
      )
      .returning({ id: accounts.id });
    if (!claimed) continue;

    await db.insert(notifications).values({
      userId: row.userId,
      kind: isNegative(row.balance) ? 'debt_due_mine' : 'debt_due_theirs',
      payload: { name: row.name, amount: abs(row.balance), currency: row.currencyCode, dueOn },
    });
    fired += 1;
  }

  return { fired };
}
