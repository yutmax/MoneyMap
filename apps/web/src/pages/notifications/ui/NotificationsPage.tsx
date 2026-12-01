import { useMoney } from '@/entities/currency';
import { useNotifications } from '@/entities/reconciliation';
import { useMe } from '@/entities/user';
import { useMarkNotificationRead } from '@/features/reconciliation';
import { useT } from '@/shared/i18n';
import { cx, formatDate, formatDateTime } from '@/shared/lib';
import { Button, Spinner } from '@/shared/ui';
import styles from './NotificationsPage.module.scss';

/**
 * Уведомления (§8.8).
 *
 * Отдельная страница за колокольчиком, а не блок на главной: главная —
 * про деньги, а сообщение о том, что пора свериться, приходит раз в месяц
 * и не должно каждый день занимать первый экран.
 *
 * Неподтверждённый email стоит здесь первым и в общий список не попадает:
 * это не событие, а состояние учётной записи. Записывать его строкой в
 * таблицу значило бы заводить запись, которую потом надо не забыть удалить
 * при подтверждении. Поэтому он собирается из `user` и исчезает сам.
 * «Понятно» у него нет по той же причине: скрыть его можно, только
 * подтвердив почту.
 */
export function NotificationsPage() {
  const { t, locale } = useT();
  const { user } = useMe();
  const money = useMoney();
  const notifications = useNotifications();
  const markRead = useMarkNotificationRead();

  const list = notifications.data ?? [];
  const emailPending = user?.emailVerified === false;

  return (
    <div className={styles.root}>
      {emailPending && user && (
        <ul className={styles.list}>
          <li className={cx(styles.item, styles.unread)}>
            <div className={styles.text}>
              <p className={styles.name}>{t('notifications.email_unverified.title')}</p>
              <p className={styles.body}>
                {t('notifications.email_unverified.body', { email: user.email })}
              </p>
            </div>
          </li>
        </ul>
      )}

      {notifications.isPending ? (
        <Spinner />
      ) : list.length === 0 ? (
        !emailPending && <p className={styles.empty}>{t('notifications.empty')}</p>
      ) : (
        <ul className={styles.list}>
          {list.map((item) => (
            <li key={item.id} className={cx(styles.item, item.readAt === null && styles.unread)}>
              <div className={styles.text}>
                <p className={styles.name}>{t(`notifications.${item.kind}.title`)}</p>
                <p className={styles.body}>
                  {t(`notifications.${item.kind}.body`, {
                    when: String(item.payload.asOf ?? ''),
                    ...(item.payload.dueOn
                      ? {
                          name: String(item.payload.name),
                          date: formatDate(String(item.payload.dueOn), locale),
                          amount: money(String(item.payload.amount), String(item.payload.currency)),
                        }
                      : {}),
                  })}
                </p>
                <p className={styles.when}>{formatDateTime(item.createdAt, locale)}</p>
              </div>

              {item.readAt === null && (
                <Button variant="secondary" size="small" onClick={() => markRead.mutate(item.id)}>
                  {t('notifications.dismiss')}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
