import type { CSSProperties } from 'react';
import styles from './DebtTile.module.scss';

/** Плитка с первой буквой имени вместо значка. */
export function DebtTile({ name, color }: { name: string; color: string }) {
  return (
    <span className={styles.root} style={{ '--tile': color } as CSSProperties} aria-hidden="true">
      {[...name][0]?.toUpperCase()}
    </span>
  );
}
