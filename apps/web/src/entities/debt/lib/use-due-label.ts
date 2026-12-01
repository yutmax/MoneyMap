import { todayIn, type DebtResponse } from '@moneymap/shared';
import { useMe } from '@/entities/user';
import { useT } from '@/shared/i18n';
import { formatDate } from '@/shared/lib';
import { debtSide, isOverdue } from './debt.ts';

/** Подпись о сроке под именем человека. */
export function useDueLabel() {
  const { t, locale } = useT();
  const { user } = useMe();
  const today = todayIn(user?.timezone ?? 'UTC');

  return (debt: DebtResponse): { text: string; overdue: boolean } => {
    if (debtSide(debt) === 'closed') return { text: t('debts.closed'), overdue: false };
    if (debt.dueOn === null) return { text: t('debts.noDue'), overdue: false };

    const overdue = isOverdue(debt, today);
    const date = formatDate(debt.dueOn, locale);
    return { text: t(overdue ? 'debts.overdue' : 'debts.due', { date }), overdue };
  };
}
