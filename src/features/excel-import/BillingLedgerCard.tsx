import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { billingIntakeRequest } from './billingIntakeApi'

type Ledger = { reviewed: number; reviewTotal: number; drafts: number; posted: number; revision: string }
type Operation = 'draft' | 'update' | 'post'
type Result = { created?: number; posted?: number; blocked?: number; issues?: [string, string][] }

export function BillingLedgerCard({ jobId, company, period, onChange }: {
  jobId: string
  company: string
  period: string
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
        method: 'POST',
        headers: { ...headers, 'X-Intake-Request': 'ledger' },
        data: { operation, revision },
      }, true),
    onSettled: async () => {
      setConfirmation(null)
      await Promise.all([ledger.refetch(), onChange()])
    },
  })
  const result = action.data
  const controlsDisabled = action.isPending || ledger.isFetching || !ledger.data || !!ledger.error

  async function confirmPost() {
    action.reset()
    const latest = await ledger.refetch()
    if (!latest.error && latest.data?.drafts) setConfirmation(latest.data)
  }

  return (
    <Card className="biq-card" header={<h2>สร้างร่างและลงบัญชี</h2>}>
      <p>ตรวจรายการใน Google Sheet และติ๊ก «ตรวจแล้ว» ที่แถวพร้อมลงบัญชี จากนั้นกดอ่านชีตเพื่อสร้าง Draft ของงวดนี้</p>
      {ledger.isPending && <p role="status">กำลังโหลดสถานะรายการบัญชี…</p>}
      {ledger.error && <p className="biq-notice biq-error" role="alert">{ledger.error.message}</p>}
      {!!ledger.data && (
        <p className="biq-notice" role="status">
          ตรวจแล้ว {ledger.data.reviewed} / {ledger.data.reviewTotal} รายการ · Draft รอ Post {ledger.data.drafts} รายการ · ลงบัญชีแล้ว {ledger.data.posted} รายการ
        </p>
      )}
      {confirmation ? (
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
      )}
      {action.error && <p className="biq-notice biq-error" role="alert">{action.error.message}</p>}
      {result && (
        <div className="biq-notice" role="status">
          {result.posted !== undefined ? `ลงบัญชีแล้ว ${result.posted} รายการ` : result.created !== undefined
            ? `สร้าง Draft แล้ว ${result.created} รายการ` : 'อ่านชีตและอัปเดตร่างแล้ว'}
          {!!result.blocked && ` · มี ${result.blocked} รายการที่ต้องแก้ไข`}
          {!!result.issues?.length && <ul className="mb-0">
            {result.issues.map(([reference, issue], index) => <li key={index}>{reference} — {issue}</li>)}
          </ul>}
        </div>
      )}
    </Card>
  )
}
