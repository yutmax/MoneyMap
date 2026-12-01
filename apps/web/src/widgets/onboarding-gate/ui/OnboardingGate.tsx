import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { isOnboarded, useMe } from '@/entities/user';
import { lazyPage } from '@/shared/lib';

/**
 * Окно настройки грузится отдельным файлом и только тому, кому оно нужно.
 *
 * Его видит новый человек один раз в жизни, а форма в нём тянет за собой
 * react-hook-form и схемы zod — вместе больше сотни килобайт. Встроенное в
 * каркас, оно ехало бы при каждом открытии приложения всем остальным.
 */
const OnboardingModal = lazyPage(
  async () => (await import('@/features/onboarding')).OnboardingModal,
);

/**
 * Пускает в приложение и, если первичная настройка не пройдена, показывает
 * её поверх.
 *
 * Окно, а не отдельный маршрут: приложение под ним видно, и два вопроса
 * читаются как «осталось настроить», а не как продолжение регистрации.
 * Пропустить шаг нельзя не запретом на переходы, а самим модальным окном —
 * `showModal()` делает остальную страницу недоступной и для мыши,
 * и для клавиатуры, и для скринридера.
 */
export function OnboardingGate() {
  const { user } = useMe();

  return (
    <>
      <Outlet />
      {user && !isOnboarded(user) && (
        // Своя граница с пустой заглушкой: пока файл окна едет, страница
        // под ним остаётся на месте, а не сменяется спиннером.
        <Suspense fallback={null}>
          <OnboardingModal name={user.name} />
        </Suspense>
      )}
    </>
  );
}
