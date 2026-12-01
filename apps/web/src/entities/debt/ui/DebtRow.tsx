import type { DebtResponse } from '@moneymap/shared';
import { useMoney } from '@/entities/currency';
import { cx } from '@/shared/lib';
import { debtSide } from '../lib/debt.ts';
import { useDueLabel } from '../lib/use-due-label.ts';
import { DebtTile } from './DebtTile.tsx';
import styles from './DebtRow.module.scss';

interface DebtRowProps {
  debt: DebtResponse;
  color: string;
  selected?: boolean;
  onOpen: (debt: DebtResponse) => void;
}

/** Человек в списке долгов: инициал, имя со сроком, остаток. */
export function DebtRow({ debt, color, selected = false, onOpen }: DebtRowProps) {
  const money = useMoney();
  const due = useDueLabel()(debt);
  const side = debtSide(debt);

  return (
    <li>
      <button
        type="button"
        className={cx(styles.row, selected && styles.selected)}
        onClick={() => onOpen(debt)}
        aria-current={selected ? 'true' : undefined}
      >
        <DebtTile name={debt.name} color={color} />
        <span className={styles.info}>
          <span className={styles.name}>{debt.name}</span>
          <span className={cx(styles.due, due.overdue && styles.overdue)}>{due.text}</span>
        </span>
        <span className={cx(styles.amount, styles[side])}>
          {money(debt.balance, debt.currencyCode, side === 'closed' ? 'auto' : 'always')}
        </span>
      </button>
    </li>
  );
}
