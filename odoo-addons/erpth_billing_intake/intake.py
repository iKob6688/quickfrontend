import hashlib
import re
import secrets
from datetime import timedelta

from odoo import _, api, fields, models
from odoo.exceptions import AccessError, UserError

CATEGORIES = ('purchase', 'sale', 'expense')
OPEN_STATES = ('draft', 'new', 'assigned', 'in_progress')
PERIOD_PATTERN = re.compile(r'\d{4}-(?:0[1-9]|1[0-2])')


def digest(token):
    return hashlib.sha256(token.encode('ascii')).hexdigest()


class BillingWork(models.Model):
    _inherit = 'adt.chonlatee.billing.work'

    intake_issued_at = fields.Datetime(copy=False, readonly=True, tracking=True)
    intake_digest = fields.Char(copy=False, index=True, groups='base.group_system')
    intake_expires_at = fields.Datetime(copy=False, groups='base.group_system')
    intake_scope = fields.Char(copy=False, groups='base.group_system')

    def _intake_scope_key(self):
        return ':'.join(map(str, (
            self.company_id.id, self.partner_id.id,
            self.partner_id.accounting_company_id.id, self.billing_period,
            self.assigned_user_id.id,
        )))

    def _intake_open(self):
        return (self.active and self.company_id.active
                and self.partner_id.accounting_company_id.active
                and self.assigned_user_id.active
                and self.company_id in self.assigned_user_id.company_ids
                and self.state in OPEN_STATES)

    def _intake_manage(self):
        self.ensure_one()
        self.check_access('write')
        if not self.env.user.has_group('adt_quick_acc_internal_info.group_chonlatee_billing_manager'):
            raise AccessError(_('Only Billing managers can manage intake links.'))
        if self.company_id not in self.env.companies:
            raise AccessError(_('This company is not allowed.'))
        self._lock_for_update()
        self.invalidate_recordset()
        return self.sudo()

    def action_issue_intake_link(self):
        work = self._intake_manage()
        if not work._intake_open() or not PERIOD_PATTERN.fullmatch(work.billing_period or ''):
            raise UserError(_('Select an open monthly Billing job with a customer accounting company and an assigned user.'))
        from odoo.addons.adt_th_api.controllers.api_billing import intake_frontend_url
        token = secrets.token_urlsafe(32)
        url = intake_frontend_url(self.env, token)
        issued_at = fields.Datetime.now()
        work.write({
            'intake_issued_at': issued_at,
            'intake_digest': digest(token),
            'intake_expires_at': issued_at + timedelta(days=7),
            'intake_scope': work._intake_scope_key(),
        })
        return {
            'type': 'ir.actions.client', 'tag': 'display_notification',
            'params': {
                'title': _('Copy the intake link to LINE'),
                'message': url,
                'sticky': True,
            },
        }

    def action_revoke_intake_link(self):
        self._intake_manage().write({
            'intake_digest': False, 'intake_expires_at': False, 'intake_scope': False,
        })

    def _intake_id(self):
        return self.id

    def _intake_snapshot(self):
        company = self.partner_id.accounting_company_id
        return {
            'id': self.id, 'name': self.name, 'company': company.name, 'company_id': company.id,
            'period': self.billing_period, 'can_upload': bool(self._intake_open()),
            **self._intake_progress(),
        }

    def _intake_upload(self, category, upload):
        self.env['adt.chonlatee.billing.document'].create_portal_upload(
            self, category, upload, self.assigned_user_id,
        )

    def _intake_progress(self):
        self.ensure_one()
        documents = self.supporting_document_ids.filtered(lambda doc: doc.document_type in CATEGORIES)
        status = dict(self._fields['state']._description_selection(self.env)).get(self.state, self.state)
        return {
            'status': status,
            'total': len(documents),
            'stored': len(documents.filtered(lambda doc: doc.storage_state == 'stored')),
            'ocr_done': len(documents.filtered(lambda doc: doc.ocr_state == 'done')),
            'sheet_synced': len(documents.filtered(lambda doc: doc.spreadsheet_sync_state == 'synced')),
            'failed': len(documents.filtered(lambda doc: 'failed' in (
                doc.storage_state, doc.ocr_state, doc.spreadsheet_sync_state,
            ))),
        }


class Partner(models.Model):
    _inherit = 'res.partner'

    @api.depends('accounting_company_id')
    @api.depends_context('uid', 'company')
    def _compute_setup_billing(self):
        super()._compute_setup_billing()
        work_model = self.env['adt.chonlatee.billing.work']
        if not work_model.has_access('read'):
            return
        period = fields.Date.context_today(self.with_context(tz='Asia/Bangkok')).strftime('%Y-%m')
        for partner in self:
            if partner.accounting_company_id not in self.env.user.company_ids:
                continue
            allowed_companies = self.env.user.company_ids.ids
            works = work_model.with_context(allowed_company_ids=allowed_companies).search([
                ('company_id', 'in', allowed_companies),
                ('partner_id', '=', partner.id),
                '|', ('billing_period', '=', period), ('intake_issued_at', '!=', False),
            ], order='billing_period desc, id desc')
            for work in works:
                data = work._intake_progress()
                progress = _('งาน %(name)s · งวด %(period)s · %(status)s · เก็บไฟล์ %(stored)s/%(total)s · OCR %(ocr_done)s/%(total)s · ซิงก์ชีต %(sheet_synced)s/%(total)s · มีปัญหา %(failed)s',
                             name=work.name, period=work.billing_period, **data)
                partner.setup_billing_status = '\n'.join(filter(None, (partner.setup_billing_status, progress)))
