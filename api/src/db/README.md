# Prisma

## Environment variables
- `DATABASE_URL` — PostgreSQL 15 connection string (format `postgresql://user:pass@host:5432/db?schema=public`).

## Core commands
- `pnpm prisma generate` — regenerate the client after changing `schema.prisma`.
- `pnpm prisma migrate dev --name <name>` — create and apply a migration in the dev environment.
- `pnpm prisma migrate deploy` — apply existing migrations in the prod environment.
- `pnpm prisma studio` — optional local data viewer.

## Tips
- Restart the API after updating migrations so Prisma picks up the new schema.
- Watch `PrismaService` logs to track connection status.
