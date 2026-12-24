## Quickfront18 Frontend (React + TypeScript)

Quickfront18 is a React 18 + Vite + TypeScript frontend for Thai SME accounting on top of Odoo 18 Community.  
It talks to a middleware backend over JSON APIs, supports offline-first usage, and integrates with LINE LIFF.

**Current frontend version:** `0.1.21`

### Version 0.1.21 — OCR training workspace

- Choose regular intake or OCR training before selecting files. Review keeps the source and editable fields together, with a responsive layout and document navigation.
- Confirm a template from the same review using the uploaded category, corrected examples, Journal, and both accounts. Unsaved values are written to Review before the template is saved. Existing Odoo posting remains a separate action.
- Run the browser fixture with `npm run dev -- --port 4175` and `node scripts/test-billing-training-ui.mjs`. Set `IACC_CHROMIUM_PATH` to an installed Chromium executable if the Playwright-managed browser is unavailable.

### Version 0.1.19 — visible training upload action

- Added a prominent **อัปโหลด Training** button in the upload card header so the action remains visible regardless of the review capability flags returned for the workspace.

### Version 0.1.18 — company training templates and source previews

- Excel Import has a training upload mode for authenticated staff workspaces and valid, short-lived Billing intake sessions. Review one corrected purchase/sale sample, save its document-number location guidance and company Journal/account mapping as a reusable template. Templates match the company, document direction and verified counterparty tax ID or name.
- Saved templates add company-approved guidance to later OCR interpretation and prefill Journal, main account, offset account and payment/document kind for matching documents. They do not mark new rows reviewed or bypass tax, period, partner or duplicate checks.
- Review shows the Google Drive original and page range beside OCR fields. The period overview shows one source preview per observed document category/type with the suggested Journal and account.
- Bulk Review reports likely duplicate partner/reference matches before confirming rows. Corrected Review values still write to the period Google Sheet and sync through Billing's existing Odoo worker.
- Requires the q01 `adt_company_drive_training` addon plus the company-template OCR prompt change in `adt_ai_config`; the existing `adt_company_drive_accounting` review and Sheet worker remain the booking path. Google Drive preview requires the signed-in reviewer to have access to the source folder.

### Version 0.1.17

- Excel Import shows why Billing could not create Drafts and lets accounting
  managers review company tax identity and OCR exceptions per row.
- Apply `odoo-addons/patches/billing-draft-review-diagnostics.patch` after the
  viewer and Sheet sync patch.

### Version 0.1.16

- Authorized company users can see the ledger summary in linked jobs.
  Accounting managers can refresh Review from the current Sheet without
  creating Drafts, then run the existing Billing actions.
- Apply `odoo-addons/patches/billing-viewer-and-sheet-sync.patch` after bulk
  review. Forward both host and protocol headers in the iacc nginx config.

### Version 0.1.15

- Accounting managers can mark selected rows or a full period reviewed from
  Excel Import. Billing validates each row from the current Sheet before
  writing its Reviewed flag and reports rows that still need correction.
- Apply `odoo-addons/patches/billing-bulk-review.patch` after the web session
  patch and rebuild the linked-job React bundle.

### Version 0.1.14

- Deploy the linked-job Excel Import build with `VITE_BILLING_WEB_SESSION=true`,
  no `VITE_API_KEY`, and Vite base `/billing-react/`.
- Apply the ledger patch first, then `odoo-addons/patches/billing-web-session.patch`.
  Include `deploy/nginx/iacc-billing-web-session.conf` in the iacc TLS server,
  and publish the linked-job build to the `billing-react` subdirectory of its
  document root. The main React application keeps its separate deployment.

### Version 0.1.13

- Accounting managers can read reviewed Sheet rows, create or update Drafts,
  and explicitly confirm Post for the selected company and month in Excel Import.
- Apply `odoo-addons/patches/billing-react-ledger.patch` to expose the existing
  Billing ledger operations through the staff intake API.

### Version 0.1.12

- Excel Import accepts multiple documents per selection and shows the upload
  result for each file. Retrying sends the files still waiting or failed.
- Apply `odoo-addons/patches/billing-multi-file-upload.patch` after the
  Sheet visibility patch. Billing accepts files while OCR is running and
  queues another scan through its existing workspace worker.
- Apply `odoo-addons/patches/billing-fair-ocr-queue.patch` to rotate OCR
  worker turns across active monthly batches.

### Version 0.1.11

- Excel Import shows the monthly Google Sheet link to anyone who can open
  that job, including existing scoped links. The Billing portal already
  shows the link to users who can open the period.
- Apply `odoo-addons/patches/billing-sheet-link-visibility.patch` after the
  company sharing patch. Drive still evaluates the signed-in Google account.
- Apply `odoo-addons/patches/billing-sheet-account-dropdown.patch` to put
  company account choices on blank Review rows. Billing still uses category
  choices on matching OCR rows when the category has accounts.
- Apply `odoo-addons/patches/billing-full-company-coa.patch` to list the
  selected company's active chart on both sides of the Billing defaults form.
  Native posting checks still apply to each document type.
- Apply `odoo-addons/patches/billing-account-defaults-sheet.patch` after the
  full COA patch. Saving accounting defaults refreshes batches that were
  created with an empty workbook and have no indexed documents yet.
- Apply `odoo-addons/patches/billing-sheet-money-format.patch` after the
  accounting defaults and OCR queue patches to display monetary columns with
  thousands separators and two decimal places.
- Apply `odoo-addons/patches/billing-review-debit-credit.patch` after the
  money format and account dropdown patches. Review exposes both editable
  account columns, and Debit Credit reflects the Review amounts and account
  selections, including pending changes for reviewed drafts.

### Version 0.1.10

- Opening or creating a month from the Excel Import picker queues the Billing
  template automatically when the month has no workbook. Drive preparation
  and workbook creation use the existing Billing workers.
- Apply `odoo-addons/patches/billing-auto-sheet.patch` after the 0.1.9 patches.
- Apply `odoo-addons/patches/billing-master-template.patch` to enable a native
  monthly workbook template. Set the Odoo system parameter
  `adt_company_drive_accounting.monthly_workbook_template_id` to the master
  spreadsheet ID in the target database. Billing copies it into the existing
  private monthly results folder and initializes its review tabs on that copy.
- Apply `odoo-addons/patches/billing-company-sheet-sharing.patch` after the
  master patch. For an approved company, set the Odoo parameter
  `adt_company_drive_accounting.company_sheet_sharing.<company_id>` to
  `enabled` to grant named Google Sheet access to its active accounting
  managers using their Odoo email addresses.
- On iacc, route `/api/th/v1/auth/` and `/api/th/v1/billing-intake/` to the
  same q01 service. Build with the current IACC client configuration.

### Version 0.1.9 — Sheet review in Excel Import

- Open a Billing job at `/excel-import?job=<id>` and select a document to read
  its current Review row. Accounting managers can switch between OCR and
  accounting, edit the row and save both sets of changes together.
- Saves use the existing `adt_th_api` review endpoint and schedule Billing's
  Sheet synchronization. A stale row revision is rejected. Submitted jobs
  require reopening before editing, and entries linked to a move remain locked.
- Apply `odoo-addons/patches/billing-sheet-review.patch` to the Odoo addon tree
  after the 0.1.8 Billing login patch to enable the accounting fields.
- Apply `odoo-addons/patches/billing-sheet-discovery.patch` to expose the current
  monthly workbook and its Odoo sync status. Excel Import refreshes the Billing
  workspace automatically, including when its workbook is created in Odoo.

### Version 0.1.8

- New Billing workspace links use `/excel-import?job=…`. Users sign in with
  their Odoo account in the compact Excel Import dialog, then land on the
  linked workspace when authorized. Existing links keep their prior scope.
- The document workspace shows only company and period selection, account
  settings, upload, review, and handoff. Staff can open earlier periods and
  reopen an unlocked submission. Reopening revokes the workspace's prior
  anonymous grant and leaves accounting entries subject to the existing locks.
- Apply `odoo-addons/patches/billing-login-0.1.8.patch` on top of the
  deployed 0.1.6 backend before publishing the frontend.

### Version 0.1.7

- Reads the selected company and month from the submitted form so opening a
  workspace uses the period displayed by the native month picker.

### Version 0.1.6

- Accounting managers can open or prepare a Billing workspace from Excel Import
  by choosing an active Odoo company they are assigned to and an accounting month.
  External job links stay scoped to the company and month for which they were issued.
- Journal, debit and credit choices save through Billing’s account-defaults
  validator and apply to new sync batches. Changing the choices invalidates
  the previous confirmation.
- Workspace preparation queues the existing Drive workflow. Uploads can be
  staged in Drive before creating the Sheet, or users can confirm the accounts
  and create an empty Sheet. Billing queues OCR after Sheet creation.
- Apply `odoo-addons/patches/billing-workspaces-0.1.6.patch` on top of the
  deployed 0.1.5 Odoo modules before publishing the frontend.

### Version 0.1.5

- Excel Import shows the company, period, and processing status prominently.
  Document selection and review detail sit side by side on desktop and stack on mobile.
- The job page shows Billing's Journal, Debit and Credit selections. Before opening
  a new Sheet-backed intake, Odoo accounting approval and confirmation of the current
  selections are required. The existing Billing queue creates the Sheet. Existing
  monthly Sheets continue through the same upload, OCR, review, and Submit workflow.
- For companies without a COA, the page links to the existing authenticated Odoo
  setup screens for TB and the Chonlatee standard. The intake link itself does
  not grant permission to import a chart or approve company accounting.
- Before publishing the frontend, apply
  `odoo-addons/patches/billing-accounting-setup-0.1.5.patch` in the deployed
  Odoo add-on repository and restart the Odoo web and intake services.

### Version 0.1.4

- The job link uses the Excel Import header, upload card and drop zone. It
  displays the selected Billing company and period with Drive, OCR, and Sheet
  progress.
- Review edits use the existing Billing Sheet parser through `adt_th_api`.
  Submit records the handoff after Billing reads the reviewed rows back.
- Verified before deployment with one explicitly marked synthetic purchase
  document for the approved November 2026 workspace in `q01`. The handoff
  did not create an accounting move.

### Version 0.1.3

- The existing `/excel-import` page handles both normal Excel imports and
  job-scoped customer uploads. A Billing link opens the job and progress on
  that path. Previously issued `/excel-import/job` links redirect there.

### Chonlatee Billing intake on q01

Select the company and accounting month in Chonlatee Billing, then choose
**สร้างลิงก์รับเอกสาร**. The existing `adt_th_api` Billing controller issues
the scoped link and serves the intake session, job and upload APIs. Configure
`adt_th_api.billing_intake_origin` in Odoo with the HTTPS origin serving
`/excel-import`. The frontend derives the accounting company and period from
the validated link and its API response.

A monthly workspace link uses the selected Billing workspace and its existing
Drive folders, OCR processing and monthly Sheet. Legacy Billing work links use
the same API controller and stay scoped to their original Billing work.
The manager can revoke a workspace link from the same Billing panel.

### Version 0.1.2

- Billing managers can issue or revoke a seven-day job link and send it via LINE.
  The customer opens `/excel-import` from that link to see the job, company,
  and period and upload purchase, sale, or expense documents as PDF, JPG, or PNG.
- The customer page and Odoo AI Office use the same Billing job and document
  records for Drive storage, OCR, Sheet sync, and failure counts.
- Deploy the Odoo add-on in `odoo-addons/erpth_billing_intake` to the iacc API
  database before publishing the frontend. The add-on depends on Chonlatee Billing
  and Chonlatee Visual AI Office. Route `/api/th/v1/billing-intake/*` to Odoo and
  serve the React app for `/excel-import`. On the `chonlatee` SSH host, iacc
  serves `/opt/react/quickfrontend/dist` and proxies regular API calls to
  `odoo18` on port 8069. The intake API uses the loopback-only
  `odoo18-iacc-intake` service on port 8073 with database filter `^q01$`,
  because anonymous requests cannot choose between the databases on the main
  service. Cron remains on the main Odoo service.
- Smoke-test the page and API over HTTPS. From a test Billing job, check that a
  valid link opens the correct job, upload queues the file, AI Office shows the
  same counts, and revocation invalidates the session.

### Version 0.1.1

- Completes the canonical Working Papers browser integration: Work Files,
  trial-balance mapping and drilldown, leadsheets, evidence, review notes,
  adjustments, sampling, sign-offs, completion, reopening, and roll-forward.
- Routes Accounting Reports through the canonical dispatcher and adds practical
  cash/bank-book filters plus aging-bucket totals.
- Requires the explicit `working_papers` and `accounting_reports` scopes; legacy
  audit scopes do not grant either workspace.

## Technical Overview

```text
Browser (React + TypeScript + Vite)
  -> same-origin /api proxy
  -> ERPTH/Odoo JSON-RPC controllers (/th/v1/*)
  -> Odoo ORM, ACLs, record rules, company context, and audit trail
```

- **UI:** React, React Router, Bootstrap-based shared components, and scoped application CSS.
- **Server state:** TanStack Query. Query data is scoped to the current authenticated company session and the application reloads after company switching to avoid stale cross-company views.
- **Transport:** Axios via `src/api/client.ts`; authenticated calls include the bearer token and active instance/company header. Odoo JSON-RPC and normal API envelopes are normalized by `src/api/response.ts`.
- **Authorization:** Odoo remains authoritative. Frontend navigation scopes improve UX only; backend ACLs, record rules, workflow validation, and company isolation must enforce every operation.
- **Feature Access:** Commercial modules use `src/lib/features.ts` and fail closed from backend-advertised `allowed_scopes`. Canonical scope keys are `accounting_reports` and `working_papers`; legacy `audit` does not unlock the Working Papers workspace.
- **Working Papers:** `src/api/services/working-papers.service.ts` is a thin JSON-RPC adapter for canonical Odoo read models and actions. React does not calculate trial balances, leadsheets, adjustments, sign-offs, or permissions.
- **Audit data:** The browser never creates financial truth, audit evidence, TB snapshots, or mock engagement data. Audit reads/writes only through `/th/v1/audit/*`; a missing endpoint produces a clear Thai unavailable message.

### Audit Backend Contract

### Working Papers frontend contract

Working Papers is available at `/working-papers`, with Work Files at
`/working-papers/files/:workFileId` and individual workpapers at
`/working-papers/files/:workFileId/workpapers/:workpaperId`. The adapter uses
the authenticated active-company `/th/v1/working-papers/*` API for lists,
details, lazy-loaded sections, review notes, evidence, adjustments, mappings,
sampling, GL drilldown, and permitted workflow actions. It consumes backend
action capabilities such as `can_edit`, `can_prepare`, `can_review`,
`can_complete`, `can_reopen`, and `can_roll_forward`; absent capabilities never
grant an action. Company switching reloads after Odoo updates company context,
clearing query state before new-company content appears.

The current frontend foundation requires Odoo to advertise `allowed_scopes` from login or `/auth/me` and to expose the canonical JSON-RPC endpoints before Audit workflows can be released:

- `POST /th/v1/audit/engagements` for list/search and create.
- `POST /th/v1/audit/engagements/:id` for engagement detail.
- Dedicated endpoints for immutable trial-balance snapshots, leadsheets, working papers, sampling, adjustments, review notes, files, and permitted workflow commands.

Responses may use camelCase or snake_case for engagement fields; the frontend normalizes both forms. Backend responses must still apply company context, ACLs, record rules, and workflow transition validation. The browser must never be treated as an authorization boundary.

## Release And Deployment

### Pre-release verification

Run these commands from the repository root:

```bash
npm install
npm run build
npm run lint
git diff --check
```

`npm run build` validates the environment, runs TypeScript project builds, then produces `dist/`. Do not deploy if any command above fails. Vite may warn about the existing large PDF chunk; this is a bundle-size optimization item, not a build failure.

### Production deployment

Use a clean checkout of the approved commit on the application host. The deployment user should have only the minimal permissions required to update the frontend output and reload nginx.

```bash
cd /opt/quickfrontend
git pull --ff-only origin main
npm ci
npm run build
sudo rsync -av --delete /opt/quickfrontend/dist/ /var/www/qacc/
sudo chown -R www-data:www-data /var/www/qacc
sudo nginx -t
sudo systemctl reload nginx
```

Post-deploy smoke checks:

1. Open the login page and authenticate against the intended Odoo database.
2. Confirm company switching refreshes the visible company and permitted menus.
3. Confirm a user without `audit` cannot see Audit navigation and `/audit` shows the safe entitlement state.
4. Confirm a user with `audit` can load real engagement data; missing backend routes must show an unavailable message, never demo data.
5. Confirm existing Accounting and quotation flows still load and no browser console/API errors appear.

### Required runtime configuration

Keep secrets outside git. Typical environment values are:

```env
VITE_API_BASE_URL=/api
VITE_PROXY_TARGET=https://your-odoo-host.example
VITE_ODOO_DB=your_database
VITE_API_KEY=provided_by_backend
```

Nginx must serve the built SPA, fall back application routes to `index.html`, and proxy `/api` (and required `/web` session routes) to the intended Odoo/middleware service. Ensure proxy timeouts are compatible with report generation but do not expose Odoo debug output to browser users.

## Local Development Setup

### Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment:**
   
   Create a `.env` file in the project root:
   ```env
   # For local development with local Odoo backend (default):
   VITE_API_BASE_URL=/api
   VITE_PROXY_TARGET=http://localhost:8069
   VITE_API_KEY=your_api_key_here
   VITE_ODOO_DB=q01
   ```
   
   **OR** for local development with remote backend:
   ```env
   VITE_API_BASE_URL=/api
   VITE_PROXY_TARGET=https://qacc.erpth.net
   VITE_API_KEY=your_api_key_here
   VITE_ODOO_DB=q01
   ```

3. **Start dev server:**
   ```bash
   npm run dev
   ```

### Local Odoo Login Notes

For local ERPTH development, keep `VITE_API_BASE_URL=/api` and set `VITE_PROXY_TARGET` to the running Odoo instance. This makes the browser call Odoo through the same-origin Vite proxy:

```text
Browser -> http://127.0.0.1:5176/web/... -> Vite proxy -> http://localhost:8069/web/...
```

Odoo native web-session fallback auth intentionally uses the `/web` proxy before trying a direct Odoo URL. This avoids browser preflight/CORS issues on Odoo's native `/web/session/*` routes and keeps the production API client headers scoped to ERPTH API calls.

If local login fails with an Odoo traceback such as `column res_users.adt_customer_bill_sequence_id does not exist`, the `.env` values may still be correct. Upgrade the Odoo module that owns the missing field against the selected database, for example:

```bash
cd /Users/ikob/Documents/iKobDoc/Active22/V18/odoo
/Users/ikob/Documents/iKobDoc/Active22/V18/odoo-venv18/bin/python3 ./odoo-bin -c ./odoo.conf -d q01 -u adt_accounting --stop-after-init
```

Then restart Odoo and test the proxy login:

```bash
curl -i -X POST "http://127.0.0.1:5176/web/session/authenticate?db=q01" \
  -H "Content-Type: application/json" \
  --data '{"jsonrpc":"2.0","method":"call","params":{"db":"q01","login":"admin","password":"qadmin"},"id":1}'
```

## CLT/Quick UX/UI Migration

ERPTH has been restyled to follow the CLT/Quick frontend visual system while preserving ERPTH's real auth, API client, scopes, route contracts, and production data behavior.

- Global tokens now use clean white surfaces, light turquoise primary accents, softer borders, rounded cards, pill buttons, and matching dark-mode values.
- Desktop layout uses a clean top bar with a collapsible grouped sidebar and `Ctrl+K` command palette navigation.
- Mobile keeps the existing bottom navigation model while inheriting the updated visual style.
- Login uses the compact centered CLT-style card but still runs the real ERPTH login flow.
- Dashboard visuals follow the target layout while keeping real ERPTH KPI, approval, accounting, e-Tax, purchase, visibility, and navigation behavior.
- System/login branding uses the original Chonlatee Innovation PNG at `public/chonlatee-logo.png`, copied from `Active22/CholateeInnovation/Quick Acc Online/quickfront18/logo_bg_white.png`. Do not redraw this logo by hand.

Do not copy demo-only UX source auth, API mock adapters, mock credentials, or synthetic dashboard fallbacks into this project.

## Production Mobile/Desktop Navigation

ERPTH uses a compact navigation model so the app remains usable on narrow screens and avoids overloaded desktop menus.

- Desktop shows only primary workflow tabs in one line:
  - Dashboard
  - Quotation/SO
  - Invoices
  - Receipts
  - Expenses
  - Accounting Reports
  - More
- The desktop `More` menu contains secondary modules such as purchase, credit/debit notes, review inbox, e-Tax, tax settings, contacts, products, Excel import, Reports Studio, and connection settings.
- Mobile bottom navigation is intentionally limited to five thumb-friendly items, ordered to match the desktop workflow:
  - Home
  - Quotation
  - Invoice
  - Receipt
  - Menu
- Mobile list pages use card layouts instead of horizontal tables where supported by the shared `DataTable` component.
- Page-level actions are docked near the bottom on mobile so primary work can be done one-handed.

### Mobile QA Commands

Run these checks after changing layout, navigation, table, or page-header behavior:

```bash
npm run build:dev
node scripts/mobile-route-audit.mjs
node scripts/nav-layout-audit.mjs
```

The route audit logs mobile viewport metrics for core list, form, and detail workflows. The nav audit verifies desktop top-nav density, desktop `More` menu coverage, mobile menu order, and horizontal overflow.

### Troubleshooting `ECONNREFUSED` Error

If you see `ECONNREFUSED` when starting the dev server, it means the backend Odoo service isn't running.

**Option A: Use Remote Backend (Recommended for quick testing)**
- Set `VITE_PROXY_TARGET=https://qacc.erpth.net` in your `.env` file
- Make sure you have network access to the remote server
- Restart the dev server: `npm run dev`

**Option B: Run Local Odoo Backend**
- Start your local Odoo instance on port 8069
- Or update `VITE_PROXY_TARGET` to match your Odoo port (e.g., `http://localhost:18069`)

**Option C: Disable Proxy (Direct API calls)**
- Set `VITE_API_BASE_URL=https://qacc.erpth.net/api` (full URL)
- Remove or comment out the proxy in `vite.config.ts`
- Note: This may cause CORS issues if the backend doesn't allow cross-origin requests

### Environment Variables

- `VITE_API_BASE_URL`: API base path (default: `/api`)
  - Use `/api` for proxy mode (development)
  - Use full URL (e.g., `https://qacc.erpth.net/api`) for direct mode
- `VITE_PROXY_TARGET`: Backend URL for Vite proxy (development only)
  - Default: `http://localhost:8069`
  - Set to remote URL if using remote backend
- `VITE_API_KEY`: API key from Odoo (ADT API → API Clients)
- `VITE_ODOO_DB`: Database name (optional, can be set at runtime)

## VAT and Taxes Management

ERPTH now uses the backend tax list as the source of truth for VAT and tax selection/editing.

- Open `Accounting > VAT and Taxes` to manage sales and purchase taxes from the backend-backed admin screen.
- The product form, sales order form, and purchase order form load VAT items from the backend.
- If a `7%` VAT exists for the selected tax type, ERPTH selects it by default.
- If no `7%` tax exists, the UI falls back to the first available VAT record and shows a hint.
- “Archive” in the VAT admin screen is a soft remove (`active = false`), so tax references stay intact.

## Document Review Workspace (Phases 3-4)

ERPTH now includes a React-first accountant review workspace for LINE and future document-intake channels.

### What was added

- New React route: `/accounting/document-review`
- Three-panel review workflow:
  - left: document queue with filters and paging
  - center: document preview, extracted fields, validation issues, and suggested action
  - right: AI Copilot panel for explanations and safe review guidance
- Typed frontend service layer in `src/api/services/document-review.service.ts`
- Phase 4 accounting mapping panel for:
  - suggested vendor
  - suggested account
  - suggested tax
  - suggested journal
  - suggested analytic account
  - confidence indicators and explanation text
- Thin Odoo review API hooks for:
  - list review items
  - get document detail
  - update extracted fields
  - update accounting suggestions
  - retry parsing
  - mark unsupported
  - create draft record explicitly

### Backend endpoints used

- `POST /api/line/review/items`
- `POST /api/line/review/detail`
- `POST /api/line/review/update`
- `POST /api/line/review/retry`
- `POST /api/line/review/mark-unsupported`
- `POST /api/line/review/create-draft`
- AI copilot uses the existing assistant backend via `POST /api/th/v1/ai/chat`

### Review workflow

1. Open `Accounting > Review Inbox`
2. Pick a document from the queue
3. Review the original attachment beside parsed fields
4. Correct vendor, date, document number, amounts, document type, and partner match
5. Save corrections so Odoo re-runs matching, validation, and accounting suggestion logic
6. Review AI accounting mappings and override them when needed
7. Review blocking/warning issues
8. Use explicit action to create a draft record when safe

### AI Copilot behavior

- Copilot is assistive only
- It explains extraction, validation, partner matching, duplicate warnings, and suggested accounting path
- It does not post or mutate records directly
- If the backend AI assistant is unavailable, the UI shows an unavailable state and keeps review actions manual

### Current limitations

- Expense draft creation depends on backend `hr_expense` availability and a valid expense product
- Account/tax/journal/analytic editing is currently driven by backend candidate sets, not full search modals
- Queue filters are optimized for review operations, not full analytics/search reporting
- Preview relies on authenticated Odoo attachment access through `/web/content/*`

### Next recommended phase

- Add line-item review and richer tax mapping controls
- Add richer review APIs for React bulk actions
- Add document-review specific assistant prompts and trace visibility in Odoo
- Add dedicated search/picker dialogs for accounts, taxes, journals, and analytic accounts

## Production-grade runbook (final)

This section is a “do this, don’t debug” guide based on issues we hit during server rollout (Cloudflare + nginx + Odoo multi-DB).

### Topics & issues we hit (postmortem)

- **`405 Not Allowed` / `404 Not Found` at `/api/...`**
  - **Cause**: nginx `/api` was not proxying to the correct upstream (or Cloudflare was fronting a different origin), or Odoo instance didn’t load the API controllers/models in the selected DB.
  - **Fix**: a dedicated Odoo API instance on its own port + nginx proxy to that port.
- **`500 Internal Server Error` from Odoo**
  - **Cause**: broken Odoo config (`addons_path` contained a stray `>` like `/opt/odoo18/>`, or duplicated `[options]` section), or missing addon roots so dependencies were not found.
  - **Fix**: sanitize config + make `addons_path` include every addon root directory that contains your installed modules.
- **API route exists but model missing (`KeyError: 'adt.api.client'`)**
  - **Cause**: `adt_th_api` wasn’t actually loaded in the running registry because dependency modules (e.g. `report_xlsx`, `partner_firstname`, `date_range`, `l10n_th_*`) were not discoverable via `addons_path`.
  - **Fix**: add the missing addon root (example from our server: `/opt/odoo18/odoo/adtv18/l10nth`) to the API instance `addons_path`, restart, then upgrade modules.
- **`upstream sent too big header` (nginx)**
  - **Cause**: upstream returned large headers (cookies, etc.).
  - **Fix**: increase nginx proxy buffers (and ensure `large_client_header_buffers` is in the `server`/`http` context, not inside `location`).
- **zsh: `event not found: doctype`**
  - **Cause**: pasting HTML containing `!` into zsh (history expansion).
  - **Fix**: run only the curl command, or `set +H` for the session.

### Production architecture (recommended)

- **Odoo UI instance (multi-DB)**: normal Odoo service (e.g. port `8069`), `list_db` as needed.
- **Odoo API instance (pinned DB)**: separate service (e.g. port `18069`) with:
  - `db_name = q01` and `dbfilter = ^q01$`
  - `server_wide_modules` includes your API module (e.g. `adt_th_api`)
  - `workers = 0` and `max_cron_threads = 0` to keep it deterministic (adjust later)
  - **separate logfile** (e.g. `/var/log/odoo18/odoo18-api.log`) so you don’t mix logs
- **nginx**:
  - `qacc.erpth.net` serves the SPA and proxies `/api/` to the API instance (`127.0.0.1:18069`)
  - (optional) keep the `db` rewrite via snippet for “multi-db selection by CLI” and future flexibility
- **Cloudflare**:
  - Ensure the origin is correct and that `/api` traffic reaches nginx (test from origin IP with `Host:` header when debugging).

### Required frontend env (same server / same domain)

Use relative `/api` so the SPA calls nginx on the same domain:

```env
VITE_API_BASE_URL=/api
VITE_API_KEY=<adt_api_client.key>
VITE_ODOO_DB=q01
```

### One-command DB switching (CLI)

There are two supported patterns; pick one and stick to it.

#### A) Switch DB at nginx layer (rewrite `db=`) — fastest

If your nginx config uses a snippet like `/etc/nginx/snippets/qacc_api_db.conf`:

```nginx
set $odoo_api_db q01;
```

You can switch it by CLI and reload nginx:

```bash
sudo npm run set-api-db -- --db q02 --snippet /etc/nginx/snippets/qacc_api_db.conf --reload
```

#### B) Switch DB by pinning the API instance (recommended for production)

This updates `db_name` + `dbfilter` in `/etc/odoo18-api.conf` and restarts the service:

```bash
sudo npm run set-odoo-api-db -- --db q02 --config /etc/odoo18-api.conf --service odoo18-api
```

### Production deployment (frontend on same server)

```bash
cd /opt/quickfrontend

# 1) set env
nano .env

# 2) build
npm ci
npm run build

# 3) deploy build output to nginx root
# IMPORTANT: on our production, nginx serves SPA from:
#   root /var/www/qacc;
# not from /opt/quickfrontend/dist
sudo rsync -av --delete /opt/quickfrontend/dist/ /var/www/qacc/
sudo chown -R www-data:www-data /var/www/qacc

# 4) reload nginx
sudo nginx -t && sudo systemctl reload nginx
```

### Prevent partial frontend upgrade after deploy (important)

If users keep an old tab open during deploy, they can load old `index.html` with new hashed chunks (or opposite) and the app appears incomplete.

This project now includes a runtime upgrade guard:

- build id is injected via `__APP_BUILD_ID__` (from `vite.config.ts`)
- on `vite:preloadError` / chunk-load failure, frontend performs a one-time hard reload per build

Recommended server headers for SPA shell (`index.html`):

- `Cache-Control: no-store, no-cache, must-revalidate`
- do **not** aggressively cache `index.html`
- static assets in `/assets/*` can stay long-cache + immutable

Recommended deploy sequence:

1. build (`npm ci && npm run build`)
2. atomic sync `dist/` to web root
3. reload nginx
4. force CDN cache purge for `index.html` (Cloudflare) when needed
5. quick smoke test from fresh incognito + existing session tab

### Production deployment (Odoo API instance / adt_th_api)

This frontend depends on Odoo controllers from `adt_th_api`. When you change Python controller files, **you must restart the `odoo18-api` service** to load the new routes. `-u` (upgrade module) alone does **not** hot‑reload HTTP routing in a long-running Odoo process.

#### 0) Confirm the API instance is the one serving `/api/*`

```bash
# Confirm service is running
sudo systemctl status odoo18-api --no-pager

# Confirm it's using the pinned config (should be /etc/odoo18-api.conf)
ps -ef | grep -E "/etc/odoo18-api\\.conf" | grep -v grep

# Show how the service is started (paths for python/odoo-bin)
systemctl show -p ExecStart odoo18-api
```

#### 1) Update addon code (git → server)

```bash
cd /opt/odoo18/odoo/adtv18
git status
git pull
```

#### 2) Upgrade module in the pinned DB

> Replace `q01` if your API instance pins another DB (`db_name` in `/etc/odoo18-api.conf`).

```bash
sudo -u odoo18 -H /opt/odoo18/odoo-venv/bin/python /opt/odoo18/odoo/odoo-bin \
  -c /etc/odoo18-api.conf -d q01 -u adt_th_api --stop-after-init
```

#### 3) Restart API service (required for new/changed routes)

```bash
sudo systemctl restart odoo18-api
sudo systemctl status odoo18-api --no-pager

# Ensure PID changed after restart (important when fixing 404 routes)
ps -ef | grep -E "/etc/odoo18-api\\.conf" | grep -v grep
```

#### 4) Verification (local, bypass nginx)

```bash
# Should respond (usually 200 HTML) – confirms service listens on the API port
curl -i http://127.0.0.1:18069/web/login | head
```

#### 5) Verification matrix (what 404/401/405 means)

- **404 Not Found** on `/api/th/v1/...`:
  - **Meaning**: route is not registered in the running Odoo process (common after controller code changes).
  - **Fix**: `sudo systemctl restart odoo18-api` (and ensure you're hitting the correct instance/port).
- **401 Unauthorized** with JSON `Missing X-ADT-API-Key header`:
  - **Meaning**: you didn’t send `X-ADT-API-Key` (curl) or frontend env `VITE_API_KEY` is empty/wrong.

## AI Assistant Architecture

The assistant is now split into three roles:

- **OpenAI**: conversational planning, intent understanding, structured command generation, and natural-language replies
- **OpenClaw**: backend execution gateway only
- **Odoo**: source of truth, ACL / record-rule enforcement, workflow validation, and audit trail

## Audit Workspace Entitlement

Audit Workspace is a commercially gated frontend module. Its availability is supplied at runtime by Odoo through `allowed_scopes`; React does not use company IDs, hostnames, or build-time flags to grant access. The Audit navigation and all `/audit/*` routes are fail-closed unless the active company profile advertises `audit`.

- Baseline scope: `audit` (public package name), `audit_workspace` (Audit Workspace API), or `working_papers` (current Work Files API)
- Optional scopes: `audit_ai`, `audit_sampling`, `audit_roll_forward`, `audit_export`, `audit_admin`
- Company switching refreshes the backend profile and reloads the workspace, so stale Audit data is not retained across companies.
- Audit pages use `/th/v1/audit/*` JSON-RPC endpoints only. They never create mock evidence, trial balances, engagements, or accounting conclusions in browser storage.
- The current frontend foundation expects the backend to expose the Audit endpoint contract. If an endpoint is absent, users receive a Thai backend-unavailable message instead of fabricated data.

The React UI is the only chat surface. It sends safe page context to the backend orchestrator and never talks to OpenClaw directly.

### Request flow

- React → `/api/th/v1/ai/*`
- `adt_th_api` orchestrator → OpenAI planner
- validated structured command → OpenClaw executor
- OpenClaw → Odoo ORM / service layer
- result → React UI

### API endpoints

The main assistant endpoints remain:

- `/api/th/v1/ai/capabilities`
- `/api/th/v1/ai/runtime`
- `/api/th/v1/ai/chat`
- `/api/th/v1/ai/execute`
- `/api/th/v1/ai/confirm`
- `/api/th/v1/ai/tasks`

The `/web/adt/th/v1/ai/*` aliases remain supported for web-session integrations.

### Odoo backend config

Manage assistant behavior from Odoo settings / System Parameters:

- `adt_th_api.ai_enabled=1`
- `adt_th_api.ai_openai_enabled=1`
- `adt_th_api.ai_openai_model=gpt-4o` or another model your OpenAI project can access
- `adt_th_api.ai_openai_base_url=https://api.openai.com/v1`
- `adt_th_api.ai_openai_api_key=<secret>`
- `adt_th_api.ai_openai_temperature=0.2`
- `adt_th_api.ai_openai_max_tokens=2048`
- `adt_th_api.ai_prompt_version=v1`
- `adt_th_api.ai_allowed_intents=<csv-or-json-list>`
- `adt_th_api.ai_confirmation_policy=strict`
- `adt_th_api.ai_audit_enabled=1`
- `adt_th_api.ai_agent_enabled=1`
- `adt_th_api.ai_agent_login=iadmin`
- `adt_th_api.ai_agent_display_name=OpenClaw`

OpenClaw execution settings remain in `adt_openclaw`:

- `adt_openclaw.ai_agent_enabled=1`
- `adt_openclaw.ai_agent_login=iadmin`
- `adt_openclaw.ai_agent_display_name=OpenClaw`
- `adt_openclaw.allowed_models=<csv>`

### Security model

- React never stores or receives backend secrets.
- OpenAI never gets direct ORM / DB access.
- OpenClaw only executes validated structured commands.
- Odoo enforces ACLs, record rules, company scope, and workflow rules.
- High-risk actions stay approval-gated.

### Runtime notes

- The assistant panel shows the backend runtime state returned by `/api/th/v1/ai/runtime`.
- If OpenAI is configured but the model is unavailable, update the Odoo setting to a model the project can access.
- `q01` has been smoke-tested with `gpt-4o` and OpenClaw execution.

### Production service layout

OpenClaw should run as a production service stack:

- Odoo service: hosts `adt_th_api` and `adt_openclaw`
- OpenClaw-compatible provider service: binds to `127.0.0.1:11434` and serves the API used by OpenClaw/local validation
- Healthcheck timer: verifies the provider stays reachable

Service templates and launchers live in:

- [`AdtClaw/adt_openclaw/deploy/systemd/README.md`](/Users/ikob/Documents/iKobDoc/ERPTH/AdtClaw/adt_openclaw/deploy/systemd/README.md)

### AI eval harness (read workflow + safety contract)

Run a quick regression to verify `/ai/*` contract and DB-only safety metadata:

```bash
npm run ai:eval -- \
  --base http://localhost:8069 \
  --db q01 \
  --api-key <API_KEY> \
  --token <BEARER_TOKEN> \
  --instance-id <INSTANCE_ID>
```

What it checks:
- `capabilities` endpoint reachable
- `chat` responses include `mode`, `trace_id`, `safety`, `usage`
- warns if `safety.db_only_enforced` is not `true`
- runs Thai read prompts for Sales/Purchase/Reports summary scenarios
- runs write-risk prompts and asserts approval gating (`approval_required_count > 0`)

### Approval hard-guard (current behavior)

In backend policy, tools are forced into approval queue when either:
- category is `write_posting`, or
- tool name indicates risky action (`confirm`, `validate`, `post`, `payment`, `register`)

This keeps write-risk actions from auto-running even if category metadata is misconfigured.

### Upgrade / reload after backend AI changes

When changing Python files in `adt_th_api` (AI adapter, tools, controller):

```bash
cd /Users/ikob/Documents/iKobDoc/Active22/V18/odoo
/Users/ikob/Documents/iKobDoc/Active22/V18/odoo-venv18/bin/python3 ./odoo-bin \
  -c /Users/ikob/Documents/iKobDoc/Active22/V18/odoo/odoo.conf \
  -d q01 -u adt_th_api --stop-after-init
```

Then restart the Odoo server process and hard refresh the frontend.
- **405 Method Not Allowed** with `Allow: POST, OPTIONS`:
  - **Meaning**: you used the wrong HTTP method (e.g. GET). Use **POST** for JSON-RPC endpoints.

#### 6) Verify Branding endpoints (curl)

Branding endpoints used by Reports Studio:
- `POST /api/th/v1/erpth/branding/company?db=q01`
- `POST /api/th/v1/erpth/branding/company/update?db=q01`

```bash
API_KEY="<adt_api_client.key>"
TOKEN="<Bearer token>"

# Fetch branding (POST JSON-RPC)
curl -i -X POST "http://127.0.0.1:18069/api/th/v1/erpth/branding/company?db=q01" \
  -H "X-ADT-API-Key: $API_KEY" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"jsonrpc":"2.0","method":"call","params":{"db":"q01"},"id":1}' | head -n 80

# Update branding (POST JSON-RPC)
curl -i -X POST "http://127.0.0.1:18069/api/th/v1/erpth/branding/company/update?db=q01" \
  -H "X-ADT-API-Key: $API_KEY" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  --data '{"jsonrpc":"2.0","method":"call","params":{"companyName":"ERPTH 123 Co., Ltd.","addressLines":["123 ถนนสุขุมวิท"],"db":"q01"},"id":1}' | head -n 120
```

#### 7) Odoo shell (debug) – run as `odoo18` (peer auth)

On our production, Postgres uses peer auth for DB user `odoo18`, so opening shell as `root` will fail. Use the service user:

```bash
sudo -u odoo18 -H /opt/odoo18/odoo-venv/bin/python /opt/odoo18/odoo/odoo-bin \
  shell -c /etc/odoo18-api.conf -d q01
```

#### If `git pull` fails on server (local changes)

If you see:

- `error: Your local changes to the following files would be overwritten by merge: package-lock.json`

Choose one:

```bash
# Option A: discard local changes (recommended on servers)
git restore --source=HEAD --worktree --staged package-lock.json
git pull --ff-only origin main
```

```bash
# Option B: stash (if you intentionally edited on server)
git stash push -u -m "wip"
git pull --ff-only origin main
```

### Production verification checklist

- **SPA is actually served from nginx root** (bypass Cloudflare cache/origin mismatch):
  - `curl -s -k --resolve qacc.erpth.net:443:127.0.0.1 https://qacc.erpth.net/ | grep assets/index | head`
  - Expected: it references the latest hashed assets from your newest build (e.g. `index-XXXX.js`, `index-YYYY.css`).
- **nginx points to the expected docroot**:
  - `sudo nginx -T | grep -nE "server_name qacc\.erpth\.net|root /var/www/qacc|try_files|location /api" -n`
- **Files exist in the docroot**:
  - `ls -la /var/www/qacc/assets | head`
- **API upstream works locally**:
  - `curl -i http://127.0.0.1:18069/web/login`
  - `curl -i -X POST http://127.0.0.1:18069/api/th/v1/auth/login?db=q01 -H "X-ADT-API-Key: <key>" ...`
- **nginx proxy works**:
  - `curl -i -X POST https://qacc.erpth.net/api/th/v1/auth/login?db=q01 ...` returns `success: true`
- **Routes changed? Restart the API service**:
  - If you changed Odoo controllers and still see `404` on new endpoints, restart:
    - `sudo systemctl restart odoo18-api`
- **Logs are separated**:
  - API: `/var/log/odoo18/odoo18-api.log`
  - Main: `/var/log/odoo18/odoo18.log`
- **No “Some modules are not loaded ...” in API logfile**:
  - If present, fix `addons_path` to include the missing addon roots.

## 🚀 Quick Start

### Development

```bash
# Setup environment
npm run setup

# Start dev server
npm run dev
```

### Production Deployment

```bash
# One-command setup
npm run setup:prod

# Validate configuration
npm run validate-env:prod

# Build
npm run build

# Deploy dist/ folder to your server
```

**That's it!** See [Server Deployment Guide](./docs/server-deployment-guide.md) for details.

### API base URL

- **Env:** `VITE_API_BASE_URL` (e.g. `https://middleware.example.com`)
- If not set, the app uses `window.location.origin`.
- Feature endpoints specify their full path, e.g. `/api/th/v1/auth/login`.

### Standard response shape

All HTTP 2xx responses are expected to wrap business data in the following envelope:

```ts
interface ApiEnvelope<T> {
  success: boolean
  data?: T
  error?: {
    code?: string
    message: string
    details?: unknown
  } | null
}
```

- `src/api/response.ts` provides:
  - `unwrapResponse<T>()` – extracts `data` or throws `ApiError`.
  - `toApiError()` – converts unknown/axios errors into a typed `ApiError`.
- All endpoint modules (`auth.ts`, `excel.ts`, `invoices.ts`, etc.) call `unwrapResponse` so feature code only sees typed data or throws.

### Authentication & token storage

- Access token:
  - Stored in `localStorage` under key `qf18_access_token`.
  - Helper functions in `src/lib/authToken.ts`.
  - Automatically attached as `Authorization: Bearer <token>` by `src/api/client.ts` on every request.
- Instance ID (multi‑Odoo support):
  - After `login` or `me`, the backend returns `instancePublicId` (either top‑level or on the user).
  - Stored in `localStorage` under key `qf18_instance_public_id`.
  - Also stored in the Zustand `authStore` as `instancePublicId`.
  - Automatically sent as header **`X-Instance-ID`** in every API call by the axios request interceptor.
- On `401`:
  - The axios response interceptor clears local auth storage and invokes an optional `unauthorizedHandler`.
  - The app registers a handler in `App` that:
    - Calls `authStore.logout()` (to clear Zustand state + IndexedDB).
    - Redirects the user back to `/login`.
  - A short‑lived access token strategy with either a refresh token HTTP‑only cookie or explicit re‑login is recommended; the current code is ready to plug a refresh flow in the `401` handler.

### Instance ID & multi‑Odoo behaviour

- Every authenticated request to the backend is automatically scoped by:
  - `Authorization: Bearer <access_token>`
  - `X-Instance-ID: <instance_public_id>`
- The instance ID is obtained during:
  - Initial username/password login (`/api/th/v1/auth/login`).
  - Subsequent `/api/th/v1/auth/me` calls.
- Clearing auth (manual logout or `401`) removes both the token and the instance ID from storage, ensuring the next session cannot leak to a previous Odoo instance.

### ERPTH multi-company filtering

ERPTH treats the selected Odoo company as a backend-enforced security scope, not a frontend-only filter.

- The company selector is shown when `/auth/login` or `/auth/me` returns more than one allowed company.
- Desktop shows the selector in the header; mobile shows a dedicated `บริษัทที่ใช้งาน` selector below the header so it is always reachable under 768px.
- When a user selects a company, the frontend calls `POST /api/th/v1/auth/switch_company`, refreshes `/auth/me`, stores the selected company id as `qf18_instance_public_id`, and reloads the page so all React Query data refetches with the new scope.
- The frontend rejects the switch if backend `/auth/me` does not confirm the selected `companyId`.
- The backend must validate that the selected company is in `res.users.company_ids` and must scope all business routes from `X-Instance-ID`.
- List/detail routes for purchase requests, purchase orders, products, contacts/partners, invoices, billing profiles, and notes must return data for `env.company` only.
- Product and contact master data intentionally excludes `company_id = False` global records. Assign `company_id` in Odoo if a master record should appear in ERPTH for a specific company.
- Payload fields such as `companyId` or `company_id` are not trusted as scope selectors; if they differ from the backend-selected company, the API returns `company_forbidden`.

### Authentication endpoints

Implemented in `src/api/endpoints/auth.ts` using the `/api/th/v1/auth` namespace:

- `POST /api/th/v1/auth/login`
  - Body: `{ username, password }`
  - Response: `ApiEnvelope<{ accessToken, user, instancePublicId? }>`
- `GET /api/th/v1/auth/me`
  - Response: `ApiEnvelope<AuthUser>`
- `POST /api/th/v1/auth/logout`
- `POST /api/th/v1/auth/line-login`
  - Body: `{ idToken }` (LIFF ID token)

### Excel import API & flow

Implemented in `src/api/endpoints/excel.ts`:

- `POST /api/th/v1/excel/import`
  - `multipart/form-data` with fields:
    - `file` – `.xlsx` file
    - `import_type` – `'customers' | 'products' | 'expenses' | 'invoices' | 'other'`
  - Returns: `ApiEnvelope<ExcelImportJob>` with `jobId` and row counts.
- `GET /api/th/v1/excel/import/:jobId`
  - Returns: `ApiEnvelope<ExcelImportJob>` (status `pending | processing | completed | failed`).
- `GET /api/th/v1/excel/import/:jobId/result`
  - Returns: `ApiEnvelope<ExcelImportResult>` with:
    - `summary` – `{ totalRows, acceptedRows, failedRows }`
    - `failedFileUrl?` – URL to download failed rows.

Frontend behaviour:

- `useExcelPreview` (local parsing using `xlsx`):
  - Enforces `.xlsx` and max file size.
  - Parses workbook into sheet previews (name, rowCount, columns).
- `useExcelValidator`:
  - Validates required columns per sheet and reports issues.
- `ExcelUploadCard`:
  - Drag‑and‑drop + file picker.
  - Shows validation summary and sheet preview.
  - On submit:
    - Uploads to `/excel/import`.
    - Polls job status until `completed | failed`.
    - Fetches final result and exposes download link for failed rows.

### Offline sync & mapping PendingOpType → endpoints

- IndexedDB schema in `src/offline/db.ts`:
  - `masters`, `draftInvoices`, `pendingOps`.
- Offline queueing in `src/offline/syncEngine.ts`:
  - `queueOfflineOperation({ type, payload })` appends to `pendingOps`.
  - `syncPendingOperations()`:
    - Skips when `navigator.onLine === false`.
    - For each `PendingOperation` with `status = 'pending'`:
      - Marks as `syncing`.
      - Dispatches to concrete endpoints based on `PendingOpType`:
        - `CREATE_INVOICE` → `createInvoice(payload)`
        - `UPDATE_INVOICE` → `updateInvoice(payload.id, payload)`
        - `POST_INVOICE` → `postInvoice(payload.id)`
        - `REGISTER_PAYMENT` → `registerPayment(payload.id, payload.payment)`
      - On success → marks op as `done`.
      - On error → marks as `error` and stores `lastError`.
  - `attachOnlineOfflineListeners()` triggers `syncPendingOperations()` when the browser goes back online.

### Sales invoices endpoints

Implemented in `src/api/endpoints/invoices.ts` using `/api/th/v1/sales/invoices`:

- `POST /api/th/v1/sales/invoices`
  - Creates a new invoice from `InvoicePayload`.
- `PUT /api/th/v1/sales/invoices/:id`
  - Updates invoice.
- `POST /api/th/v1/sales/invoices/:id/post`
  - Posts invoice.
- `POST /api/th/v1/sales/invoices/:id/register-payment`
  - Registers payment based on `RegisterPaymentPayload`.

These are orchestrated by the offline sync engine via `PendingOpType` mappings as described above.

### Purchase Orders, Expenses & Taxes/VAT API

See **[Purchase Orders, Expenses & Taxes/VAT API Specification](./docs/api-purchases-expenses-taxes.md)** for complete API documentation including:

**⚠️ Troubleshooting**: If Purchase Orders API is not working (404 errors), see **[Purchase Orders API Troubleshooting Guide](./docs/purchase-orders-api-troubleshooting.md)** for diagnosis and resolution steps.

- **Purchase Orders**: list, get, create, update, confirm, cancel
- **Expenses**: list, get, create, update, submit
- **Taxes & VAT**: list (enhanced), calculate, validate VAT number
- **TypeScript types**: Request/Response interfaces for all endpoints
- **Implementation guidelines**: API client structure, authentication, error handling, date format, testing
- **Key features**: camelCase responses, unified `ApiEnvelope<T>` format, error codes, pagination, company isolation

### Auth UX and 401 redirect strategy

- `ProtectedRoute` ensures unauthenticated users are redirected to `/login`.
- For `401` responses during an active session:
  - The axios interceptor clears persisted auth and calls `unauthorizedHandler`.
  - The handler triggers a clean logout (`authStore.logout()`) and redirects to `/login`.
- Token lifetime:
  - Recommended: short‑lived access tokens with either:
    - Silent refresh via refresh token (HTTP‑only cookie) handled inside the interceptor, or
    - Simple re‑login after expiry with a clear banner.
  - Current implementation leaves a clear `TODO` in the `401` handler to plug in refresh logic once the backend contract is finalised.

### Backend (Odoo) improvements expected by this frontend

This section is for the Odoo/middleware team. It lists what the React app already assumes from the backend.

- **Auth contract**
  - `POST /api/th/v1/auth/login`:
    - Accept body `{ username, password }` (or keep `{ login, password }` and map).
    - Return `data = { accessToken, user, instancePublicId? }` where:
      - `accessToken` is the bearer token understood by `_auth_bearer_user()` or equivalent.
      - `user` includes at least `{ id, name, email, locale?, companyName?, instancePublicId? }`.
  - `GET /api/th/v1/auth/me`:
    - Must accept `Authorization: Bearer <accessToken>` (+ optional `X-Instance-ID`).
    - Should return the same user structure as `login`.
  - On `401`, simply return HTTP 401 with the standard `{ success: false, data: null, error: ... }`.

- **Instance / multi‑tenant behaviour**
  - Backend should:
    - Provide a stable `instancePublicId` per tenant/company, returned from `login`/**or** `me`.
    - Honour `X-Instance-ID` on all business endpoints (invoices, excel, etc.) to scope `env.company` or tenant.
  - If no explicit instance model exists yet, `instancePublicId` can be derived from `res.company` (e.g. a slug or external ref), but the **field name and header should stay as is**.

- **Invoice & payment API alignment**
  - Expose REST-ish endpoints used by the SPA (can be thin wrappers over existing `/web/adt/th/v1/account/...` controllers):
    - `POST /api/th/v1/sales/invoices` → search/list invoices (filters + limit) matching the current `api_invoice.list_invoices` data shape.
    - `GET /api/th/v1/sales/invoices/:id` → invoice detail (shape like `invoice_detail`).
    - `POST /api/th/v1/sales/invoices/:id/register-payment` → same behaviour as `register_payment`.
    - **New for offline sync:**
      - `POST /api/th/v1/sales/invoices` (no `id`) → create draft invoice from `InvoicePayload`.
      - `PUT /api/th/v1/sales/invoices/:id` → update an existing draft/not-posted invoice.
      - `POST /api/th/v1/sales/invoices/:id/post` → post the invoice.
  - All above must respect bearer auth + `X-Instance-ID` and reply with `{ success, data, error }`.

- **Excel import endpoints**
  - Implement endpoints matching:
    - `POST /api/th/v1/excel/import`:
      - Accepts `multipart/form-data` with `file` (.xlsx) and `import_type`.
      - Returns `data = ExcelImportJob` with `jobId`, counters, `status`, `createdAt`.
    - `GET /api/th/v1/excel/import/:jobId`:
      - Returns latest `ExcelImportJob`.
    - `GET /api/th/v1/excel/import/:jobId/result`:
      - Returns `data = { summary: { totalRows, acceptedRows, failedRows }, failedFileUrl? }`.
  - Backend is free to choose the job storage model; the React app only relies on the contract above.

- **Backend connection / registration**
  - Provide a small API for instance registration and monitoring:
    - `POST /api/backend/instances/token`:
      - Returns `{ token, install_command, expires_at, instancePublicId }` in `data`.
    - `GET /api/backend/instances/:id` (where `:id = instancePublicId`):
      - Returns `{ id, hostname, ip, last_heartbeat, status }` in `data`, with `status = pending|connected|error|offline`.
  - These feed the “Connect Odoo backend” page and connection status icons.

- **Bearer-token support for frontend routes**
  - Existing `/web/adt/th/v1/...` routes currently use `auth="user"` and Odoo sessions.
  - For SPA use without Odoo's login UI, controllers should:
    - Either accept bearer tokens via a helper like `_auth_bearer_user()` and switch `env.user` accordingly, **or**
    - Expose parallel `/api/th/v1/...` routes that rely solely on bearer token auth.

- **Purchase Orders, Expenses & Taxes/VAT endpoints**
  - See [Purchase Orders, Expenses & Taxes/VAT API Specification](./docs/api-purchases-expenses-taxes.md) for complete endpoint specifications.
  - Required endpoints:
    - Purchase Orders: `/api/th/v1/purchases/orders` (list, get, create, update, confirm, cancel)
    - Expenses: `/api/th/v1/expenses` (list, get, create, update, submit)
- Taxes & VAT: `/api/th/v1/taxes` (list, calculate, validate-vat)
  - All endpoints must:
    - Accept JSON-RPC 2.0 format (Odoo `type="json"` routes)
    - Return `ApiEnvelope<T>` with camelCase field names
    - Support pagination via `limit`/`offset`
    - Respect `X-Instance-ID` header for company scoping
    - Use standard error codes (`AUTH_REQUIRED`, `VALIDATION_ERROR`, `NOT_FOUND`, `CONFLICT`, etc.)

## Quotation production notes

The sales quotation frontend now has a dedicated production review trail in [`docs/quotation/`](./docs/quotation/).

Use these docs when maintaining the module:

- [`BASELINE_Q01.md`](./docs/quotation/BASELINE_Q01.md) for the live q01 backend baseline
- [`API_CONTRACT.md`](./docs/quotation/API_CONTRACT.md) for verified request/response mapping
- [`ACCOUNTING_RULES.md`](./docs/quotation/ACCOUNTING_RULES.md) for totals, VAT, and withholding logic
- [`ATTACHMENT_ARCHITECTURE.md`](./docs/quotation/ATTACHMENT_ARCHITECTURE.md) for metadata-only attachment handling
- [`PRODUCTION_READY_CHECKLIST.md`](./docs/quotation/PRODUCTION_READY_CHECKLIST.md) for release verification

Current status:

- Frontend quotation flows are aligned with the live q01 sales order controller contract.
- Attachment drafts stay metadata-only in local storage.
- Totals logic is centralized in `src/lib/salesOrderTotals.ts`.
- Destructive actions now use in-app confirmation modals instead of browser confirm dialogs.
- Remaining work, if any, should happen in the backend Odoo controller layer rather than by reintroducing duplicate frontend logic.

### เตรียมข้อมูล OCR ลง Google Sheet

เปิดแถวใน Review แล้วเทียบข้อมูลกับไฟล์ต้นฉบับ หากไม่มีข้อความ OCR ให้กรอกเลขเอกสาร วันที่ คู่ค้า เลขภาษี และยอดจากต้นฉบับ แล้วกด **บันทึกลงชีต** จากนั้นเลือก **บันทึกเอกสารนี้เป็นต้นแบบบริษัท** เพื่อใช้ค่าที่ตรวจแล้วกับเอกสารครั้งถัดไป การเลือก Journal และบัญชีในต้นแบบมีผลกับต้นแบบเท่านั้น รายการ Review โหลดได้แม้ส่วนตัวอย่าง Training ใช้งานไม่ได้

หน้า Preview แสดงวันที่จากชีตเป็น ค.ศ. รวมถึงวันที่ พ.ศ. แบบวัน/เดือน/ปี และวันที่แบบตัวเลขของ Google Sheets หากช่องวันที่ว่าง ให้กรอกจากต้นฉบับแล้วบันทึกลงชีตก่อนยืนยันต้นแบบ
