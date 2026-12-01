import { abs, add, isNegative, isZero } from './money.ts';

/**
 * Сколько из нынешнего долга уже закрыто.
 *
 * Считается от последнего нуля: если человек занял, вернул и занял снова,
 * старый круг к новому долгу отношения не имеет, и «возвращено 500 из 600»
 * после него было бы неправдой. Переход через ноль — тоже начало нового
 * круга: долг сменил сторону, и остаток от перехода становится его началом.
 *
 * `movements` — изменения долга от старых к новым, со знаком.
 */
export function debtProgress(movements: readonly string[]): { total: string; paid: string } | null {
  let balance = '0';
  let total = '0';
  let paid = '0';

  for (const amount of movements) {
    const next = add(balance, amount);
    const sameSide = !isZero(next) && !isZero(balance) && isNegative(next) === isNegative(balance);

    if (!sameSide) {
      total = isZero(next) ? '0' : abs(next);
      paid = '0';
    } else if (isNegative(amount) === isNegative(balance)) {
      total = add(total, abs(amount));
    } else {
      paid = add(paid, abs(amount));
    }
    balance = next;
  }

  return isZero(balance) || isZero(paid) ? null : { total, paid };
}
