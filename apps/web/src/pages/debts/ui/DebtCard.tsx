import { abs, toDecimal, toMoney, type DebtEntry, type DebtResponse } from '@moneymap/shared';
import { useState, type CSSProperties } from 'react';
import { categoryName } from '@/entities/category';
import { useMoney } from '@/entities/currency';
import { DebtTile, debtSide, useDebt, useDueLabel } from '@/entities/debt';
import { useDeleteTransaction, type DebtStart } from '@/features/transaction-form';
import { useT } from '@/shared/i18n';
import { cx, formatDate } from '@/shared/lib';
import { Alert, Button, Icon, Spinner, toast } from '@/shared/ui';
import styles from './DebtCard.module.scss';

interface DebtCardProps {
  debt: DebtResponse;
  color: string;
  onEntry: (start: DebtStart) => void;
  onForgive: () => void;
  onEdit: () => void;
  /** Закрыть панель. В листе не нужен: его закрывает сам лист. */
  onClose?: () => void;
}

/** Человек: остаток, сколько уже вернули, действия и история. */
export function DebtCard({ debt, color, onEntry, onForgive, onEdit, onClose }: DebtCardProps) {
  const { t, locale } = useT();
  const money = useMoney();
  const due = useDueLabel()(debt);
  const details = useDebt(debt.id);
  const remove = useDeleteTransaction();
  /** Запись, которую спросили удалить: вопрос встаёт на место её строки. */
  const [askId, setAskId] = useState<string | null>(null);

  const side = debtSide(debt);
  const sheet = onClose === undefined;
  const progress = details.data?.progress;
  const percent = progress
    ? Math.round(toDecimal(progress.paid).div(toDecimal(progress.total)).toNumber() * 100)
    : 0;

  const meta = (entry: DebtEntry) =>
    [
      formatDate(entry.occurredOn, locale),
      entry.categoryKey ? categoryName(t, entry.categoryKey) : null,
      entry.accountName ??
        (entry.action === 'covered' || entry.action === 'forgiven' ? null : t('debts.noAccount')),
      entry.note,
    ]
      .filter(Boolean)
      .join(' · ');

  const removeEntry = (id: string) =>
    remove.mutate(id, {
      onSuccess: () => {
        toast.success(t('debts.entryDeleted'));
        setAskId(null);
      },
      onError: (error) => toast.error(t(error.message)),
    });

  return (
    <div className={cx(styles.root, !sheet && styles.panel)}>
      <header className={styles.header}>
        <DebtTile name={debt.name} color={color} />
        <div className={styles.who}>
          {/* В листе имя уже стоит в его заголовке. */}
          {!sheet && <h2 className={styles.name}>{debt.name}</h2>}
          <p className={cx(styles.due, due.overdue && styles.overdue)}>{due.text}</p>
        </div>
        <button
          type="button"
          className={styles.iconButton}
          onClick={onEdit}
          aria-label={t('debts.edit')}
          title={t('debts.edit')}
        >
          <Icon name="pencil" className={styles.icon} />
        </button>
        {onClose && (
          <button
            type="button"
            className={styles.iconButton}
            onClick={onClose}
            aria-label={t('debts.close')}
          >
            <Icon name="x" className={styles.icon} />
          </button>
        )}
      </header>

      <div>
        {side !== 'closed' && <p className={styles.eyebrow}>{t(`debts.${side}`)}</p>}
        <p className={cx(styles.balance, styles[side])}>
          {money(abs(debt.balance), debt.currencyCode)}
        </p>
      </div>

      {progress && (
        <div className={styles.progress} style={{ '--tile': color } as CSSProperties}>
          <span className={styles.track}>
            <span className={styles.fill} style={{ inlineSize: `${percent}%` }} />
          </span>
          <p className={styles.note}>
            {t('debts.progress', {
              paid: money(progress.paid, debt.currencyCode),
              total: money(progress.total, debt.currencyCode),
            })}
          </p>
        </div>
      )}

      {side !== 'closed' && (
        <Button
          variant="secondary"
          block
          onClick={() =>
            onEntry({
              action: side === 'theirs' ? 'returned' : 'repaid',
              debtId: debt.id,
              amount: toMoney(abs(debt.balance)),
            })
          }
        >
          {t(side === 'theirs' ? 'debts.do_returned' : 'debts.do_repaid')}
        </Button>
      )}

      <div className={styles.actions}>
        <Button
          variant="ghost"
          size="small"
          onClick={() => onEntry({ action: side === 'mine' ? 'borrow' : 'lend', debtId: debt.id })}
        >
          {t(side === 'mine' ? 'debts.borrowMore' : 'debts.lendMore')}
        </Button>
        {side !== 'closed' && (
          <Button variant="ghost" size="small" onClick={onForgive}>
            {t(side === 'mine' ? 'debts.forgiveMine' : 'debts.forgive')}
          </Button>
        )}
      </div>

      {details.isPending && <Spinner />}
      {details.isError && <Alert>{t('debts.loadFailed')}</Alert>}

      {details.data && details.data.entries.length > 0 && (
        <section>
          <h3 className={styles.eyebrow}>{t('debts.history')}</h3>
          <ul>
            {details.data.entries.map((entry) => (
              <li key={entry.id} className={styles.entry}>
                {askId === entry.id ? (
                  <>
                    <span className={styles.ask}>{t('debts.entryAsk')}</span>
                    <span className={styles.askActions}>
                      <Button variant="secondary" size="small" onClick={() => setAskId(null)}>
                        {t('accounts.deleteCancel')}
                      </Button>
                      <Button
                        variant="danger"
                        size="small"
                        loading={remove.isPending}
                        onClick={() => removeEntry(entry.id)}
                      >
                        {t('accounts.deleteConfirm')}
                      </Button>
                    </span>
                  </>
                ) : (
                  <>
                    <span className={styles.entryText}>
                      <span>{t(`debts.entry_${entry.action}`)}</span>
                      <span className={styles.entryMeta}>{meta(entry)}</span>
                    </span>
                    {/* Без цвета: минус в истории — долг уменьшился, а не
                        деньги потеряны, и красный читался бы наоборот. */}
                    <span className={styles.entryAmount}>
                      {money(entry.amount, debt.currencyCode, 'always')}
                    </span>
                    <button
                      type="button"
                      className={styles.remove}
                      onClick={() => setAskId(entry.id)}
                      aria-label={t('debts.entryDelete')}
                      title={t('debts.entryDelete')}
                    >
                      <Icon name="trash" className={styles.icon} />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
