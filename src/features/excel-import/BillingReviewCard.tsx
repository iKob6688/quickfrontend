import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { billingIntakeRequest, saveBillingTrainingTemplate, type TrainingAccountRule, type TrainingOptions } from './billingIntakeApi'

type Cell = string | number | boolean
type Section = 'ocr' | 'accounting' | 'training'
type Column = { key: string; label: string; kind: 'text' | 'number' | 'date' | 'checkbox'; section?: Section }
type Entry = { id: number; filename: string; category: string; label: string; reviewed: boolean; selectable?: boolean }
type Representative = { id: number; label: string; filename: string; category: string; document_type: string; preview_url: string; source_url: string; date: string; partner: string; account: string; journal_code: string; entry_kind: string }
type Queue = { rows: Entry[]; next: number | null; representatives?: Representative[] }
type BulkReview = { scope: 'period' } | { scope: 'selected'; ids: number[] }
type BulkResult = { updated: number; unchanged: number; issues: { id: number; label: string; message: string }[] }
type Review = {
  revision: string
  fields: Column[]
  values: Record<string, Cell>
  issue: string
  source_text?: string
  detail_count?: number
  details_revision?: string
  details_editable?: boolean
  details?: Record<string, Cell | null>[]
  reviewed: boolean
  editable?: boolean
}
const detailLabels = {
  description: 'รายการ', account_code: 'บัญชี', quantity: 'จำนวน', unit_price: 'ราคาต่อหน่วย',
  tax_code: 'VAT', wht_code: 'หัก ณ ที่จ่าย', debit: 'เดบิต', credit: 'เครดิต',
}

type SourcePreview = { preview_url: string; source_url: string; filename: string; page_start: number; page_end: number }

function previewDate(value: Cell | undefined) {
  if (typeof value === 'number' && value >= 1 && value < 100000) {
    return new Date(Date.UTC(1899, 11, 30) + Math.floor(value) * 86400000).toISOString().slice(0, 10)
  }
  const text = String(value ?? '').trim()
  const match = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(text)
  if (!match) return text
  const [, day, month, rawYear] = match
  const year = Number(rawYear) - (Number(rawYear) >= 2400 ? 543 : 0)
  const iso = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  const date = new Date(iso)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : text
}

const bookingKinds = (category: string) => [
  { value: 'invoice', label: category === 'sale' ? 'ขายเชื่อ (Invoice)' : 'ซื้อเชื่อ (Vendor Bill)' },
  { value: 'cash_invoice', label: category === 'sale' ? 'ขายสด (Post + Payment)' : 'ซื้อสด (Post + Payment)' },
  { value: 'receipt', label: category === 'sale' ? 'ใบเสร็จขายสด' : 'ใบเสร็จซื้อสด' },
  { value: 'refund', label: 'ใบลดหนี้' },
  ...(category === 'expense' ? [{ value: 'entry', label: 'บันทึกค่าใช้จ่ายทั่วไป' }] : []),
]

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
  trainingMode?: boolean
  onChange: () => Promise<void>
}

function reviewRequest<T>(staff: boolean, jobId: string, path: string, data?: object, signal?: AbortSignal): Promise<T> {
  return billingIntakeRequest<T>(`review${path}`, {
    method: data ? 'POST' : 'GET',
    signal,
    ...(staff && path === '/bulk' ? { timeout: 110_000 } : {}),
    headers: {
      'X-Intake-Job': jobId,
      ...(data ? { 'X-Intake-Request': 'review' } : {}),
    },
    data,
  }, staff)
}

function ReviewForm({ jobId, staff, entry, review, editable, refresh, reload, loading, section, setSection, onDirtyChange }: {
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
  onDirtyChange: (dirty: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [changes, setChanges] = useState<Record<string, Cell>>({})
  const [detailChanges, setDetailChanges] = useState<Record<string, Record<string, string>>>({})
  const detailsDirty = Object.keys(detailChanges).length > 0
  const [reviewedOverride, setReviewedOverride] = useState<boolean | null>(null)
  const reviewed = reviewedOverride ?? review.reviewed
  const showTraining = section === 'training'
  const [templateJournal, setTemplateJournal] = useState<string | null>(null)
  const [templateAccount, setTemplateAccount] = useState<number | null>(null)
  const [templateOffset, setTemplateOffset] = useState<number | null>(null)
  const [accountRulesOverride, setAccountRules] = useState<TrainingAccountRule[] | null>(null)
  const [templateName, setTemplateName] = useState<string | null>(null)
  const [numberGuidance, setNumberGuidance] = useState('')
  const [extractionGuidance, setExtractionGuidance] = useState('')
  const baseValue = (key: string) => {
    const value = changes[key] ?? review.values[key]
    return review.fields.some((field) => field.key === key && field.kind === 'date')
      ? previewDate(value) : String(value ?? '')
  }
  const dirty = Object.keys(changes).length > 0 || reviewed !== review.reviewed
  useEffect(() => {
    onDirtyChange(dirty || detailsDirty)
    return () => onDirtyChange(false)
  }, [dirty, detailsDirty, onDirtyChange])
  const save = useMutation({
    mutationFn: () => reviewRequest<Review>(staff, jobId, `/${entry.id}`, {
      revision: review.revision, changes, reviewed,
    }),
    onSuccess: (updated) => {
      setChanges({})
      setReviewedOverride(null)
      return refresh(updated)
    },
  })
  const saveDetails = useMutation({
    mutationFn: () => reviewRequest<Review>(staff, jobId, `/${entry.id}`, {
      revision: review.revision, details_revision: review.details_revision, details_changes: detailChanges,
    }),
    onSuccess: (updated) => {
      setDetailChanges({})
      return refresh(updated)
    },
  })
  const templateCategory = entry.category
  const [templateKindOverride, setTemplateKind] = useState<string | null>(null)
  const templateKind = templateKindOverride ?? (baseValue('entry_kind') || 'invoice')
  const journal = templateJournal ?? baseValue('journal_code')
  const name = templateName ?? `${baseValue('counterparty_name') || 'คู่ค้า'} — ${categoryLabels[entry.category] ?? entry.category}`.slice(0, 120)
  const journalType = templateKind === 'entry' ? 'general' : templateCategory === 'sale' ? 'sale' : 'purchase'
  const trainingOptions = useQuery({
    queryKey: ['billing-training-options', staff, jobId],
    queryFn: ({ signal }) => billingIntakeRequest<TrainingOptions>('training', { headers: { 'X-Intake-Job': jobId }, signal }, staff),
    enabled: showTraining,
    retry: false,
  })
  const accountRules = accountRulesOverride ?? trainingOptions.data?.templates.find(
    (item) => item.name === name.trim() && item.category === templateCategory,
  )?.detail_account_rules ?? []
  const updateAccountRule = (index: number, values: Partial<TrainingAccountRule>) => {
    setAccountRules(accountRules.map((rule, position) => position === index ? { ...rule, ...values } : rule))
  }
  const train = useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      if (dirty) await save.mutateAsync()
      return saveBillingTrainingTemplate(jobId, data, staff)
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['billing-training-options', staff, jobId] })
    },
  })
  const sourcePreview = useQuery({
    queryKey: ['billing-review-preview', staff, jobId, entry.id],
    queryFn: ({ signal }) => billingIntakeRequest<SourcePreview>(`review-preview/${entry.id}`, { headers: { 'X-Intake-Job': jobId }, signal }, staff),
    enabled: true,
    retry: false,
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (editable && !detailsDirty && dirty && !saveDetails.isPending && !save.isPending && !train.isPending && !loading) save.mutate()
  }

  const busy = saveDetails.isPending || save.isPending || train.isPending || loading
  const supportsTraining = ['sale', 'purchase', 'expense'].includes(entry.category)
  const mainAccount = templateAccount ?? trainingOptions.data?.accounts.find((item) => item.code === baseValue('account_code').split(' | ')[0])?.id
  const offsetAccount = templateOffset ?? trainingOptions.data?.accounts.find((item) => item.code === baseValue('offset_code').split(' | ')[0])?.id
  const accountsReady = Boolean(mainAccount && offsetAccount && mainAccount !== offsetAccount)
  const reviewNextStep = save.isPending ? 'กำลังบันทึกลง Google Sheet…'
    : train.isPending ? 'กำลังบันทึกต้นแบบ OCR…'
    : loading ? 'กำลังโหลดข้อมูลล่าสุดจาก Google Sheet…'
      : dirty ? 'ตรวจค่าที่แก้แล้วกดบันทึกลงชีต'
        : save.isSuccess ? (supportsTraining && editable
          ? 'บันทึกลงชีตแล้ว เปิดตั้งต้นแบบ OCR หรือเลือกเอกสารแถวถัดไปได้เลย'
          : 'บันทึกลงชีตแล้ว เลือกเอกสารแถวถัดไปได้เลย')
          : editable ? 'เทียบข้อมูลกับต้นฉบับ แก้ช่องที่จำเป็น แล้วบันทึกลงชีต'
            : 'เปิดดูข้อมูลที่บันทึกในชีต หรือเลือกเอกสารแถวถัดไป'
  const fields = review.fields.filter((field) => (field.section ?? 'ocr') === (showTraining ? 'ocr' : section))
  const validJournal = trainingOptions.data?.journals.some((item) => item.type === journalType && item.code === journal)
  const missingTemplateFields = [
    !/^\d{4}-\d{2}-\d{2}$/.test(baseValue('date')) && 'วันที่เอกสาร',
    templateKind !== 'entry' && !baseValue('counterparty_name').trim() && !/^\d{13}$/.test(baseValue('counterparty_tax_id').replace(/\D/g, '')) && 'ชื่อหรือเลขภาษีคู่ค้า',
    !name.trim() && 'ชื่อต้นแบบ',
    !validJournal && 'Journal',
    !accountsReady && 'บัญชีเดบิตและเครดิต',
  ].filter(Boolean)
  const groups = [
    { label: section !== 'accounting' ? 'ข้อมูลเอกสาร' : 'ข้อมูลลงบัญชี', fields: fields.filter((field) => field.kind !== 'number') },
    { label: section !== 'accounting' ? 'ยอดเงิน' : 'อัตราภาษี', fields: fields.filter((field) => field.kind === 'number') },
  ]

  return (
    <form className="biq-review-form" onSubmit={submit}>
      <div className="biq-review-actions">
        <div className="biq-review-modes" role="group" aria-label="งานสำหรับเอกสารนี้">
          <Button type="button" size="sm" disabled={busy} variant={section === 'ocr' ? 'primary' : 'ghost'}
            aria-pressed={section === 'ocr'} onClick={() => setSection('ocr')}>ตรวจข้อมูล OCR</Button>
          {review.fields.some((field) => field.section === 'accounting') &&
            <Button type="button" size="sm" disabled={busy} variant={section === 'accounting' ? 'primary' : 'ghost'}
              aria-pressed={section === 'accounting'} onClick={() => setSection('accounting')}>ลงบัญชี</Button>}
          {editable && supportsTraining &&
            <Button type="button" size="sm" disabled={busy} variant={showTraining ? 'primary' : 'ghost'}
              aria-pressed={showTraining} onClick={() => setSection('training')}>สร้างต้นแบบ OCR</Button>}
        </div>
        <Button type="button" size="sm" variant="ghost" disabled={busy} isLoading={loading}
          onClick={() => {
            if ((dirty || detailsDirty) && !window.confirm('โหลดข้อมูลจากชีตใหม่และละทิ้งการแก้ไขที่ยังไม่ได้บันทึกหรือไม่?')) return
            setChanges({})
            setDetailChanges({})
            setReviewedOverride(null)
            save.reset()
            reload()
          }}>โหลดจากชีตล่าสุด</Button>
      </div>
      {review.issue && <p className="biq-notice" role="status">{review.issue}</p>}
      <div className="biq-review-workspace">
        <div className="biq-review-original">
          {sourcePreview.isPending && <p role="status">กำลังโหลดต้นฉบับ…</p>}
          {sourcePreview.data?.preview_url && (
            <section className="biq-source-preview" aria-label="ตัวอย่างเอกสารต้นฉบับ">
              <div className="biq-source-preview-heading">
                <strong>ต้นฉบับ · หน้า {sourcePreview.data.page_start ?? 1}{sourcePreview.data.page_end && sourcePreview.data.page_end !== sourcePreview.data.page_start ? `–${sourcePreview.data.page_end}` : ''}</strong>
                <a href={sourcePreview.data.source_url} target="_blank" rel="noopener noreferrer">เปิดไฟล์ต้นฉบับ</a>
              </div>
              <iframe src={sourcePreview.data.preview_url} title={`ต้นฉบับ ${entry.filename}`} loading="lazy" />
            </section>
          )}
          {sourcePreview.error && <p className="biq-notice biq-error" role="alert">โหลดภาพต้นฉบับไม่ได้: {sourcePreview.error.message}</p>}
          {section !== 'accounting' && !review.source_text && (
            <p className="biq-notice" role="status">หน้านี้ไม่มีข้อความ OCR ให้แสดง เทียบต้นฉบับแล้วกรอกข้อมูลในแบบฟอร์มได้เลย</p>
          )}
          {section !== 'accounting' && review.source_text && (
            <details className="biq-source">
              <summary>อ่านข้อความจาก OCR</summary>
              <pre>{review.source_text}</pre>
            </details>
          )}
        </div>
        <div className="biq-review-data">
          {groups.filter(({ fields }) => fields.length > 0).map(({ label, fields }) => (
            <fieldset className="biq-fieldset" key={label}>
              <legend>{label}</legend>
              {editable ? (
                <div className="biq-fields">
                  {fields.map(({ key, label: fieldLabel, kind }) => (
                    <label key={key}>
                      {fieldLabel}
                      {kind === 'checkbox' ? (
                        <input className="ms-2" type="checkbox" checked={Boolean(changes[key] ?? review.values[key])}
                          disabled={busy || detailsDirty}
                          onChange={(event) => setChanges((current) => ({ ...current, [key]: event.target.checked }))} />
                      ) : key === 'entry_kind' ? (
                        <select className="form-control" value={String(changes[key] ?? review.values[key] ?? 'invoice') || 'invoice'}
                          disabled={busy || detailsDirty}
                          onChange={(event) => setChanges((current) => ({ ...current, [key]: event.target.value }))}>
                          {bookingKinds(entry.category).map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                        </select>
                      ) : <input
                        className="form-control"
                        type={kind === 'date' && previewDate(review.values[key]) && !/^\d{4}-\d{2}-\d{2}$/.test(previewDate(review.values[key])) ? 'text' : kind}
                        step={kind === 'number' ? 'any' : undefined}
                        placeholder={section !== 'accounting' ? 'อ่านไม่พบ' : undefined}
                        value={baseValue(key)}
                        disabled={busy || detailsDirty}
                        onChange={(event) => setChanges((current) => ({ ...current, [key]: event.target.value }))}
                      />}
                      {key === 'existing_move_name' && <small>เลข Invoice/Bill จาก SO, PO หรือ POS ใน Odoo</small>}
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
                        <dd>{kind === 'checkbox' ? (value ? 'ใช่' : 'ยังไม่ยืนยัน') : typeof value === 'number' && kind === 'number'
                          ? value.toLocaleString('th-TH', { maximumFractionDigits: 8 })
                          : String(value ?? '').trim() || 'อ่านไม่พบ'}</dd>
                      </div>
                    )
                  })}
                </dl>
              )}
            </fieldset>
          ))}
          {staff && section === 'accounting' && !!review.details?.length && (
            <section aria-label="รายละเอียดขาบัญชีที่ซิงก์แล้ว" className="biq-detail-lines">
              <h4>รายละเอียดขาบัญชี ({review.detail_count ?? review.details.length})</h4>
              <p>{review.details_editable ? 'บันทึกขาบัญชีก่อนยืนยันตรวจรายการ' : 'รายการนี้เปิดดูขาบัญชีได้'}</p>
              <div className="biq-detail-table">
                <table className="table table-sm">
                  <thead><tr>{Object.values(detailLabels).map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
                  <tbody>{review.details.map((row, index) => {
                    const lineKey = String(row.line_key ?? '')
                    return <tr key={lineKey || index}>{Object.keys(detailLabels).map((key) => {
                      const original = String(row[key] ?? '')
                      return <td key={key}>{review.details_editable && lineKey && !original.startsWith('=')
                        ? <input className="form-control form-control-sm" aria-label={`${detailLabels[key as keyof typeof detailLabels]} บรรทัด ${index + 1}`}
                            disabled={busy || dirty} value={detailChanges[lineKey]?.[key] ?? original}
                            onChange={(event) => {
                              const value = event.target.value
                              setDetailChanges((current) => {
                                const next = { ...current }
                                const fields = { ...current[lineKey], [key]: value }
                                if (value === original) delete fields[key]
                                if (Object.keys(fields).length) next[lineKey] = fields
                                else delete next[lineKey]
                                return next
                              })
                            }} />
                        : original || '—'}</td>
                    })}</tr>
                  })}</tbody>
                </table>
              </div>
              {review.details_editable && <Button type="button" disabled={!detailsDirty || busy || dirty}
                isLoading={saveDetails.isPending} onClick={() => saveDetails.mutate()}>บันทึกขาบัญชี</Button>}
              {dirty && detailsDirty && <small role="status">บันทึกหรือยกเลิกการแก้ส่วนหนึ่งก่อนบันทึกอีกส่วน</small>}
              {saveDetails.error && <p className="biq-error" role="alert">{saveDetails.error.message}</p>}
              {(review.detail_count ?? 0) > review.details.length &&
                <small>แสดง {review.details.length} บรรทัดแรก เปิดชีตเพื่อดูรายการทั้งหมด</small>}
            </section>
          )}
          {editable && !showTraining && (
            <div className="biq-review-actions">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={reviewed} disabled={busy || detailsDirty}
                  onChange={(event) => setReviewedOverride(event.target.checked)} />
                ตรวจรายการนี้แล้ว
              </label>
              <Button type="submit" disabled={!dirty || busy || detailsDirty} isLoading={save.isPending}>บันทึกลงชีต</Button>
            </div>
          )}
          {(!showTraining || busy) && <p className="biq-notice" role="status">{reviewNextStep}</p>}
          {save.error && <p className="biq-notice biq-error" role="alert">{save.error.message}</p>}
          {editable && supportsTraining && showTraining && (
            <section className="biq-training">
                <div className="biq-training-form">
                  <h4>กฎการอ่านและลงบัญชี</h4>
                  <p>ประเภทเอกสารที่อัปโหลด · {categoryLabels[templateCategory] ?? templateCategory}</p>
                  <label>วิธีลงบัญชี<select className="form-select" disabled={busy} value={templateKind} onChange={(event) => {
                    if ((event.target.value === 'entry') !== (templateKind === 'entry')) setTemplateJournal('')
                    setTemplateKind(event.target.value)
                  }}>
                    {bookingKinds(templateCategory).map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                  </select></label>
                  <p>ค่าที่ตรวจด้านบนจะใช้เป็นตัวอย่างสำหรับเอกสารรูปแบบเดียวกัน</p>
                  <dl className="biq-training-examples" aria-label="ตัวอย่างข้อมูลที่จะใช้สอน OCR">
                    {[
                      ['เลขที่เอกสาร', 'number'], ['วันที่', 'date'], ['ชื่อคู่ค้า', 'counterparty_name'],
                      ['เลขภาษีคู่ค้า', 'counterparty_tax_id'], ['ยอดก่อน VAT', 'untaxed'], ['VAT', 'vat'],
                    ].map(([label, key]) => <div key={key}><dt>{label}</dt><dd>{baseValue(key) || 'ยังไม่มีข้อมูล'}</dd></div>)}
                  </dl>
                  {trainingOptions.isPending && <p role="status">กำลังโหลด Journal และผังบัญชีบริษัท…</p>}
                  {trainingOptions.error && <div role="alert">
                    <p className="biq-error">{trainingOptions.error.message}</p>
                    <Button type="button" size="sm" variant="secondary" onClick={() => void trainingOptions.refetch()}>ลองโหลด Journal และบัญชีอีกครั้ง</Button>
                  </div>}
                  {trainingOptions.data && !!missingTemplateFields.length && <p className="biq-notice" role="status">
                    ก่อนยืนยัน กรุณาระบุ {missingTemplateFields.join(' · ')}
                  </p>}
                  <label>ชื่อต้นแบบ<input className="form-control" disabled={busy} value={name} maxLength={120} onChange={(event) => setTemplateName(event.target.value)} /></label>
                  <label>ตำแหน่งเลขที่เอกสาร<input className="form-control" disabled={busy} value={numberGuidance} maxLength={500} placeholder="เช่น เลขที่พิมพ์ในกรอบเดียวกับวันที่" onChange={(event) => setNumberGuidance(event.target.value)} /></label>
                  <label>คำแนะนำการอ่านเอกสาร<textarea className="form-control" disabled={busy} rows={2} maxLength={2000} value={extractionGuidance} onChange={(event) => setExtractionGuidance(event.target.value)} placeholder="เช่น อ่านวันที่บนหัวใบกำกับ ไม่ใช้วันที่ส่งสินค้า" /></label>
                  <label>Journal<select className="form-select" disabled={busy} value={validJournal ? journal : ''} onChange={(event) => setTemplateJournal(event.target.value)}>
                    <option value="">เลือก Journal</option>{trainingOptions.data?.journals.filter((item) => item.type === journalType).map((item) => <option key={item.code} value={item.code}>{item.label}</option>)}
                  </select></label>
                  <label>บัญชีหลัก ({templateCategory === 'sale' ? 'เครดิต' : 'เดบิต'})<select className="form-select" disabled={busy} value={templateAccount ?? trainingOptions.data?.accounts.find((item) => item.code === baseValue('account_code').split(' | ')[0])?.id ?? ''} onChange={(event) => setTemplateAccount(Number(event.target.value))}>
                    <option value="">เลือกบัญชีหลัก</option>{trainingOptions.data?.accounts.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </select></label>
                  <label>บัญชีคู่รายการ ({templateCategory === 'sale' ? 'เดบิต' : 'เครดิต'})<select className="form-select" disabled={busy} value={templateOffset ?? trainingOptions.data?.accounts.find((item) => item.code === baseValue('offset_code').split(' | ')[0])?.id ?? ''} onChange={(event) => setTemplateOffset(Number(event.target.value))}>
                    <option value="">เลือกบัญชีคู่รายการ</option>{trainingOptions.data?.accounts.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                  </select></label>
                  <fieldset>
                    <legend>ขาบัญชีตามบรรทัด OCR</legend>
                    <p>ใช้ข้อความจากบรรทัดที่อ่านได้เป็นเงื่อนไขเลือกบัญชีในงวดถัดไป</p>
                    {accountRules.map((rule, index) => (
                      <div className="biq-review-actions" key={index}>
                        <label>คำอธิบายบรรทัด<input className="form-control" disabled={busy} maxLength={500}
                          value={rule.description} onChange={(event) => updateAccountRule(index, { description: event.target.value })} /></label>
                        {templateKind === 'entry' && <label>ฝั่งบัญชี<select className="form-select" disabled={busy}
                          value={rule.side} onChange={(event) => updateAccountRule(index, { side: event.target.value === 'credit' ? 'credit' : 'debit' })}>
                          <option value="debit">เดบิต</option><option value="credit">เครดิต</option>
                        </select></label>}
                        <label>บัญชี<select className="form-select" disabled={busy} value={rule.account_id || ''}
                          onChange={(event) => updateAccountRule(index, { account_id: Number(event.target.value) })}>
                          <option value="">เลือกบัญชี</option>
                          {trainingOptions.data?.accounts.map((account) => <option key={account.id} value={account.id}>{account.label}</option>)}
                        </select></label>
                        <Button type="button" variant="ghost" disabled={busy}
                          onClick={() => setAccountRules(accountRules.filter((_, position) => position !== index))}>ลบขานี้</Button>
                      </div>
                    ))}
                    <Button type="button" variant="secondary" disabled={busy || accountRules.length >= 200}
                      onClick={() => setAccountRules([...accountRules, { description: '', side: templateKind === 'entry' ? 'debit' : 'item', account_id: 0 }])}>เพิ่มขาบัญชี</Button>
                  </fieldset>
                  <div className="biq-review-actions">
                    <Button type="button" variant="ghost" disabled={busy} onClick={() => { setSection('ocr'); train.reset() }}>ยกเลิก</Button>
                    <Button type="button" disabled={!trainingOptions.data || missingTemplateFields.length > 0 || busy || detailsDirty || accountRules.some((rule) => !rule.description.trim() || !rule.account_id)}
                      isLoading={train.isPending} onClick={() => train.mutate({
                        name: name.trim(), category: templateCategory,
                        partner_tax_id: baseValue('counterparty_tax_id'), partner_name: baseValue('counterparty_name'),
                        number_guidance: numberGuidance, extraction_guidance: extractionGuidance,
                        field_examples: {
                          document_number: baseValue('number'),
                          document_date: baseValue('date'),
                          counterparty_tax_id: baseValue('counterparty_tax_id'),
                          counterparty_name: baseValue('counterparty_name'),
                          amount_untaxed: baseValue('untaxed'),
                          vat_amount: baseValue('vat'),
                          total_amount: baseValue('total'),
                        },
                        journal_code: journal,
                        account_id: (templateAccount ?? trainingOptions.data?.accounts.find((item) => item.code === baseValue('account_code').split(' | ')[0])?.id) || false,
                        offset_account_id: (templateOffset ?? trainingOptions.data?.accounts.find((item) => item.code === baseValue('offset_code').split(' | ')[0])?.id) || false,
                        entry_kind: templateKind,
                        detail_account_rules: accountRules.map((rule) => ({
                          ...rule, side: templateKind === 'entry' ? (rule.side === 'credit' ? 'credit' : 'debit') : 'item',
                        })),
                      })}>{dirty ? 'ยืนยันต้นแบบและบันทึกลงชีต' : 'ยืนยันต้นแบบ'}</Button>
                  </div>
                  {train.error && !save.error && <p className="biq-error" role="alert">
                    {save.isSuccess ? 'บันทึกชีตแล้ว แต่บันทึกต้นแบบไม่สำเร็จ' : 'บันทึกต้นแบบไม่สำเร็จ'} · {train.error.message}
                  </p>}
                  {train.isSuccess && <p className="biq-notice" role="status">บันทึกต้นแบบแล้ว ใช้กับเอกสารใหม่ที่ตรงกับคู่ค้าและประเภทนี้ได้ เลือกแถวถัดไปได้เลย</p>}
                </div>
            </section>
          )}
        </div>
      </div>
    </form>
  )
}

export function BillingReviewCard({ jobId, staff, editable, trainingMode, onChange }: Props) {
  const queryClient = useQueryClient()
  const [section, setSection] = useState<Section>('ocr')
  const [cursor, setCursor] = useState(0)
  const [showSamples, setShowSamples] = useState(false)
  const [savedId, setSavedId] = useState<number | null>(null)
  const [checkedIds, setCheckedIds] = useState<number[]>([])
  const [formDirty, setFormDirty] = useState(false)
  const detailTitle = useRef<HTMLHeadingElement>(null)
  const entryButton = useRef<HTMLButtonElement>(null)
  const [active, setActive] = useState<Entry | null>(null)
  const [requestedEntryId, setRequestedEntryId] = useState<number | null>(null)
  const queue = useQuery({
    queryKey: ['billing-review', staff, jobId, cursor],
    queryFn: () => reviewRequest<Queue>(staff, jobId, `?after=${cursor}`),
    retry: false,
    refetchInterval: 10_000,
  })
  const samples = useQuery({
    enabled: showSamples,
    queryKey: ['billing-review-representatives', staff, jobId],
    queryFn: () => billingIntakeRequest<{ representatives: Representative[] }>('review-representatives', {
      headers: { 'X-Intake-Job': jobId },
    }, staff),
    retry: false,
  })
  const detailKey = ['billing-review', staff, jobId, active?.id, 'detail']
  const detail = useQuery({
    queryKey: detailKey,
    enabled: !!active,
    queryFn: ({ signal }) => reviewRequest<Review>(staff, jobId, `/${active?.id}`, undefined, signal),
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  const [confirmScope, setConfirmScope] = useState<BulkReview['scope'] | null>(null)
  const bulk = useMutation({
    mutationFn: (data: BulkReview) => reviewRequest<BulkResult>(staff, jobId, '/bulk', data),
    onSuccess: (result) => {
      setCheckedIds(result.issues.map(({ id }) => id))
      setSavedId(null)
      void Promise.allSettled([
        queryClient.invalidateQueries({ queryKey: ['billing-review', staff, jobId] }),
        queryClient.invalidateQueries({ queryKey: ['billing-ledger', jobId] }),
        onChange(),
      ])
    },
  })

  useEffect(() => {
    if (active) detailTitle.current?.focus()
  }, [active])

  useEffect(() => {
    const openEntry = (event: Event) => {
      const id = (event as CustomEvent<{ id?: number }>).detail?.id
      if (!Number.isInteger(id) || !id || id < 1) return
      if (formDirty && !window.confirm('ละทิ้งค่าที่ยังไม่ได้บันทึกและเปิดเอกสารอื่นหรือไม่?')) return
      setActive(null)
      setRequestedEntryId(id)
      setCursor(Math.max(0, id - 1))
    }
    window.addEventListener('billing-review-entry', openEntry)
    return () => window.removeEventListener('billing-review-entry', openEntry)
  }, [formDirty])

  useEffect(() => {
    if (!requestedEntryId || !queue.data) return
    const row = queue.data.rows.find((entry) => entry.id === requestedEntryId)
    if (row) {
      setActive(row)
      setSection(trainingMode && editable && !row.reviewed ? 'training' : 'ocr')
      setRequestedEntryId(null)
    }
  }, [queue.data, requestedEntryId, trainingMode, editable])

  async function refresh(updated: Review) {
    queryClient.setQueryData(detailKey, updated)
    setSavedId(active?.id ?? null)
    await Promise.all([queue.refetch(), onChange()])
  }

  const selected = queue.data?.rows.find((entry) => entry.id === active?.id) ?? active
  const queueRows = queue.data?.rows ?? []
  const activeIndex = queueRows.findIndex((row) => row.id === active?.id)

  function selectEntry(entry: Entry) {
    if (entry.id === active?.id || !canLeaveEntry()) return
    setSavedId(null)
    setActive(entry)
    setSection(trainingMode && editable && !entry.reviewed ? 'training' : 'ocr')
  }

  function canLeaveEntry() {
    return !formDirty || window.confirm('ละทิ้งค่าที่ยังไม่ได้บันทึกและออกจากเอกสารนี้หรือไม่?')
  }

  const bulkReady = staff && editable && !!queue.data?.rows.length
  const bulkDisabled = formDirty || bulk.isPending || !!queue.error
  const pageIds = queue.data?.rows.filter((row) => row.selectable && !row.reviewed).map(({ id }) => id) ?? []

  function toggle(ids: number[], select: boolean) {
    setCheckedIds((current) => select
      ? [...new Set([...current, ...ids])]
      : current.filter((id) => !ids.includes(id)))
  }

  function approve() {
    if (bulkDisabled || !confirmScope) return
    bulk.mutate(confirmScope === 'period' ? { scope: confirmScope } : { scope: confirmScope, ids: checkedIds })
    setConfirmScope(null)
  }

  return (
    <Card id="billing-sheet-review" className="biq-card" header={<h2 id="billing-sheet-review-title" tabIndex={-1} style={{ scrollMarginTop: 100 }}>{editable ? 'ตรวจรายการจากชีต' : 'รายการที่ส่งแล้ว'}</h2>}>
      {queue.isPending && <p role="status">กำลังโหลดรายการ OCR…</p>}
      {queue.error && <p className="biq-notice biq-error" role="alert">{queue.error.message}</p>}
      {queue.data?.rows.length === 0 && <p className="biq-empty">รายการจะปรากฏหลังจาก OCR และซิงก์ชีตเสร็จ</p>}
      {!!queueRows.length && <div className="biq-queue-toolbar">
        <span>{queueRows.length} เอกสารในหน้านี้</span>
        <Button type="button" size="sm" variant="ghost" aria-expanded={showSamples}
          onClick={() => setShowSamples((open) => !open)}>{showSamples ? 'ซ่อนตัวอย่าง' : 'ดูตัวอย่างตามชนิดเอกสาร'}</Button>
      </div>}
      {showSamples && samples.isPending && <p role="status">กำลังโหลดตัวอย่าง…</p>}
      {showSamples && samples.error && <p className="biq-notice biq-error" role="alert">{samples.error.message}</p>}
      {showSamples && samples.isSuccess && !samples.data.representatives.length && <p className="biq-empty">ยังไม่มีตัวอย่างในงวดนี้</p>}
      {showSamples && !!samples.data?.representatives?.length && (
        <section className="biq-training-samples" aria-label="ตัวอย่างเอกสารแต่ละประเภท">
          <h3>ตัวอย่างเอกสารในงวดนี้</h3>
          <p>แสดงหนึ่งรายการต่อชนิดเอกสาร พร้อมภาพต้นฉบับและขาบัญชีที่ระบบเตรียมไว้</p>
          <div className="biq-training-samples-grid">
            {samples.data?.representatives.map((item) => (
              <article key={`${item.category}:${item.document_type}`}>
                <div className="biq-source-preview-heading">
                  <strong>{categoryLabels[item.category] ?? item.category} · {item.document_type}</strong>
                  <button type="button" className="btn btn-link btn-sm" onClick={() => window.dispatchEvent(new CustomEvent('billing-review-entry', { detail: { id: item.id } }))}>เปิด Review</button>
                </div>
                <iframe src={item.preview_url} title={`ตัวอย่าง ${item.filename}`} loading="lazy" />
                <dl>
                  <div><dt>เอกสาร</dt><dd>{item.label || item.filename}</dd></div>
                  <div><dt>คู่ค้า</dt><dd>{item.partner || 'อ่านไม่พบ'}</dd></div>
                  <div><dt>Journal / บัญชี</dt><dd>{item.journal_code || 'ตามค่าเริ่มต้น'} · {item.account || 'ยังไม่ระบุ'}</dd></div>
                </dl>
              </article>
            ))}
          </div>
        </section>
      )}
      {bulkReady && (
        <div className="biq-notice mb-3">
          <div className="biq-review-actions">
            <span>เลือกแล้ว {checkedIds.length} รายการ</span>
            <div className="biq-review-modes">
              <Button size="sm" variant="secondary" disabled={bulkDisabled || !checkedIds.length}
                onClick={() => setConfirmScope('selected')}>ยืนยันรายการที่เลือก</Button>
              <Button size="sm" variant="secondary" disabled={bulkDisabled}
                onClick={() => setConfirmScope('period')}>ยืนยัน Review ทั้งงวด</Button>
            </div>
          </div>
          {confirmScope && (
            <div className="mt-2" role="group" aria-label="ยืนยันการตรวจรายการ">
              <p>{confirmScope === 'period' ? 'ตรวจและยืนยันเฉพาะแถวที่พร้อมในงวดนี้?' : `ยืนยัน ${checkedIds.length} รายการที่เลือก?`}</p>
              <Button size="sm" onClick={approve} disabled={bulkDisabled || (confirmScope === 'selected' && !checkedIds.length)}>ยืนยัน</Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirmScope(null)}>ยกเลิก</Button>
            </div>
          )}
          {formDirty && <p className="mb-0">บันทึกการแก้ไขรายการที่เปิดอยู่ก่อนยืนยันหลายรายการ</p>}
          {bulk.isPending && <p className="mb-0" role="status">กำลังตรวจและยืนยันแถวในชีต…</p>}
        </div>
      )}
      {bulk.error && <p className="biq-notice biq-error" role="alert">{bulk.error.message}</p>}
      {bulk.data && (
        <div className="biq-notice mb-3" role="status">
          {bulk.data.updated === 0 && bulk.data.issues.length > 0 && (
            <p className="mb-2"><strong>ยังไม่มีแถวที่ยืนยันเพิ่มได้</strong> เปิดรายการที่ติดเงื่อนไขด้านล่างเพื่อตรวจและแก้ข้อมูลก่อนยืนยันอีกครั้ง</p>
          )}
          ยืนยันเพิ่ม {bulk.data.updated} รายการ · ยืนยันไว้แล้ว {bulk.data.unchanged} รายการ · ต้องตรวจอีก {bulk.data.issues.length} รายการ
          {!!bulk.data.issues.length && <ul className="mb-0">
            {bulk.data.issues.slice(0, 12).map(({ id, label, message }) => <li key={id}>
              <button type="button" className="btn btn-link p-0 text-start" onClick={() => window.dispatchEvent(new CustomEvent('billing-review-entry', { detail: { id } }))}>
                {label} — {message} (เปิดแก้ไข)
              </button>
            </li>)}
          </ul>}
        </div>
      )}
      {!!queue.data?.rows.length && (
        <div className={`biq-review ${active ? 'biq-review-open' : ''}`}>
          <div className="biq-queue">
            {bulkReady && !!pageIds.length && (
              <label className="d-flex gap-2 mb-2">
                <input type="checkbox" disabled={bulk.isPending}
                  checked={pageIds.every((id) => checkedIds.includes(id))}
                  onChange={(event) => toggle(pageIds, event.target.checked)} />
                เลือกรายการในหน้านี้
              </label>
            )}
            <ul aria-label="รายการเอกสาร">
              {queue.data.rows.map((entry) => (
                <li key={entry.id} className={bulkReady ? 'biq-selectable-entry' : undefined}>
                  {bulkReady && (
                    <input type="checkbox" aria-label={`เลือก ${entry.label || entry.filename}`}
                      disabled={bulk.isPending || !entry.selectable || entry.reviewed}
                      checked={checkedIds.includes(entry.id)}
                      onChange={(event) => toggle([entry.id], event.target.checked)} />
                  )}
                  <button type="button" className="biq-entry" aria-pressed={active?.id === entry.id}
                    onClick={(event) => {
                      entryButton.current = event.currentTarget
                      selectEntry(entry)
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
                {cursor > 0 && <Button variant="ghost" onClick={() => { if (canLeaveEntry()) { setActive(null); setCursor(0) } }}>หน้าแรก</Button>}
                {!!queue.data.next && <Button variant="ghost" onClick={() => {
                  if (!queue.data?.next || !canLeaveEntry()) return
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
                <div className="biq-document-nav" role="group" aria-label="เปลี่ยนเอกสาร">
                  <button type="button" className="biq-close" aria-label="เอกสารก่อนหน้า" disabled={activeIndex <= 0}
                    onClick={() => selectEntry(queueRows[activeIndex - 1])}><i className="bi bi-chevron-left" aria-hidden="true" /></button>
                  <button type="button" className="biq-close" aria-label="เอกสารถัดไป" disabled={activeIndex < 0 || activeIndex >= queueRows.length - 1}
                    onClick={() => selectEntry(queueRows[activeIndex + 1])}><i className="bi bi-chevron-right" aria-hidden="true" /></button>
                  <button type="button" className="biq-close" aria-label="ปิดรายละเอียด"
                    onClick={() => { if (canLeaveEntry()) { setActive(null); entryButton.current?.focus() } }}><i className="bi bi-x-lg" aria-hidden="true" /></button>
                </div>
              </div>
              {detail.isFetching && !detail.data && <p role="status">กำลังอ่านแถวในชีต…</p>}
              {detail.error && <p className="biq-notice biq-error" role="alert">{detail.error.message}</p>}
              {savedId === selected.id && <p className="biq-notice" role="status">บันทึกลงชีตแล้ว ระบบจะซิงก์เข้า Billing อัตโนมัติ</p>}
              {detail.data && (
                <ReviewForm key={selected.id} jobId={jobId} staff={staff}
                  entry={selected} review={detail.data} editable={editable && detail.data.editable !== false}
                  refresh={refresh} reload={() => { setSavedId(null); void detail.refetch() }} loading={detail.isFetching || bulk.isPending}
                  section={section} setSection={setSection} onDirtyChange={setFormDirty} />
              )}
            </section>
          )}
        </div>
      )}
    </Card>
  )
}
