import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'

type Setup = {
  rows: Array<{ category: string; label: string; journal: string; debit: string; credit: string }>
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

type Operation = 'confirm' | 'create'

async function accounting(jobId: string, data?: { operation: Operation; revision: string }): Promise<Setup> {
  const response = await fetch('/api/th/v1/billing-intake/accounting', {
    method: data ? 'POST' : 'GET',
    headers: {
      'X-Intake-Job': jobId,
      ...(data ? { 'X-Intake-Request': 'accounting', 'Content-Type': 'application/json' } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !Array.isArray(result?.rows)) {
    throw new Error(result?.error ?? 'โหลดการตั้งค่าขาบัญชีไม่ได้')
  }
  return result
}

export function BillingAccountingCard({ jobId, onChange }: { jobId: string; onChange: () => Promise<void> }) {
  const queryClient = useQueryClient()
  const queryKey = ['billing-accounting', jobId]
  const setupQuery = useQuery({
    queryKey,
    queryFn: () => accounting(jobId),
    retry: false,
    refetchInterval: (query) => query.state.data?.sheet_pending ? 5_000 : false,
  })
  const update = useMutation({
    mutationFn: ({ operation, revision }: { operation: Operation; revision: string }) => (
      accounting(jobId, { operation, revision })
    ),
    onSuccess: async (setup) => {
      queryClient.setQueryData(queryKey, setup)
      await onChange()
    },
    onError: async () => {
      await setupQuery.refetch()
    },
  })
  const setup = setupQuery.data

  return (
    <Card className="biq-card" header={<h2>ตั้งค่าขาบัญชี</h2>}>
      {setupQuery.isPending && <p role="status">กำลังอ่านการตั้งค่าจาก Billing…</p>}
      {setupQuery.error && <p className="biq-notice biq-error" role="alert">{setupQuery.error.message}</p>}
      {setup && (
        <div className="biq-upload">
          {setup.sheet_exists ? (
            <p className="biq-notice">งวดนี้มี Google Sheet แล้ว</p>
          ) : (
            <p>ตรวจ Journal เดบิต และเครดิตของงวดนี้ ก่อนยืนยันเพื่อสร้าง Google Sheet</p>
          )}
          <div className="table-responsive">
            <table className="table align-middle text-sm mb-0">
              <thead><tr><th scope="col">ประเภท</th><th scope="col">Journal</th><th scope="col">เดบิต</th><th scope="col">เครดิต</th></tr></thead>
              <tbody>{setup.rows.map((row) => (
                <tr key={row.category}>
                  <th scope="row">{row.label}</th>
                  <td>{row.journal || 'ยังไม่ระบุ'}</td>
                  <td>{row.debit || 'ยังไม่ระบุ'}</td>
                  <td>{row.credit || 'ยังไม่ระบุ'}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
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
                {setup.sheet_pending ? <p role="status">Billing กำลังเตรียม Google Sheet</p> : (
                  <Button disabled={!setup.can_confirm} isLoading={update.isPending}
                    onClick={() => update.mutate({
                      operation: setup.confirmed ? 'create' : 'confirm',
                      revision: setup.revision,
                    })}>
                    {setup.confirmed ? 'สร้าง Google Sheet' : 'ยืนยันขาบัญชี'}
                  </Button>
                )}
              </div>
              {update.error && <p className="biq-notice biq-error" role="alert">{update.error.message}</p>}
            </>
          )}
        </div>
      )}
    </Card>
  )
}
