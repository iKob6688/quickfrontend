import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { billingIntakeRequest } from './billingIntakeApi'

type Cell = string | number | boolean
type Section = 'ocr' | 'accounting'
type Column = { key: string; label: string; kind: 'text' | 'number' | 'date'; section?: Section }
type Entry = { id: number; filename: string; category: string; label: string; reviewed: boolean }
type Queue = { rows: Entry[]; next: number | null }
type Review = {
  revision: string
  fields: Column[]
  values: Record<string, Cell>
  issue: string
  source_text?: string
  reviewed: boolean
  editable?: boolean
}

const categoryLabels: Record<string, string> = {
  purchase: 'ซื้อ',
  sale: 'ขาย',
  expense: 'ค่าใช้จ่าย',
  bank: 'ธนาคาร',
}

type Props = {
  jobId: string
  staff: boolean
  editable: boolean
  onChange: () => Promise<void>
}

function reviewRequest<T>(staff: boolean, jobId: string, path: string, data?: object): Promise<T> {
  return billingIntakeRequest<T>(`review${path}`, {
    method: data ? 'POST' : 'GET',
    headers: {
      'X-Intake-Job': jobId,
      ...(data ? { 'X-Intake-Request': 'review' } : {}),
    },
    data,
  }, staff)
}

function ReviewForm({ jobId, staff, entry, review, editable, refresh, reload, loading, section, setSection }: {
  jobId: string
  staff: boolean
  entry: Entry
  review: Review
  editable: boolean
  refresh: (updated: Review) => Promise<void>
  reload: () => void
  loading: boolean
  section: Section
  setSection: (section: Section) => void
}) {
  const [changes, setChanges] = useState<Record<string, Cell>>({})
  const [reviewed, setReviewed] = useState(review.reviewed)
  const dirty = Object.keys(changes).length > 0 || reviewed !== review.reviewed
  const save = useMutation({
    mutationFn: () => reviewRequest<Review>(staff, jobId, `/${entry.id}`, {
      revision: review.revision, changes, reviewed,
    }),
    onSuccess: (updated) => {
      setChanges({})
      setReviewed(updated.reviewed)
      return refresh(updated)
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (editable && dirty && !save.isPending && !loading) save.mutate()
  }

  const fields = review.fields.filter((field) => (field.section ?? 'ocr') === section)
  const groups = [
    { label: section === 'ocr' ? 'ข้อมูลเอกสาร' : 'ข้อมูลลงบัญชี', fields: fields.filter((field) => field.kind !== 'number') },
    { label: section === 'ocr' ? 'ยอดเงิน' : 'อัตราภาษี', fields: fields.filter((field) => field.kind === 'number') },
  ]

  return (
    <form className="biq-review-form" onSubmit={submit}>
      <div className="biq-review-actions">
        {review.fields.some((field) => field.section === 'accounting') && (
          <div className="biq-review-modes" role="group" aria-label="มุมมองรายการจากชีต">
            <Button type="button" size="sm" variant={section === 'ocr' ? 'primary' : 'ghost'}
              aria-pressed={section === 'ocr'} onClick={() => setSection('ocr')}>ตรวจ OCR</Button>
            <Button type="button" size="sm" variant={section === 'accounting' ? 'primary' : 'ghost'}
              aria-pressed={section === 'accounting'} onClick={() => setSection('accounting')}>ลงบัญชี</Button>
          </div>
        )}
        <Button type="button" size="sm" variant="ghost" disabled={save.isPending} isLoading={loading}
          onClick={() => {
            if (dirty && !window.confirm('โหลดข้อมูลจากชีตใหม่และละทิ้งการแก้ไขที่ยังไม่ได้บันทึกหรือไม่?')) return
            setChanges({})
            setReviewed(review.reviewed)
            save.reset()
            reload()
          }}>โหลดจากชีตล่าสุด</Button>
      </div>
      {review.issue && <p className="biq-notice" role="status">{review.issue}</p>}
      {section === 'ocr' && review.source_text && (
        <details className="biq-source">
          <summary>อ่านข้อความจาก OCR</summary>
          <pre>{review.source_text}</pre>
        </details>
      )}
      {groups.filter(({ fields }) => fields.length > 0).map(({ label, fields }) => (
        <fieldset className="biq-fieldset" key={label}>
          <legend>{label}</legend>
          {editable ? (
            <div className="biq-fields">
              {fields.map(({ key, label: fieldLabel, kind }) => (
                <label key={key}>
                  {fieldLabel}
                  <input
                    className="form-control"
                    type={kind === 'date' && review.values[key] && !/^\d{4}-\d{2}-\d{2}$/.test(String(review.values[key])) ? 'text' : kind}
                    step={kind === 'number' ? 'any' : undefined}
                    value={String(changes[key] ?? review.values[key] ?? '')}
                    disabled={save.isPending || loading}
                    onChange={(event) => setChanges((current) => ({ ...current, [key]: event.target.value }))}
                  />
                </label>
              ))}
            </div>
          ) : (
            <dl className="biq-fields">
              {fields.map(({ key, label: fieldLabel, kind }) => {
                const value = review.values[key]
                return (
                  <div key={key}>
                    <dt>{fieldLabel}</dt>
                    <dd>{typeof value === 'number' && kind === 'number'
                      ? value.toLocaleString('th-TH', { maximumFractionDigits: 8 })
                      : String(value ?? '').trim() || '—'}</dd>
                  </div>
                )
              })}
            </dl>
          )}
        </fieldset>
      ))}
      {editable && (
        <div className="biq-review-actions">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={reviewed} disabled={save.isPending || loading}
              onChange={(event) => setReviewed(event.target.checked)} />
            ตรวจรายการนี้แล้ว
          </label>
          <Button type="submit" disabled={!dirty || loading} isLoading={save.isPending}>บันทึกลงชีต</Button>
        </div>
      )}
      {save.error && <p className="biq-notice biq-error" role="alert">{save.error.message}</p>}
    </form>
  )
}

export function BillingReviewCard({ jobId, staff, editable, onChange }: Props) {
  const queryClient = useQueryClient()
  const [section, setSection] = useState<Section>('ocr')
  const [cursor, setCursor] = useState(0)
  const [savedId, setSavedId] = useState<number | null>(null)
  const detailTitle = useRef<HTMLHeadingElement>(null)
  const entryButton = useRef<HTMLButtonElement>(null)
  const [active, setActive] = useState<Entry | null>(null)
  const queue = useQuery({
    queryKey: ['billing-review', staff, jobId, cursor],
    queryFn: () => reviewRequest<Queue>(staff, jobId, `?after=${cursor}`),
    retry: false,
    refetchInterval: 10_000,
  })
  const detailKey = ['billing-review', staff, jobId, active?.id, 'detail']
  const detail = useQuery({
    queryKey: detailKey,
    enabled: !!active,
    queryFn: () => reviewRequest<Review>(staff, jobId, `/${active?.id}`),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })

  useEffect(() => {
    if (active) detailTitle.current?.focus()
  }, [active])

  async function refresh(updated: Review) {
    queryClient.setQueryData(detailKey, updated)
    setSavedId(active?.id ?? null)
    await Promise.all([queue.refetch(), onChange()])
  }

  const selected = queue.data?.rows.find((entry) => entry.id === active?.id) ?? active

  return (
    <Card className="biq-card" header={<h2>{editable ? 'ตรวจรายการจากชีต' : 'รายการที่ส่งแล้ว'}</h2>}>
      {queue.isPending && <p role="status">กำลังโหลดรายการ OCR…</p>}
      {queue.error && <p className="biq-notice biq-error" role="alert">{queue.error.message}</p>}
      {queue.data?.rows.length === 0 && <p className="biq-empty">รายการจะปรากฏหลังจาก OCR และซิงก์ชีตเสร็จ</p>}
      {!!queue.data?.rows.length && (
        <div className={`biq-review ${active ? 'biq-review-open' : ''}`}>
          <div className="biq-queue">
            <ul aria-label="รายการเอกสาร">
              {queue.data.rows.map((entry) => (
                <li key={entry.id}>
                  <button type="button" className="biq-entry" aria-pressed={active?.id === entry.id}
                    onClick={(event) => {
                      entryButton.current = event.currentTarget
                      setSavedId(null)
                      setActive(entry)
                    }}>
                    <i className="bi bi-file-earmark-text biq-file-icon" aria-hidden="true" />
                    <span className="biq-entry-name">
                      <strong>{entry.label || entry.filename}</strong>
                      <span>{categoryLabels[entry.category] ?? entry.category}</span>
                    </span>
                    <span className={`biq-pill ${entry.reviewed ? 'biq-pill-done' : 'biq-pill-wait'}`}>
                      {entry.reviewed ? 'ตรวจแล้ว' : 'รอตรวจ'}
                    </span>
                    <i className="bi bi-chevron-right" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            {(cursor > 0 || queue.data.next) && (
              <nav className="biq-pagination" aria-label="หน้าเอกสาร">
                {cursor > 0 && <Button variant="ghost" onClick={() => { setActive(null); setCursor(0) }}>หน้าแรก</Button>}
                {!!queue.data.next && <Button variant="ghost" onClick={() => {
                  if (!queue.data?.next) return
                  setActive(null)
                  setCursor(queue.data.next)
                }}>หน้าถัดไป</Button>}
              </nav>
            )}
          </div>

          {selected && (
            <section className="biq-detail" aria-label="รายละเอียดรายการ">
              <div className="biq-detail-heading">
                <h3 ref={detailTitle} tabIndex={-1}>{selected.label || selected.filename}</h3>
                <button type="button" className="biq-close" aria-label="ปิดรายละเอียด"
                  onClick={() => { setActive(null); entryButton.current?.focus() }}><i className="bi bi-x-lg" aria-hidden="true" /></button>
              </div>
              {detail.isFetching && !detail.data && <p role="status">กำลังอ่านแถวในชีต…</p>}
              {detail.error && <p className="biq-notice biq-error" role="alert">{detail.error.message}</p>}
              {savedId === selected.id && <p className="biq-notice" role="status">บันทึกลงชีตแล้ว ระบบจะซิงก์เข้า Billing อัตโนมัติ</p>}
              {detail.data && (
                <ReviewForm key={`${selected.id}:${detail.data.revision}`} jobId={jobId} staff={staff}
                  entry={selected} review={detail.data} editable={editable && detail.data.editable !== false}
                  refresh={refresh} reload={() => { setSavedId(null); void detail.refetch() }} loading={detail.isFetching}
                  section={section} setSection={setSection} />
              )}
            </section>
          )}
        </div>
      )}
    </Card>
  )
}
