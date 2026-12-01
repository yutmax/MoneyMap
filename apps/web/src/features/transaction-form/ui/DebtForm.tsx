import {
  abs,
  add,
  compare,
  DEBT_MOVES,
  debtMoveLeavesAccount,
  isZero,
  negate,
  parseUserAmount,
  todayIn,
  toMoney,
  type DebtMove,
  type DebtResponse,
} from '@moneymap/shared';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useAccounts } from '@/entities/account';
import { useCurrencies, useMoney } from '@/entities/currency';
import { debtSide, useDebts } from '@/entities/debt';
import { useMe } from '@/entities/user';
import { useT } from '@/shared/i18n';
import { cx } from '@/shared/lib';
import { Alert, Button, Field, Select, toast } from '@/shared/ui';
import { useCreateDebtEntry } from '../api/use-create-debt-entry.ts';
import type { DebtStart } from '../model/debt-start.ts';
import { AmountHero } from './AmountHero.tsx';
import styles from './TransactionFormModal.module.scss';

/** «Без счёта»: деньги прошли мимо учёта. Пустая строка — счёт по умолчанию. */
const NO_ACCOUNT = 'none';

const isReturn = (action: DebtMove) => action === 'returned' || action === 'repaid';

function parseOrNull(input: string): string | null {
  try {
    const value = parseUserAmount(input);
    return isZero(value) || value.startsWith('-') ? null : value;
  } catch {
    return null;
  }
}

interface DebtFormProps {
  /** Переключатель вида операции: форма долга стоит на месте остальных полей. */
  modes: ReactNode;
  start: DebtStart | undefined;
  /** Сумма общая с остальными видами: переключение вида её не стирает. */
  amount: string;
  onAmount: (value: string) => void;
  onClose: () => void;
}

export function DebtForm({ modes, start, amount, onAmount, onClose }: DebtFormProps) {
  const { t } = useT();
  const { user } = useMe();
  const money = useMoney();
  const debts = useDebts();
  const accounts = useAccounts();
  const currencies = useCurrencies();
  const create = useCreateDebtEntry();

  const [action, setAction] = useState<DebtMove>(start?.action ?? 'lend');
  const [debtId, setDebtId] = useState(start?.debtId ?? '');
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [newCurrency, setNewCurrency] = useState('');
  const [accountId, setAccountId] = useState('');
  const [accountAmount, setAccountAmount] = useState('');
  const [occurredOn, setOccurredOn] = useState(todayIn(user?.timezone ?? 'UTC'));
  /** null — человек срок не трогал: показывается тот, что уже стоит у долга. */
  const [dueOn, setDueOn] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const idempotencyKey = useMemo(() => crypto.randomUUID(), []);

  const fits = (debt: DebtResponse, move: DebtMove) =>
    move === 'returned'
      ? debtSide(debt) === 'theirs'
      : move === 'repaid'
        ? debtSide(debt) === 'mine'
        : true;

  const all = debts.data?.debts ?? [];
  const people = all.filter((debt) => fits(debt, action));
  const returning = isReturn(action);
  // Людей ещё нет — сразу поле имени: список из одной кнопки «Новый» был бы
  // лишним нажатием.
  const isNew = !returning && (adding || (debts.isSuccess && people.length === 0));
  const debt = isNew ? undefined : people.find((item) => item.id === debtId);

  const open = (accounts.data ?? []).filter((account) => !account.isArchived);
  const baseCurrency = user?.baseCurrency ?? open[0]?.currencyCode ?? '';
  const currency = debt?.currencyCode ?? (newCurrency || baseCurrency);

  // Счёт по умолчанию — в валюте долга: иначе форма начинала бы с вопроса
  // о второй сумме, который обычно не нужен.
  const fallback = open.find((account) => account.currencyCode === currency) ?? open[0];
  const account =
    accountId === NO_ACCOUNT ? undefined : (open.find((a) => a.id === accountId) ?? fallback);
  const cross = account !== undefined && account.currencyCode !== currency;

  // Доплатить из закрытого долга нечего, поэтому срок спрашивается только
  // там, где деньги ещё предстоит вернуть.
  const dueValue = dueOn ?? debt?.dueOn ?? '';

  const value = parseOrNull(amount);
  const leaves = debtMoveLeavesAccount(action);
  const overpaid =
    returning && debt !== undefined && value !== null && compare(value, abs(debt.balance)) > 0;
  const next = value === null ? null : add(debt?.balance ?? '0', leaves ? value : negate(value));

  const sameName = (item: DebtResponse) =>
    all.some((d) => d.id !== item.id && d.name === item.name);

  const pickAction = (move: DebtMove) => {
    setAction(move);
    setAdding(false);
    setError(null);
    const current = all.find((item) => item.id === debtId);
    if (!current || !fits(current, move)) setDebtId('');
  };

  const pickPerson = (item: DebtResponse) => {
    setDebtId(item.id);
    setAdding(false);
    setError(null);
    setDueOn(null);
    // Возвращают чаще всего целиком, а меньшую сумму проще исправить.
    if (returning) onAmount(toMoney(abs(item.balance)));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    if (value === null) return setError('validation.money.positive');
    if (isNew && name.trim() === '') return setError('validation.debt.name');
    if (!isNew && !debt) return setError('validation.debt.person');
    if (overpaid) return setError('errors.debtOverpaid');

    const second = cross ? parseOrNull(accountAmount) : undefined;
    if (second === null) return setError('validation.transfer.toAmountRequired');

    try {
      await create.mutateAsync({
        key: idempotencyKey,
        input: {
          action,
          ...(debt
            ? { debtId: debt.id }
            : { person: { name: name.trim(), currencyCode: currency } }),
          accountId: account?.id ?? null,
          amount: value,
          ...(second ? { accountAmount: second } : {}),
          occurredOn,
          ...(returning || dueOn === null ? {} : { dueOn: dueOn || null }),
          ...(note.trim() ? { note: note.trim() } : {}),
        },
      });
      toast.success(t('transactions.created'));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'errors.requestFailed');
    }
  };

  const preview = () => {
    if (next === null || (!debt && !isNew)) return t('debts.notInReports');
    const who = debt?.name ?? name.trim();
    const text = isZero(next)
      ? t('debts.afterClosed')
      : t(debtSide({ balance: next }) === 'theirs' ? 'debts.afterTheirs' : 'debts.afterMine', {
          amount: money(abs(next), currency),
        });
    return `${who ? `${who}: ` : ''}${text}. ${t('debts.notInReports')}`;
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      {error && <Alert>{t(error)}</Alert>}
      {modes}

      <div className={styles.moves} role="group" aria-label={t('debts.action')}>
        {DEBT_MOVES.map((move) => (
          <button
            key={move}
            type="button"
            className={cx(styles.move, action === move && styles.moveActive)}
            onClick={() => pickAction(move)}
            aria-pressed={action === move}
          >
            {t(`debts.do_${move}`)}
            <span className={styles.moveHint}>
              {t(debtMoveLeavesAccount(move) ? 'debts.leaves' : 'debts.comes')}
            </span>
          </button>
        ))}
      </div>

      <AmountHero amount={amount} onChange={onAmount}>
        {isNew ? (
          <Select
            label={t('transactions.currency')}
            variant="pill"
            value={currency}
            onChange={(event) => setNewCurrency(event.currentTarget.value)}
          >
            {(currencies.data ?? []).map((item) => (
              <option key={item.code} value={item.code}>
                {item.code}
              </option>
            ))}
          </Select>
        ) : (
          <span className={styles.fixedCurrency}>{debt ? currency : ''}</span>
        )}
      </AmountHero>

      <div className={styles.people}>
        <p className={styles.peopleLabel} id="debt-people">
          {t(`debts.who_${action}`)}
        </p>

        {returning && debts.isSuccess && people.length === 0 && (
          <p className={styles.hint}>
            {t(action === 'returned' ? 'debts.nobodyTheirs' : 'debts.nobodyMine')}
          </p>
        )}

        {(people.length > 0 || isNew) && (
          <div className={styles.chips} role="group" aria-labelledby="debt-people">
            {people.map((item) => (
              <button
                key={item.id}
                type="button"
                className={cx(styles.chip, debt?.id === item.id && styles.chipActive)}
                onClick={() => pickPerson(item)}
                aria-pressed={debt?.id === item.id}
              >
                {item.name}
                {(returning || sameName(item)) && (
                  <span className={styles.chipMeta}>
                    {returning ? money(abs(item.balance), item.currencyCode) : item.currencyCode}
                  </span>
                )}
              </button>
            ))}
            {!returning && people.length > 0 && (
              <button
                type="button"
                className={cx(styles.chip, isNew && styles.chipActive)}
                onClick={() => setAdding(true)}
                aria-pressed={isNew}
              >
                {t('debts.newPerson')}
              </button>
            )}
          </div>
        )}

        {isNew && (
          <Field
            label={t('debts.name')}
            value={name}
            maxLength={100}
            autoComplete="off"
            onChange={(event) => setName(event.currentTarget.value)}
          />
        )}
      </div>

      <div className={styles.fields}>
        <Select
          label={t(leaves ? 'debts.fromAccount' : 'debts.toAccount')}
          value={account?.id ?? NO_ACCOUNT}
          hint={account ? undefined : t('debts.noAccountHint')}
          onChange={(event) => setAccountId(event.currentTarget.value)}
        >
          {open.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} · {item.currencyCode}
            </option>
          ))}
          <option value={NO_ACCOUNT}>{t('debts.noAccountOption')}</option>
        </Select>

        {cross && (
          <Field
            label={t(leaves ? 'debts.accountSpent' : 'debts.accountGot', {
              currency: account.currencyCode,
            })}
            inputMode="decimal"
            hint={t('transactions.amountReceivedHint')}
            value={accountAmount}
            onChange={(event) => setAccountAmount(event.currentTarget.value)}
          />
        )}

        <Field
          label={t('transactions.date')}
          type="date"
          value={occurredOn}
          onChange={(event) => setOccurredOn(event.currentTarget.value)}
        />

        {!returning && (
          <Field
            label={t('debts.dueOn')}
            type="date"
            value={dueValue}
            onChange={(event) => setDueOn(event.currentTarget.value)}
          />
        )}

        <Field
          label={t('transactions.note')}
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
        />
      </div>

      <p className={cx(styles.preview, overpaid && styles.previewBad)} aria-live="polite">
        {overpaid && debt
          ? t('debts.tooMuch', { amount: money(abs(debt.balance), debt.currencyCode) })
          : preview()}
      </p>

      <Button type="submit" block loading={create.isPending}>
        {t('transactions.submit')}
      </Button>
    </form>
  );
}
