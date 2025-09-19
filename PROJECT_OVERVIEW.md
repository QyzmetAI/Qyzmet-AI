QyzmetAI — Project Master (Codex SSoT)

READ FIRST

* This is the single source of truth for GPT‑5 Codex.
* You will paste the full Technical Specification and the Implementation Plan here.
* After each successful step, Codex MUST tick the corresponding checkbox in this file by returning a patch (see "Structured Output в†' update\_plan\_patch").
* Hard limits: atomic change ≤ 20 files per step; short Russian comments only; no architecture rewrites or dependency bumps unless explicitly requested.

1. Project Snapshot (constant context)

* Product: secure, single‑tenant, bilingual (RU/KZ) assistant for Kazakhstan gov employees.
* Modules: Auth (password + simulated ECP/Aitu), AI Chat (+Mentor Mode), AITU‑like IM, Templates, Canvas (DOCX→PDF), Library, Analytics, Journal, Admin, Global Search.
* Stack: Web (Next.js/React/TS, Tailwind, HeadlessUI, Framer Motion), API (NestJS, REST + Socket.IO), Model sidecar (FastAPI, GPU), Stores (Postgres, Redis, MinIO), ClamAV, Nginx(TLS), Docker Compose on GCP VM (NVIDIA L4).
* LLM contract (strict JSON shape, always):
  { "answer\_markdown": "string (Markdown)", "citations": \[ { "doc\_code": "string", "doc\_name": "string", "effective\_from": "string", "article\_num": "string", "article\_title": "string", "pages": \[number, number], "score": number } ] }
* LLM markers allowed in answer\_markdown: \[SIGN], \[STAMP], \[ATTACH], \[PAGEBREAK], \[CIT\:n].
* Non‑functional: PD compliance, TLS + at‑rest encryption, immutable audit, PII masking (IIN, email, phone, full name), RBAC, rate limits/quotas, OTEL/Prom/Loki, backend p95 overhead < 2s (excluding model).

2. Global Guardrails for Codex (apply to every step)
   Quality gates

* Must pass locally: lint, typecheck, unit, e2e (smoke). No snapshot drift. Add minimal OTEL spans/metrics when touching new endpoints or WS handlers.
  Scope & safety
* ≤ 20 files; keep changes strictly scoped to the step. Use short Russian comments. Enforce RBAC; validate/sanitize inputs (JSON schema, length), RU/KZ language checks; sanitize Markdown/HTML; mask PII in logs/analytics. No "Share" feature; deep links internal only.
  Diff & commit rules
* Output unified diffs with repo‑relative paths ("--- a/path", "+++ b/path"). Provide a single concise Russian commit message. Include migrations/tests only when required by the step. If the step would exceed the budget, stop and propose a split in notes.

3. Structured Output (reference format expected from step prompts)
   Codex MUST respond with a single JSON object:

* mini\_plan: 3–6 crisp bullets of what will be changed.
* diffs: array of unified diffs (create/modify/delete) with repo‑relative paths.
* migrations: shell commands and/or brief SQL/Prisma snippets, only if needed.
* commands: runnable checks (e.g., "pnpm -w lint", "pnpm -w typecheck", "pnpm -w test", "pnpm -w build").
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
* Apply diffs в†' run commands. If red, feed build/test logs back and request a minimal fix patch. If green, apply update\_plan\_patch here to tick the checkbox.

5. Design & Accessibility (baseline)

* Light theme only; minimalist, card‑based; large buttons, rounded corners, subtle shadows; AA contrast baseline; RU/KZ strings via i18n with a persistent toggle. Messaging UI: bubble layout; chips for template/AI‑answer deep links; micro‑interactions 0.15–0.25 s; tips carousel 4–6 s.

6. Paste Your Documents Below (Codex will reference and patch them)

6.1) PROJECT REQUEST

## Desired Features

### Infrastructure & Deployment

* [x] Single‑tenant per organization (isolated DB & object storage).
* [x] Docker Compose stack: Nginx (TLS), NestJS API, PostgreSQL, Redis, MinIO, Python FastAPI sidecar (model), ClamAV.

  * [x] NVIDIA drivers + `nvidia-container-toolkit` for L4 GPU.
* [x] Systemd supervision, log rotation, DB/MinIO backups.
* [ ] (Optional) IaC scripts to reproduce VM setup.

### Authentication & Authorization

* [x] Username/password with policy + lockout.
* [x] **Simulated** ECP and Aitu login (capture **full name + IIN**, optional department).
* [x] Roles: **employee / supervisor / admin**; RBAC on routes/actions.
* [x] JWT + refresh; device/session list; "log out everywhere".

### Chat Workspace & Mentor Mode (LLM)

* [x] Text‑only chat; RU/KZ toggle persists.
* [x] Mentor Mode: guidance on structure, tone, citation hints.
* [x] While the model works (\~1 min), show **admin‑curated tips** (RU/KZ) with smooth animations and stage indicators.
* [x] Actions per message: **Open in Canvas**, Archive, **Report**, Delete.

  * [x] **No "Share"** functionality (no internal/external links).
* [x] **Limit:** max **10 user messages per chat**; on limit — block input and show modal **"Start a new chat"** (no context carryover).

### **Internal Messaging (AITU‑like, in‑app)**

* [x] Purpose: simulate **AITU SUPERAPP** style communication **inside QyzmetAI** (no external integration).
* [x] **Conversations:** 1‑to‑1 and group threads (participants list).
* [x] **Messages:** text only; emojis allowed; **no file uploads**.
* [x] **Attachments (links only):**

  * [x] **Template link** (opens Library в†' Template).
  * [x] **AI answer link** (deep‑links to a specific AI message in Chat).
* [x] **Deep linking:** messages can open `/#/library/templates/:id` or `/#/chats/:chatId?message=:messageId`.
* [x] Read receipts (per user/message) and unread counters.
* [x] In‑app notifications (badge + toast). No email/push.
* [x] Search across IM messages (PostgreSQL FTS RU/KZ).
* [x] Privacy & controls:

  * [x] Private by default; only invited users see a conversation.
  * [x] **Soft‑delete** for messages/conversations (admin can restore).
  * [x] PII masking in logs/analytics (IIN, e‑mail, phone, **full name**).
* [x] Delivery: WebSocket (NestJS Gateway) for near real‑time; fallback polling.
* [x] Mobile: dedicated **"Сообщения"** tab in the bottom bar; desktop: left nav item **Messages**.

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
* NestJS → Python FastAPI sidecar → model; HTTP with timeout, retry, circuit‑breaker.
* Validators: JSON schema, RU/KZ language, min/max length, required sections (if template used), banned phrases; 1 auto **re‑prompt** if invalid JSON.
* **Lightweight text markers** allowed in `answer_markdown`: `[SIGN]`, `[STAMP]`, `[ATTACH]`, `[PAGEBREAK]`, `[CIT:n]`.
* Telemetry: latency, status, token estimates; per‑user quotas.

### Template System — **Template‑Driven Prompting**

* Library of templates (RU/KZ pairs), status: Draft/Published/Archived; versioning.
* **TemplateSpec (Markdown)** with YAML front‑matter (`tone`, `voice`, `audience`, `required_sections[]`, `closing_formula`, `signature_block`, `bullets_style`, `citations_required`, `max_length`, `banned_phrases[]`, `placeholders[]` like `{{full_name}}`).
* "**Generate**" в†' opens chat with TemplateSpec injected into the prompt.
* "**Download blank**" в†' DOCX with the style pack for manual fill.
* **Preview (dry‑run)** before publish; render preview in Canvas.
* **Tone & language control**: System rules enforce official style and chosen RU/KZ; backend validates language/structure.
* (Phase 2) Wizard for placeholder fill with validation.

### Canvas (Document Editor) & Export

* TipTap/ProseMirror editor for **editing AI text only**.
* Save as **Canvas item**; open any AI message in Canvas.
* **Export fidelity**:

  * DOCX via `docx`/`docxtemplater` with style pack.
  * PDF via **LibreOffice headless** conversion of DOCX to ensure layout parity.
  * Fonts: **Times New Roman 12 pt** (DOCX); **embed TNR** in PDF.
  * File size limit **50 MB**; filenames: `YYYY‑MM‑DD_{department}_{doc‑type}_{case‑id}.docx|pdf` (no PII).

### Library (Templates & Drafts)

* Central repository of templates & canvases; metadata: title, description, tags, language, owner, version, status.
* Admin‑only template editing; users can use/clone.
* Search & filters; actions: **Generate** (to chat) and **Download**.

### Analytics (Minimal)

* Global **total requests**; **per‑employee** breakdown; time filters; PNG/CSV export.
* **Complaints rate** from "Report" flags.
* IM analytics: #conversations, #messages, messages/user (aggregated).

### Journal (Cases & Tasks)

* Left list; center case with summary & **manual priority**; right quick actions.
* Statuses: **New / In Work / Waiting / Done**; reminders.
* Tasks: title, assignee, due date.
* **Soft‑delete** for cases/messages/canvases (admin restore; audit intact).

### Admin Console

* Users CRUD; role assignment; optional departments.
* Template manager (Markdown + YAML); versions; publish.
* **Tips manager** (RU/KZ content, order, categories).
* **Messaging controls**: create/close IM conversations, view flags, retention.
* Audit logs; PII masking settings.

### Search

* Global PostgreSQL FTS (RU/KZ) across chats, canvases, templates, cases, and **IM messages**.

### Files & Storage

* MinIO (S3‑compatible) for DOCX/PDF; antivirus scanning.
* **Indefinite retention**; legal holds; lifecycle (optional).
  *(IM stores text + links only; no binary uploads.)*

### Internationalization & Accessibility

* Full RU/KZ translation; persistent toggle.
* Keyboard navigation; WCAG AA contrast baseline.

### Security & Compliance

* Compliance with **Kazakhstan PD**; **immutable audit** (append‑only).
* Encryption: TLS in transit; at‑rest for DB & object store.
* **PII masking** in logs/analytics: IIN, e‑mail, phone, **full name**.
* Rate limiting & quotas for LLM and IM endpoints.

### Performance & Reliability

* Backend p95 overhead < 2 s (excluding model time); graceful shutdown.
* Health/readiness checks; WebSocket resilience (auto‑reconnect).

### Observability

* OpenTelemetry traces; Prometheus metrics; Loki logs; dashboards & alerts.

### DevOps & Environments

* Dev/Prod Compose; Nginx reverse proxy (TLS).
* CI/CD (GitHub Actions): build, lint, tests, security scans, DB migrations.
* Seed data: mock ECP/Aitu identities, tips, sample templates/cases, **IM demo conversations**.

## Design Requests

* **Light theme only**; modern minimalist; card‑based; large buttons; rounded corners; subtle shadows.
* **Design System:** TailwindCSS + Headless UI + Framer Motion; custom \~24 icons (non‑stock).
* **Responsive:** Desktop ≥1280 px; Tablet 768–1279 px; Mobile ≤767 px with bottom tab‑bar (**includes "Сообщения"**).
* **Palette tokens** (accepted):

  * `brand.blue.600` #0F65D1; `brand.blue.500` #3B69EA; `brand.blue.200` #759DE2; `brand.blue.50` #ECEFF5
  * `accent.gold.600` #AB7F24; `accent.gold.200` #E4CCAF; `banner.beige` #F4DFC8
  * Neutrals: text #111827; secondary #6B7280; borders #E5E7EB; background #F9FAFB
* **Typography:** UI — Roboto/Open Sans; Documents — **Times New Roman 12 pt** (embedded in PDF).
* **Document style pack:** margins 2 cm; line height 1.15; first‑line indent 1.25 cm; styles: Normal, Heading 1–3, List Bullet, List Number, Table, Citation, Signature.
* **Messaging UI:** bubble layout; chips for link‑attachments (Template / AI Answer); deep‑link previews; unread badges; keyboard shortcuts.
* **Motion:** tips carousel (4–6 s fade/slide), micro‑interactions (0.15–0.25 s), smooth message arrival.

## Other Notes

* **API (v1, concise):**

  * `POST /api/llm/ask` в†' `{ chatId, templateId?, prompt, lang, mentorMode? }` в†' `{ messageId, answer_markdown, citations[] }`
  * `POST /api/chats` Р 'Р'В· `GET /api/chats/:id/messages` Р 'Р'В· `POST /api/chats/:id/messages` (enforce **10 user messages**)
  * `POST /api/canvas/export` → DOCX/PDF (≤ 50 MB)
  * `GET /api/analytics/summary?from&to`
  * `POST /api/templates` (CRUD, admin) Р 'Р'В· `POST /api/admin/tips` (CRUD)
  * **IM (in‑app messaging):**

    * `GET /api/im/conversations` · `POST /api/im/conversations` (create 1‑1 / group)
    * `GET /api/im/conversations/:id/messages` Р 'Р'В· `POST /api/im/conversations/:id/messages`
      **Body:** `{ text, attachments?: [{ type: 'template'|'ai_message', templateId? , chatId?, messageId? }] }`
    * `POST /api/im/messages/:id/read`
* **DB (high‑level):** Users, Roles, Departments, Chats, ChatMessages, Templates, TemplateSpecs, Tips, **IMConversations**, **IMMemberships**, **IMMessages**, **IMAttachments**, Canvases, Cases, Tasks, Citations, AuditLogs, Files, AnalyticsSnapshots.

6.2) TECHNICAL SPECIFICATION

1. Architecture/flows:

* Topology: Nginx(TLS)↔web(Next.js)↔api(NestJS, REST+WS)↔model(FastAPI,GPU)↔PG/Redis/MinIO/ClamAV; OTEL/Prom/Loki.
* Key flows: auth; chat→LLM→validators→store→actions; IM via WS with read receipts/unread; Canvas→DOCX→PDF(LO headless)→ClamAV→MinIO; templates→Generate/Preview/Download; journal; analytics.
* Single-tenant: separate DB+bucket per deployment.

Risks/unknowns:

* LLM endpoint/limits—define abstract contract and circuit breaker.
* KZ FTS—no stemmer; hybrid simple+trgm.
* LO and TNR—install fonts in image; licensing.
* Simulated ECP/Aitu—confirm input UX.
* Immutable audit—triggers to forbid update/delete.

Edge cases:

* 2Г— invalid JSON from LLM в†' 422; RU/KZ mismatch в†' 422; deep-link to deleted resource в†' guarded; WS reconnect в†' backoff; read-receipt races в†' UPSERT.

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

* Contracts Nest↔FastAPI; retry/circuit-breaker; exports/scans/upload; backups.

6. Design/components:

* Tailwind+HeadlessUI+Framer; palette, typography, tokens; AITU-like IM UX.

7. AuthN/Z:

* Password policy/lockout; role→permission matrix; refresh revocation.

8. Data/state:

* TanStack Query, Zustand; WS client; IM offline queue; URL deep-link.

9. Testing:

* Unit/Integration/E2E/Contract/Load/Security/Observability. p95 criteria.

# QyzmetAI Assistant Technical Specification

## 1. System Overview

* Purpose: secure single-tenant assistant for Kazakhstan gov employees: interpret appeals, draft official documents with citations, lightweight case journal, minimal analytics, internal IM (AITU-like), RU/KZ.
* Flows: login→JWT; chat→LLM(JSON)→validate→store→Canvas/actions; IM WS (receipts/unread) with polling fallback; Canvas→DOCX→PDF→ClamAV→MinIO; Templates→Generate/Preview/Download; journal; analytics.
* Architecture: web(Next.js14, React18, Tailwind, HeadlessUI, Framer, i18next, Socket.IO client); api(NestJS10 REST+Socket.IO, Ajv, RBAC, OpenAPI, Redis rate limit, TypeORM/Prisma, MinIO SDK); model(FastAPI Py3.11, NVIDIA L4 GPU, strict JSON); stores: Postgres15, Redis7, MinIO(SSE), ClamAV; reverse proxy Nginx(TLS); observability: OTEL/Prom/Loki/Grafana.

## 2. Project Structure

qyzmetai/
web/ (app routes: /login,/chats,/messages,/library,/canvas,/journal,/admin,/analytics,/search; components; features; hooks; lib api-client/ws; styles; public icons≈24)
api/ (modules: auth, users, chats, im, templates, canvas, library, analytics, journal, admin, search, audit; common; config; infra; telemetry; OpenAPI)
model/ (app.py /infer; validators; prompts; circuit\_breaker)
infra/ (docker-compose; nginx; systemd; backups; scripts)
packages/ (types, ui, i18n, eslint-config)
.github/workflows (CI)

## 3. Feature Specification

### 3.1 Authentication/Authorization

* Requirements: pwd policy (≥12, mixed classes), 10 failed→lockout 15m; simulated ECP/Aitu (capture full\_name+IIN, dept optional); JWT(15m)+Refresh(30d) with rotation; session/device list (UA, IP, lastUsed), logout-all; roles employee/supervisor/admin; RBAC on routes/actions; login rate limit 5/min/IP, captcha after 3.
* Impl: Nest Passport strategies local/ecp-sim/aitu-sim/jwt/jwt-refresh; Redis for refresh revocation; guards+\@Roles; throttling.
* Errors: IIN format→400; concurrent refresh→first wins, others revoked; locked→423.

### 3.2 Chat & Mentor Mode

* Requirements: max 10 user msgs/chat (UI block + modal New chat); LLM response strict JSON {answer\_markdown,citations\[]}; validators: JSON schema, RU/KZ detection, length, required sections from template, banned phrases; single auto re-prompt on invalid JSON; markers \[SIGN],\[STAMP],\[ATTACH],\[PAGEBREAK],\[CIT\:n]; telemetry(latency/status/token est.), quotas/limits; RU/KZ toggle persists; no Share action.
* API: POST /api/llm/ask {chatId,templateId?,prompt,lang,mentorMode?} в†' {messageId,answer\_markdown,citations\[]}.
* Logic: auth/limits/quotas; call model /infer; Ajv+language detector; on invalid—1 re-prompt, else 422; normalize citations; tips carousel while pending (Framer, 4–6s).
* Actions: Open in Canvas, Archive, Report(complaints), Delete(soft).
* Errors: 2× invalid JSON→422; RU/KZ mismatch→422; incomplete citation→mark invalid but render.

### 3.3 Internal Messaging (IM, AITU-like)

* Requirements: private 1-1/group; text+emoji; no files; attachments: template|ai\_message (deep-link to Library/Chat); per-message read receipts; unread counters; in-app notifications (badge+toast); RU/KZ FTS; soft-delete; PII masking.
* Impl: Socket.IO /im with JWT handshake; events im\:send→persist→im\:message; im\:read→UPSERT→im\:read-receipt; im\:typing (debounced); REST for CRUD; polling fallback since=...; idempotency via client\_msg\_id; validate attachments (exist/access); no external URLs.
* Errors: no access to attached resource→403; conversation soft-deleted→410; reconnect queues, retries.

### 3.4 Template System

* Requirements: Markdown+YAML front-matter (tone,voice,audience,required\_sections\[],closing\_formula,signature\_block,bullets\_style,citations\_required,max\_length,banned\_phrases\[],placeholders\[]), statuses Draft/Published/Archived, versions, RU/KZ pairs, Preview(dry-run) in Canvas, Generate→chat, Download blank DOCX with style pack.
* Impl: admin CRUD; front-matter parsing; versioning; Library with filters/search.
* Errors: publish without RU/KZ pair→409; unknown placeholder→warning in preview.

### 3.5 Canvas & Export

* Requirements: TipTap/ProseMirror, edit AI text only; DOCX via docx/docxtemplater + style pack (Normal, H1–H3, Bullet, Number, Table, Citation, Signature); PDF via LibreOffice headless; Times New Roman 12pt, margins 2cm, line-height 1.15, first-line indent 1.25cm; embed TNR in PDF; 50MB limit; filename YYYY-MM-DD\_{department}*{doc-type}*{case-id}.docx|pdf; markers→styles/page breaks; antivirus.
* Impl: POST /api/canvas/export: sanitize→DOCX→soffice→clamdscan→MinIO(SSE)→signed URL. Install TNR in LO image.
* Errors: >50MB→413; conversion fail→500 with log.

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
DOCX: map Markdown+markers→styles (docx/docxtemplater).
PDF: soffice --headless --convert-to pdf\:writer\_pdf\_Export --outdir /tmp /tmp/file.docx
AV: clamdscan --fdpass /tmp/file.pdf → infected→422.
MinIO: putObject SSE; signed URL.

Backups:
PG: pg\_dump -Fc \$DB > /backups/pg/\$(date +%F).dump (retention 14d).
MinIO: mc mirror --overwrite --remove s3/bucket /backups/minio/bucket-\$(date +%F).

Rate limits/quotas (Redis):
/api/llm/ask: 10/min/user; daily quota per user.
/api/im/\*: 60/min/user.
Exceeded→429 + retry\_after.

PII masking in logs:
IIN \b\d{12}\b→\*\*\*\*\*\*\*\*\*\*\*\*; Email regex→partial mask; Phone +?\d{10,15}→mask; Full name (Cyrillic) heuristic→initials.

## 6. Design System

### 6.1 Style

Palette: brand.blue.600 #0F65D1; .500 #3B69EA; .200 #759DE2; .50 #ECEFF5; accent.gold.600 #AB7F24; .200 #E4CCAF; banner.beige #F4DFC8; neutrals: #111827/#6B7280/#E5E7EB/#F9FAFB.
Typography: UI—Roboto/Open Sans; Documents—Times New Roman 12pt.
Patterns: minimalist, cards, rounded, shadow-sm/md, AA contrast; 4px grid; paddings 24/16/12.

### 6.2 Components

Button {variant, size, icon?}; Input {label,error,prefixIcon?,suffixAction?}; Select; Tabs; Toast; Modal; Badge; Chip; MessageBubble {mine,text,attachments?,read?,time}; AttachmentChip {type,label,onOpen}; TipCarousel {items,intervalMs,stage}; UnreadBadge {count}; DeepLinkPreview {kind,id}; DataTable; Pagination; FilterBar.
Navigation: desktop left nav (Messages, Chats, Library, Journal, Analytics, Admin); mobile bottom tab Messages.
Animations: carousel 4–6s; micro 0.15–0.25s; smooth delivery.

## 7. Component Architecture

### 7.1 Server Components (Next RSC)

Server fetching (HTTP-only cookies JWT); Suspense skeletons; ErrorBoundary with RU/KZ messages.
Props:
type TemplateListProps={query?\:string;lang:'ru'|'kz';status?:'Published'|'Draft'|'Archived'}
type AnalyticsProps={from\:string;to\:string}

### 7.2 Client Components

State: TanStack Query (server state), Zustand (UI/WS), optimistic IM send.
Handlers: chat send→/api/llm/ask(+tips); IM send ws.emit('im\:send',{client\_msg\_id,...})→optimistic insert→ack; read→ws.emit('im\:read',id).
Props:
type ChatComposerProps={chatId\:string;lang:'ru'|'kz';onBlockedByLimit:()=>void;mentorMode?\:boolean}
type IMThreadProps={conversationId\:string;currentUserId\:string}

## 8. Authentication & Authorization

Protected routes: /chats,/messages,/library,/canvas,/journal,/analytics,/admin. Permissions: employee—own entities; supervisor—plus dept analytics/cases; admin—all + management.
Sessions: short access, rotating refresh; Redis revocation; logout-all deletes all sessions.

## 9. Data Flow

REST+WS; response shape {data,error?,meta?}. Language stored in users.lang\_pref and mirrored in localStorage for UI.
Cache/invalidation: namespaced Query keys; IM offline queue in IndexedDB (text+metadata).
Deep links: /#/library/templates/\:id and /#/chats/\:chatId?message=\:messageId в†' hash parsed in Next.

## 10. Testing

Unit(Jest): auth(lockout/rotation), chat validators, IM(attachments/receipts).
Integration(Nest E2E): /api/llm/ask (valid/invalid/re-prompt/limit), export with LO smoke.
Frontend(Playwright): login, RU/KZ persistence, 10-limit, IM realtime, deep-link.
Contract: OpenAPI snapshots; Pact api↔model schema.
Load(k6): IM 1k concurrent; chat p95<2s (excluding model); WS reconnect.
Security: ZAP baseline; CORS; Markdown sanitization; fuzz banned phrases.
Observability: OTEL spans on key endpoints; metrics increase.

## Appendix A: API v1 (compact)

LLM: POST /api/llm/ask {chatId,templateId?,prompt,lang,mentorMode?} в†' {messageId,answer\_markdown,citations\[]}; errors: 400 CHAT\_MSG\_LIMIT\_REACHED; 422 LLM\_INVALID\_RESPONSE|LANGUAGE\_MISMATCH; 429 QUOTA\_EXCEEDED.
Chats: POST /api/chats в†' {id,lang}; GET /api/chats/\:id/messages; POST /api/chats/\:id/messages (limit).
Canvas: POST /api/canvas/export в†' file/URL/meta; 413 on >50MB.
Analytics: GET /api/analytics/summary?from\&to.
Templates: POST /api/templates (CRUD, admin); POST /api/admin/tips (CRUD).
IM: GET /api/im/conversations; POST /api/im/conversations; GET /api/im/conversations/\:id/messages; POST /api/im/conversations/\:id/messages {text,attachments?}; POST /api/im/messages/\:id/read.
Admin: CRUD users/roles/departments; audit; masks; IM controls.

## Appendix B: Validation Schemas

LLM JSON Schema (draft-07, mini):
{"\$schema":"[http://json-schema.org/draft-07/schema#","type":"object","required":\["answer\_markdown","citations"\],"additionalProperties"\:false,"properties":{"answer\_markdown":{"type":"string","minLength":1,"maxLength":40000},"citations":{"type":"array","items":{"type":"object","required":\["doc\_code","doc\_name"\],"additionalProperties"\:false,"properties":{"doc\_code":{"type":"string","maxLength":128},"doc\_name":{"type":"string","maxLength":512},"effective\_from":{"type":"string"},"article\_num":{"type":"string"},"article\_title":{"type":"string"},"pages":{"type":"array","items":{"type":"integer","minimum":0},"minItems":0,"maxItems":2},"score":{"type":"number","minimum":0}}}}}}](http://json-schema.org/draft-07/schema#%22,%22type%22:%22object%22,%22required%22:[%22answer_markdown%22,%22citations%22],%22additionalProperties%22:false,%22properties%22:{%22answer_markdown%22:{%22type%22:%22string%22,%22minLength%22:1,%22maxLength%22:40000},%22citations%22:{%22type%22:%22array%22,%22items%22:{%22type%22:%22object%22,%22required%22:[%22doc_code%22,%22doc_name%22],%22additionalProperties%22:false,%22properties%22:{%22doc_code%22:{%22type%22:%22string%22,%22maxLength%22:128},%22doc_name%22:{%22type%22:%22string%22,%22maxLength%22:512},%22effective_from%22:{%22type%22:%22string%22},%22article_num%22:{%22type%22:%22string%22},%22article_title%22:{%22type%22:%22string%22},%22pages%22:{%22type%22:%22array%22,%22items%22:{%22type%22:%22integer%22,%22minimum%22:0},%22minItems%22:0,%22maxItems%22:2},%22score%22:{%22type%22:%22number%22,%22minimum%22:0}}}}}})
Language detection: RU score≥0.8; KZ score≥0.7 + Cyrillic coverage; fallback bigrams.
Banned phrases: configurable list, case-insensitive; allow-list for legal formulas.

## Appendix C: Security & Compliance

TLS (Nginx, HSTS 6m); at-rest: GCE disk enc; MinIO SSE-S3; optional pgcrypto for IIN/email/phone/full\_name. JSON logs→Loki, PII masking. Append-only audit. Limits/quotas as above. WS: heartbeats, auto-reconnect, backoff. Graceful shutdown: SIGTERM drains HTTP/WS. Compliant with Kazakhstan PD.

## Appendix D: Deployment & DevOps

Compose services: nginx:443; web:3000; api:4000; model:8000 (GPU --gpus all, NVIDIA\_VISIBLE\_DEVICES=all); postgres:5432; redis:6379; minio:9000/9001 SSE; clamav; loki/prom/grafana (recommended).
Systemd: qyzmetai.service (docker compose up -d, Restart=always). Log rotation; backups via cron/timers. CI: ESLint/TS/Jest/Playwright, Trivy, build images, migrations, deploy. Seed: mock ECP/Aitu, tips, sample templates/cases, IM demo. NVIDIA drivers + nvidia-container-toolkit for L4.

## Appendix E: UX Flows

Chat: Send→stages Queue/Validating/Generating/Formatting + carousel; render markdown+citations; on limit—modal New chat.
IM: join room; send→optimistic→ack delivered; read→✓; chip preview deep-link.
Canvas: Open→Edit→Export→links/history in Library.

6.3) IMPLEMENTATION PLAN

## Repo & Tooling Baseline

* [x] Step 1: Initialize monorepo + workspaces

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

* [x] Step 2: CI skeleton (GitHub Actions)

  * **Task**: Добавить пайплайн: install → build → lint → typecheck → test (placeholders).
  * **Files**:

    * `.github/workflows/ci.yml`: job matrix (web/api/model)
    * `.nvmrc`: версия Node LTS
  * **Step Dependencies**: Step 1
  * **User Instructions**: Подключите репозиторий к GitHub.

## Infra & Deployment Bootstrap

* [x] Step 3: Docker Compose stack (dev/prod)

  * **Task**: Compose для Nginx(TLS), web(Next), api(Nest), model(FastAPI,GPU), postgres, redis, minio(+console), clamav, loki, prom, grafana. Prod профиль с ресурсо‑лимитами.
  * **Files**:

    * `infra/docker-compose.yml`: сервисы, сети, env
    * `infra/.env.example`: образец переменных
    * `infra/nginx/nginx.conf`: reverse proxy + HSTS
    * `infra/minio/mc-bootstrap.sh`: инициализация бакета
    * `infra/prometheus/prometheus.yml`: базовые метрики
    * `infra/grafana/provisioning/*.yaml`: дашборды плейсхолдер
    * `infra/loki/config.yml`: сбор логов
  * **Step Dependencies**: Step 1
  * **User Instructions**: Создайте `infra/.env` (секреты), выдайте сертификаты в `infra/nginx/certs/` (self‑signed допустим для dev).

* [x] Step 4: Systemd units, logrotate, backups

  * **Task**: Сервисы для автозапуска Compose, ротация логов, cron/ timers для бэкапов PG/MinIO.
  * **Files**:

    * `infra/systemd/qyzmetai.service`: `docker compose up -d`
    * `infra/systemd/qyzmetai-logs.conf`: logrotate конфиг
    * `infra/backup/pg_backup.sh`: `pg_dump -Fc`
    * `infra/backup/minio_mirror.sh`: `mc mirror`
    * `infra/backup/README.md`: восстановление
  * **Step Dependencies**: Step 3
  * **User Instructions**: Скопируйте unit‑файлы в `/etc/systemd/system`, `systemctl enable --now qyzmetai`.

* [x] Step 5: GPU & LO & Fonts images

  * **Task**: Dockerfiles для `model` (CUDA + `nvidia-container-toolkit` runtime), образ для export с LibreOffice headless и TNR.
  * **Files**:

    * `model/Dockerfile`: базовый CUDA/UVicorn
    * `api/Dockerfile`: Nest + node-alpine
    * `infra/export/Dockerfile`: LO + шрифты TNR
    * `infra/export/install-fonts.sh`: установка TNR (лицензия замечание)
  * **Step Dependencies**: Step 3
  * **User Instructions**: На VM установить NVIDIA драйверы и `nvidia-container-toolkit`. Проверьте `docker run --gpus all nvidia/cuda:... nvidia-smi`.

## Backend Foundation (NestJS)

* [x] Step 6: NestJS bootstrap + config

  * **Task**: нициализировать `api` (NestJS, Fastify), конфиг, валидация, OpenAPI, health endpoints.
  * **Files**:

    * `api/src/main.ts`: bootstrap Fastify, CORS, helmet
    * `api/src/app.module.ts`: импорт модулей
    * `api/src/config/config.module.ts`: конфиг из env
    * `api/src/common/filters/http-exception.filter.ts`: RU/KZ сообщения
    * `api/src/health/health.controller.ts`: liveness/readiness
    * `api/src/common/interceptors/logging.interceptor.ts`
    * `api/src/common/guards/roles.guard.ts`
    * `api/src/common/decorators/roles.decorator.ts`
    * `api/src/common/constants.ts`
  * **Step Dependencies**: Step 1
  * **User Instructions**: Настройте `API_PORT`, CORS домены.

* [x] Step 7: ORM & DB connection (PG15)

  * **Task**: Подключить TypeORM/Prisma (выбрать один; план — Prisma). Настроить миграции.
  * **Files**:

    * `api/prisma/schema.prisma`: базовые модели (пустые)
    * `api/src/db/prisma.service.ts`
    * `api/src/db/README.md`: команды миграций
  * **Step Dependencies**: Step 6
  * **User Instructions**: `pnpm prisma migrate dev` (dev), `prisma migrate deploy` (prod).

## Database & Migrations (Core)

* [x] Step 8: Core entities batch 1 (users/sessions/departments)

  * **Task**: Смоделировать таблицы Users, Sessions, Departments c индексами.
  * **Files**:

    * `api/prisma/schema.prisma`: модели users, sessions, departments
    * `api/src/modules/users/users.service.ts`
    * `api/src/modules/users/users.module.ts`
    * `api/src/modules/users/users.repository.ts`
  * **Step Dependencies**: Step 7
  * **User Instructions**: Выполнить миграции.

* [x] Step 9: Core entities batch 2 (chats/chat\_messages/citations)

  * **Task**: Таблицы чат‑сущностей, триггер лимита 10 user‑сообщений.
  * **Files**:

    * `api/prisma/schema.prisma`: chats, chat\_messages, citations
    * `api/prisma/migrations/*/triggers.sql`: триггер `CHAT_MSG_LIMIT_REACHED`
    * `api/src/modules/chats/*` (module/service/repo)
  * **Step Dependencies**: Step 8
  * **User Instructions**: Запустите миграции; проверьте триггеры включены.

* [ ] Step 10: IM entities (conversations/members/messages/attachments/receipts)

  * **Task**: Модели IM с soft‑delete, FTS поля (simple+russian) и trgm.
  * **Files**:

    * `api/prisma/schema.prisma`: im\_\* таблицы
    * `api/prisma/migrations/*/fts.sql`: индексы GIN + trgm
    * `api/src/modules/im/*` (skeleton)
  * **Step Dependencies**: Step 9

* [x] Step 11: Cases/Tasks/Analytics/Audit/Files/Canvases/Templates

  * **Task**: Остальные сущности + append‑only audit триггер.
  * **Files**:

    * `api/prisma/schema.prisma`: cases, tasks, analytics\_snapshots, audit\_logs, files, canvases, templates, template\_specs, tips
    * `api/prisma/migrations/*/audit_no_ud.sql`: запрет update/delete
  * **Step Dependencies**: Step 10

## Web Foundation (Next.js)

* [x] Step 12: Next.js app shell + routing

  * **Task**: Настроить RSC (app dir), маршруты: `/login,/chats,/messages,/library,/canvas,/journal,/admin,/analytics,/search`.
  * **Files**:

    * `web/next.config.js`
    * `web/app/layout.tsx`: базовый макет
    * `web/app/page.tsx`: redirect/login
    * `web/app/login/page.tsx`
    * `web/styles/globals.css`
  * **Step Dependencies**: Step 1

* [x] Step 13: Design system tokens + Tailwind + Headless UI + Framer

  * **Task**: Подключить Tailwind, токены палитры/радиусов/шрифтов, базовые компоненты.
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

  * **Task**: i18next, ресурсы RU/KZ, переключатель языка (persist в localStorage), контекст.
  * **Files**:

    * `packages/i18n/src/index.ts`
    * `packages/i18n/src/ru.json`
    * `packages/i18n/src/kz.json`
    * `web/app/providers.tsx`: I18nProvider
    * `web/components/LanguageToggle.tsx`
  * **Step Dependencies**: Step 12

* [x] Step 15: API client & state

  * **Task**: TanStack Query, Axios OpenAPI client генерация, Zustand для UI/WS.
  * **Files**:

    * `web/lib/apiClient.ts`
    * `web/lib/query.ts`
    * `web/lib/store.ts`
    * `web/lib/ws.ts`: Socket.IO клиент
    * `web/scripts/openapi-gen.ts`: генерация клиента
  * **Step Dependencies**: Step 6

## AuthN/Z

* [x] Step 16: Auth module (pwd + lockout)

  * **Task**: Local strategy, pwd policy (≥12, classes), 10 неудач → 15m lockout, rate limit.
  * **Files**:

    * `api/src/modules/auth/auth.module.ts`
    * `api/src/modules/auth/auth.service.ts`
    * `api/src/modules/auth/local.strategy.ts`
    * `api/src/modules/auth/password.policy.ts`
    * `api/src/modules/auth/auth.controller.ts`
  * **Step Dependencies**: Step 8

* [x] Step 17: Simulated ECP/Aitu strategies

  * **Task**: Эндпоинты симуляции входа (ввод ФО+Н, департамент опц.), валидация формата Н.
  * **Files**:

    * `api/src/modules/auth/ecp-aitu.controller.ts`
    * `api/src/modules/auth/ecp.strategy.ts` (sim)
    * `api/src/modules/auth/aitu.strategy.ts` (sim)
  * **Step Dependencies**: Step 16

* [x] Step 18: JWT + refresh rotation + sessions list

  * **Task**: Access(15m)/Refresh(30d) с ротацией, Redis ревокация, list devices, logout-all.
  * **Files**:

    * `api/src/modules/auth/jwt.strategy.ts`
    * `api/src/modules/auth/refresh.strategy.ts`
    * `api/src/modules/auth/sessions.controller.ts`
    * `api/src/modules/auth/sessions.service.ts`
  * **Step Dependencies**: Step 16

* [x] Step 19: RBAC guard + route protection (web)

  * **Task**: Защитить /chats,/messages,...; роли employee/supervisor/admin.
  * **Files**:

    * `api/src/common/guards/rbac.guard.ts`
    * `web/middleware.ts`: проверка сессии/редирект на /login
    * `web/lib/auth.ts`: helpers
  * **Step Dependencies**: Step 18

* [x] Step 20: Auth pages (web) + language persistence

  * **Task**: Форма логина (pwd/ECP/Aitu), капча плейсхолдер, ошибки RU/KZ, список устройств.
  * **Files**:

    * `web/app/login/page.tsx` (расширить)
    * `web/app/account/sessions/page.tsx`
    * `web/components/AuthForm.tsx`
  * **Step Dependencies**: Step 19

## Templates & Library

* [x] Step 21: Templates backend CRUD + YAML front‑matter

  * **Task**: Admin‑эндпоинты, парсинг front‑matter, версии, RU/KZ пары.
  * **Files**:

    * `api/src/modules/templates/templates.module.ts`
    * `api/src/modules/templates/templates.service.ts`
    * `api/src/modules/templates/templates.controller.ts`
    * `api/src/modules/templates/frontmatter.ts`
  * **Step Dependencies**: Step 11

* [x] Step 22: Library UI (list, filters, search)

  * **Task**: Список шаблонов/канвасов, метаданные, поиск/фильтры, действия Generate/Download.
  * **Files**:

    * `web/app/library/page.tsx`
    * `web/features/library/TemplateList.tsx`
    * `web/features/library/FiltersBar.tsx`
  * **Step Dependencies**: Step 21

* [ ] Step 23: "Download blank" DOCX (style pack)

  * **Task**: Генерация пустого DOCX с пакетом стилей.
  * **Files**:

    * `api/src/modules/templates/docxStylePack.ts`
    * `api/src/modules/templates/templates.controller.ts` (endpoint download)
  * **Step Dependencies**: Step 21

* [x] Step 24: Preview (dry‑run) in Canvas

  * **Task**: Эмуляция генерации для предпросмотра в Canvas без сохранения.
  * **Files**:

    * `api/src/modules/templates/preview.service.ts`
    * `web/app/library/preview/[id]/page.tsx`
  * **Step Dependencies**: Step 22

## LLM Orchestration & Chat

* [x] Step 25: FastAPI model sidecar skeleton

  * **Task**: `/infer` контракт (strict JSON), таймауты, схема ответа.
  * **Files**:

    * `model/app.py`: FastAPI, pydantic модели
    * `model/schema.py`: JSON schema
    * `model/validators.py`: базовые проверки
  * **Step Dependencies**: Step 5

* [ ] Step 26: API↔Model client with retry/circuit‑breaker

  * **Task**: HTTP клиент с таймаутом, 1 retry, CB (open/half‑open).
  * **Files**:

    * `api/src/modules/llm/llm.client.ts`
    * `api/src/modules/llm/circuitBreaker.ts`
    * `api/src/modules/llm/index.ts`
  * **Step Dependencies**: Step 25

* [x] Step 27: LLM validators (Ajv JSON, RU/KZ detection, banned phrases)

  * **Task**: Схема из спецификации, CLD3/lingua детектор, одно автопереспрашивание.
  * **Files**:

    * `api/src/modules/llm/validators/jsonSchema.ts`
    * `api/src/modules/llm/validators/language.ts`
    * `api/src/modules/llm/validators/banned.ts`
  * **Step Dependencies**: Step 26

* [x] Step 28: Chat APIs & storage

  * **Task**: `POST /api/chats`, `GET/POST /api/chats/:id/messages` (лимит 10), `POST /api/llm/ask` (телеметрия, квоты).
  * **Files**:

    * `api/src/modules/chats/chats.controller.ts`
    * `api/src/modules/chats/chats.service.ts`
    * `api/src/modules/llm/ask.controller.ts`
    * `api/src/modules/llm/telemetry.ts`
    * `api/src/modules/llm/quotas.ts`
  * **Step Dependencies**: Step 27

* [x] Step 29: Chat UI + mentor mode + tips carousel

  * **Task**: Компоненты Composer/List/MessageActions, модалка "Новый чат" при лимите, Framer carousel (4–6с).
  * **Files**:

    * `web/app/chats/page.tsx`
    * `web/features/chat/ChatComposer.tsx`
    * `web/features/chat/MessageList.tsx`
    * `web/features/chat/TipCarousel.tsx`
    * `web/features/chat/LimitModal.tsx`
  * **Step Dependencies**: Step 28

* [x] Step 30: Message actions (Open in Canvas, Archive, Report, Delete)

  * **Task**: Эндпоинты и UI; "Share" отсутствует; жалобы для метрики.
  * **Files**:

    * `api/src/modules/chats/messages.controller.ts` (actions)
    * `web/features/chat/MessageActions.tsx`
  * **Step Dependencies**: Step 29

## Canvas & Export

* [x] Step 31: Canvas editor (TipTap/ProseMirror)

  * **Task**: Редактирование только AI‑текста, маркеры/стили.
  * **Files**:

    * `web/app/canvas/[messageId]/page.tsx`
    * `web/features/canvas/Editor.tsx`
  * **Step Dependencies**: Step 29

* [x] Step 32: DOCX export (docx/docxtemplater + style pack)

  * **Task**: Серверный рендер Markdown→DOCX, стили: Normal, H1–H3, Bullet, Number, Table, Citation, Signature.
  * **Files**:

    * `api/src/modules/canvas/export.docx.ts`
    * `api/src/modules/canvas/markdownToDocx.ts`
    * `api/src/modules/canvas/canvas.controller.ts`
  * **Step Dependencies**: Step 31

* [x] Step 33: PDF via LO headless + AV scan + MinIO

  * **Task**: Конвертация DOCX→PDF, `clamdscan`, загрузка в MinIO (SSE), файл‑политика имени.
  * **Files**:

    * `api/src/modules/canvas/export.pdf.ts`
    * `api/src/modules/files/minio.service.ts`
    * `api/src/modules/files/antivirus.service.ts`
    * `api/src/modules/canvas/filename.ts`
  * **Step Dependencies**: Step 32

* [x] Step 34: Library integration for Canvas files

  * **Task**: Список версий/файлов, скачивание по signed URL.
  * **Files**:

    * `api/src/modules/files/files.controller.ts`
    * `web/features/library/CanvasList.tsx`
  * **Step Dependencies**: Step 33

## Internal Messaging (AITU‑like)

* [x] Step 35: IM REST + WS gateway

  * **Task**: Socket.IO gateway (`/im`), JWT handshake, события send/read/typing; REST CRUD.
  * **Files**:

    * `api/src/modules/im/im.gateway.ts`
    * `api/src/modules/im/im.controller.ts`
    * `api/src/modules/im/im.service.ts`
  * **Step Dependencies**: Step 10

* [x] Step 36: Attachments validation (template | ai\_message)

  * **Task**: Проверки существования и доступа, запрет внешних URL.
  * **Files**:

    * `api/src/modules/im/attachments.guard.ts`
    * `api/src/modules/im/im.service.ts` (валидация)
  * **Step Dependencies**: Step 35

* [x] Step 37: Read receipts + unread counters (SQL)

  * **Task**: UPSERT квитанций, запросы unread; конкуренты/гонки.
  * **Files**:

    * `api/src/modules/im/read-receipts.service.ts`
    * `api/src/modules/im/im.controller.ts` (unread endpoint)
  * **Step Dependencies**: Step 35

* [x] Step 38: IM UI (threads list, thread view, optimistic send)

  * **Task**: Bubble layout, эмодзи, чипы вложений, превью дип‑ссылок, бэйджи непрочитанного, тосты.
  * **Files**:

    * `web/app/messages/page.tsx`
    * `web/features/im/ThreadList.tsx`
    * `web/features/im/ThreadView.tsx`
    * `web/features/im/AttachmentChip.tsx`
    * `web/features/im/UnreadBadge.tsx`
  * **Step Dependencies**: Step 37

* [x] Step 39: Polling fallback + offline queue

  * **Task**: Fallback `since=...` REST, IndexedDB очередь отправки.
  * **Files**:

    * `web/lib/imPolling.ts`
    * `web/lib/offlineQueue.ts`
  * **Step Dependencies**: Step 38

## Journal

* [x] Step 40: Cases & Tasks backend

  * **Task**: CRUD, статусы, приоритет, напоминания (cron), soft‑delete.
  * **Files**:

    * `api/src/modules/journal/journal.module.ts`
    * `api/src/modules/journal/cases.controller.ts`
    * `api/src/modules/journal/tasks.controller.ts`
    * `api/src/modules/journal/reminders.cron.ts`
  * **Step Dependencies**: Step 11

* [x] Step 41: Journal UI (3‑панельный)

  * **Task**: Левый список, центр — сводка кейса, справа — быстрые действия.
  * **Files**:

    * `web/app/journal/page.tsx`
    * `web/features/journal/CasePane.tsx`
    * `web/features/journal/TaskList.tsx`
  * **Step Dependencies**: Step 40

## Analytics

* [x] Step 42: Analytics backend summary

  * **Task**: `GET /api/analytics/summary?from&to`, агрегации (totals, per‑employee, complaints, IM).
  * **Files**:

    * `api/src/modules/analytics/analytics.controller.ts`
    * `api/src/modules/analytics/analytics.service.ts`
  * **Step Dependencies**: Step 11

* [x] Step 43: Analytics UI + exports (PNG/CSV)

  * **Task**: Графики, таблицы, экспорт PNG/CSV.
  * **Files**:

    * `web/app/analytics/page.tsx`
    * `web/features/analytics/Charts.tsx`
    * `web/features/analytics/ExportButtons.tsx`
  * **Step Dependencies**: Step 42

## Admin Console

* [x] Step 44: Users/Roles/Departments admin

  * **Task**: CRUD, назначение ролей, смена департаментов.
  * **Files**:

    * `api/src/modules/admin/admin.controller.ts`
    * `web/app/admin/users/page.tsx`
    * `web/features/admin/UserTable.tsx`
  * **Step Dependencies**: Step 19

* [x] Step 45: Template Manager (Markdown+YAML, versions)

  * **Task**: Редактор, предпросмотр, публикация.
  * **Files**:

    * `web/app/admin/templates/page.tsx`
    * `web/features/admin/TemplateEditor.tsx`
  * **Step Dependencies**: Step 21

* [x] Step 46: Tips Manager + IM controls + Audit viewer

  * **Task**: Сортировка/категории советов; закрытие бесед; просмотр флагов; аудит (immutable).
  * **Files**:

    * `web/app/admin/tips/page.tsx`
    * `web/app/admin/im/page.tsx`
    * `web/app/admin/audit/page.tsx`
  * **Step Dependencies**: Step 11, Step 35

## Global Search

* [x] Step 47: Unified FTS backend

  * **Task**: CTE по источникам, `ts_rank` веса, пагинация, фильтры.
  * **Files**:

    * `api/src/modules/search/search.controller.ts`
    * `api/src/modules/search/search.service.ts`
    * `api/prisma/migrations/*/search_views.sql`
  * **Step Dependencies**: Step 11

* [x] Step 48: Search UI

  * **Task**: Единая выдача с типами, фильтрами, переходами.
  * **Files**:

    * `web/app/search/page.tsx`
    * `web/features/search/ResultList.tsx`
  * **Step Dependencies**: Step 47

## Observability & Telemetry

* [x] Step 49: OTEL traces + Prom metrics + Loki logs

  * **Task**: нтеграция OTEL SDK в API/Model/Web, базовые метрики, корреляция запросов.
  * **Files**:

    * `api/src/telemetry/otel.ts`
    * `model/telemetry.py`
    * `web/lib/telemetry.ts`
  * **Step Dependencies**: Step 3

## Security & Compliance

* [x] Step 50: PII masking, headers, CORS, rate limits/quotas

  * **Task**: Маскирование Н/почты/тел., secure headers, лимиты для LLM/IM.
  * **Files**:

    * `api/src/common/logging/pii-mask.ts`
    * `api/src/common/security/headers.ts`
    * `api/src/modules/llm/quotas.ts` (расширение)
    * `api/src/modules/im/rate-limit.guard.ts`
  * **Step Dependencies**: Step 28, Step 35

* [x] Step 51: Web hardening + A11y checks

  * **Task**: CSP, keyboard навигация, контраст AA, фокусы.
  * **Files**:

    * `web/middleware.ts` (CSP)
    * `web/styles/a11y.css`
    * `web/components/A11yHelpers.tsx`
  * **Step Dependencies**: Step 12

## Performance & Reliability

* [x] Step 52: p95 budgets & graceful shutdown

  * **Task**: Замеры p95 (исключая модель), корректное завершение HTTP/WS, авто‑reconnect.
  * **Files**:

    * `api/src/main.ts` (graceful)
    * `api/src/common/ws/reconnect.ts`
    * `web/lib/ws.ts` (backoff)
  * **Step Dependencies**: Step 6, Step 35

## Testing Strategy

* [x] Step 53: Test harness (Jest, Playwright, k6, ZAP)

  * **Task**: Настроить тестовые раннеры и скрипты.
  * **Files**:

    * `api/jest.config.js`
    * `web/playwright.config.ts`
    * `tests/k6/im_load.js`
    * `tests/zap/baseline.yaml`
  * **Step Dependencies**: Step 2

* [x] Step 54: Unit tests — Auth & LLM validators

  * **Task**: Тесты блокировок/ротации/JSON schema/lang mismatch.
  * **Files**:

    * `api/src/modules/auth/__tests__/auth.spec.ts`
    * `api/src/modules/llm/__tests__/validators.spec.ts`
  * **Step Dependencies**: Step 18, Step 27

* [x] Step 55: Integration (Nest E2E) — chats/export

  * **Task**: E2E `/api/llm/ask` (валид/невалид/репромпт/лимит), экспорт DOCX→PDF smoke.
  * **Files**:

    * `api/test/chats.e2e-spec.ts`
    * `api/test/export.e2e-spec.ts`
  * **Step Dependencies**: Step 28, Step 33

* [x] Step 56: Frontend E2E (Playwright)

  * **Task**: Логин, RU/KZ, лимит 10, IM realtime, deep‑links.
  * **Files**:

    * `web/tests/e2e/auth.spec.ts`
    * `web/tests/e2e/chat-im.spec.ts`
  * **Step Dependencies**: Step 29, Step 38

* [ ] Step 57: Contract tests + OpenAPI snapshots + Pact

  * **Task**: Фиксация контрактов API↔Web, API↔Model.
  * **Files**:

    * `api/src/openapi.ts`
    * `web/tests/contracts/api.snapshot.json`
    * `model/tests/contract.test.py`
  * **Step Dependencies**: Step 26, Step 28

* [ ] Step 58: Load tests (k6) + p95 gate

  * **Task**: IM 1k concurrent; чат p95<2s (без модели).
  * **Files**:

    * `tests/k6/chat_load.js`
    * `tests/k6/thresholds.json`
  * **Step Dependencies**: Step 52

## DevOps & CI/CD

* [ ] Step 59: CI — build, lint, tests, security scans, Trivy

  * **Task**: Расширить CI для образов, миграций, Trivy, SBOM.
  * **Files**:

    * `.github/workflows/ci.yml` (обновить)
    * `infra/trivy/config.yaml`
  * **Step Dependencies**: Step 2

* [ ] Step 60: CD pipeline (manual)

  * **Task**: Джоб на деплой: `docker compose pull && up -d`, миграции, рестарт systemd.
  * **Files**:

    * `.github/workflows/cd.yml`
    * `infra/scripts/deploy.sh`
  * **Step Dependencies**: Step 59

## Seed Data & Demos

* [ ] Step 61: Seeders (mock ECP/Aitu, tips, templates, cases, IM demo)

  * **Task**: Скрипты наполнения.
  * **Files**:

    * `api/src/seed/seed.ts`
    * `api/src/seed/data/*.json`
  * **Step Dependencies**: Step 11

## Runbooks & Docs

* [ ] Step 62: Runbooks (backups/restore, keys, rotation)

  * **Task**: Документация эксплуатации, аварийные процедуры.
  * **Files**:

    * `docs/runbooks/backup-restore.md`
    * `docs/runbooks/incident-response.md`
    * `docs/runbooks/scaling.md`
  * **Step Dependencies**: Step 4, Step 59

7. Definition of Done (for each step)

* All commands succeed (lint, typecheck, tests, build).
* Security and i18n unchanged or improved; RBAC/validation intact; no PII leaks.
* Observability present on new endpoints/WS handlers.
* The step's checkbox is ticked in this file via update\_plan\_patch (Section 6.3).

8. Common Commands (conventions)

* pnpm -w lint
* pnpm -w typecheck
* pnpm -w test
* pnpm -w build
* prisma migrate dev / deploy (if Prisma is used)
* docker compose up -d (if infra touched)








