import { formatMoney } from '@moneymap/shared';
import { useT } from '@/shared/i18n';
import { useCurrencies } from '../api/currency-queries.ts';

/** Сумма с разрядностью и знаком своей валюты. */
export function useMoney() {
  const { locale } = useT();
  const currencies = useCurrencies();

  return (amount: string, code: string, signDisplay: 'auto' | 'always' = 'auto') => {
    const meta = currencies.data?.find((item) => item.code === code);
    return formatMoney(amount, {
      currency: code,
      decimals: meta?.decimals ?? 2,
      locale,
      signDisplay,
      ...(meta?.symbol ? { symbol: meta.symbol } : {}),
    });
  };
}
