import { describe, expect, it } from 'vitest';
import { debtProgress } from './debt.ts';

describe('debtProgress', () => {
  it('нет движений или возвратов — показывать нечего', () => {
    expect(debtProgress([])).toBeNull();
    expect(debtProgress(['500'])).toBeNull();
  });

  it('возврат частями', () => {
    expect(debtProgress(['500', '-200', '-50.5'])).toEqual({ total: '500', paid: '250.5' });
  });

  it('долг вырос после возврата', () => {
    expect(debtProgress(['500', '-200', '100'])).toEqual({ total: '600', paid: '200' });
  });

  it('работает и когда должен я', () => {
    expect(debtProgress(['-100', '-30', '40'])).toEqual({ total: '130', paid: '40' });
  });

  it('закрытый долг прогресса не имеет', () => {
    expect(debtProgress(['500', '-500'])).toBeNull();
  });

  it('прошлый круг не входит в новый', () => {
    expect(debtProgress(['500', '-500', '80', '-20'])).toEqual({ total: '80', paid: '20' });
  });

  it('переход через ноль начинает новый круг', () => {
    expect(debtProgress(['-100', '500'])).toBeNull();
    expect(debtProgress(['-100', '500', '-150'])).toEqual({ total: '400', paid: '150' });
  });
});
