import type { DebtMove } from '@moneymap/shared';

/** С чем открыть форму долга: действие и, если известен, человек. */
export interface DebtStart {
  action: DebtMove;
  debtId?: string;
  /** Остаток для возврата: возвращают чаще всего целиком. */
  amount?: string;
}
