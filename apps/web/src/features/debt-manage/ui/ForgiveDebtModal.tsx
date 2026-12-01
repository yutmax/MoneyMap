import { abs, todayIn, type DebtResponse } from '@moneymap/shared';
import { useState, type FormEvent } from 'react';
import { categoryName, useCategories } from '@/entities/category';
import { useMoney } from '@/entities/currency';
import { debtSide } from '@/entities/debt';
import { useMe } from '@/entities/user';
import { useT } from '@/shared/i18n';
import { Alert, Button, Field, Modal, Select, toast } from '@/shared/ui';
import { useForgiveDebt } from '../api/use-debt-mutations.ts';
import styles from './DebtModals.module.scss';

interface ForgiveDebtModalProps {
  debt: DebtResponse;
  onClose: () => void;
}

/**
 * Прощение остатка.
 *
 * Отдельным окном, а не вторым нажатием: оно создаёт расход или доход, и
 * человек должен увидеть это и выбрать категорию до того, как отчёт изменится.
 */
export function ForgiveDebtModal({ debt, onClose }: ForgiveDebtModalProps) {
  const { t } = useT();
  const { user } = useMe();
  const money = useMoney();
  const categories = useCategories();
  const forgive = useForgiveDebt();
  const [categoryId, setCategoryId] = useState('');
  const [occurredOn, setOccurredOn] = useState(todayIn(user?.timezone ?? 'UTC'));
  const [error, setError] = useState<string | null>(null);

  const mine = debtSide(debt) === 'mine';
  const kind = mine ? 'income' : 'expense';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    forgive.mutate(
      { id: debt.id, input: { categoryId: categoryId || null, occurredOn } },
      {
        onSuccess: () => {
          toast.success(t('debts.forgiven'));
          onClose();
        },
        onError: (err) => setError(err.message),
      },
    );
  };

  return (
    <Modal open title={t(mine ? 'debts.forgiveMineTitle' : 'debts.forgiveTitle')} onClose={onClose}>
      <form className={styles.form} onSubmit={submit} noValidate>
        {error && <Alert>{t(error)}</Alert>}
        <p className={styles.text}>
          {t(mine ? 'debts.forgiveMineText' : 'debts.forgiveText', {
            amount: money(abs(debt.balance), debt.currencyCode),
          })}
        </p>
        <Select
          label={t('transactions.category')}
          value={categoryId}
          onChange={(event) => setCategoryId(event.currentTarget.value)}
        >
          <option value="">{t('transactions.categoryNone')}</option>
          {(categories.data ?? [])
            .filter((category) => category.kind === kind)
            .map((category) => (
              <option key={category.id} value={category.id}>
                {categoryName(t, category.key)}
              </option>
            ))}
        </Select>
        <Field
          label={t('transactions.date')}
          type="date"
          value={occurredOn}
          onChange={(event) => setOccurredOn(event.currentTarget.value)}
        />
        <Button type="submit" block loading={forgive.isPending}>
          {t(mine ? 'debts.forgiveMineSubmit' : 'debts.forgiveSubmit')}
        </Button>
      </form>
    </Modal>
  );
}
