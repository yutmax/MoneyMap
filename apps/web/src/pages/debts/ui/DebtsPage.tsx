import { isZero, type DebtResponse } from '@moneymap/shared';
import { useState } from 'react';
import { useMoney } from '@/entities/currency';
import { DebtRow, debtColor, debtSide, useDebts, type DebtSide } from '@/entities/debt';
import { EditDebtModal, ForgiveDebtModal } from '@/features/debt-manage';
import { TransactionFormModal, type DebtStart } from '@/features/transaction-form';
import { ROUTES } from '@/shared/config';
import { useT } from '@/shared/i18n';
import { cx } from '@/shared/lib';
import { Alert, Button, Icon, Modal, SectionTabs } from '@/shared/ui';
import { DebtCard } from './DebtCard.tsx';
import styles from './DebtsPage.module.scss';

/** С этой ширины карточка человека стоит рядом со списком (lg в стилях). */
const WIDE = '(width >= 64rem)';

type Dialog = null | { kind: 'entry'; start: DebtStart } | { kind: 'edit' } | { kind: 'forgive' };

/**
 * Долги (§8.12): кто должен вам и кому должны вы.
 *
 * Устроены как операции: список и карточка рядом на широком экране, на
 * телефоне карточка выезжает снизу.
 */
export function DebtsPage() {
  const { t } = useT();
  const money = useMoney();
  const query = useDebts();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [asSheet, setAsSheet] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);

  const data = query.data;
  const debts = data?.debts ?? [];
  // Выбранный ищется в списке, а не хранится копией: после записи карточка
  // показывает уже новые данные, а удалённый долг закрывает её сам.
  const selected = debts.find((debt) => debt.id === selectedId) ?? null;
  const bySide = (side: DebtSide) => debts.filter((debt) => debtSide(debt) === side);
  const theirs = bySide('theirs');
  const mine = bySide('mine');
  const closed = bySide('closed');

  const open = (debt: DebtResponse) => {
    setAsSheet(!window.matchMedia(WIDE).matches);
    setSelectedId(debt.id);
  };

  const list = (items: DebtResponse[]) => (
    <ul>
      {items.map((debt) => (
        <DebtRow
          key={debt.id}
          debt={debt}
          color={debtColor(debt.id, debts)}
          selected={debt.id === selectedId}
          onOpen={open}
        />
      ))}
    </ul>
  );

  const card = selected && (
    <DebtCard
      debt={selected}
      color={debtColor(selected.id, debts)}
      onEntry={(start) => setDialog({ kind: 'entry', start })}
      onForgive={() => setDialog({ kind: 'forgive' })}
      onEdit={() => setDialog({ kind: 'edit' })}
      {...(asSheet ? {} : { onClose: () => setSelectedId(null) })}
    />
  );

  const sum = (side: 'theirs' | 'mine', amount: string, count: number) => (
    <section className={styles.sum}>
      <h2 className={styles.eyebrow}>{t(`debts.${side}`)}</h2>
      <p className={cx(styles.total, !isZero(amount) && styles[side])}>
        {money(amount, data?.baseCurrency ?? '')}
      </p>
      <p className={styles.count}>{t('debts.people', { count })}</p>
    </section>
  );

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <SectionTabs
          tabs={[
            { to: ROUTES.accounts, label: t('nav.accounts') },
            { to: ROUTES.reconciliation, label: t('nav.reconciliation') },
            { to: ROUTES.debts, label: t('nav.debts') },
          ]}
        />
        <Button
          variant="secondary"
          onClick={() => setDialog({ kind: 'entry', start: { action: 'lend' } })}
        >
          <Icon name="plus" className={styles.plus} />
          {t('debts.add')}
        </Button>
      </header>

      {query.isError && <Alert>{t('debts.loadFailed')}</Alert>}

      {query.isPending && <div className={styles.skeleton} aria-busy="true" />}

      {data && debts.length === 0 && <p className={styles.empty}>{t('debts.empty')}</p>}

      {data && debts.length > 0 && (
        <>
          <div className={styles.sums}>
            {sum('theirs', data.owedToMe, theirs.length)}
            {sum('mine', data.owedByMe, mine.length)}
          </div>

          {data.missing.length > 0 && (
            <p className={styles.warning}>
              {t('debts.missing', { currencies: data.missing.join(', ') })}
            </p>
          )}

          <div className={cx(styles.board, selected && !asSheet && styles.split)}>
            <div className={styles.lists}>
              {theirs.length > 0 && (
                <section className={styles.list} aria-labelledby="debts-theirs">
                  <h2 className={styles.listTitle} id="debts-theirs">
                    {t('debts.theirs')}
                  </h2>
                  {list(theirs)}
                </section>
              )}

              {mine.length > 0 && (
                <section className={styles.list} aria-labelledby="debts-mine">
                  <h2 className={styles.listTitle} id="debts-mine">
                    {t('debts.mine')}
                  </h2>
                  {list(mine)}
                </section>
              )}

              {theirs.length === 0 && mine.length === 0 && (
                <p className={styles.empty}>{t('debts.allClosed')}</p>
              )}

              {closed.length > 0 && (
                <>
                  <button
                    type="button"
                    className={styles.toggle}
                    onClick={() => setShowClosed((shown) => !shown)}
                    aria-expanded={showClosed}
                  >
                    {showClosed
                      ? t('debts.hideClosed')
                      : t('debts.showClosed', { count: closed.length })}
                  </button>
                  {showClosed && <section className={styles.list}>{list(closed)}</section>}
                </>
              )}
            </div>

            {card && !asSheet && <div className={styles.details}>{card}</div>}
          </div>
        </>
      )}

      {/* Лист прячется, пока поверх открыта форма: два окна друг на друге на
          телефоне — это форма, из-под которой торчит чужой край. */}
      {selected && asSheet && dialog === null && (
        <Modal open title={selected.name} onClose={() => setSelectedId(null)}>
          {card}
        </Modal>
      )}

      {dialog?.kind === 'entry' && (
        <TransactionFormModal debt={dialog.start} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'forgive' && selected && (
        <ForgiveDebtModal debt={selected} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'edit' && selected && (
        <EditDebtModal
          debt={selected}
          onClose={() => setDialog(null)}
          onDeleted={() => {
            setDialog(null);
            setSelectedId(null);
          }}
        />
      )}
    </div>
  );
}
