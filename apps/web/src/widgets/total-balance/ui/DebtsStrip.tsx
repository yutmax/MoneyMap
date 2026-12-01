import { isZero } from '@moneymap/shared';
import { Link } from 'react-router';
import { useMoney } from '@/entities/currency';
import { useDebts } from '@/entities/debt';
import { ROUTES } from '@/shared/config';
import { useT } from '@/shared/i18n';
import styles from './TotalBalance.module.scss';

/**
 * Строка долгов под балансом (§8.12).
 *
 * В сам баланс они не входят: он отвечает, сколько денег есть сейчас. Нет
 * долгов — нет и строки.
 */
export function DebtsStrip() {
  const { t } = useT();
  const money = useMoney();
  const { data } = useDebts();

  const items = data
    ? ([
        ['theirs', data.owedToMe],
        ['mine', data.owedByMe],
      ] as const)
    : [];
  const shown = items.filter(([, amount]) => !isZero(amount));
  if (!data || shown.length === 0) return null;

  return (
    <div className={styles.debts}>
      {shown.map(([side, amount]) => (
        <Link key={side} to={ROUTES.debts} className={styles.debt}>
          {t(`debts.${side}`)}
          <span className={styles[side]}>{money(amount, data.baseCurrency)}</span>
        </Link>
      ))}
    </div>
  );
}
