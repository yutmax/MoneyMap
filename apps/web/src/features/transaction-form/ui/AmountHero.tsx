import type { ReactNode } from 'react';
import { useT } from '@/shared/i18n';
import styles from './TransactionFormModal.module.scss';

interface AmountHeroProps {
  amount: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  /** Валюта под суммой. */
  children?: ReactNode;
}

/**
 * Сумма — первой и крупно: с неё операция начинается в голове («кофе, четыре
 * пятьдесят»), а счёт и дата почти всегда уже верные. Поле открывает цифровую
 * клавиатуру телефона — своей на экране нет: системная знакома руке и умеет
 * вставку.
 */
export function AmountHero({ amount, onChange, readOnly = false, children }: AmountHeroProps) {
  const { t } = useT();
  return (
    <div className={styles.amountHero}>
      <label className={styles.amountLabel}>
        <span className="visually-hidden">{t('transactions.amount')}</span>
        <input
          className={styles.amountInput}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          autoFocus
          readOnly={readOnly}
          value={amount}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      </label>
      {children && <div className={styles.amountCurrency}>{children}</div>}
    </div>
  );
}
