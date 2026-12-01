import { isNegative, isZero, type DebtResponse } from '@moneymap/shared';
import { seriesColor } from '@/shared/ui';

export type DebtSide = 'theirs' | 'mine' | 'closed';

/** Чей долг: должны вам, должны вы или расчёты закончены. */
export function debtSide(debt: Pick<DebtResponse, 'balance'>): DebtSide {
  if (isZero(debt.balance)) return 'closed';
  return isNegative(debt.balance) ? 'mine' : 'theirs';
}

/**
 * Цвет человека — по порядку заведения: список приходит в этом порядке, и
 * закрытый долг не перекрашивает остальных.
 */
export function debtColor(id: string, debts: readonly DebtResponse[] | undefined): string {
  const index = (debts ?? []).findIndex((debt) => debt.id === id);
  return seriesColor(Math.max(index, 0));
}

/** Срок прошёл, а долг ещё открыт. У закрытого сервер срока не отдаёт. */
export function isOverdue(debt: Pick<DebtResponse, 'dueOn'>, today: string): boolean {
  return debt.dueOn !== null && debt.dueOn < today;
}
