import type { DebtResponse, ForgiveDebtInput, UpdateDebtInput } from '@moneymap/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { debtKeys } from '@/entities/debt';
import { api } from '@/shared/api';

export function useUpdateDebt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateDebtInput }) =>
      api.patch<{ debt: DebtResponse }>(`/debts/${id}`, input),
    // Имя человека видно и в ленте операций, поэтому сбрасывается всё.
    onSuccess: () => {
      void queryClient.invalidateQueries();
    },
  });
}

export function useForgiveDebt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ForgiveDebtInput }) =>
      api.post<{ debt: DebtResponse }>(`/debts/${id}/forgive`, input),
    // Прощение — это расход или доход: меняются отчёты, лимиты и лента.
    onSuccess: () => {
      void queryClient.invalidateQueries();
    },
  });
}

export function useDeleteDebt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.delete<{ ok: true }>(`/debts/${id}`),
    onSuccess: (_result, id) => {
      // Карточка удалённого долга ещё на экране: общий сброс заставил бы её
      // запросить то, чего больше нет, и показать ошибку, пока закрывается.
      const [scope, kind] = debtKeys.one(id);
      void queryClient.invalidateQueries({
        predicate: ({ queryKey }) =>
          !(queryKey[0] === scope && queryKey[1] === kind && queryKey[2] === id),
      });
    },
  });
}
