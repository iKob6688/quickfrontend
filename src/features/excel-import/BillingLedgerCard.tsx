import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { billingIntakeRequest } from './billingIntakeApi'

type Ledger = { reviewed: number; reviewTotal: number; drafts: number; posted: number; revision?: string; can_manage?: boolean }
type Operation = 'sync' | 'draft' | 'update' | 'post'
type Result = { reviewed?: number; reviewTotal?: number; created?: number; posted?: number; blocked?: number; issues?: { id: number; label: string; message: string }[]; message?: string }

export function BillingLedgerCard({ jobId, company, period, sheetUrl, onChange }: {
  jobId: string
  company: string
  period: string
  sheetUrl?: string | false
  onChange: () => Promise<void>
}) {
  const [confirmation, setConfirmation] = useState<Ledger | null>(null)
  const headers = { 'X-Intake-Job': jobId }
  const ledger = useQuery({
    queryKey: ['billing-ledger', jobId],
    queryFn: () => billingIntakeRequest<Ledger>('ledger', { headers }, true),
    retry: false,
  })
  const action = useMutation({
    mutationFn: ({ operation, revision }: { operation: Operation; revision?: string }) =>
      billingIntakeRequest<Result>('ledger', {
        method: 'POST', timeout: 110_000,
        headers: { ...headers, 'X-Intake-Request': 'ledger' },
        data: { operation, revision },
      }, true),
    onSettled: async () => {
      setConfirmation(null)
      await Promise.all([ledger.refetch(), onChange()])
    },
  })
  const result = action.data
  const canManage = Boolean(ledger.data && ledger.data.can_manage !== false)
  const controlsDisabled = action.isPending || ledger.isFetching || !ledger.data || !!ledger.error

  async function confirmPost() {
    action.reset()
    const latest = await ledger.refetch()
    if (!latest.error && latest.data?.drafts) setConfirmation(latest.data)
  }

  return (
    <Card className="biq-card" header={<h2>สร้างร่างและลงบัญชี</h2>}>
      {canManage && <p>ยืนยันรายการจาก React หรือในแท็บ Review แล้วซิงก์สถานะล่าสุดก่อนสร้าง Draft</p>}
      {ledger.isPending && <p role="status">กำลังโหลดสถานะรายการบัญชี…</p>}
      {ledger.error && <p className="biq-notice biq-error" role="alert">{ledger.error.message}</p>}
      {!!ledger.data && (
        <p className="biq-notice" role="status">
          ตรวจแล้ว {ledger.data.reviewed} / {ledger.data.reviewTotal} รายการ · Draft รอ Post {ledger.data.drafts} รายการ · ลงบัญชีแล้ว {ledger.data.posted} รายการ
        </p>
      )}
      {canManage && (
        <p><a href="#billing-sheet-review-title" onClick={(event) => {
          const title = document.getElementById('billing-sheet-review-title')
          if (!title) return
          event.preventDefault()
          title.focus({ preventScroll: true })
          title.scrollIntoView({ block: 'start' })
        }}>ไปที่ Review ในหน้า React</a></p>
      )}
      {canManage && (confirmation ? (
        <div className="biq-handoff">
          <p>ยืนยัน Post ร่าง {confirmation.drafts} รายการของ <strong>{company}</strong> งวด <strong>{period}</strong> เข้า GL</p>
          <div className="biq-review-modes">
            <Button variant="ghost" disabled={action.isPending} onClick={() => setConfirmation(null)}>ยกเลิก</Button>
            <Button isLoading={action.isPending}
              onClick={() => action.mutate({ operation: 'post', revision: confirmation.revision })}>ยืนยัน Post เข้า GL</Button>
          </div>
        </div>
      ) : (
        <div className="biq-review-actions">
          {sheetUrl && <a className="btn btn-outline-secondary" href={sheetUrl} target="_blank" rel="noopener noreferrer">เปิด Google Sheet Review</a>}
          <Button variant="secondary" disabled={controlsDisabled} isLoading={action.isPending && action.variables?.operation === 'sync'}
            onClick={() => action.mutate({ operation: 'sync' })}>ซิงก์ Review จากชีต</Button>
          <Button disabled={controlsDisabled} isLoading={action.isPending && action.variables?.operation === 'draft'}
            onClick={() => action.mutate({ operation: 'draft' })}>อ่านชีตและสร้าง Draft</Button>
          <Button variant="secondary" disabled={controlsDisabled || !ledger.data?.drafts}
            isLoading={action.isPending && action.variables?.operation === 'update'}
            onClick={() => action.mutate({ operation: 'update' })}>อัปเดต Draft จากชีต</Button>
          <Button variant="secondary" disabled={controlsDisabled || !ledger.data?.drafts}
            onClick={() => void confirmPost()}>Post เข้า GL</Button>
          <Button variant="ghost" disabled={action.isPending || ledger.isFetching}
            onClick={() => void ledger.refetch()}>อัปเดตสถานะ</Button>
        </div>
      ))}
      {ledger.data?.can_manage === false && <p className="mb-0">คุณมีสิทธิ์ดูสถานะการลงบัญชีของงวดนี้</p>}
      {action.error && <p className="biq-notice biq-error" role="alert">{action.error.message}</p>}
      {result && (
        <div className="biq-notice" role="status">
          {result.message ?? (result.reviewed !== undefined ? `ซิงก์ Review แล้ว · ตรวจแล้ว ${result.reviewed} / ${result.reviewTotal} รายการ`
            : result.posted !== undefined ? `ลงบัญชีแล้ว ${result.posted} รายการ` : result.created !== undefined
              ? `สร้าง Draft แล้ว ${result.created} รายการ` : 'อ่านชีตและอัปเดตร่างแล้ว')}
          {!!result.blocked && ` · มี ${result.blocked} รายการที่ต้องแก้ไข`}
          {!!result.issues?.length && <ul className="mb-0">
            {result.issues.map(({ id, label, message }) => <li key={id}>
              <button type="button" className="btn btn-link p-0 text-start" onClick={() => window.dispatchEvent(new CustomEvent('billing-review-entry', { detail: { id } }))}>
                {label} — {message} (เปิดกรอกข้อมูลใน Review)
              </button>
            </li>)}
          </ul>}
        </div>
      )}
      {canManage && <p className="mb-0">การยืนยัน Review บันทึกว่าได้ตรวจแถวแล้ว ระบบจะสร้าง Draft เฉพาะแถวที่มีวันที่ คู่ค้า บัญชี และข้อมูลภาษีครบ หากสร้างไม่ได้ให้แก้แถวที่แจ้งใน Review แล้วกดสร้าง Draft อีกครั้ง</p>}
    </Card>
  )
}
