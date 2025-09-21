# QyzmetAI

QyzmetAI is a bilingual productivity assistant for Kazakhstan civil servants. This monorepo hosts the web client, NestJS API, FastAPI model sidecar, and infrastructure tooling.

## Implementation Details
- **API**: NestJS (Fastify) service with modules for authentication (password plus prepared ECP/Aitu integration interfaces), chats with mentor mode, instant messaging over Socket.IO, templates, journal tasks, and analytics. Prisma maintains the PostgreSQL schema, MinIO stores canvas attachments, ClamAV guards file uploads, and Prometheus/OpenTelemetry expose metrics.
- **KazLLM Integration**: The API calls a FastAPI `model` sidecar that wraps KazLLM. The TypeScript LLM client uses timeouts, retries, and a circuit breaker, automatically falling back to a simplified `/infer/simple` endpoint. Responses pass JSON schema, language (CLD3), and template-specific validators before persisting.
- **Database & Storage**: PostgreSQL keeps users, sessions, chats, IM conversations, cases, tasks, audit logs, and analytics snapshots. Redis powers session revocation and per-user LLM quotas. MinIO provides S3-compatible storage for exported DOCX/PDF files.
- **Algorithms & Safeguards**: Prompt templates inject YAML front-matter, quota service enforces minute/day limits, banned-phrase and required-section checks protect generated documents, and docxtemplater + headless LibreOffice render official-ready DOCX/PDF output.
- **Integrations**: Next.js 14 app consumes REST + Socket.IO with React Query, TipTap editor, and OTEL web exporters. `infra/` ships Docker Compose (Nginx, API, web, model, Postgres, Redis, MinIO, ClamAV, Grafana/Prom/Loki). Utility scripts bootstrap a local stack and keep dev ports in sync.

## Getting Started
1. Install prerequisites: Node.js ≥ 18.18, pnpm 8.x, Python 3.10+, Docker (for the full stack).
2. Install dependencies: `pnpm install`.
3. Configure environment files:
   - `api/.env` — populate `DATABASE_URL`, `REDIS_URL`, JWT secrets, `LLM_BASE_URL`, MinIO credentials, and optional dev admin overrides.
   - `web/.env.local` — set `NEXT_PUBLIC_API_BASE_URL` (the API URL) and telemetry variables if needed.
   - `infra/.env` — reuse the same secrets when running Docker Compose.
4. (Optional) Start local backing services without Docker: `pnpm dev:services` launches embedded Postgres, Redis, and MinIO and writes `.devstack/runtime.json`.
5. Apply the database schema: `pnpm --filter @qyzmet/api prisma migrate deploy`.
6. Run the apps:
   - API: `pnpm --filter @qyzmet/api start:dev` (localhost:3000).
   - Web: `pnpm --filter @qyzmet/web dev` (auto-picks a free port starting at 3001 and reads `.devstack/runtime.json`).
   - Model sidecar: `cd model && pip install -r requirements.txt && uvicorn app:app --reload --host 0.0.0.0 --port 8000`.
7. Default dev credentials: username `admin`, password `DevPass12345!` (override via `DEV_ADMIN_*` variables).

## Technical Approach
- pnpm workspaces keep `web`, `api`, `model`, `infra`, and shared `packages/*` in sync; lint/test scripts run recursively via `pnpm -r`.
- The API exposes REST and WebSocket endpoints, guards every entry point with Nest pipes/guards, and streams telemetry through OTEL and `prom-client`.
- The web app uses Next.js App Router, Zustand, and shared i18n resources (`@qyzmet/i18n`) to deliver RU/KZ UX, with Playwright smoke tests under `web/tests/e2e`.
- LLM flows fan out through the `LlmClient`, quota service, and telemetry hooks before persisting chat answers and citations in Postgres; mentor mode and template metadata travel end-to-end to keep responses compliant.
- Infrastructure relies on Docker Compose for production-like deployments plus systemd scripts and monitoring stacks, while `scripts/start-local-stack.mjs` offers a lightweight developer experience.
