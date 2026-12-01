import type { DebtResponse } from '@moneymap/shared';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { debtSide } from '@/entities/debt';
import { useT } from '@/shared/i18n';
import { Alert, Button, Field, Modal, toast } from '@/shared/ui';
import { useDeleteDebt, useUpdateDebt } from '../api/use-debt-mutations.ts';
import styles from './DebtModals.module.scss';

interface EditDebtModalProps {
  debt: DebtResponse;
  onClose: () => void;
  onDeleted: () => void;
}

/** Имя, срок и удаление долга. */
export function EditDebtModal({ debt, onClose, onDeleted }: EditDebtModalProps) {
  const { t } = useT();
  const update = useUpdateDebt();
  const remove = useDeleteDebt();
  const [name, setName] = useState(debt.name);
  const [dueOn, setDueOn] = useState(debt.dueOn ?? '');
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const confirmRef = useRef<HTMLDivElement>(null);
  const open = debtSide(debt) !== 'closed';

  useEffect(() => {
    if (confirming) confirmRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [confirming]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim() === '') {
      setError('validation.debt.name');
      return;
    }
    update.mutate(
      // Срок закрытого долга не показан, а в базе может лежать: пустое поле,
      // которого человек не видел, стирало бы его.
      { id: debt.id, input: { name, ...(open ? { dueOn: dueOn || null } : {}) } },
      {
        onSuccess: () => {
          toast.success(t('debts.saved'));
          onClose();
        },
        onError: (err) => setError(err.message),
      },
    );
  };

  const deleteDebt = () =>
    remove.mutate(debt.id, {
      onSuccess: () => {
        toast.success(t('debts.deleted'));
        onDeleted();
      },
      onError: (err) => setError(err.message),
    });

  return (
    <Modal open title={t('debts.editTitle')} onClose={onClose}>
      <form className={styles.form} onSubmit={submit} noValidate>
        {error && <Alert>{t(error)}</Alert>}
        <Field
          label={t('debts.name')}
          value={name}
          maxLength={100}
          onChange={(event) => setName(event.currentTarget.value)}
        />
        {open && (
          <Field
            label={t('debts.dueOn')}
            type="date"
            hint={t('debts.dueHint')}
            value={dueOn}
            onChange={(event) => setDueOn(event.currentTarget.value)}
          />
        )}
        <Button type="submit" block loading={update.isPending}>
          {t('transactions.save')}
        </Button>

        {confirming ? (
          <div className={styles.confirm} ref={confirmRef}>
            <p className={styles.text}>{t('debts.deleteText')}</p>
            <div className={styles.actions}>
              <Button variant="secondary" size="small" onClick={() => setConfirming(false)}>
                {t('accounts.deleteCancel')}
              </Button>
              <Button variant="danger" size="small" loading={remove.isPending} onClick={deleteDebt}>
                {t('accounts.deleteConfirm')}
              </Button>
            </div>
          </div>
        ) : (
          <div className={styles.actions}>
            <Button variant="ghost" size="small" onClick={() => setConfirming(true)}>
              {t('debts.delete')}
            </Button>
          </div>
        )}
      </form>
    </Modal>
  );
}
