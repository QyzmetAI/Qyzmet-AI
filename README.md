# QyzmetAI Monorepo

## Структура
- web — клиент на Next.js/React.
- api — сервер NestJS.
- model — сайдкар FastAPI для LLM.
- infra — инфраструктурные скрипты и конфигурации.
- packages/types — общие типы TypeScript.
- packages/ui — библиотека UI-компонентов.
- packages/i18n — ресурсы локализации RU/KZ.
- packages/eslint-config — общий ESLint-конфиг.

## Быстрый старт
1. Установите pnpm
pm install -g pnpm@8.
2. Проверьте Node.js >=18.18.
3. Запустите pnpm install в корне.

## Git hook'и
- pre-commit: pnpm lint.
- pre-push: pnpm test.

Hooks активируются автоматически через simple-git-hooks (скрипт prepare).
