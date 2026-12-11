import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { billingIntakeRequest } from './billingIntakeApi'

const accountFields = [
  { key: 'journal', label: 'Journal' },
  { key: 'debit', label: 'เดบิต' },
  { key: 'credit', label: 'เครดิต' },
] as const
type AccountField = (typeof accountFields)[number]['key']
type Choice = { id: number; label: string }
type SetupRow = { category: string; label: string } & Record<AccountField, string>
  & Partial<Record<`${AccountField}_id`, number | false>>
  & Partial<Record<`${AccountField}_options`, Choice[]>>

type Setup = {
  rows: SetupRow[]
  editable?: boolean
  drive_ready?: boolean
  drive_state?: string
  staged_upload_count?: number
  issues: string[]
  chart_ready: boolean
  approved: boolean
  confirmed: boolean
  revision: string
  sheet_exists: boolean
  sheet_pending: boolean
  can_confirm: boolean
  billing_url: string
  standard_url: string
  tb_url: string
}

type Operation = 'confirm' | 'create' | 'save'

type Update = { operation: Operation; revision: string; defaults?: Record<string, number> }

function accounting(jobId: string, staff: boolean, data?: Update) {
  return billingIntakeRequest<Setup>('accounting', {
    method: data ? 'POST' : 'GET',
    headers: {
      'X-Intake-Job': jobId,
      ...(data ? { 'X-Intake-Request': 'accounting' } : {}),
    },
    data,
  }, staff)
}

export function BillingAccountingCard({ jobId, staff, sheetExists, onChange }: {
  jobId: string
  staff: boolean
  sheetExists: boolean
  onChange: () => Promise<void>
}) {
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<{ revision: string; values: Record<string, number> } | null>(null)
  const queryKey = ['billing-accounting', staff, jobId, sheetExists]
  const setupQuery = useQuery({
    queryKey,
    queryFn: () => accounting(jobId, staff),
    retry: false,
    refetchInterval: (query) => query.state.data?.sheet_pending ||
      query.state.data?.drive_state === 'pending' ? 5_000 : false,
  })
  const update = useMutation({
    mutationFn: (data: Update) => accounting(jobId, staff, data),
    onSuccess: async (setup) => {
      setDraft(null)
      queryClient.setQueryData(queryKey, setup)
      await onChange()
    },
  })
  const setup = setupQuery.data
  const stale = !!draft && draft.revision !== setup?.revision
  const selected = Object.fromEntries((setup?.rows ?? []).flatMap((row) =>
    accountFields.map(({ key }) => [`${row.category}_${key}`, Number(row[`${key}_id`] || 0)]),
  ))

  return (
    <Card className="biq-card" header={<h2>ตั้งค่าขาบัญชี</h2>}>
      {setupQuery.isPending && <p role="status">กำลังอ่านการตั้งค่าจาก Billing…</p>}
      {setupQuery.error && <p className="biq-notice biq-error" role="alert">{setupQuery.error.message}</p>}
      {setup && (
        <div className="biq-upload">
          {setup.sheet_exists ? (
            <p className="biq-notice">งวดนี้มี Google Sheet แล้ว</p>
          ) : (
            <div className="biq-notice">
              <p><strong>เตรียมงานก่อนอัปโหลด</strong></p>
              <p>{staff
                ? 'เมื่อเลือกเปิดหรือสร้างงวด Billing จะเตรียมชีตให้อัตโนมัติ ติดตามได้ที่ Google Sheet ประจำงวด'
                : 'เมื่อ Drive พร้อม จะอัปโหลดเอกสารไว้ก่อนหรือเริ่มจากชีตเปล่าก็ได้'}</p>
              <ol className="mb-0 ps-4">
                <li>ตรวจหรือบันทึก Journal เดบิต และเครดิต{!staff && ' แล้วกดยืนยันขาบัญชี'}</li>
                {!staff && <li>กดสร้าง Google Sheet ให้ Billing เตรียมชีตใน Drive และซิงก์ไฟล์ที่อัปโหลดไว้</li>}
                <li>อัปโหลดเพิ่มได้เมื่อชีตพร้อม จากนั้นรอ OCR ตรวจรายการ และส่งให้ Billing</li>
              </ol>
            </div>
          )}
          <div className="table-responsive">
            <table className="table align-middle text-sm mb-0">
              <thead><tr><th scope="col">ประเภท</th>{accountFields.map(({ key, label }) => <th scope="col" key={key}>{label}</th>)}</tr></thead>
              <tbody>{setup.rows.map((row) => (
                <tr key={row.category}>
                  <th scope="row">{row.label}</th>
                  {accountFields.map(({ key, label }) => {
                    const field = `${row.category}_${key}`
                    const choices = row[`${key}_options`] ?? []
                    return (
                      <td key={key}>
                        {setup.editable ? (
                          <select className="form-select" aria-label={`${row.label} ${label}`}
                            disabled={update.isPending} value={draft?.values[field] ?? selected[field] ?? 0}
                            onChange={(event) => {
                              const value = Number(event.target.value)
                              setDraft((current) => ({
                                revision: current?.revision ?? setup.revision,
                                values: { ...current?.values, [field]: value },
                              }))
                            }}>
                            <option value={0}>ยังไม่ระบุ</option>
                            {choices.map((choice) => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
                          </select>
                        ) : row[key] || 'ยังไม่ระบุ'}
                      </td>
                    )
                  })}
                </tr>
              ))}</tbody>
            </table>
          </div>
          {setup.editable && (
            <div className="flex flex-wrap items-center gap-3">
              <Button disabled={!draft || stale} isLoading={update.isPending}
                onClick={() => {
                  if (!draft) return
                  update.mutate({ operation: 'save', revision: draft.revision, defaults: { ...selected, ...draft.values } })
                }}>บันทึกขาบัญชี</Button>
              {draft && <Button variant="ghost" onClick={() => {
                setDraft(null)
                update.reset()
                void setupQuery.refetch()
              }}>โหลดค่าจาก Odoo ใหม่</Button>}
              {stale && <p role="alert">ขาบัญชีใน Odoo เปลี่ยนแล้ว กรุณาโหลดค่าล่าสุด</p>}
              {update.isSuccess && update.variables?.operation === 'save' && <p role="status">บันทึกขาบัญชีใน Billing แล้ว</p>}
            </div>
          )}
          {!setup.sheet_exists && (
            <>
              {(!setup.approved || setup.issues.length > 0) && (
                <div className="biq-notice">
                  <strong>รอตรวจและอนุมัติการตั้งค่าบัญชีใน Odoo</strong>
                  {setup.issues.length > 0 && (
                    <ul className="mb-0 ps-4">{setup.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>
                  )}
                </div>
              )}
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {!setup.chart_ready && (
                  <>
                    <a href={setup.tb_url} target="_blank" rel="noopener noreferrer">อัปโหลด TB ผ่าน Odoo</a>
                    <a href={setup.standard_url} target="_blank" rel="noopener noreferrer">ใช้ผังมาตรฐานชลธีผ่าน Odoo</a>
                  </>
                )}
                <a href={setup.billing_url} target="_blank" rel="noopener noreferrer">ตรวจหรือแก้ขาบัญชีใน Billing</a>
                <Button variant="ghost" onClick={() => void setupQuery.refetch()}>โหลดการตั้งค่าล่าสุด</Button>
              </div>
              <div className="biq-upload-actions">
                {setup.sheet_pending || setup.drive_state === 'pending' ? (
                  <p role="status">{setup.sheet_pending ? 'Billing กำลังเตรียม Google Sheet' : 'Billing กำลังเตรียม Drive ของงวด'}</p>
                ) : (
                  <Button disabled={!setup.can_confirm || !!draft} isLoading={update.isPending}
                    onClick={() => update.mutate({
                      operation: setup.confirmed ? 'create' : 'confirm',
                      revision: setup.revision,
                    })}>
                    {setup.confirmed ? (setup.staged_upload_count ? 'สร้าง Google Sheet และซิงก์ไฟล์' : 'สร้าง Google Sheet เปล่า') : 'ยืนยันขาบัญชี'}
                  </Button>
                )}
              </div>
            </>
          )}
          {update.error && <p className="biq-notice biq-error" role="alert">{update.error.message}</p>}
        </div>
      )}
    </Card>
  )
}
