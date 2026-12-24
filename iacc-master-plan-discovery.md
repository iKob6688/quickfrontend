# iACC master plan — existing architecture and implementation gates

## Reuse and gap matrix

| Area | Existing entry point | Reuse and remaining work |
|---|---|---|
| React entry and company selection | `src/features/excel-import/ExcelImportPage.tsx`, `BillingWorkspacePicker.tsx`, `BillingIntakePanel.tsx` | The existing signed-in workspace and legacy intake link share the intake UI. Extend company onboarding from this entry point and reuse company selection and permissions. |
| Workspace provisioning | `adt_company_drive_accounting/models/workspace.py` — `company.drive.workspace`, `_prepare_upload`, `_cron_prepare` | The database already enforces unique company/period workspaces and background provision. Add onboarding data and explicit readiness through the existing workspace. Validate rollback and retry of partial provisioning. |
| Billing integration | `adt_quick_acc_internal_info/models/chonlatee_billing_document.py`, `chonlatee_accounting_workbook.py` | Billing has its own work/workbook path. Extend the existing company-sheet handoff without creating a second workbook for the same accounting workflow. |
| Private storage and permissions | `adt_company_drive_accounting/models/drive_accounting.py::private` and the existing folder registry | Keep existing folder conventions and managed permissions. Shared customer inputs require folder-access validation and source ownership checks. Independently verify company isolation and revoke/rescan behavior before rollout. |
| Discovery and queue | `adt_company_drive_accounting/models/sheet_review.py::_scan`, `_cron_step`, `action_retry` | Reuse the running jobs, version-aware source identity, and OCR page retry. Add a shared-folder connection flow only at gaps in existing source registration and permission checks. |
| OCR and extraction | `adt_ai_config/models/ocr_provider.py::dispatch`, `accounting_document_pipeline.py::interpret_page_group`, `handoff_to_openclaw` | The verified q01 sheet-first worker calls Google Vision via Odoo directly. The repository has an OpenClaw handoff function, but that does not establish it as the q01 provider path. Verify/configure the intended integration before switching a live provider path. |
| Templates and corrections | `adt_company_drive_training/models/training.py`, `controllers/billing_training.py::training_templates` | The current template records company, category, counterparty, example values and one pair of accounts. The save endpoint updates by company/name. Add versioned approval and source/layout identity before automatic reuse of broader categories or multiple account lines. The new UI training mode guides the same upload path and does not persist a separate sample designation yet. |
| Sheets and Review | `sheet_review.py::_sync_complete_sheet`, `adt_th_api/controllers/api_billing.py::_intake_review_snapshot` | Existing Preview reads OCR text from Odoo by entry page range. Review fields read the matched live Sheet row. Keep stable source and row keys, and protect reviewed cells when projecting new OCR results. |
| Preview rendering | `adt_company_drive_training/controllers/billing_training.py::review_preview`, `src/features/excel-import/BillingReviewCard.tsx` | Keep the authenticated source lookup and lazy viewer. The current API exposes page range and Drive preview URL. A supported page/zoom/rotation viewer and per-field confidence need dedicated evidence and an access-preserving implementation. |

## Implementation gates

1. **Review UX** — verified locally with a Chromium smoke scenario and fixture responses for regular upload transport in training mode, editing a prefilled form, sheet-save before template-save, and desktop/mobile layout. Live OCR/provider and Sheet verification are separate from this UI fixture.
2. **Onboarding and sample identity** — reuse company and period workspace, confirm folder privacy and retry behavior, and persist representative sample intent. Test two companies and repeated onboarding requests against the same period.
3. **Versioned templates and Drive sources** — add immutable revisions, deliberate activation, and uncertain-match fallback. Test access failures, permission revocation, version changes and duplicate discovery using the existing queue.
4. **End-to-end acceptance** — inspect real Google Vision/OpenClaw routing, result persistence, per-page Preview, Review prefill, Sheets readback and protection of reviewed values. Measure timing and request count before and after. Verify migration, backup and rollback before any live rollout.

The earlier q01 recovery and its production evidence are recorded in [iacc-q01-ocr-incident.md](./iacc-q01-ocr-incident.md). This UX iteration did not modify q01 or book accounting entries.
