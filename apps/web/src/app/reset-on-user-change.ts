import type { MeResponse } from '@moneymap/shared';
import { hashKey, type QueryClient } from '@tanstack/react-query';
import { userKeys } from '@/entities/user';

/**
 * Сменился пользователь — данные прежнего выбрасываются из кеша.
 *
 * Выход чистит кеш сам, но сессия может кончиться и без него: истекла, её
 * отозвали с другого устройства, в соседней вкладке вошёл кто-то ещё. Кеш при
 * этом остаётся, и следующий вошедший видел чужие счета и балансы, пока не
 * приходил ответ на его собственные запросы.
 *
 * Подписка на кеш, а не правка форм входа: пользователь меняется не только
 * через них. Подписчик кеша срабатывает раньше, чем перерисуются компоненты,
 * поэтому чужие данные не успевают показаться.
 */
export function resetOnUserChange(client: QueryClient): void {
  const meHash = hashKey(userKeys.me);
  let knownId: string | undefined;

  client.getQueryCache().subscribe(({ type, query }) => {
    if (type !== 'updated' || query.queryHash !== meHash) return;

    const id = (query.state.data as MeResponse | undefined)?.id;
    if (id === undefined || id === knownId) return;

    const changed = knownId !== undefined;
    knownId = id;
    if (changed) {
      // reset, а не remove: открытые на экране выборки после него запрашиваются
      // заново, а удалённые остались бы висеть с прежними данными.
      void client.resetQueries({ predicate: (other) => other.queryHash !== meHash });
    }
  });
}
