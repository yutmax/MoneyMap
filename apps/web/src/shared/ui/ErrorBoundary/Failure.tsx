import { useT } from '@/shared/i18n';
import { Button } from '../Button/Button.tsx';
import styles from './ErrorBoundary.module.scss';

/** Сообщение вместо раздела, который не удалось показать. */
export function Failure() {
  const { t } = useT();
  return (
    <div className={styles.root} role="alert">
      <p>{t('common.pageFailed')}</p>
      <Button variant="secondary" onClick={() => window.location.reload()}>
        {t('common.reload')}
      </Button>
    </div>
  );
}
