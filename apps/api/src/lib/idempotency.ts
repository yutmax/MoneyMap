import type { FastifyRequest } from 'fastify';

/**
 * Ключ идемпотентности (§8.3). Заголовок, а не поле тела: повтор — свойство
 * доставки запроса, а не самой операции.
 */
export function idempotencyKeyOf(request: FastifyRequest): string | undefined {
  const raw = request.headers['idempotency-key'];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && value.length > 0 && value.length <= 200 ? value : undefined;
}
