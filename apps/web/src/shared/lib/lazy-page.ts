import { lazy, type ComponentType } from 'react';

const RELOAD_KEY = 'moneymap.chunk-reload';
/** Второй отказ за это время — уже не устаревшая вкладка, а настоящий сбой. */
const RELOAD_WINDOW_MS = 30_000;

/**
 * Можно ли обновить страницу сейчас. Отметка о попытке хранится в
 * sessionStorage; если он недоступен, не обновляем вовсе: без отметки
 * страница перезагружалась бы по кругу.
 */
function claimReload(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < RELOAD_WINDOW_MS) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

/**
 * `React.lazy`, который переживает деплой.
 *
 * Выкат удаляет файлы прошлой сборки. Вкладка, открытая до него, просит при
 * переходе файл, которого больше нет, и обновление страницы это лечит. Без
 * сети не обновляем: вместо приложения человек увидел бы страницу ошибки
 * браузера. Дальше отказ показывает ErrorBoundary.
 *
 * Обновление живёт здесь, а не в событии `vite:preloadError`: то срабатывает
 * и на фоновую предзагрузку, и страница перезагрузилась бы под руками.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyPage<T extends ComponentType<any>>(load: () => Promise<T>) {
  return lazy(async () => {
    try {
      return { default: await load() };
    } catch (error) {
      if (navigator.onLine && claimReload()) {
        window.location.reload();
        // Страница уже уходит: не показываем ошибку на последние мгновения.
        return new Promise<never>(() => {});
      }
      throw error;
    }
  });
}
