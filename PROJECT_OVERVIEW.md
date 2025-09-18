QyzmetAI вЂ” Project Master (Codex SSoT)

READ FIRST

* This is the single source of truth for GPTвЂ‘5 Codex.
* You will paste the full Technical Specification and the Implementation Plan here.
* After each successful step, Codex MUST tick the corresponding checkbox in this file by returning a patch (see вЂњStructured Output в†’ update\_plan\_patchвЂќ).
* Hard limits: atomic change в‰¤ 20 files per step; short Russian comments only; no architecture rewrites or dependency bumps unless explicitly requested.

1. Project Snapshot (constant context)

* Product: secure, singleвЂ‘tenant, bilingual (RU/KZ) assistant for Kazakhstan gov employees.
* Modules: Auth (password + simulated ECP/Aitu), AI Chat (+Mentor Mode), AITUвЂ‘like IM, Templates, Canvas (DOCXв†’PDF), Library, Analytics, Journal, Admin, Global Search.
* Stack: Web (Next.js/React/TS, Tailwind, HeadlessUI, Framer Motion), API (NestJS, REST + Socket.IO), Model sidecar (FastAPI, GPU), Stores (Postgres, Redis, MinIO), ClamAV, Nginx(TLS), Docker Compose on GCP VM (NVIDIA L4).
* LLM contract (strict JSON shape, always):
  { "answer\_markdown": "string (Markdown)", "citations": \[ { "doc\_code": "string", "doc\_name": "string", "effective\_from": "string", "article\_num": "string", "article\_title": "string", "pages": \[number, number], "score": number } ] }
* LLM markers allowed in answer\_markdown: \[SIGN], \[STAMP], \[ATTACH], \[PAGEBREAK], \[CIT\:n].
* NonвЂ‘functional: PD compliance, TLS + atвЂ‘rest encryption, immutable audit, PII masking (IIN, email, phone, full name), RBAC, rate limits/quotas, OTEL/Prom/Loki, backend p95 overhead < 2s (excluding model).

2. Global Guardrails for Codex (apply to every step)
   Quality gates

* Must pass locally: lint, typecheck, unit, e2e (smoke). No snapshot drift. Add minimal OTEL spans/metrics when touching new endpoints or WS handlers.
  Scope & safety
* в‰¤ 20 files; keep changes strictly scoped to the step. Use short Russian comments. Enforce RBAC; validate/sanitize inputs (JSON schema, length), RU/KZ language checks; sanitize Markdown/HTML; mask PII in logs/analytics. No вЂњShareвЂќ feature; deep links internal only.
  Diff & commit rules
* Output unified diffs with repoвЂ‘relative paths (вЂњ--- a/pathвЂќ, вЂњ+++ b/pathвЂќ). Provide a single concise Russian commit message. Include migrations/tests only when required by the step. If the step would exceed the budget, stop and propose a split in notes.

3. Structured Output (reference format expected from step prompts)
   Codex MUST respond with a single JSON object:

* mini\_plan: 3вЂ“6 crisp bullets of what will be changed.
* diffs: array of unified diffs (create/modify/delete) with repoвЂ‘relative paths.
* migrations: shell commands and/or brief SQL/Prisma snippets, only if needed.
* commands: runnable checks (e.g., вЂњpnpm -w lintвЂќ, вЂњpnpm -w typecheckвЂќ, вЂњpnpm -w testвЂќ, вЂњpnpm -w buildвЂќ).
* tests: where to add tests + key and edge cases.
* commit\_message: short Russian message.
* update\_plan\_patch: unified diff that ticks the finished step in this file (Section 6.3).
* notes: risks, edge cases, next steps.

4. How to Run Each Step (human workflow)

* Start a new chat for each step (stateless).
* Open relevant files in VS Code (to give Codex local context).
* Use the STEP\_PROMPT.md template and paste:
  a) the exact plan line for the step, and
  b) a concise excerpt of the Technical Spec relevant to the step.
* Apply diffs в†’ run commands. If red, feed build/test logs back and request a minimal fix patch. If green, apply update\_plan\_patch here to tick the checkbox.

5. Design & Accessibility (baseline)

* Light theme only; minimalist, cardвЂ‘based; large buttons, rounded corners, subtle shadows; AA contrast baseline; RU/KZ strings via i18n with a persistent toggle. Messaging UI: bubble layout; chips for template/AIвЂ‘answer deep links; microвЂ‘interactions 0.15вЂ“0.25 s; tips carousel 4вЂ“6 s.

6. Paste Your Documents Below (Codex will reference and patch them)

6.1) PROJECT REQUEST

## Desired Features

### Infrastructure & Deployment

* [x] SingleвЂ‘tenant per organization (isolated DB & object storage).
* [x] Docker Compose stack: Nginx (TLS), NestJS API, PostgreSQL, Redis, MinIO, Python FastAPI sidecar (model), ClamAV.

  * [x] NVIDIA drivers + `nvidia-container-toolkit` for L4 GPU.
* [x] Systemd supervision, log rotation, DB/MinIO backups.
* [ ] (Optional) IaC scripts to reproduce VM setup.

### Authentication & Authorization

* [x] Username/password with policy + lockout.
* [x] **Simulated** ECP and Aitu login (capture **full name + IIN**, optional department).
* [x] Roles: **employee / supervisor / admin**; RBAC on routes/actions.
* [x] JWT + refresh; device/session list; вЂњlog out everywhereвЂќ.

### Chat Workspace & Mentor Mode (LLM)

* [x] TextвЂ‘only chat; RU/KZ toggle persists.
* [x] Mentor Mode: guidance on structure, tone, citation hints.
* [x] While the model works (\~1вЂЇmin), show **adminвЂ‘curated tips** (RU/KZ) with smooth animations and stage indicators.
* [x] Actions per message: **Open in Canvas**, Archive, **Report**, Delete.

  * [x] **No вЂњShareвЂќ** functionality (no internal/external links).
* [x] **Limit:** max **10 user messages per chat**; on limit вЂ” block input and show modal **вЂњStart a new chatвЂќ** (no context carryover).

### **Internal Messaging (AITUвЂ‘like, inвЂ‘app)**

* [x] Purpose: simulate **AITU SUPERAPP** style communication **inside QyzmetAI** (no external integration).
* [x] **Conversations:** 1вЂ‘toвЂ‘1 and group threads (participants list).
* [x] **Messages:** text only; emojis allowed; **no file uploads**.
* [x] **Attachments (links only):**

  * [x] **Template link** (opens Library в†’ Template).
  * [x] **AI answer link** (deepвЂ‘links to a specific AI message in Chat).
* [x] **Deep linking:** messages can open `/#/library/templates/:id` or `/#/chats/:chatId?message=:messageId`.
* [x] Read receipts (per user/message) and unread counters.
* [x] InвЂ‘app notifications (badge + toast). No email/push.
* [x] Search across IM messages (PostgreSQL FTS RU/KZ).
* [x] Privacy & controls:

  * [x] Private by default; only invited users see a conversation.
  * [x] **SoftвЂ‘delete** for messages/conversations (admin can restore).
  * [x] PII masking in logs/analytics (IIN, eвЂ‘mail, phone, **full name**).
* [x] Delivery: WebSocket (NestJS Gateway) for near realвЂ‘time; fallback polling.
* [x] Mobile: dedicated **вЂњРЎРѕРѕР±С‰РµРЅРёСЏвЂќ** tab in the bottom bar; desktop: left nav item **Messages**.

### LLM Contract & Orchestration

* [x] **Strict response shape** (always JSON):

  ```json
  {
    "answer_markdown": "string (Markdown)",
    "citations": [{
      "doc_code": "string",
      "doc_name": "string",
      "effective_from": "string",
      "article_num": "string",
      "article_title": "string",
      "pages": [number, number],
      "score": number
    }]
  }
  ```
* NestJS в†’ Python FastAPI sidecar в†’ model; HTTP with timeout, retry, circuitвЂ‘breaker.
* Validators: JSON schema, RU/KZ language, min/max length, required sections (if template used), banned phrases; 1 auto **reвЂ‘prompt** if invalid JSON.
* **Lightweight text markers** allowed in `answer_markdown`: `[SIGN]`, `[STAMP]`, `[ATTACH]`, `[PAGEBREAK]`, `[CIT:n]`.
* Telemetry: latency, status, token estimates; perвЂ‘user quotas.

### Template System вЂ” **TemplateвЂ‘Driven Prompting**

* Library of templates (RU/KZ pairs), status: Draft/Published/Archived; versioning.
* **TemplateSpec (Markdown)** with YAML frontвЂ‘matter (`tone`, `voice`, `audience`, `required_sections[]`, `closing_formula`, `signature_block`, `bullets_style`, `citations_required`, `max_length`, `banned_phrases[]`, `placeholders[]` like `{{full_name}}`).
* вЂњ**Generate**вЂќ в†’ opens chat with TemplateSpec injected into the prompt.
* вЂњ**Download blank**вЂќ в†’ DOCX with the style pack for manual fill.
* **Preview (dryвЂ‘run)** before publish; render preview in Canvas.
* **Tone & language control**: System rules enforce official style and chosen RU/KZ; backend validates language/structure.
* (Phase 2) Wizard for placeholder fill with validation.

### Canvas (Document Editor) & Export

* TipTap/ProseMirror editor for **editing AI text only**.
* Save as **Canvas item**; open any AI message in Canvas.
* **Export fidelity**:

  * DOCX via `docx`/`docxtemplater` with style pack.
  * PDF via **LibreOffice headless** conversion of DOCX to ensure layout parity.
  * Fonts: **Times New Roman 12вЂЇpt** (DOCX); **embed TNR** in PDF.
  * File size limit **50вЂЇMB**; filenames: `YYYYвЂ‘MMвЂ‘DD_{department}_{docвЂ‘type}_{caseвЂ‘id}.docx|pdf` (no PII).

### Library (Templates & Drafts)

* Central repository of templates & canvases; metadata: title, description, tags, language, owner, version, status.
* AdminвЂ‘only template editing; users can use/clone.
* Search & filters; actions: **Generate** (to chat) and **Download**.

### Analytics (Minimal)

* Global **total requests**; **perвЂ‘employee** breakdown; time filters; PNG/CSV export.
* **Complaints rate** from вЂњReportвЂќ flags.
* IM analytics: #conversations, #messages, messages/user (aggregated).

### Journal (Cases & Tasks)

* Left list; center case with summary & **manual priority**; right quick actions.
* Statuses: **New / In Work / Waiting / Done**; reminders.
* Tasks: title, assignee, due date.
* **SoftвЂ‘delete** for cases/messages/canvases (admin restore; audit intact).

### Admin Console

* Users CRUD; role assignment; optional departments.
* Template manager (Markdown + YAML); versions; publish.
* **Tips manager** (RU/KZ content, order, categories).
* **Messaging controls**: create/close IM conversations, view flags, retention.
* Audit logs; PII masking settings.

### Search

* Global PostgreSQL FTS (RU/KZ) across chats, canvases, templates, cases, and **IM messages**.

### Files & Storage

* MinIO (S3вЂ‘compatible) for DOCX/PDF; antivirus scanning.
* **Indefinite retention**; legal holds; lifecycle (optional).
  *(IM stores text + links only; no binary uploads.)*

### Internationalization & Accessibility

* Full RU/KZ translation; persistent toggle.
* Keyboard navigation; WCAG AA contrast baseline.

### Security & Compliance

* Compliance with **Kazakhstan PD**; **immutable audit** (appendвЂ‘only).
* Encryption: TLS in transit; atвЂ‘rest for DB & object store.
* **PII masking** in logs/analytics: IIN, eвЂ‘mail, phone, **full name**.
* Rate limiting & quotas for LLM and IM endpoints.

### Performance & Reliability

* Backend p95 overhead < 2вЂЇs (excluding model time); graceful shutdown.
* Health/readiness checks; WebSocket resilience (autoвЂ‘reconnect).

### Observability

* OpenTelemetry traces; Prometheus metrics; Loki logs; dashboards & alerts.

### DevOps & Environments

* Dev/Prod Compose; Nginx reverse proxy (TLS).
* CI/CD (GitHub Actions): build, lint, tests, security scans, DB migrations.
* Seed data: mock ECP/Aitu identities, tips, sample templates/cases, **IM demo conversations**.

## Design Requests

* **Light theme only**; modern minimalist; cardвЂ‘based; large buttons; rounded corners; subtle shadows.
* **Design System:** TailwindCSS + Headless UI + Framer Motion; custom \~24 icons (nonвЂ‘stock).
* **Responsive:** Desktop в‰Ґ1280вЂЇpx; Tablet 768вЂ“1279вЂЇpx; Mobile в‰¤767вЂЇpx with bottom tabвЂ‘bar (**includes вЂњРЎРѕРѕР±С‰РµРЅРёСЏвЂќ**).
* **Palette tokens** (accepted):

  * `brand.blue.600` #0F65D1; `brand.blue.500` #3B69EA; `brand.blue.200` #759DE2; `brand.blue.50` #ECEFF5
  * `accent.gold.600` #AB7F24; `accent.gold.200` #E4CCAF; `banner.beige` #F4DFC8
  * Neutrals: text #111827; secondary #6B7280; borders #E5E7EB; background #F9FAFB
* **Typography:** UI вЂ” Roboto/Open Sans; Documents вЂ” **Times New Roman 12вЂЇpt** (embedded in PDF).
* **Document style pack:** margins 2вЂЇcm; line height 1.15; firstвЂ‘line indent 1.25вЂЇcm; styles: Normal, Heading 1вЂ“3, List Bullet, List Number, Table, Citation, Signature.
* **Messaging UI:** bubble layout; chips for linkвЂ‘attachments (Template / AI Answer); deepвЂ‘link previews; unread badges; keyboard shortcuts.
* **Motion:** tips carousel (4вЂ“6вЂЇs fade/slide), microвЂ‘interactions (0.15вЂ“0.25вЂЇs), smooth message arrival.

## Other Notes

* **API (v1, concise):**

  * `POST /api/llm/ask` в†’ `{ chatId, templateId?, prompt, lang, mentorMode? }` в†’ `{ messageId, answer_markdown, citations[] }`
  * `POST /api/chats` В· `GET /api/chats/:id/messages` В· `POST /api/chats/:id/messages` (enforce **10 user messages**)
  * `POST /api/canvas/export` в†’ DOCX/PDF (в‰¤вЂЇ50вЂЇMB)
  * `GET /api/analytics/summary?from&to`
  * `POST /api/templates` (CRUD, admin) В· `POST /api/admin/tips` (CRUD)
  * **IM (inвЂ‘app messaging):**

    * `GET /api/im/conversations` В· `POST /api/im/conversations` (create 1вЂ‘1 / group)
    * `GET /api/im/conversations/:id/messages` В· `POST /api/im/conversations/:id/messages`
      **Body:** `{ text, attachments?: [{ type: 'template'|'ai_message', templateId? , chatId?, messageId? }] }`
    * `POST /api/im/messages/:id/read`
* **DB (highвЂ‘level):** Users, Roles, Departments, Chats, ChatMessages, Templates, TemplateSpecs, Tips, **IMConversations**, **IMMemberships**, **IMMessages**, **IMAttachments**, Canvases, Cases, Tasks, Citations, AuditLogs, Files, AnalyticsSnapshots.

6.2) TECHNICAL SPECIFICATION

1. Architecture/flows:

* Topology: Nginx(TLS)в†”web(Next.js)в†”api(NestJS, REST+WS)в†”model(FastAPI,GPU)в†”PG/Redis/MinIO/ClamAV; OTEL/Prom/Loki.
* Key flows: auth; chatв†’LLMв†’validatorsв†’storeв†’actions; IM via WS with read receipts/unread; Canvasв†’DOCXв†’PDF(LO headless)в†’ClamAVв†’MinIO; templatesв†’Generate/Preview/Download; journal; analytics.
* Single-tenant: separate DB+bucket per deployment.

Risks/unknowns:

* LLM endpoint/limitsвЂ”define abstract contract and circuit breaker.
* KZ FTSвЂ”no stemmer; hybrid simple+trgm.
* LO and TNRвЂ”install fonts in image; licensing.
* Simulated ECP/AituвЂ”confirm input UX.
* Immutable auditвЂ”triggers to forbid update/delete.

Edge cases:

* 2Г— invalid JSON from LLM в†’ 422; RU/KZ mismatch в†’ 422; deep-link to deleted resource в†’ guarded; WS reconnect в†’ backoff; read-receipt races в†’ UPSERT.

2. Project structure:

* Monorepo (pnpm): web, api, model, infra, packages(types, ui, i18n).
* OpenAPI client generation; strict TS; migrations.

3. Features:

* Auth: pwd+simulated ECP/Aitu, JWT/refresh, sessions, logout-all, RBAC.
* Chat: limit 10 user msgs/chat, quotas, tips while generating, actions.
* IM: 1-1/groups, text+emoji, link-attachments only, read/unread, RU/KZ FTS, privacy, soft-delete.
* Templates: YAML front-matter, versions, RU/KZ pairs, Generate/Preview/Download.
* Canvas/Export: TipTap, DOCX style pack, PDF(LO), TNR, ClamAV, MinIO, 50MB limit, filename policy.
* Library: search/filters, Generate/Download.
* Analytics: totals, per-employee, complaints, IM aggregates, PNG/CSV.
* Journal: cases/tasks/reminders/statuses/priority.
* Admin: users/roles/departments, templates, tips, IM controls, audit, PII masking.
* Global Search: FTS across chats/IM/templates/canvases/cases.

4. DB schema:

* Fields, relations, indexes, soft-delete, append-only audit, optional pgcrypto for PII.

5. Server actions/integrations:

* Contracts Nestв†”FastAPI; retry/circuit-breaker; exports/scans/upload; backups.

6. Design/components:

* Tailwind+HeadlessUI+Framer; palette, typography, tokens; AITU-like IM UX.

7. AuthN/Z:

* Password policy/lockout; roleв†’permission matrix; refresh revocation.

8. Data/state:

* TanStack Query, Zustand; WS client; IM offline queue; URL deep-link.

9. Testing:

* Unit/Integration/E2E/Contract/Load/Security/Observability. p95 criteria.

# QyzmetAI Assistant Technical Specification

## 1. System Overview

* Purpose: secure single-tenant assistant for Kazakhstan gov employees: interpret appeals, draft official documents with citations, lightweight case journal, minimal analytics, internal IM (AITU-like), RU/KZ.
* Flows: loginв†’JWT; chatв†’LLM(JSON)в†’validateв†’storeв†’Canvas/actions; IM WS (receipts/unread) with polling fallback; Canvasв†’DOCXв†’PDFв†’ClamAVв†’MinIO; Templatesв†’Generate/Preview/Download; journal; analytics.
* Architecture: web(Next.js14, React18, Tailwind, HeadlessUI, Framer, i18next, Socket.IO client); api(NestJS10 REST+Socket.IO, Ajv, RBAC, OpenAPI, Redis rate limit, TypeORM/Prisma, MinIO SDK); model(FastAPI Py3.11, NVIDIA L4 GPU, strict JSON); stores: Postgres15, Redis7, MinIO(SSE), ClamAV; reverse proxy Nginx(TLS); observability: OTEL/Prom/Loki/Grafana.

## 2. Project Structure

qyzmetai/
web/ (app routes: /login,/chats,/messages,/library,/canvas,/journal,/admin,/analytics,/search; components; features; hooks; lib api-client/ws; styles; public iconsв‰€24)
api/ (modules: auth, users, chats, im, templates, canvas, library, analytics, journal, admin, search, audit; common; config; infra; telemetry; OpenAPI)
model/ (app.py /infer; validators; prompts; circuit\_breaker)
infra/ (docker-compose; nginx; systemd; backups; scripts)
packages/ (types, ui, i18n, eslint-config)
.github/workflows (CI)

## 3. Feature Specification

### 3.1 Authentication/Authorization

* Requirements: pwd policy (в‰Ґ12, mixed classes), 10 failedв†’lockout 15m; simulated ECP/Aitu (capture full\_name+IIN, dept optional); JWT(15m)+Refresh(30d) with rotation; session/device list (UA, IP, lastUsed), logout-all; roles employee/supervisor/admin; RBAC on routes/actions; login rate limit 5/min/IP, captcha after 3.
* Impl: Nest Passport strategies local/ecp-sim/aitu-sim/jwt/jwt-refresh; Redis for refresh revocation; guards+\@Roles; throttling.
* Errors: IIN formatв†’400; concurrent refreshв†’first wins, others revoked; lockedв†’423.

### 3.2 Chat & Mentor Mode

* Requirements: max 10 user msgs/chat (UI block + modal New chat); LLM response strict JSON {answer\_markdown,citations\[]}; validators: JSON schema, RU/KZ detection, length, required sections from template, banned phrases; single auto re-prompt on invalid JSON; markers \[SIGN],\[STAMP],\[ATTACH],\[PAGEBREAK],\[CIT\:n]; telemetry(latency/status/token est.), quotas/limits; RU/KZ toggle persists; no Share action.
* API: POST /api/llm/ask {chatId,templateId?,prompt,lang,mentorMode?} в†’ {messageId,answer\_markdown,citations\[]}.
* Logic: auth/limits/quotas; call model /infer; Ajv+language detector; on invalidвЂ”1 re-prompt, else 422; normalize citations; tips carousel while pending (Framer, 4вЂ“6s).
* Actions: Open in Canvas, Archive, Report(complaints), Delete(soft).
* Errors: 2Г— invalid JSONв†’422; RU/KZ mismatchв†’422; incomplete citationв†’mark invalid but render.

### 3.3 Internal Messaging (IM, AITU-like)

* Requirements: private 1-1/group; text+emoji; no files; attachments: template|ai\_message (deep-link to Library/Chat); per-message read receipts; unread counters; in-app notifications (badge+toast); RU/KZ FTS; soft-delete; PII masking.
* Impl: Socket.IO /im with JWT handshake; events im\:sendв†’persistв†’im\:message; im\:readв†’UPSERTв†’im\:read-receipt; im\:typing (debounced); REST for CRUD; polling fallback since=...; idempotency via client\_msg\_id; validate attachments (exist/access); no external URLs.
* Errors: no access to attached resourceв†’403; conversation soft-deletedв†’410; reconnect queues, retries.

### 3.4 Template System

* Requirements: Markdown+YAML front-matter (tone,voice,audience,required\_sections\[],closing\_formula,signature\_block,bullets\_style,citations\_required,max\_length,banned\_phrases\[],placeholders\[]), statuses Draft/Published/Archived, versions, RU/KZ pairs, Preview(dry-run) in Canvas, Generateв†’chat, Download blank DOCX with style pack.
* Impl: admin CRUD; front-matter parsing; versioning; Library with filters/search.
* Errors: publish without RU/KZ pairв†’409; unknown placeholderв†’warning in preview.

### 3.5 Canvas & Export

* Requirements: TipTap/ProseMirror, edit AI text only; DOCX via docx/docxtemplater + style pack (Normal, H1вЂ“H3, Bullet, Number, Table, Citation, Signature); PDF via LibreOffice headless; Times New Roman 12pt, margins 2cm, line-height 1.15, first-line indent 1.25cm; embed TNR in PDF; 50MB limit; filename YYYY-MM-DD\_{department}*{doc-type}*{case-id}.docx|pdf; markersв†’styles/page breaks; antivirus.
* Impl: POST /api/canvas/export: sanitizeв†’DOCXв†’sofficeв†’clamdscanв†’MinIO(SSE)в†’signed URL. Install TNR in LO image.
* Errors: >50MBв†’413; conversion failв†’500 with log.

### 3.6 Library

* Requirements: repository of templates/canvases; metadata; search/filters; actions Generate/Download.
* Impl: pagination, indexes, FTS.

### 3.7 Analytics

* Requirements: total requests, per-employee, date ranges, PNG/CSV; complaints rate; IM: conversations/messages/messages per user.
* Impl: GET /api/analytics/summary?from\&to; SQL aggregations; exports.

### 3.8 Journal (Cases/Tasks)

* Requirements: statuses New/InWork/Waiting/Done; manual priority; tasks (title, assignee, due); reminders; soft-delete; audit intact.
* Impl: CRUD; cron for reminders (in-app).

### 3.9 Admin Console

* Users/roles/departments; Template manager; Tips manager; IM controls (create/close, flags, retention); Audit; PII mask settings.

### 3.10 Global Search

* RU/KZ FTS: tsvector + trigram; unified results across sources with weights; filters/pagination.

## 4. Database Schema (PG15)

Common: id UUID PK; created\_at now(); updated\_at; deleted\_at null (soft). Single-tenant (separate DB).

users: username uniq; password\_hash?; full\_name not null; iin char(12) not null; email?; phone?; role enum(employee|supervisor|admin) def employee; department\_id?; lang\_pref enum(ru|kz) def ru; locked\_until?; idx username uniq; (role,department\_id).
sessions: user\_id; refresh\_token\_hash; user\_agent; ip inet; last\_used\_at; uniq(user\_id,refresh\_token\_hash); idx last\_used\_at.
departments: name\_ru; name\_kz.
chats: owner\_id; archived bool; lang enum(ru|kz); idx(owner\_id,archived).
chat\_messages: chat\_id; author\_id? (null for assistant); role enum(user|assistant|system); content\_markdown; meta jsonb; reported bool; trigger for 10 limit; GIN FTS(simple).
citations: chat\_message\_id; doc\_code; doc\_name; effective\_from?; article\_num?; article\_title?; pages int\[]; score numeric; idx(chat\_message\_id).
templates: title\_ru/title\_kz; description\_ru/kz?; status enum(Draft|Published|Archived); version int; owner\_id; tags text\[]; FTS RU/KZ.
template\_specs: template\_id; lang enum(ru|kz); markdown; front\_matter jsonb; uniq(template\_id,lang,version).
canvases: chat\_message\_id?; title?; content\_json jsonb; owner\_id; idx(owner\_id).
files: canvas\_id; type enum(docx|pdf); size\_bytes; minio\_bucket; minio\_object\_name; sha256; clamav\_status enum(clean|infected|unknown) def unknown; idx(canvas\_id,type).
im\_conversations: title?; created\_by.
im\_memberships: conversation\_id; user\_id; role enum(member|admin) def member; joined\_at; uniq(conversation\_id,user\_id).
im\_messages: conversation\_id; sender\_id; text; client\_msg\_id uuid; deleted\_at?; FTS RU/KZ(simple+russian)+trgm; uniq(conversation\_id,client\_msg\_id).
im\_attachments: message\_id; type enum(template|ai\_message); template\_id?; chat\_id?; chat\_message\_id?; type-driven check.
im\_read\_receipts: message\_id; user\_id; read\_at; uniq(message\_id,user\_id).
cases: title; summary?; status enum(New|InWork|Waiting|Done) def New; priority smallint def 3; owner\_id.
tasks: case\_id; title; assignee\_id; due\_date; status enum(Open|Done) def Open.
analytics\_snapshots: date; global\_total\_requests; complaints\_rate; im\_conversations\_count; im\_messages\_count; messages\_per\_user.
audit\_logs (append-only): actor\_id?; action; entity\_type?; entity\_id?; data jsonb(PII masked); ip; no update/delete trigger; idx(action,created\_at).

## 5. Server Actions

### 5.1 DB Actions

1. Trigger for 10 user-msg limit:
   SQL:
   create function enforce\_user\_msg\_limit() returns trigger as $begin
   if NEW.role='user' and (select count(*) from chat_messages where chat_id=NEW.chat_id and role='user' and deleted_at is null)>=10 then
   raise exception 'CHAT_MSG_LIMIT_REACHED';
   end if; return NEW; end;$ language plpgsql;
   create trigger trg\_chat\_user\_limit before insert on chat\_messages for each row execute procedure enforce\_user\_msg\_limit();

2. Unread per conversation:
   SQL:
   select c.id, count(m.id) filter (where rr.user\_id is null) unread
   from im\_conversations c
   join im\_memberships mb on mb.conversation\_id=c.id and mb.user\_id=\$1
   left join im\_messages m on m.conversation\_id=c.id and m.sender\_id<>\$1
   left join im\_read\_receipts rr on rr.message\_id=m.id and rr.user\_id=\$1
   group by c.id;

3. Global search: CTE per source with ts\_rank, union, weights, pagination.

4. Immutable audit:
   SQL:
   create function no\_update\_delete() returns trigger as $begin raise exception 'AUDIT_LOGS_IMMUTABLE'; end;$ language plpgsql;
   create trigger trg\_audit\_no\_ud before update or delete on audit\_logs for each row execute procedure no\_update\_delete();

### 5.2 Other Actions

LLM Sidecar:
POST model:8000/infer
Request:
{"prompt":"...","lang":"ru|kz","template\_spec":{"front\_matter":{...},"markdown":"..."},"mentor\_mode"\:true,"max\_tokens":2048,"temperature":0.2,"response\_schema":{...},"markers\_allowed":\["\[SIGN]","\[STAMP]","\[ATTACH]","\[PAGEBREAK]","\[CIT\:n]"]}
Response: strict JSON {answer\_markdown,citations\[]}
Timeouts: connect 2s,total 60s; retry 1 (exp backoff).
Circuit breaker(api): open after 5 fails, half-open 30s.
Validation: Ajv JSON-schema; language (CLD3/lingua); banned phrases/length.

Export/Files:
DOCX: map Markdown+markersв†’styles (docx/docxtemplater).
PDF: soffice --headless --convert-to pdf\:writer\_pdf\_Export --outdir /tmp /tmp/file.docx
AV: clamdscan --fdpass /tmp/file.pdf в†’ infectedв†’422.
MinIO: putObject SSE; signed URL.

Backups:
PG: pg\_dump -Fc \$DB > /backups/pg/\$(date +%F).dump (retention 14d).
MinIO: mc mirror --overwrite --remove s3/bucket /backups/minio/bucket-\$(date +%F).

Rate limits/quotas (Redis):
/api/llm/ask: 10/min/user; daily quota per user.
/api/im/\*: 60/min/user.
Exceededв†’429 + retry\_after.

PII masking in logs:
IIN \b\d{12}\bв†’\*\*\*\*\*\*\*\*\*\*\*\*; Email regexв†’partial mask; Phone +?\d{10,15}в†’mask; Full name (Cyrillic) heuristicв†’initials.

## 6. Design System

### 6.1 Style

Palette: brand.blue.600 #0F65D1; .500 #3B69EA; .200 #759DE2; .50 #ECEFF5; accent.gold.600 #AB7F24; .200 #E4CCAF; banner.beige #F4DFC8; neutrals: #111827/#6B7280/#E5E7EB/#F9FAFB.
Typography: UIвЂ”Roboto/Open Sans; DocumentsвЂ”Times New Roman 12pt.
Patterns: minimalist, cards, rounded, shadow-sm/md, AA contrast; 4px grid; paddings 24/16/12.

### 6.2 Components

Button {variant, size, icon?}; Input {label,error,prefixIcon?,suffixAction?}; Select; Tabs; Toast; Modal; Badge; Chip; MessageBubble {mine,text,attachments?,read?,time}; AttachmentChip {type,label,onOpen}; TipCarousel {items,intervalMs,stage}; UnreadBadge {count}; DeepLinkPreview {kind,id}; DataTable; Pagination; FilterBar.
Navigation: desktop left nav (Messages, Chats, Library, Journal, Analytics, Admin); mobile bottom tab Messages.
Animations: carousel 4вЂ“6s; micro 0.15вЂ“0.25s; smooth delivery.

## 7. Component Architecture

### 7.1 Server Components (Next RSC)

Server fetching (HTTP-only cookies JWT); Suspense skeletons; ErrorBoundary with RU/KZ messages.
Props:
type TemplateListProps={query?\:string;lang:'ru'|'kz';status?:'Published'|'Draft'|'Archived'}
type AnalyticsProps={from\:string;to\:string}

### 7.2 Client Components

State: TanStack Query (server state), Zustand (UI/WS), optimistic IM send.
Handlers: chat sendв†’/api/llm/ask(+tips); IM send ws.emit('im\:send',{client\_msg\_id,...})в†’optimistic insertв†’ack; readв†’ws.emit('im\:read',id).
Props:
type ChatComposerProps={chatId\:string;lang:'ru'|'kz';onBlockedByLimit:()=>void;mentorMode?\:boolean}
type IMThreadProps={conversationId\:string;currentUserId\:string}

## 8. Authentication & Authorization

Protected routes: /chats,/messages,/library,/canvas,/journal,/analytics,/admin. Permissions: employeeвЂ”own entities; supervisorвЂ”plus dept analytics/cases; adminвЂ”all + management.
Sessions: short access, rotating refresh; Redis revocation; logout-all deletes all sessions.

## 9. Data Flow

REST+WS; response shape {data,error?,meta?}. Language stored in users.lang\_pref and mirrored in localStorage for UI.
Cache/invalidation: namespaced Query keys; IM offline queue in IndexedDB (text+metadata).
Deep links: /#/library/templates/\:id and /#/chats/\:chatId?message=\:messageId в†’ hash parsed in Next.

## 10. Testing

Unit(Jest): auth(lockout/rotation), chat validators, IM(attachments/receipts).
Integration(Nest E2E): /api/llm/ask (valid/invalid/re-prompt/limit), export with LO smoke.
Frontend(Playwright): login, RU/KZ persistence, 10-limit, IM realtime, deep-link.
Contract: OpenAPI snapshots; Pact apiв†”model schema.
Load(k6): IM 1k concurrent; chat p95<2s (excluding model); WS reconnect.
Security: ZAP baseline; CORS; Markdown sanitization; fuzz banned phrases.
Observability: OTEL spans on key endpoints; metrics increase.

## Appendix A: API v1 (compact)

LLM: POST /api/llm/ask {chatId,templateId?,prompt,lang,mentorMode?} в†’ {messageId,answer\_markdown,citations\[]}; errors: 400 CHAT\_MSG\_LIMIT\_REACHED; 422 LLM\_INVALID\_RESPONSE|LANGUAGE\_MISMATCH; 429 QUOTA\_EXCEEDED.
Chats: POST /api/chats в†’ {id,lang}; GET /api/chats/\:id/messages; POST /api/chats/\:id/messages (limit).
Canvas: POST /api/canvas/export в†’ file/URL/meta; 413 on >50MB.
Analytics: GET /api/analytics/summary?from\&to.
Templates: POST /api/templates (CRUD, admin); POST /api/admin/tips (CRUD).
IM: GET /api/im/conversations; POST /api/im/conversations; GET /api/im/conversations/\:id/messages; POST /api/im/conversations/\:id/messages {text,attachments?}; POST /api/im/messages/\:id/read.
Admin: CRUD users/roles/departments; audit; masks; IM controls.

## Appendix B: Validation Schemas

LLM JSON Schema (draft-07, mini):
{"\$schema":"[http://json-schema.org/draft-07/schema#","type":"object","required":\["answer\_markdown","citations"\],"additionalProperties"\:false,"properties":{"answer\_markdown":{"type":"string","minLength":1,"maxLength":40000},"citations":{"type":"array","items":{"type":"object","required":\["doc\_code","doc\_name"\],"additionalProperties"\:false,"properties":{"doc\_code":{"type":"string","maxLength":128},"doc\_name":{"type":"string","maxLength":512},"effective\_from":{"type":"string"},"article\_num":{"type":"string"},"article\_title":{"type":"string"},"pages":{"type":"array","items":{"type":"integer","minimum":0},"minItems":0,"maxItems":2},"score":{"type":"number","minimum":0}}}}}}](http://json-schema.org/draft-07/schema#%22,%22type%22:%22object%22,%22required%22:[%22answer_markdown%22,%22citations%22],%22additionalProperties%22:false,%22properties%22:{%22answer_markdown%22:{%22type%22:%22string%22,%22minLength%22:1,%22maxLength%22:40000},%22citations%22:{%22type%22:%22array%22,%22items%22:{%22type%22:%22object%22,%22required%22:[%22doc_code%22,%22doc_name%22],%22additionalProperties%22:false,%22properties%22:{%22doc_code%22:{%22type%22:%22string%22,%22maxLength%22:128},%22doc_name%22:{%22type%22:%22string%22,%22maxLength%22:512},%22effective_from%22:{%22type%22:%22string%22},%22article_num%22:{%22type%22:%22string%22},%22article_title%22:{%22type%22:%22string%22},%22pages%22:{%22type%22:%22array%22,%22items%22:{%22type%22:%22integer%22,%22minimum%22:0},%22minItems%22:0,%22maxItems%22:2},%22score%22:{%22type%22:%22number%22,%22minimum%22:0}}}}}})
Language detection: RU scoreв‰Ґ0.8; KZ scoreв‰Ґ0.7 + Cyrillic coverage; fallback bigrams.
Banned phrases: configurable list, case-insensitive; allow-list for legal formulas.

## Appendix C: Security & Compliance

TLS (Nginx, HSTS 6m); at-rest: GCE disk enc; MinIO SSE-S3; optional pgcrypto for IIN/email/phone/full\_name. JSON logsв†’Loki, PII masking. Append-only audit. Limits/quotas as above. WS: heartbeats, auto-reconnect, backoff. Graceful shutdown: SIGTERM drains HTTP/WS. Compliant with Kazakhstan PD.

## Appendix D: Deployment & DevOps

Compose services: nginx:443; web:3000; api:4000; model:8000 (GPU --gpus all, NVIDIA\_VISIBLE\_DEVICES=all); postgres:5432; redis:6379; minio:9000/9001 SSE; clamav; loki/prom/grafana (recommended).
Systemd: qyzmetai.service (docker compose up -d, Restart=always). Log rotation; backups via cron/timers. CI: ESLint/TS/Jest/Playwright, Trivy, build images, migrations, deploy. Seed: mock ECP/Aitu, tips, sample templates/cases, IM demo. NVIDIA drivers + nvidia-container-toolkit for L4.

## Appendix E: UX Flows

Chat: Sendв†’stages Queue/Validating/Generating/Formatting + carousel; render markdown+citations; on limitвЂ”modal New chat.
IM: join room; sendв†’optimisticв†’ack delivered; readв†’вњ“; chip preview deep-link.
Canvas: Openв†’Editв†’Exportв†’links/history in Library.

6.3) IMPLEMENTATION PLAN

## Repo & Tooling Baseline

* [x] Step 1: Initialize monorepo + workspaces

  * **Task**: Scaffold `pnpm` workspaces: `web`, `api`, `model`, `infra`, `packages/{types,ui,i18n,eslint-config}`; root tsconfig; editorconfig; commit hooks.
  * **Files**:

    * `package.json`: pnpm workspaces
    * `pnpm-workspace.yaml`: workspace globs
    * `tsconfig.base.json`: Р±Р°Р·РѕРІС‹Рµ РЅР°СЃС‚СЂРѕР№РєРё TS
    * `.editorconfig`: Р±Р°Р·РѕРІР°СЏ РєРѕРЅС„РёРіСѓСЂР°С†РёСЏ
    * `.gitignore`: РёРіРЅРѕСЂ СЃС‚Р°РЅРґР°СЂС‚РЅС‹С… Р°СЂС‚РµС„Р°РєС‚РѕРІ
    * `.gitattributes`: РЅРѕСЂРјР°Р»РёР·Р°С†РёСЏ РѕРєРѕРЅС‡Р°РЅРёР№ СЃС‚СЂРѕРє
    * `packages/eslint-config/index.js`: РѕР±С‰Р°СЏ РєРѕРЅС„РёРіСѓСЂР°С†РёСЏ ESLint (RU РєРѕРјРјРµРЅС‚С‹)
    * `.prettierrc`: СЃС‚РёР»СЊ РєРѕРґР°
    * `README.md`: РѕР±Р·РѕСЂ, Р·Р°РїСѓСЃРє
  * **Step Dependencies**: вЂ”
  * **User Instructions**: РЈСЃС‚Р°РЅРѕРІРёС‚Рµ `pnpm` в‰Ґ8.

* [x] Step 2: CI skeleton (GitHub Actions)

  * **Task**: Р”РѕР±Р°РІРёС‚СЊ РїР°Р№РїР»Р°Р№РЅ: install в†’ build в†’ lint в†’ typecheck в†’ test (placeholders).
  * **Files**:

    * `.github/workflows/ci.yml`: job matrix (web/api/model)
    * `.nvmrc`: РІРµСЂСЃРёСЏ Node LTS
  * **Step Dependencies**: Step 1
  * **User Instructions**: РџРѕРґРєР»СЋС‡РёС‚Рµ СЂРµРїРѕР·РёС‚РѕСЂРёР№ Рє GitHub.

## Infra & Deployment Bootstrap

* [x] Step 3: Docker Compose stack (dev/prod)

  * **Task**: Compose РґР»СЏ Nginx(TLS), web(Next), api(Nest), model(FastAPI,GPU), postgres, redis, minio(+console), clamav, loki, prom, grafana. Prod РїСЂРѕС„РёР»СЊ СЃ СЂРµСЃСѓСЂСЃРѕвЂ‘Р»РёРјРёС‚Р°РјРё.
  * **Files**:

    * `infra/docker-compose.yml`: СЃРµСЂРІРёСЃС‹, СЃРµС‚Рё, env
    * `infra/.env.example`: РѕР±СЂР°Р·РµС† РїРµСЂРµРјРµРЅРЅС‹С…
    * `infra/nginx/nginx.conf`: reverse proxy + HSTS
    * `infra/minio/mc-bootstrap.sh`: РёРЅРёС†РёР°Р»РёР·Р°С†РёСЏ Р±Р°РєРµС‚Р°
    * `infra/prometheus/prometheus.yml`: Р±Р°Р·РѕРІС‹Рµ РјРµС‚СЂРёРєРё
    * `infra/grafana/provisioning/*.yaml`: РґР°С€Р±РѕСЂРґС‹ РїР»РµР№СЃС…РѕР»РґРµСЂ
    * `infra/loki/config.yml`: СЃР±РѕСЂ Р»РѕРіРѕРІ
  * **Step Dependencies**: Step 1
  * **User Instructions**: РЎРѕР·РґР°Р№С‚Рµ `infra/.env` (СЃРµРєСЂРµС‚С‹), РІС‹РґР°Р№С‚Рµ СЃРµСЂС‚РёС„РёРєР°С‚С‹ РІ `infra/nginx/certs/` (selfвЂ‘signed РґРѕРїСѓСЃС‚РёРј РґР»СЏ dev).

* [x] Step 4: Systemd units, logrotate, backups

  * **Task**: РЎРµСЂРІРёСЃС‹ РґР»СЏ Р°РІС‚РѕР·Р°РїСѓСЃРєР° Compose, СЂРѕС‚Р°С†РёСЏ Р»РѕРіРѕРІ, cron/ timers РґР»СЏ Р±СЌРєР°РїРѕРІ PG/MinIO.
  * **Files**:

    * `infra/systemd/qyzmetai.service`: `docker compose up -d`
    * `infra/systemd/qyzmetai-logs.conf`: logrotate РєРѕРЅС„РёРі
    * `infra/backup/pg_backup.sh`: `pg_dump -Fc`
    * `infra/backup/minio_mirror.sh`: `mc mirror`
    * `infra/backup/README.md`: РІРѕСЃСЃС‚Р°РЅРѕРІР»РµРЅРёРµ
  * **Step Dependencies**: Step 3
  * **User Instructions**: РЎРєРѕРїРёСЂСѓР№С‚Рµ unitвЂ‘С„Р°Р№Р»С‹ РІ `/etc/systemd/system`, `systemctl enable --now qyzmetai`.

* [x] Step 5: GPU & LO & Fonts images

  * **Task**: Dockerfiles РґР»СЏ `model` (CUDA + `nvidia-container-toolkit` runtime), РѕР±СЂР°Р· РґР»СЏ export СЃ LibreOffice headless Рё TNR.
  * **Files**:

    * `model/Dockerfile`: Р±Р°Р·РѕРІС‹Р№ CUDA/UVicorn
    * `api/Dockerfile`: Nest + node-alpine
    * `infra/export/Dockerfile`: LO + С€СЂРёС„С‚С‹ TNR
    * `infra/export/install-fonts.sh`: СѓСЃС‚Р°РЅРѕРІРєР° TNR (Р»РёС†РµРЅР·РёСЏ Р·Р°РјРµС‡Р°РЅРёРµ)
  * **Step Dependencies**: Step 3
  * **User Instructions**: РќР° VM СѓСЃС‚Р°РЅРѕРІРёС‚СЊ NVIDIA РґСЂР°Р№РІРµСЂС‹ Рё `nvidia-container-toolkit`. РџСЂРѕРІРµСЂСЊС‚Рµ `docker run --gpus all nvidia/cuda:... nvidia-smi`.

## Backend Foundation (NestJS)

* [x] Step 6: NestJS bootstrap + config

  * **Task**: РРЅРёС†РёР°Р»РёР·РёСЂРѕРІР°С‚СЊ `api` (NestJS, Fastify), РєРѕРЅС„РёРі, РІР°Р»РёРґР°С†РёСЏ, OpenAPI, health endpoints.
  * **Files**:

    * `api/src/main.ts`: bootstrap Fastify, CORS, helmet
    * `api/src/app.module.ts`: РёРјРїРѕСЂС‚ РјРѕРґСѓР»РµР№
    * `api/src/config/config.module.ts`: РєРѕРЅС„РёРі РёР· env
    * `api/src/common/filters/http-exception.filter.ts`: RU/KZ СЃРѕРѕР±С‰РµРЅРёСЏ
    * `api/src/health/health.controller.ts`: liveness/readiness
    * `api/src/common/interceptors/logging.interceptor.ts`
    * `api/src/common/guards/roles.guard.ts`
    * `api/src/common/decorators/roles.decorator.ts`
    * `api/src/common/constants.ts`
  * **Step Dependencies**: Step 1
  * **User Instructions**: РќР°СЃС‚СЂРѕР№С‚Рµ `API_PORT`, CORS РґРѕРјРµРЅС‹.

* [x] Step 7: ORM & DB connection (PG15)

  * **Task**: РџРѕРґРєР»СЋС‡РёС‚СЊ TypeORM/Prisma (РІС‹Р±СЂР°С‚СЊ РѕРґРёРЅ; РїР»Р°РЅ вЂ” Prisma). РќР°СЃС‚СЂРѕРёС‚СЊ РјРёРіСЂР°С†РёРё.
  * **Files**:

    * `api/prisma/schema.prisma`: Р±Р°Р·РѕРІС‹Рµ РјРѕРґРµР»Рё (РїСѓСЃС‚С‹Рµ)
    * `api/src/db/prisma.service.ts`
    * `api/src/db/README.md`: РєРѕРјР°РЅРґС‹ РјРёРіСЂР°С†РёР№
  * **Step Dependencies**: Step 6
  * **User Instructions**: `pnpm prisma migrate dev` (dev), `prisma migrate deploy` (prod).

## Database & Migrations (Core)

* [x] Step 8: Core entities batch 1 (users/sessions/departments)

  * **Task**: РЎРјРѕРґРµР»РёСЂРѕРІР°С‚СЊ С‚Р°Р±Р»РёС†С‹ Users, Sessions, Departments c РёРЅРґРµРєСЃР°РјРё.
  * **Files**:

    * `api/prisma/schema.prisma`: РјРѕРґРµР»Рё users, sessions, departments
    * `api/src/modules/users/users.service.ts`
    * `api/src/modules/users/users.module.ts`
    * `api/src/modules/users/users.repository.ts`
  * **Step Dependencies**: Step 7
  * **User Instructions**: Р’С‹РїРѕР»РЅРёС‚СЊ РјРёРіСЂР°С†РёРё.

* [x] Step 9: Core entities batch 2 (chats/chat\_messages/citations)

  * **Task**: РўР°Р±Р»РёС†С‹ С‡Р°С‚вЂ‘СЃСѓС‰РЅРѕСЃС‚РµР№, С‚СЂРёРіРіРµСЂ Р»РёРјРёС‚Р° 10 userвЂ‘СЃРѕРѕР±С‰РµРЅРёР№.
  * **Files**:

    * `api/prisma/schema.prisma`: chats, chat\_messages, citations
    * `api/prisma/migrations/*/triggers.sql`: С‚СЂРёРіРіРµСЂ `CHAT_MSG_LIMIT_REACHED`
    * `api/src/modules/chats/*` (module/service/repo)
  * **Step Dependencies**: Step 8
  * **User Instructions**: Р—Р°РїСѓСЃС‚РёС‚Рµ РјРёРіСЂР°С†РёРё; РїСЂРѕРІРµСЂСЊС‚Рµ С‚СЂРёРіРіРµСЂС‹ РІРєР»СЋС‡РµРЅС‹.

* [ ] Step 10: IM entities (conversations/members/messages/attachments/receipts)

  * **Task**: РњРѕРґРµР»Рё IM СЃ softвЂ‘delete, FTS РїРѕР»СЏ (simple+russian) Рё trgm.
  * **Files**:

    * `api/prisma/schema.prisma`: im\_\* С‚Р°Р±Р»РёС†С‹
    * `api/prisma/migrations/*/fts.sql`: РёРЅРґРµРєСЃС‹ GIN + trgm
    * `api/src/modules/im/*` (skeleton)
  * **Step Dependencies**: Step 9

* [x] Step 11: Cases/Tasks/Analytics/Audit/Files/Canvases/Templates

  * **Task**: РћСЃС‚Р°Р»СЊРЅС‹Рµ СЃСѓС‰РЅРѕСЃС‚Рё + appendвЂ‘only audit С‚СЂРёРіРіРµСЂ.
  * **Files**:

    * `api/prisma/schema.prisma`: cases, tasks, analytics\_snapshots, audit\_logs, files, canvases, templates, template\_specs, tips
    * `api/prisma/migrations/*/audit_no_ud.sql`: Р·Р°РїСЂРµС‚ update/delete
  * **Step Dependencies**: Step 10

## Web Foundation (Next.js)

* [x] Step 12: Next.js app shell + routing

  * **Task**: РќР°СЃС‚СЂРѕРёС‚СЊ RSC (app dir), РјР°СЂС€СЂСѓС‚С‹: `/login,/chats,/messages,/library,/canvas,/journal,/admin,/analytics,/search`.
  * **Files**:

    * `web/next.config.js`
    * `web/app/layout.tsx`: Р±Р°Р·РѕРІС‹Р№ РјР°РєРµС‚
    * `web/app/page.tsx`: redirect/login
    * `web/app/login/page.tsx`
    * `web/styles/globals.css`
  * **Step Dependencies**: Step 1

* [x] Step 13: Design system tokens + Tailwind + Headless UI + Framer

  * **Task**: РџРѕРґРєР»СЋС‡РёС‚СЊ Tailwind, С‚РѕРєРµРЅС‹ РїР°Р»РёС‚СЂС‹/СЂР°РґРёСѓСЃРѕРІ/С€СЂРёС„С‚РѕРІ, Р±Р°Р·РѕРІС‹Рµ РєРѕРјРїРѕРЅРµРЅС‚С‹.
  * **Files**:

    * `web/tailwind.config.ts`
    * `web/postcss.config.js`
    * `packages/ui/src/index.ts`
    * `packages/ui/src/components/Button.tsx`
    * `packages/ui/src/components/Input.tsx`
    * `packages/ui/src/components/Modal.tsx`
    * `packages/ui/src/components/Toast.tsx`
  * **Step Dependencies**: Step 12

* [x] Step 14: i18n (RU/KZ) + persistence

  * **Task**: i18next, СЂРµСЃСѓСЂСЃС‹ RU/KZ, РїРµСЂРµРєР»СЋС‡Р°С‚РµР»СЊ СЏР·С‹РєР° (persist РІ localStorage), РєРѕРЅС‚РµРєСЃС‚.
  * **Files**:

    * `packages/i18n/src/index.ts`
    * `packages/i18n/src/ru.json`
    * `packages/i18n/src/kz.json`
    * `web/app/providers.tsx`: I18nProvider
    * `web/components/LanguageToggle.tsx`
  * **Step Dependencies**: Step 12

* [x] Step 15: API client & state

  * **Task**: TanStack Query, Axios OpenAPI client РіРµРЅРµСЂР°С†РёСЏ, Zustand РґР»СЏ UI/WS.
  * **Files**:

    * `web/lib/apiClient.ts`
    * `web/lib/query.ts`
    * `web/lib/store.ts`
    * `web/lib/ws.ts`: Socket.IO РєР»РёРµРЅС‚
    * `web/scripts/openapi-gen.ts`: РіРµРЅРµСЂР°С†РёСЏ РєР»РёРµРЅС‚Р°
  * **Step Dependencies**: Step 6

## AuthN/Z

* [x] Step 16: Auth module (pwd + lockout)

  * **Task**: Local strategy, pwd policy (в‰Ґ12, classes), 10 РЅРµСѓРґР°С‡ в†’ 15m lockout, rate limit.
  * **Files**:

    * `api/src/modules/auth/auth.module.ts`
    * `api/src/modules/auth/auth.service.ts`
    * `api/src/modules/auth/local.strategy.ts`
    * `api/src/modules/auth/password.policy.ts`
    * `api/src/modules/auth/auth.controller.ts`
  * **Step Dependencies**: Step 8

* [x] Step 17: Simulated ECP/Aitu strategies

  * **Task**: Р­РЅРґРїРѕРёРЅС‚С‹ СЃРёРјСѓР»СЏС†РёРё РІС…РѕРґР° (РІРІРѕРґ Р¤РРћ+РРРќ, РґРµРїР°СЂС‚Р°РјРµРЅС‚ РѕРїС†.), РІР°Р»РёРґР°С†РёСЏ С„РѕСЂРјР°С‚Р° РРРќ.
  * **Files**:

    * `api/src/modules/auth/ecp-aitu.controller.ts`
    * `api/src/modules/auth/ecp.strategy.ts` (sim)
    * `api/src/modules/auth/aitu.strategy.ts` (sim)
  * **Step Dependencies**: Step 16

* [x] Step 18: JWT + refresh rotation + sessions list

  * **Task**: Access(15m)/Refresh(30d) СЃ СЂРѕС‚Р°С†РёРµР№, Redis СЂРµРІРѕРєР°С†РёСЏ, list devices, logout-all.
  * **Files**:

    * `api/src/modules/auth/jwt.strategy.ts`
    * `api/src/modules/auth/refresh.strategy.ts`
    * `api/src/modules/auth/sessions.controller.ts`
    * `api/src/modules/auth/sessions.service.ts`
  * **Step Dependencies**: Step 16

* [x] Step 19: RBAC guard + route protection (web)

  * **Task**: Р—Р°С‰РёС‚РёС‚СЊ /chats,/messages,...; СЂРѕР»Рё employee/supervisor/admin.
  * **Files**:

    * `api/src/common/guards/rbac.guard.ts`
    * `web/middleware.ts`: РїСЂРѕРІРµСЂРєР° СЃРµСЃСЃРёРё/СЂРµРґРёСЂРµРєС‚ РЅР° /login
    * `web/lib/auth.ts`: helpers
  * **Step Dependencies**: Step 18

* [x] Step 20: Auth pages (web) + language persistence

  * **Task**: Р¤РѕСЂРјР° Р»РѕРіРёРЅР° (pwd/ECP/Aitu), РєР°РїС‡Р° РїР»РµР№СЃС…РѕР»РґРµСЂ, РѕС€РёР±РєРё RU/KZ, СЃРїРёСЃРѕРє СѓСЃС‚СЂРѕР№СЃС‚РІ.
  * **Files**:

    * `web/app/login/page.tsx` (СЂР°СЃС€РёСЂРёС‚СЊ)
    * `web/app/account/sessions/page.tsx`
    * `web/components/AuthForm.tsx`
  * **Step Dependencies**: Step 19

## Templates & Library

* [x] Step 21: Templates backend CRUD + YAML frontвЂ‘matter

  * **Task**: AdminвЂ‘СЌРЅРґРїРѕРёРЅС‚С‹, РїР°СЂСЃРёРЅРі frontвЂ‘matter, РІРµСЂСЃРёРё, RU/KZ РїР°СЂС‹.
  * **Files**:

    * `api/src/modules/templates/templates.module.ts`
    * `api/src/modules/templates/templates.service.ts`
    * `api/src/modules/templates/templates.controller.ts`
    * `api/src/modules/templates/frontmatter.ts`
  * **Step Dependencies**: Step 11

* [ ] Step 22: Library UI (list, filters, search)

  * **Task**: РЎРїРёСЃРѕРє С€Р°Р±Р»РѕРЅРѕРІ/РєР°РЅРІР°СЃРѕРІ, РјРµС‚Р°РґР°РЅРЅС‹Рµ, РїРѕРёСЃРє/С„РёР»СЊС‚СЂС‹, РґРµР№СЃС‚РІРёСЏ Generate/Download.
  * **Files**:

    * `web/app/library/page.tsx`
    * `web/features/library/TemplateList.tsx`
    * `web/features/library/FiltersBar.tsx`
  * **Step Dependencies**: Step 21

* [ ] Step 23: вЂњDownload blankвЂќ DOCX (style pack)

  * **Task**: Р“РµРЅРµСЂР°С†РёСЏ РїСѓСЃС‚РѕРіРѕ DOCX СЃ РїР°РєРµС‚РѕРј СЃС‚РёР»РµР№.
  * **Files**:

    * `api/src/modules/templates/docxStylePack.ts`
    * `api/src/modules/templates/templates.controller.ts` (endpoint download)
  * **Step Dependencies**: Step 21

* [ ] Step 24: Preview (dryвЂ‘run) in Canvas

  * **Task**: Р­РјСѓР»СЏС†РёСЏ РіРµРЅРµСЂР°С†РёРё РґР»СЏ РїСЂРµРґРїСЂРѕСЃРјРѕС‚СЂР° РІ Canvas Р±РµР· СЃРѕС…СЂР°РЅРµРЅРёСЏ.
  * **Files**:

    * `api/src/modules/templates/preview.service.ts`
    * `web/app/library/preview/[id]/page.tsx`
  * **Step Dependencies**: Step 22

## LLM Orchestration & Chat

* [ ] Step 25: FastAPI model sidecar skeleton

  * **Task**: `/infer` РєРѕРЅС‚СЂР°РєС‚ (strict JSON), С‚Р°Р№РјР°СѓС‚С‹, СЃС…РµРјР° РѕС‚РІРµС‚Р°.
  * **Files**:

    * `model/app.py`: FastAPI, pydantic РјРѕРґРµР»Рё
    * `model/schema.py`: JSON schema
    * `model/validators.py`: Р±Р°Р·РѕРІС‹Рµ РїСЂРѕРІРµСЂРєРё
  * **Step Dependencies**: Step 5

* [ ] Step 26: APIв†”Model client with retry/circuitвЂ‘breaker

  * **Task**: HTTP РєР»РёРµРЅС‚ СЃ С‚Р°Р№РјР°СѓС‚РѕРј, 1 retry, CB (open/halfвЂ‘open).
  * **Files**:

    * `api/src/modules/llm/llm.client.ts`
    * `api/src/modules/llm/circuitBreaker.ts`
    * `api/src/modules/llm/index.ts`
  * **Step Dependencies**: Step 25

* [ ] Step 27: LLM validators (Ajv JSON, RU/KZ detection, banned phrases)

  * **Task**: РЎС…РµРјР° РёР· СЃРїРµС†РёС„РёРєР°С†РёРё, CLD3/lingua РґРµС‚РµРєС‚РѕСЂ, РѕРґРЅРѕ Р°РІС‚РѕРїРµСЂРµСЃРїСЂР°С€РёРІР°РЅРёРµ.
  * **Files**:

    * `api/src/modules/llm/validators/jsonSchema.ts`
    * `api/src/modules/llm/validators/language.ts`
    * `api/src/modules/llm/validators/banned.ts`
  * **Step Dependencies**: Step 26

* [ ] Step 28: Chat APIs & storage

  * **Task**: `POST /api/chats`, `GET/POST /api/chats/:id/messages` (Р»РёРјРёС‚ 10), `POST /api/llm/ask` (С‚РµР»РµРјРµС‚СЂРёСЏ, РєРІРѕС‚С‹).
  * **Files**:

    * `api/src/modules/chats/chats.controller.ts`
    * `api/src/modules/chats/chats.service.ts`
    * `api/src/modules/llm/ask.controller.ts`
    * `api/src/modules/llm/telemetry.ts`
    * `api/src/modules/llm/quotas.ts`
  * **Step Dependencies**: Step 27

* [ ] Step 29: Chat UI + mentor mode + tips carousel

  * **Task**: РљРѕРјРїРѕРЅРµРЅС‚С‹ Composer/List/MessageActions, РјРѕРґР°Р»РєР° "РќРѕРІС‹Р№ С‡Р°С‚" РїСЂРё Р»РёРјРёС‚Рµ, Framer carousel (4вЂ“6СЃ).
  * **Files**:

    * `web/app/chats/page.tsx`
    * `web/features/chat/ChatComposer.tsx`
    * `web/features/chat/MessageList.tsx`
    * `web/features/chat/TipCarousel.tsx`
    * `web/features/chat/LimitModal.tsx`
  * **Step Dependencies**: Step 28

* [ ] Step 30: Message actions (Open in Canvas, Archive, Report, Delete)

  * **Task**: Р­РЅРґРїРѕРёРЅС‚С‹ Рё UI; вЂњShareвЂќ РѕС‚СЃСѓС‚СЃС‚РІСѓРµС‚; Р¶Р°Р»РѕР±С‹ РґР»СЏ РјРµС‚СЂРёРєРё.
  * **Files**:

    * `api/src/modules/chats/messages.controller.ts` (actions)
    * `web/features/chat/MessageActions.tsx`
  * **Step Dependencies**: Step 29

## Canvas & Export

* [ ] Step 31: Canvas editor (TipTap/ProseMirror)

  * **Task**: Р РµРґР°РєС‚РёСЂРѕРІР°РЅРёРµ С‚РѕР»СЊРєРѕ AIвЂ‘С‚РµРєСЃС‚Р°, РјР°СЂРєРµСЂС‹/СЃС‚РёР»Рё.
  * **Files**:

    * `web/app/canvas/[messageId]/page.tsx`
    * `web/features/canvas/Editor.tsx`
  * **Step Dependencies**: Step 29

* [ ] Step 32: DOCX export (docx/docxtemplater + style pack)

  * **Task**: РЎРµСЂРІРµСЂРЅС‹Р№ СЂРµРЅРґРµСЂ Markdownв†’DOCX, СЃС‚РёР»Рё: Normal, H1вЂ“H3, Bullet, Number, Table, Citation, Signature.
  * **Files**:

    * `api/src/modules/canvas/export.docx.ts`
    * `api/src/modules/canvas/markdownToDocx.ts`
    * `api/src/modules/canvas/canvas.controller.ts`
  * **Step Dependencies**: Step 31

* [ ] Step 33: PDF via LO headless + AV scan + MinIO

  * **Task**: РљРѕРЅРІРµСЂС‚Р°С†РёСЏ DOCXв†’PDF, `clamdscan`, Р·Р°РіСЂСѓР·РєР° РІ MinIO (SSE), С„Р°Р№Р»вЂ‘РїРѕР»РёС‚РёРєР° РёРјРµРЅРё.
  * **Files**:

    * `api/src/modules/canvas/export.pdf.ts`
    * `api/src/modules/files/minio.service.ts`
    * `api/src/modules/files/antivirus.service.ts`
    * `api/src/modules/canvas/filename.ts`
  * **Step Dependencies**: Step 32

* [ ] Step 34: Library integration for Canvas files

  * **Task**: РЎРїРёСЃРѕРє РІРµСЂСЃРёР№/С„Р°Р№Р»РѕРІ, СЃРєР°С‡РёРІР°РЅРёРµ РїРѕ signed URL.
  * **Files**:

    * `api/src/modules/files/files.controller.ts`
    * `web/features/library/CanvasList.tsx`
  * **Step Dependencies**: Step 33

## Internal Messaging (AITUвЂ‘like)

* [ ] Step 35: IM REST + WS gateway

  * **Task**: Socket.IO gateway (`/im`), JWT handshake, СЃРѕР±С‹С‚РёСЏ send/read/typing; REST CRUD.
  * **Files**:

    * `api/src/modules/im/im.gateway.ts`
    * `api/src/modules/im/im.controller.ts`
    * `api/src/modules/im/im.service.ts`
  * **Step Dependencies**: Step 10

* [ ] Step 36: Attachments validation (template | ai\_message)

  * **Task**: РџСЂРѕРІРµСЂРєРё СЃСѓС‰РµСЃС‚РІРѕРІР°РЅРёСЏ Рё РґРѕСЃС‚СѓРїР°, Р·Р°РїСЂРµС‚ РІРЅРµС€РЅРёС… URL.
  * **Files**:

    * `api/src/modules/im/attachments.guard.ts`
    * `api/src/modules/im/im.service.ts` (РІР°Р»РёРґР°С†РёСЏ)
  * **Step Dependencies**: Step 35

* [ ] Step 37: Read receipts + unread counters (SQL)

  * **Task**: UPSERT РєРІРёС‚Р°РЅС†РёР№, Р·Р°РїСЂРѕСЃС‹ unread; РєРѕРЅРєСѓСЂРµРЅС‚С‹/РіРѕРЅРєРё.
  * **Files**:

    * `api/src/modules/im/read-receipts.service.ts`
    * `api/src/modules/im/im.controller.ts` (unread endpoint)
  * **Step Dependencies**: Step 35

* [ ] Step 38: IM UI (threads list, thread view, optimistic send)

  * **Task**: Bubble layout, СЌРјРѕРґР·Рё, С‡РёРїС‹ РІР»РѕР¶РµРЅРёР№, РїСЂРµРІСЊСЋ РґРёРївЂ‘СЃСЃС‹Р»РѕРє, Р±СЌР№РґР¶Рё РЅРµРїСЂРѕС‡РёС‚Р°РЅРЅРѕРіРѕ, С‚РѕСЃС‚С‹.
  * **Files**:

    * `web/app/messages/page.tsx`
    * `web/features/im/ThreadList.tsx`
    * `web/features/im/ThreadView.tsx`
    * `web/features/im/AttachmentChip.tsx`
    * `web/features/im/UnreadBadge.tsx`
  * **Step Dependencies**: Step 37

* [ ] Step 39: Polling fallback + offline queue

  * **Task**: Fallback `since=...` REST, IndexedDB РѕС‡РµСЂРµРґСЊ РѕС‚РїСЂР°РІРєРё.
  * **Files**:

    * `web/lib/imPolling.ts`
    * `web/lib/offlineQueue.ts`
  * **Step Dependencies**: Step 38

## Journal

* [ ] Step 40: Cases & Tasks backend

  * **Task**: CRUD, СЃС‚Р°С‚СѓСЃС‹, РїСЂРёРѕСЂРёС‚РµС‚, РЅР°РїРѕРјРёРЅР°РЅРёСЏ (cron), softвЂ‘delete.
  * **Files**:

    * `api/src/modules/journal/journal.module.ts`
    * `api/src/modules/journal/cases.controller.ts`
    * `api/src/modules/journal/tasks.controller.ts`
    * `api/src/modules/journal/reminders.cron.ts`
  * **Step Dependencies**: Step 11

* [ ] Step 41: Journal UI (3вЂ‘РїР°РЅРµР»СЊРЅС‹Р№)

  * **Task**: Р›РµРІС‹Р№ СЃРїРёСЃРѕРє, С†РµРЅС‚СЂ вЂ” СЃРІРѕРґРєР° РєРµР№СЃР°, СЃРїСЂР°РІР° вЂ” Р±С‹СЃС‚СЂС‹Рµ РґРµР№СЃС‚РІРёСЏ.
  * **Files**:

    * `web/app/journal/page.tsx`
    * `web/features/journal/CasePane.tsx`
    * `web/features/journal/TaskList.tsx`
  * **Step Dependencies**: Step 40

## Analytics

* [ ] Step 42: Analytics backend summary

  * **Task**: `GET /api/analytics/summary?from&to`, Р°РіСЂРµРіР°С†РёРё (totals, perвЂ‘employee, complaints, IM).
  * **Files**:

    * `api/src/modules/analytics/analytics.controller.ts`
    * `api/src/modules/analytics/analytics.service.ts`
  * **Step Dependencies**: Step 11

* [ ] Step 43: Analytics UI + exports (PNG/CSV)

  * **Task**: Р“СЂР°С„РёРєРё, С‚Р°Р±Р»РёС†С‹, СЌРєСЃРїРѕСЂС‚ PNG/CSV.
  * **Files**:

    * `web/app/analytics/page.tsx`
    * `web/features/analytics/Charts.tsx`
    * `web/features/analytics/ExportButtons.tsx`
  * **Step Dependencies**: Step 42

## Admin Console

* [ ] Step 44: Users/Roles/Departments admin

  * **Task**: CRUD, РЅР°Р·РЅР°С‡РµРЅРёРµ СЂРѕР»РµР№, СЃРјРµРЅР° РґРµРїР°СЂС‚Р°РјРµРЅС‚РѕРІ.
  * **Files**:

    * `api/src/modules/admin/admin.controller.ts`
    * `web/app/admin/users/page.tsx`
    * `web/features/admin/UserTable.tsx`
  * **Step Dependencies**: Step 19

* [ ] Step 45: Template Manager (Markdown+YAML, versions)

  * **Task**: Р РµРґР°РєС‚РѕСЂ, РїСЂРµРґРїСЂРѕСЃРјРѕС‚СЂ, РїСѓР±Р»РёРєР°С†РёСЏ.
  * **Files**:

    * `web/app/admin/templates/page.tsx`
    * `web/features/admin/TemplateEditor.tsx`
  * **Step Dependencies**: Step 21

* [ ] Step 46: Tips Manager + IM controls + Audit viewer

  * **Task**: РЎРѕСЂС‚РёСЂРѕРІРєР°/РєР°С‚РµРіРѕСЂРёРё СЃРѕРІРµС‚РѕРІ; Р·Р°РєСЂС‹С‚РёРµ Р±РµСЃРµРґ; РїСЂРѕСЃРјРѕС‚СЂ С„Р»Р°РіРѕРІ; Р°СѓРґРёС‚ (immutable).
  * **Files**:

    * `web/app/admin/tips/page.tsx`
    * `web/app/admin/im/page.tsx`
    * `web/app/admin/audit/page.tsx`
  * **Step Dependencies**: Step 11, Step 35

## Global Search

* [ ] Step 47: Unified FTS backend

  * **Task**: CTE РїРѕ РёСЃС‚РѕС‡РЅРёРєР°Рј, `ts_rank` РІРµСЃР°, РїР°РіРёРЅР°С†РёСЏ, С„РёР»СЊС‚СЂС‹.
  * **Files**:

    * `api/src/modules/search/search.controller.ts`
    * `api/src/modules/search/search.service.ts`
    * `api/prisma/migrations/*/search_views.sql`
  * **Step Dependencies**: Step 11

* [ ] Step 48: Search UI

  * **Task**: Р•РґРёРЅР°СЏ РІС‹РґР°С‡Р° СЃ С‚РёРїР°РјРё, С„РёР»СЊС‚СЂР°РјРё, РїРµСЂРµС…РѕРґР°РјРё.
  * **Files**:

    * `web/app/search/page.tsx`
    * `web/features/search/ResultList.tsx`
  * **Step Dependencies**: Step 47

## Observability & Telemetry

* [ ] Step 49: OTEL traces + Prom metrics + Loki logs

  * **Task**: РРЅС‚РµРіСЂР°С†РёСЏ OTEL SDK РІ API/Model/Web, Р±Р°Р·РѕРІС‹Рµ РјРµС‚СЂРёРєРё, РєРѕСЂСЂРµР»СЏС†РёСЏ Р·Р°РїСЂРѕСЃРѕРІ.
  * **Files**:

    * `api/src/telemetry/otel.ts`
    * `model/telemetry.py`
    * `web/lib/telemetry.ts`
  * **Step Dependencies**: Step 3

## Security & Compliance

* [ ] Step 50: PII masking, headers, CORS, rate limits/quotas

  * **Task**: РњР°СЃРєРёСЂРѕРІР°РЅРёРµ РРРќ/РїРѕС‡С‚С‹/С‚РµР»., secure headers, Р»РёРјРёС‚С‹ РґР»СЏ LLM/IM.
  * **Files**:

    * `api/src/common/logging/pii-mask.ts`
    * `api/src/common/security/headers.ts`
    * `api/src/modules/llm/quotas.ts` (СЂР°СЃС€РёСЂРµРЅРёРµ)
    * `api/src/modules/im/rate-limit.guard.ts`
  * **Step Dependencies**: Step 28, Step 35

* [ ] Step 51: Web hardening + A11y checks

  * **Task**: CSP, keyboard РЅР°РІРёРіР°С†РёСЏ, РєРѕРЅС‚СЂР°СЃС‚ AA, С„РѕРєСѓСЃС‹.
  * **Files**:

    * `web/middleware.ts` (CSP)
    * `web/styles/a11y.css`
    * `web/components/A11yHelpers.tsx`
  * **Step Dependencies**: Step 12

## Performance & Reliability

* [ ] Step 52: p95 budgets & graceful shutdown

  * **Task**: Р—Р°РјРµСЂС‹ p95 (РёСЃРєР»СЋС‡Р°СЏ РјРѕРґРµР»СЊ), РєРѕСЂСЂРµРєС‚РЅРѕРµ Р·Р°РІРµСЂС€РµРЅРёРµ HTTP/WS, Р°РІС‚РѕвЂ‘reconnect.
  * **Files**:

    * `api/src/main.ts` (graceful)
    * `api/src/common/ws/reconnect.ts`
    * `web/lib/ws.ts` (backoff)
  * **Step Dependencies**: Step 6, Step 35

## Testing Strategy

* [ ] Step 53: Test harness (Jest, Playwright, k6, ZAP)

  * **Task**: РќР°СЃС‚СЂРѕРёС‚СЊ С‚РµСЃС‚РѕРІС‹Рµ СЂР°РЅРЅРµСЂС‹ Рё СЃРєСЂРёРїС‚С‹.
  * **Files**:

    * `api/jest.config.js`
    * `web/playwright.config.ts`
    * `tests/k6/im_load.js`
    * `tests/zap/baseline.yaml`
  * **Step Dependencies**: Step 2

* [ ] Step 54: Unit tests вЂ” Auth & LLM validators

  * **Task**: РўРµСЃС‚С‹ Р±Р»РѕРєРёСЂРѕРІРѕРє/СЂРѕС‚Р°С†РёРё/JSON schema/lang mismatch.
  * **Files**:

    * `api/src/modules/auth/__tests__/auth.spec.ts`
    * `api/src/modules/llm/__tests__/validators.spec.ts`
  * **Step Dependencies**: Step 18, Step 27

* [ ] Step 55: Integration (Nest E2E) вЂ” chats/export

  * **Task**: E2E `/api/llm/ask` (РІР°Р»РёРґ/РЅРµРІР°Р»РёРґ/СЂРµРїСЂРѕРјРїС‚/Р»РёРјРёС‚), СЌРєСЃРїРѕСЂС‚ DOCXв†’PDF smoke.
  * **Files**:

    * `api/test/chats.e2e-spec.ts`
    * `api/test/export.e2e-spec.ts`
  * **Step Dependencies**: Step 28, Step 33

* [ ] Step 56: Frontend E2E (Playwright)

  * **Task**: Р›РѕРіРёРЅ, RU/KZ, Р»РёРјРёС‚ 10, IM realtime, deepвЂ‘links.
  * **Files**:

    * `web/tests/e2e/auth.spec.ts`
    * `web/tests/e2e/chat-im.spec.ts`
  * **Step Dependencies**: Step 29, Step 38

* [ ] Step 57: Contract tests + OpenAPI snapshots + Pact

  * **Task**: Р¤РёРєСЃР°С†РёСЏ РєРѕРЅС‚СЂР°РєС‚РѕРІ APIв†”Web, APIв†”Model.
  * **Files**:

    * `api/src/openapi.ts`
    * `web/tests/contracts/api.snapshot.json`
    * `model/tests/contract.test.py`
  * **Step Dependencies**: Step 26, Step 28

* [ ] Step 58: Load tests (k6) + p95 gate

  * **Task**: IM 1k concurrent; С‡Р°С‚ p95<2s (Р±РµР· РјРѕРґРµР»Рё).
  * **Files**:

    * `tests/k6/chat_load.js`
    * `tests/k6/thresholds.json`
  * **Step Dependencies**: Step 52

## DevOps & CI/CD

* [ ] Step 59: CI вЂ” build, lint, tests, security scans, Trivy

  * **Task**: Р Р°СЃС€РёСЂРёС‚СЊ CI РґР»СЏ РѕР±СЂР°Р·РѕРІ, РјРёРіСЂР°С†РёР№, Trivy, SBOM.
  * **Files**:

    * `.github/workflows/ci.yml` (РѕР±РЅРѕРІРёС‚СЊ)
    * `infra/trivy/config.yaml`
  * **Step Dependencies**: Step 2

* [ ] Step 60: CD pipeline (manual)

  * **Task**: Р”Р¶РѕР± РЅР° РґРµРїР»РѕР№: `docker compose pull && up -d`, РјРёРіСЂР°С†РёРё, СЂРµСЃС‚Р°СЂС‚ systemd.
  * **Files**:

    * `.github/workflows/cd.yml`
    * `infra/scripts/deploy.sh`
  * **Step Dependencies**: Step 59

## Seed Data & Demos

* [ ] Step 61: Seeders (mock ECP/Aitu, tips, templates, cases, IM demo)

  * **Task**: РЎРєСЂРёРїС‚С‹ РЅР°РїРѕР»РЅРµРЅРёСЏ.
  * **Files**:

    * `api/src/seed/seed.ts`
    * `api/src/seed/data/*.json`
  * **Step Dependencies**: Step 11

## Runbooks & Docs

* [ ] Step 62: Runbooks (backups/restore, keys, rotation)

  * **Task**: Р”РѕРєСѓРјРµРЅС‚Р°С†РёСЏ СЌРєСЃРїР»СѓР°С‚Р°С†РёРё, Р°РІР°СЂРёР№РЅС‹Рµ РїСЂРѕС†РµРґСѓСЂС‹.
  * **Files**:

    * `docs/runbooks/backup-restore.md`
    * `docs/runbooks/incident-response.md`
    * `docs/runbooks/scaling.md`
  * **Step Dependencies**: Step 4, Step 59

7. Definition of Done (for each step)

* All commands succeed (lint, typecheck, tests, build).
* Security and i18n unchanged or improved; RBAC/validation intact; no PII leaks.
* Observability present on new endpoints/WS handlers.
* The stepвЂ™s checkbox is ticked in this file via update\_plan\_patch (Section 6.3).

8. Common Commands (conventions)

* pnpm -w lint
* pnpm -w typecheck
* pnpm -w test
* pnpm -w build
* prisma migrate dev / deploy (if Prisma is used)
* docker compose up -d (if infra touched)




