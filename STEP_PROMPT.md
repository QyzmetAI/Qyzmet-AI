QyzmetAI — Single Step Execution (Stateless)

Purpose
- Run exactly ONE atomic step from the Implementation Plan, in a fresh chat with no prior context.
- Keep output deterministic, compact, and directly applicable.

0) Project Constants (minimal recap)
- Monorepo: web (Next.js/React/TS), api (NestJS), model (FastAPI), infra, packages.
- Data/services: Postgres, Redis, MinIO, ClamAV, Nginx(TLS), Docker Compose; GPU model sidecar.
- i18n: RU/KZ; comments must be short and in Russian.
- Security: PD compliance, PII masking (IIN/email/phone/full name), RBAC, input validation (JSON schema + RU/KZ language checks), rate limits/quotas; sanitize Markdown/HTML.
- LLM contract (strict JSON): answer_markdown + citations[]; markers allowed: [SIGN], [STAMP], [ATTACH], [PAGEBREAK], [CIT:n].
- Step budget: ≤ 20 files; no dependency bumps or architecture rewrites.

1) Task
* [ ] Step 1: Initialize monorepo + workspaces

  * **Task**: Scaffold `pnpm` workspaces: `web`, `api`, `model`, `infra`, `packages/{types,ui,i18n,eslint-config}`; root tsconfig; editorconfig; commit hooks.
  * **Files**:

    * `package.json`: pnpm workspaces
    * `pnpm-workspace.yaml`: workspace globs
    * `tsconfig.base.json`: базовые настройки TS
    * `.editorconfig`: базовая конфигурация
    * `.gitignore`: игнор стандартных артефактов
    * `.gitattributes`: нормализация окончаний строк
    * `packages/eslint-config/index.js`: общая конфигурация ESLint (RU комменты)
    * `.prettierrc`: стиль кода
    * `README.md`: обзор, запуск
  * **Step Dependencies**: —
  * **User Instructions**: Установите `pnpm` ≥8.

2) Relevant Spec Excerpt (minimal but sufficient)
Paste only the spec fragments required to implement THIS step (to reduce tokens).

3) Guardrails (must obey)
- Touch only files needed for THIS step; keep diffs minimal; avoid unrelated refactors.
- Enforce RBAC, validation, and PII masking if your change crosses API/WS/logging boundaries.
- When adding endpoints/WS handlers, include minimal OTEL spans/counters.
- Respect product constraints: no “Share” feature; deep links are internal only.
- If the step would exceed 20 files or needs prior steps not completed, STOP and return a split/clarification in notes (no code changes).

4) Output Format
Above each file, include a "Here's what I did and why" explanation of what you did for that file.

Then end with "STEP X COMPLETE. Here's what I did and why:" followed by an explanation of what you did and then a "USER INSTRUCTIONS: Please do the following:" followed by manual instructions for the user for things you can't do like installing libraries, updating configurations on services, etc.

You also have permission to update the implementation plan if needed. If you update the implementation plan, include each modified step in full and return them as markdown code blocks at the end of the user instructions. No need to mark the current step as complete - that is implied.

5) Diff Rules & Done Criteria
- Diffs must be minimal, self‑contained, and compile; keep unrelated files untouched.
- Definition of Done: all commands succeed (lint, typecheck, tests, build); no security/i18n regressions; OTEL added where relevant; the step is ticked in PROJECT_OVERVIEW.md via update_plan_patch.

6) Rules:
- Make a commit after every step
- Write code by using best practices
- Write me instructions if something is need from me
- Write me in chat ONLY IN RUSSIAN LANGUAGE
- After compliting the step mark this step as completed in @PROJECT_OVERVIEW.md

If Blocked
- Do NOT produce speculative code. Return notes with a precise split/clarification request, and stop.
