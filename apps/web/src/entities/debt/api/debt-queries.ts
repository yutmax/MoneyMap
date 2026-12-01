import type { DebtDetails, DebtList } from '@moneymap/shared';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/shared/api';

export const debtKeys = {
  list: ['debt', 'list'] as const,
  one: (id: string) => ['debt', 'one', id] as const,
};

export function useDebts() {
  return useQuery({
    queryKey: debtKeys.list,
    queryFn: ({ signal }) => api.get<DebtList>('/debts', signal),
  });
}

export function useDebt(id: string) {
  return useQuery({
    queryKey: debtKeys.one(id),
    queryFn: ({ signal }) => api.get<DebtDetails>(`/debts/${id}`, signal),
  });
}
