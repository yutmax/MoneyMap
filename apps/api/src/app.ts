import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { ERROR_CODES, msg, pickLocale, translate, type ApiErrorBody } from '@moneymap/shared';
import Fastify, { type FastifyError, type FastifyInstance, type FastifyRequest } from 'fastify';
import { allowedOrigins, env, isProduction } from './lib/env.ts';
import { AppError } from './lib/errors.ts';
import { accountRoutes } from './modules/accounts/account.routes.ts';
import { authRoutes } from './modules/auth/auth.routes.ts';
import { categoryRoutes } from './modules/categories/category.routes.ts';
import { onboardingRoutes } from './modules/onboarding/onboarding.routes.ts';
import { rateRoutes } from './modules/rates/rate.routes.ts';
import { budgetRoutes, importRoutes, reportRoutes } from './modules/reports/report.routes.ts';
import {
  notificationRoutes,
  reminderRoutes,
  snapshotRoutes,
} from './modules/reconciliation/reconciliation.routes.ts';
import {
  recurringOccurrenceRoutes,
  recurringRuleRoutes,
} from './modules/recurring/recurring.routes.ts';
import { referenceRoutes } from './modules/reference/reference.routes.ts';
import { settingsRoutes } from './modules/settings/settings.routes.ts';
import { summaryRoutes } from './modules/summary/summary.routes.ts';
import { debtRoutes } from './modules/debts/debt.routes.ts';
import { transactionRoutes } from './modules/transactions/transaction.routes.ts';
import { registerCsrf } from './plugins/csrf.ts';

/** Заголовки и поля, которые нельзя писать в лог (§10.1). */
const REDACT_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
  'req.body.password',
  'req.body.newPassword',
  'req.body.currentPassword',
  'req.body.token',
];

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
      ...(isProduction
        ? {}
        : {
            transport: {
              target: 'pino-pretty',
              options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
            },
          }),
    },
    // За Caddy реальный IP приходит в X-Forwarded-For. Без этого флага
    // rate limiting будет считать все запросы с одного адреса — прокси.
    trustProxy: isProduction,
    bodyLimit: 256 * 1024,
  });

  await app.register(helmet, {
    contentSecurityPolicy: false, // CSP отдаёт Caddy вместе со статикой фронтенда.
    crossOriginResourcePolicy: { policy: 'same-site' },
    /**
     * HSTS выключен, пока приложение стоит на нестандартном порту.
     *
     * Заголовок запоминается браузером на имя хоста и ничего не знает про
     * порт: получив его один раз, браузер сам переписывает http://хост
     * в https://хост — то есть в 443, где стоит OpenVPN, — и адрес без порта
     * перестаёт открываться вовсе. Caddy его по той же причине не отдаёт
     * (см. Caddyfile), но helmet ставит свой на ответы /api, и до появления
     * доверенного сертификата это ничем не грозило: заголовок из соединения
     * с ошибкой сертификата браузеры игнорируют. Теперь сертификат настоящий,
     * и ловушка стала рабочей.
     *
     * Включить вместе с переездом на 443.
     */
    hsts: false,
  });

  await app.register(cors, {
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['content-type', 'x-csrf-token'],
    maxAge: 600,
  });

  await app.register(cookie, { secret: undefined, parseOptions: {} });

  await app.register(rateLimit, {
    global: true,
    max: 300,
    timeWindow: '1 minute',
    // preHandler, а не onRequest: лимитеры на /login и /forgot-password
    // ключуются по email из тела запроса, а на onRequest тело ещё не разобрано.
    hook: 'preHandler',
    keyGenerator: (request) => request.ip,
    addHeadersOnExceeding: { 'x-ratelimit-remaining': true },
  });

  registerCsrf(app);

  /* ──────────────────────────── обработка ошибок ──────────────────────────── */

  /**
   * Язык ответа — из Accept-Language запроса. Сообщения внутри приложения
   * ходят ключами (lib/errors.ts), и готовый текст появляется ровно здесь,
   * в одном месте на весь API.
   */
  const localeOf = (request: FastifyRequest) => pickLocale(request.headers['accept-language']);

  app.setErrorHandler((error: FastifyError, request, reply) => {
    const locale = localeOf(request);

    if (error instanceof AppError) {
      // В лог уходит технический текст, пользователю — человеческий.
      request.log.info(
        { code: error.code, statusCode: error.statusCode },
        error.logMessage ?? error.message,
      );
      const body: ApiErrorBody = {
        error: {
          code: error.code,
          message: translate(locale, error.message),
          ...(error.details
            ? {
                details: error.details.map((d) => ({
                  ...d,
                  message: translate(locale, d.message),
                })),
              }
            : {}),
        },
      };
      return reply.code(error.statusCode).send(body);
    }

    if (error.statusCode === 429) {
      const body: ApiErrorBody = {
        error: {
          code: ERROR_CODES.RATE_LIMITED,
          message: translate(locale, 'errors.rateLimited'),
        },
      };
      return reply.code(429).send(body);
    }

    if (error.statusCode && error.statusCode >= 400 && error.statusCode < 500) {
      const body: ApiErrorBody = {
        error: { code: ERROR_CODES.VALIDATION_ERROR, message: error.message },
      };
      return reply.code(error.statusCode).send(body);
    }

    // Неожидаемая ошибка: в лог со стеком, наружу — ничего о внутренностях.
    request.log.error({ err: error }, 'Необработанная ошибка');
    const body: ApiErrorBody = {
      error: { code: ERROR_CODES.INTERNAL_ERROR, message: translate(locale, 'errors.internal') },
    };
    return reply.code(500).send(body);
  });

  app.setNotFoundHandler((request, reply) => {
    const body: ApiErrorBody = {
      error: {
        code: ERROR_CODES.NOT_FOUND,
        message: translate(
          localeOf(request),
          msg('errors.routeNotFound', { method: request.method, url: request.url }),
        ),
      },
    };
    return reply.code(404).send(body);
  });

  /* ──────────────────────────────── маршруты ──────────────────────────────── */

  app.get('/health', async () => ({ status: 'ok', uptime: Math.round(process.uptime()) }));

  // Префикс /api задаётся здесь, а не в прокси: путь должен совпадать в dev
  // и в prod, потому что от него зависит область действия refresh-куки.
  await app.register(
    async (api) => {
      await api.register(authRoutes, { prefix: '/auth' });
      await api.register(accountRoutes, { prefix: '/accounts' });
      await api.register(categoryRoutes, { prefix: '/categories' });
      await api.register(transactionRoutes, { prefix: '/transactions' });
      await api.register(debtRoutes, { prefix: '/debts' });
      await api.register(onboardingRoutes, { prefix: '/onboarding' });
      await api.register(settingsRoutes, { prefix: '/settings' });
      await api.register(summaryRoutes, { prefix: '/summary' });
      await api.register(rateRoutes, { prefix: '/rates' });
      await api.register(recurringRuleRoutes, { prefix: '/recurring-rules' });
      await api.register(recurringOccurrenceRoutes, { prefix: '/recurring-occurrences' });
      await api.register(snapshotRoutes, { prefix: '/snapshots' });
      await api.register(reminderRoutes, { prefix: '/reminders' });
      await api.register(notificationRoutes, { prefix: '/notifications' });
      await api.register(reportRoutes, { prefix: '/reports' });
      await api.register(budgetRoutes, { prefix: '/budgets' });
      await api.register(importRoutes, { prefix: '/imports' });
      await api.register(referenceRoutes);
    },
    { prefix: '/api' },
  );

  return app;
}
