import type {
  CreateDebtEntryInput,
  CreateDebtExpenseInput,
  DebtResponse,
  TransactionResponse,
} from '@moneymap/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/shared/api';

export function useCreateDebtEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ input, key }: { input: CreateDebtEntryInput; key: string }) =>
      api.post<{ debt: DebtResponse }>('/debts/entries', input, { 'idempotency-key': key }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
    },
  });
}

/** Расход, который оплатил другой человек (§8.12). */
export function useCreateDebtExpense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ input, key }: { input: CreateDebtExpenseInput; key: string }) =>
      api.post<{ transaction: TransactionResponse }>('/debts/expenses', input, {
        'idempotency-key': key,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries();
    },
  });
}
