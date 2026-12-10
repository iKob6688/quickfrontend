import { useState, type FormEvent } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'

type Cell = string | number | boolean
type Column = { key: string; label: string; kind: 'text' | 'number' | 'date' }
type Entry = { id: number; filename: string; category: string; label: string; reviewed: boolean }
type Queue = { rows: Entry[]; next: number | null }
type Review = {
  revision: string
  fields: Column[]
  values: Record<string, Cell>
  issue: string
  source_text?: string
  reviewed: boolean
}

type Props = {
  jobId: string
  editable: boolean
  onChange: () => Promise<void>
}

async function reviewRequest<T>(jobId: string, path: string, data?: unknown): Promise<T> {
  const response = await fetch(`/api/th/v1/billing-intake/review${path}`, {
    method: data ? 'POST' : 'GET',
    headers: {
      'X-Intake-Job': jobId,
      ...(data ? { 'Content-Type': 'application/json', 'X-Intake-Request': 'review' } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) {
    throw new Error(result?.error ?? 'โหลดข้อมูลตรวจรายการไม่ได้')
  }
  return result
}

function ReviewForm({ jobId, entry, review, editable, refresh }: {
  jobId: string
  entry: Entry
  review: Review
  editable: boolean
  refresh: () => Promise<void>
}) {
  const [changes, setChanges] = useState<Record<string, Cell>>({})
  const [reviewed, setReviewed] = useState(review.reviewed)
  const save = useMutation({
    mutationFn: () => reviewRequest<Review>(jobId, `/${entry.id}`, {
      revision: review.revision, changes, reviewed,
    }),
    onSuccess: refresh,
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (editable && !save.isPending) save.mutate()
  }

  return (
    <form className="mt-4 grid gap-3" onSubmit={submit}>
      {review.issue && <p role="status">{review.issue}</p>}
      {review.source_text && (
        <details><summary>ข้อความจากเอกสารที่ OCR อ่านได้</summary>
          <pre className="max-h-60 whitespace-pre-wrap overflow-auto">{review.source_text}</pre>
        </details>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {review.fields.map(({ key, label, kind }) => (
          <label className="grid gap-1" key={key}>
            {label}
            <input
              className="form-control"
              type={kind}
              step={kind === 'number' ? 'any' : undefined}
              value={String(changes[key] ?? review.values[key] ?? '')}
              disabled={!editable || save.isPending}
              onChange={(event) => setChanges((current) => ({ ...current, [key]: event.target.value }))}
            />
          </label>
        ))}
      </div>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={reviewed} disabled={!editable || save.isPending}
          onChange={(event) => setReviewed(event.target.checked)} />
        ตรวจรายการนี้แล้ว
      </label>
      {editable && <Button type="submit" isLoading={save.isPending}>บันทึกรายการ</Button>}
      {save.error && <p role="alert">{save.error.message}</p>}
      {save.isSuccess && <p role="status">บันทึกลงชีตแล้ว รอ Billing อ่านผล</p>}
    </form>
  )
}

export function BillingReviewCard({ jobId, editable, onChange }: Props) {
  const [cursor, setCursor] = useState(0)
  const [active, setActive] = useState<Entry | null>(null)
  const queue = useQuery({
    queryKey: ['billing-review', jobId, cursor],
    queryFn: () => reviewRequest<Queue>(jobId, `?after=${cursor}`),
    retry: false,
    refetchInterval: 10_000,
  })
  const detail = useQuery({
    queryKey: ['billing-review', jobId, active?.id, 'detail'],
    enabled: !!active,
    queryFn: () => reviewRequest<Review>(jobId, `/${active!.id}`),
    retry: false,
  })

  async function refresh() {
    await Promise.all([detail.refetch(), queue.refetch(), onChange()])
  }

  return (
    <Card header={<h2 className="mb-0 text-sm font-medium">ตรวจรายการจากชีต</h2>}>
      {queue.isPending && <p role="status">กำลังโหลดรายการ OCR…</p>}
      {queue.error && <p role="alert">{queue.error.message}</p>}
      {queue.data?.rows.length === 0 && <p>ยังไม่มีรายการในชีตสำหรับงวดนี้</p>}
      {!!queue.data?.rows.length && (
        <div className="table-responsive">
          <table className="table table-hover align-middle text-sm">
            <thead><tr><th>เอกสาร</th><th>ประเภท</th><th>สถานะ</th><th>เปิดรายการ</th></tr></thead>
            <tbody>
              {queue.data.rows.map((entry) => (
                <tr key={entry.id}>
                  <td>{entry.label || entry.filename}</td>
                  <td>{entry.category}</td>
                  <td>{entry.reviewed ? 'ตรวจแล้ว' : 'รอตรวจ'}</td>
                  <td><Button size="sm" variant="ghost" onClick={() => setActive(entry)}>ตรวจรายการ</Button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {(cursor > 0 || queue.data?.next) && (
        <div className="flex gap-2">
          {cursor > 0 && <Button variant="ghost" onClick={() => { setActive(null); setCursor(0) }}>หน้าแรก</Button>}
          {!!queue.data?.next && <Button variant="ghost" onClick={() => {
            setActive(null)
            setCursor(queue.data!.next!)
          }}>หน้าถัดไป</Button>}
        </div>
      )}
      {active && detail.isFetching && !detail.data && <p role="status">กำลังอ่านแถวในชีต…</p>}
      {detail.error && <p role="alert">{detail.error.message}</p>}
      {active && detail.data && (
        <ReviewForm key={`${active.id}:${detail.data.revision}`} jobId={jobId}
          entry={active} review={detail.data} editable={editable} refresh={refresh} />
      )}
    </Card>
  )
}
