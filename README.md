# MoneyMap

Personal finance tracking across multiple accounts, in fiat and crypto.

## Features

- **Accounts** — cash, cards, bank accounts, deposits and crypto wallets, each in its own currency.
- **Transactions** — income, expenses and transfers, with search and filters by account, category, type and period.
- **Multiple currencies** — daily exchange rates, a combined balance in any currency, and a built-in converter.
- **Recurring transactions** — subscriptions, rent or salary, posted automatically or after your confirmation.
- **Debts** — who owes you and whom you owe, partial repayments, due dates; none of it counts as income or spending.
- **Reconciliation** — compare the calculated balance with the real one and fix the difference in one step.
- **Reports and budgets** — spending by category and currency, month-by-month totals, limits per category or account.
- **CSV import and export** — bank statements in, reports out.
- **Sessions** — see every signed-in device and revoke any of them.

The interface is available in English and Russian, has light and dark themes, and can be installed on a phone as an app.

## Tech stack

|          |                                                       |
| -------- | ----------------------------------------------------- |
| API      | Fastify, Drizzle ORM, PostgreSQL                      |
| Frontend | React, TypeScript, Vite, TanStack Query, SCSS Modules |
| Shared   | zod schemas, money arithmetic, translations           |
| Tooling  | pnpm workspaces, Docker, GitHub Actions               |

## Getting started

You need Node.js 24, pnpm and Docker.

```bash
pnpm install
cp .env.example .env
```

Set `JWT_SECRET` in `.env` to a random string:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Start the database, prepare it and load exchange rates:

```bash
pnpm db:up
pnpm db:migrate
pnpm db:seed
pnpm --filter @moneymap/api db:rates
```

Run the app:

```bash
pnpm dev
```

The frontend is at http://localhost:5173 and the API at http://localhost:5000.

## Commands

| Command            | What it does                         |
| ------------------ | ------------------------------------ |
| `pnpm dev`         | Run the API and the frontend         |
| `pnpm build`       | Build both for production            |
| `pnpm test`        | Run the tests                        |
| `pnpm typecheck`   | Check types in all packages          |
| `pnpm lint`        | Run ESLint                           |
| `pnpm format`      | Format the code with Prettier        |
| `pnpm db:up`       | Start PostgreSQL and pgweb           |
| `pnpm db:down`     | Stop them                            |
| `pnpm db:generate` | Generate a migration from the schema |
| `pnpm db:migrate`  | Apply migrations                     |
| `pnpm db:seed`     | Load the currency catalog            |

## Project structure

```
apps/
  api/        Fastify API, database schema and migrations
  web/        React frontend (Feature-Sliced Design)
packages/
  shared/     code used by both: schemas, money arithmetic, translations
scripts/      deployment and backups
docs/         specification and styling guide
```
