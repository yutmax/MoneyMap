import { z } from 'zod';
import { msg } from '../i18n/index.ts';
import { currencyCodeSchema, isoDateSchema, positiveMoneySchema, uuidSchema } from './common.ts';
import { LIMITS } from './limits.ts';

/**
 * Долги между людьми (§8.12).
 *
 * Действия, которые двигают деньги между счётом и долгом. Списание остатка
 * и оплата за меня деньги на счетах не двигают — у них свои запросы.
 */
export const DEBT_MOVES = ['lend', 'borrow', 'returned', 'repaid'] as const;
export type DebtMove = (typeof DEBT_MOVES)[number];

/** `covered` — за меня заплатили, `forgiven` — остаток простили. */
export const DEBT_ACTIONS = [...DEBT_MOVES, 'covered', 'forgiven'] as const;
export type DebtAction = (typeof DEBT_ACTIONS)[number];

/** Дал и вернул уводят деньги со счёта, взял и получил назад — приводят. */
export function debtMoveLeavesAccount(move: DebtMove): boolean {
  return move === 'lend' || move === 'repaid';
}

const personNameSchema = z
  .string()
  .trim()
  .min(1, { message: msg('validation.debt.name') })
  .max(LIMITS.nameMax, { message: msg('validation.name.max', { count: LIMITS.nameMax }) });

const noteSchema = z.string().trim().max(500).optional();

/** Чей долг: уже заведённый или нового человека — ровно одно из двух. */
const whoShape = {
  debtId: uuidSchema.optional(),
  person: z.object({ name: personNameSchema, currencyCode: currencyCodeSchema }).optional(),
};

const onePerson = (v: { debtId?: string | undefined; person?: object | undefined }) =>
  (v.debtId === undefined) !== (v.person === undefined);

const onePersonIssue = { message: msg('validation.debt.person'), path: ['debtId'] };

export const createDebtEntrySchema = z
  .object({
    ...whoShape,
    action: z.enum(DEBT_MOVES, { message: msg('validation.debt.action') }),
    /**
     * Счёт, через который прошли деньги. null — прошли мимо учёта: старый
     * долг, который заводят остатком, или наличные, которых нет в приложении.
     */
    accountId: uuidSchema.nullable(),
    /** В валюте долга. */
    amount: positiveMoneySchema,
    /** В валюте счёта. Обязательна, только когда валюты различаются. */
    accountAmount: positiveMoneySchema.optional(),
    occurredOn: isoDateSchema,
    /** Срок возврата. Не прислан — остаётся прежним, null — снимается. */
    dueOn: isoDateSchema.nullable().optional(),
    note: noteSchema,
  })
  .refine(onePerson, onePersonIssue);

/** За меня заплатили: расход есть, денег со счёта не ушло, долг вырос. */
export const createDebtExpenseSchema = z
  .object({
    ...whoShape,
    categoryId: uuidSchema.nullable().optional(),
    amount: positiveMoneySchema,
    /** Валюта чека. По умолчанию — валюта долга. */
    currency: currencyCodeSchema.optional(),
    amountAccount: positiveMoneySchema.optional(),
    occurredOn: isoDateSchema,
    note: noteSchema,
  })
  .refine(onePerson, onePersonIssue);

export const forgiveDebtSchema = z.object({
  categoryId: uuidSchema.nullable().optional(),
  occurredOn: isoDateSchema,
  note: noteSchema,
});

export const updateDebtSchema = z
  .object({
    name: personNameSchema.optional(),
    dueOn: isoDateSchema.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: msg('validation.nothingToChange') });

export const debtIdParamSchema = z.object({ id: uuidSchema });

export type CreateDebtEntryInput = z.infer<typeof createDebtEntrySchema>;
export type CreateDebtExpenseInput = z.infer<typeof createDebtExpenseSchema>;
export type ForgiveDebtInput = z.infer<typeof forgiveDebtSchema>;
export type UpdateDebtInput = z.infer<typeof updateDebtSchema>;

/** Один человек в одной валюте. */
export interface DebtResponse {
  id: string;
  name: string;
  currencyCode: string;
  /** Больше нуля — должны вам, меньше — должны вы, ноль — расчёты закончены. */
  balance: string;
  /** Срок возврата. У закрытого долга его нет. */
  dueOn: string | null;
  createdAt: string;
}

export interface DebtEntry {
  /** Операция, которую нужно удалить, чтобы удалить запись. */
  id: string;
  action: DebtAction;
  /** Со знаком, в валюте долга: плюс — вам должны больше. */
  amount: string;
  occurredOn: string;
  /** null — деньги прошли мимо счетов. */
  accountName: string | null;
  categoryKey: string | null;
  note: string | null;
}

/** Сколько из нынешнего долга уже закрыто. */
export interface DebtProgress {
  /** Сколько всего было должно. */
  total: string;
  paid: string;
}

export interface DebtDetails {
  debt: DebtResponse;
  entries: DebtEntry[];
  /** null, если долг закрыт или по нему ещё ничего не возвращали. */
  progress: DebtProgress | null;
}

export interface DebtList {
  baseCurrency: string;
  /** Суммы в базовой валюте, обе положительные. */
  owedToMe: string;
  owedByMe: string;
  /** Валюты без курса: в суммы не вошли. */
  missing: string[];
  debts: DebtResponse[];
}
