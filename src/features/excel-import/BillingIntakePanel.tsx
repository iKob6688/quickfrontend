import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { AppLogo } from '@/components/icons/AppLogo'
import { ExcelFileDropzone } from './ExcelFileDropzone'
import { BillingReviewCard } from './BillingReviewCard'
import { BillingAccountingCard } from './BillingAccountingCard'
import { BillingLedgerCard } from './BillingLedgerCard'
import { billingIntakeRequest, IntakeError } from './billingIntakeApi'
import './billing-intake.css'

type Job = {
  id: number | string
  name: string
  company: string
  period: string
  status: string
  can_upload: boolean
  total: number
  stored: number
  ocr_done: number
  ocr_pages_read?: number
  ocr_pages_expected?: number
  sheet_synced: number
  failed: number
  supports_review?: boolean
  supports_accounting_setup?: boolean
  sheet_exists?: boolean
  sheet_url?: string | false
  sheet_pending?: boolean
  sheet_synced_at?: string | false
  sheet_sync_failed?: boolean
  can_submit?: boolean
  submitted_at?: string | false
  can_reopen?: boolean
  can_manage?: boolean
  write_locked_by_trial?: boolean
  workspace_upload_routes?: string[]
  training_onboarding?: { required: boolean; ready_categories: string[] }
}

type UploadItem = { id: string; file: File; state: 'ready' | 'sending' | 'accepted' | 'failed'; message?: string }
const uploadLabels = { ready: 'รอส่ง', sending: 'กำลังส่ง', accepted: 'รับไฟล์แล้ว', failed: 'ส่งไม่สำเร็จ' }

export function BillingIntakePanel({ staffWorkspace }: { staffWorkspace?: string }) {
  const staff = !!staffWorkspace
  const location = useLocation()
  const navigate = useNavigate()
  const token = useRef(location.hash.slice(1))
  const jobId = useRef(staffWorkspace ?? window.sessionStorage.getItem('billing-intake-job') ?? '')
  const queryClient = useQueryClient()
  const [queryKey] = useState(() => ['billing-intake', crypto.randomUUID()])
  const [reopenRequested, setReopenRequested] = useState(false)
  const [category, setCategory] = useState('')
  const [uploadPurpose, setUploadPurpose] = useState<'regular' | 'training'>('regular')
  const [files, setFiles] = useState<UploadItem[]>([])
  const remaining = files.filter(({ state }) => state === 'ready' || state === 'failed')
  const received = files.filter(({ state }) => state === 'accepted').length

  const jobQuery = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      if (staff || !token.current) return billingIntakeRequest<Job>('job', {
        headers: { 'X-Intake-Job': jobId.current },
        signal,
      }, staff)
      const job = await billingIntakeRequest<Job>('session', {
        method: 'POST',
        headers: { 'X-Intake-Token': token.current },
        signal,
      })
      jobId.current = String(job.id)
      window.sessionStorage.setItem('billing-intake-job', jobId.current)
      token.current = ''
      await navigate('/excel-import', { replace: true, state: { billingIntake: true } })
      return job
    },
    retry: false,
    refetchInterval: (query) => query.state.status === 'error' ? false : 5_000,
  })

  const upload = useMutation({
    mutationFn: async (items: UploadItem[]) => {
      for (const item of items) {
        updateFile(item.id, 'sending')
        const body = new FormData()
        body.append('category', category)
        body.append('purpose', uploadPurpose)
        body.append('document', item.file)
        try {
          await billingIntakeRequest<Job>('upload', {
            method: 'POST',
            headers: { 'X-Intake-Request': 'upload', 'X-Intake-Job': jobId.current },
            data: body,
          }, staff)
          updateFile(item.id, 'accepted')
        } catch (error) {
          updateFile(item.id, 'failed', error instanceof Error ? error.message : 'ส่งไฟล์ไม่สำเร็จ')
          if (error instanceof IntakeError && [401, 403, 409].includes(error.status)) break
        }
      }
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: ['billing-accounting', staff, jobId.current] }),
      ])
    },
  })

  function updateFile(id: string, state: UploadItem['state'], message?: string) {
    setFiles((current) => current.map((item) => item.id === id ? { ...item, state, message } : item))
  }

  function selectFiles(selected: File[]) {
    const additions = selected.map((file): UploadItem => ({ id: crypto.randomUUID(), file, state: 'ready' }))
    setFiles((current) => [...current, ...additions])
  }

  const handoff = useMutation({
    mutationFn: () => billingIntakeRequest<Job>('submit', {
      method: 'POST',
      headers: { 'X-Intake-Request': 'submit', 'X-Intake-Job': jobId.current },
    }, staff),
    onSuccess: (snapshot) => {
      queryClient.setQueryData(queryKey, snapshot)
    },
  })

  const reopen = useMutation({
    mutationFn: () => billingIntakeRequest<Job>('reopen', {
      method: 'POST',
      headers: { 'X-Intake-Request': 'reopen', 'X-Intake-Job': jobId.current },
    }, true),
    onSuccess: async (snapshot) => {
      setReopenRequested(false)
      queryClient.setQueryData(queryKey, snapshot)
      await queryClient.invalidateQueries({ queryKey: ['billing-accounting', true, jobId.current] })
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!remaining.length || !category || categoryLocked || upload.isPending || jobQuery.data?.write_locked_by_trial) return
    upload.mutate(remaining)
  }

  const job = jobQuery.data
  const accessLost = jobQuery.error instanceof IntakeError && [401, 403].includes(jobQuery.error.status)

  const onboarding = job?.training_onboarding
  const categoryLocked = !!category && !!onboarding?.required && uploadPurpose === 'regular'
    && !['payment', 'receipt'].includes(category)
    && !onboarding.ready_categories.includes(category)
  const submitted = Boolean(job?.submitted_at)
  const trialWriteLocked = Boolean(job?.write_locked_by_trial)
  const sheetSyncTime = job?.sheet_synced_at
    ? new Date(job.sheet_synced_at.replace(' ', 'T') + 'Z').toLocaleString('th-TH', {
      dateStyle: 'medium', timeStyle: 'short', calendar: 'gregory',
    })
    : null
  const metrics = job ? [
    { label: 'เอกสารทั้งหมด', value: job.total, icon: 'bi-files' },
    { label: 'เก็บไฟล์แล้ว', value: job.stored, total: job.total, icon: 'bi-cloud-check' },
    { label: 'OCR อ่านครบทุกหน้า', value: job.ocr_done, total: job.total, icon: 'bi-file-earmark-text' },
    { label: 'ข้อมูลล่าสุดลงชีตแล้ว', value: job.sheet_synced, total: job.total, icon: 'bi-table' },
  ] : []

  return (
    <div className="billing-intake">
      {!staff && <header className="biq-brand">
        <div className="biq-frame biq-brand-inner">
          <AppLogo size="sm" tone="light" />
          <span>Excel Import</span>
        </div>
      </header>}
      <main className="biq-frame biq-main">
        {jobQuery.isPending && <p className="biq-notice" role="status">กำลังโหลดข้อมูลงาน…</p>}
        {jobQuery.error && (
          <div className="biq-notice biq-error" role="alert">
            <p>{jobQuery.error.message}</p>
            {!accessLost && <Button onClick={() => void jobQuery.refetch()}>ลองใหม่</Button>}
          </div>
        )}
        {job && !accessLost && (
          <>
            <section className="biq-summary" aria-labelledby="billing-title">
              <div className="biq-summary-top">
                <div>
                  <h1 id="billing-title">{job.company}</h1>
                  <p>เอกสารบัญชีประจำงวด <strong>{job.period}</strong></p>
                </div>
                <span className={`biq-pill ${submitted ? 'biq-pill-done' : 'biq-pill-blue'}`}
                  role={submitted ? 'status' : undefined}>
                  <i className={submitted ? 'bi bi-check-circle-fill' : 'bi bi-clock'} aria-hidden="true" />
                  {submitted ? 'ส่งงานให้ Billing แล้ว' : job.status}
                </span>
              </div>
              <dl className="biq-metrics">
                {metrics.map(({ label, value, total, icon }) => (
                  <div className="biq-metric" key={label}>
                    <dt><i className={`bi ${icon}`} aria-hidden="true" />{label}</dt>
                    <dd>{value}{total !== undefined && <span> / {total}</span>}</dd>
                  </div>
                ))}
              </dl>
              {job.failed > 0 && <p className="biq-notice biq-error">พบ {job.failed} ไฟล์ที่ประมวลผลไม่สำเร็จ</p>}
              {trialWriteLocked && <p className="biq-notice" role="status">เปิดดูรายการเดิมได้ ยืนยันอีเมลหรือเปิดใช้งานแพ็กเกจเพื่อแก้ไขงานบัญชี</p>}
            </section>

            {(job.supports_accounting_setup || job.sheet_exists) && (
              <Card className="biq-card" header={<h2>Google Sheet ประจำงวด</h2>}>
                <div className="biq-review-actions">
                  <p className="mb-0" role="status">
                    {job.sheet_exists
                      ? job.sheet_sync_failed
                        ? 'ชีตพร้อมใช้งาน แต่การซิงก์กับ Odoo ล่าสุดมีปัญหา'
                        : sheetSyncTime
                          ? `ซิงก์กับ Odoo ล่าสุด ${sheetSyncTime}`
                          : 'ชีตพร้อมใช้งาน รอซิงก์กับ Odoo รอบแรก'
                      : job.sheet_pending ? 'Billing กำลังสร้างชีต' : 'งวดนี้ยังไม่มีชีต'}
                  </p>
                  <div className="biq-review-modes">
                    {job.sheet_url && (
                      <a className="btn btn-outline-secondary btn-sm" href={job.sheet_url}
                        target="_blank" rel="noopener noreferrer">เปิด Google Sheet</a>
                    )}
                    <Button size="sm" variant="ghost" disabled={jobQuery.isFetching}
                      onClick={() => void jobQuery.refetch()}>อัปเดตสถานะชีต</Button>
                  </div>
                </div>
              </Card>
            )}

            {staff && submitted && job.can_reopen && (
              <section className="biq-handoff" aria-label="เปิดงวดเพื่อแก้ไข">
                {reopenRequested ? (
                  <>
                    <p>เปิดงวดนี้กลับมาแก้ไขและส่งให้ Billing อีกครั้งหรือไม่?</p>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="ghost" disabled={reopen.isPending} onClick={() => setReopenRequested(false)}>ยกเลิก</Button>
                      <Button isLoading={reopen.isPending} onClick={() => reopen.mutate()}>ยืนยันเปิดงวด</Button>
                    </div>
                  </>
                ) : (
                  <Button variant="ghost" onClick={() => setReopenRequested(true)}>เปิดงวดเพื่อแก้ไข</Button>
                )}
                {reopen.error && <p role="alert" className="biq-error">{reopen.error.message}</p>}
              </section>
            )}

            {job.supports_accounting_setup && !trialWriteLocked && (
              <BillingAccountingCard jobId={String(job.id)} staff={staff} sheetExists={Boolean(job.sheet_exists)}
                onChange={() => queryClient.invalidateQueries({ queryKey })} />
            )}
            {!submitted && !trialWriteLocked && job.can_manage !== false && (
              <Card className="biq-card biq-upload-card" header={<h2>อัปโหลดเอกสาร</h2>}>
                {job.can_upload ? (
                  <form className="biq-upload" onSubmit={submit}>
                    {(job.supports_review || job.supports_accounting_setup) && (
                      <fieldset className="biq-upload-purpose">
                        <legend>ต้องการทำอะไร</legend>
                        {([
                          ['regular', 'bi-folder-plus', 'ส่งเอกสารเข้ารอบบัญชี', 'อ่านและเตรียมรายการตรวจของงวดนี้'],
                          ['training', 'bi-file-earmark-check', 'สร้างต้นแบบ OCR', 'ใช้เอกสารตัวอย่างเพื่อสอนตำแหน่งข้อมูลและขาบัญชี'],
                        ] as const).map(([purpose, icon, title, description]) => (
                          <label key={purpose} className="biq-purpose-option">
                            <input type="radio" name="upload-purpose" value={purpose} checked={uploadPurpose === purpose}
                              disabled={upload.isPending} onChange={() => setUploadPurpose(purpose)} />
                            <i className={`bi ${icon}`} aria-hidden="true" />
                            <span><strong>{title}</strong><small>{description}</small></span>
                          </label>
                        ))}
                      </fieldset>
                    )}
                    {onboarding?.required && !onboarding.ready_categories.length && (
                      <p className="biq-notice" role="status">เริ่มจากอัปโหลดตัวอย่างและยืนยันต้นแบบ OCR เพื่อเปิดรับเอกสารของประเภทนั้น</p>
                    )}
                    <div className="biq-upload-inputs">
                    <label>
                      ประเภทเอกสารสำหรับไฟล์ที่ส่ง
                      <select className="form-select" value={category} disabled={upload.isPending}
                        onChange={(event) => setCategory(event.target.value)} required>
                        <option value="">เลือกประเภทเอกสาร</option>
                        <option value="purchase">ซื้อ</option>
                        <option value="sale">ขาย</option>
                        <option value="expense">ค่าใช้จ่าย</option>
                        {job.workspace_upload_routes?.includes('payment') && <option value="payment">จ่าย · กระทบยอดธนาคาร</option>}
                        {job.workspace_upload_routes?.includes('receipt') && <option value="receipt">รับ · กระทบยอดธนาคาร</option>}
                        {job.workspace_upload_routes?.includes('adjustment') && <option value="adjustment">ปรับปรุง · รายการรายวัน</option>}
                      </select>
                    </label>
                    <ExcelFileDropzone accept=".pdf,.jpg,.jpeg,.png" help="เลือกได้หลายไฟล์ · PDF, JPG หรือ PNG"
                      label="เลือกไฟล์เอกสาร" multiple disabled={upload.isPending} onSelect={selectFiles} />
                    </div>
                    {['payment', 'receipt'].includes(category) && <p className="biq-notice">ตรวจทิศทางและจับคู่รายการเดินบัญชีในแท็บ Bank Review ของชีตงวดนี้</p>}
                    {categoryLocked && <p className="biq-notice" role="status">ประเภทนี้ยังไม่มีต้นแบบที่ยืนยันแล้ว เลือก «สร้างต้นแบบ OCR» เพื่อส่งไฟล์ตัวอย่าง</p>}
                    {!!files.length && (
                      <ul className="biq-upload-list" aria-label="รายการไฟล์อัปโหลด">
                        {files.map(({ id, file, state, message }) => (
                          <li key={id}>
                            <i className="bi bi-file-earmark-text" aria-hidden="true" />
                            <div className="biq-entry-name">
                              <strong>{file.name}</strong>
                              {message && <span className="biq-upload-issue">{message}</span>}
                            </div>
                            <span className={`biq-pill ${state === 'accepted' ? 'biq-pill-done' : 'biq-pill-wait'}`}>
                              {uploadLabels[state]}
                            </span>
                            {state !== 'accepted' && (
                              <button type="button" className="biq-close" disabled={upload.isPending}
                                aria-label={`เอา ${file.name} ออกจากรายการ`}
                                onClick={() => setFiles((current) => current.filter((item) => item.id !== id))}>
                                <i className="bi bi-x-lg" aria-hidden="true" />
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="biq-upload-actions">
                      {!!files.length && <p className="biq-upload-count" role="status">รับแล้ว {received} จาก {files.length} ไฟล์</p>}
                      <Button type="submit" disabled={!category || categoryLocked || !remaining.length || !!jobQuery.error}
                        isLoading={upload.isPending}>{upload.isPending ? 'กำลังส่งไฟล์…' : remaining.length ? `${uploadPurpose === 'training' ? 'อัปโหลดตัวอย่างฝึก' : 'อัปโหลด'} ${remaining.length} ไฟล์` : 'อัปโหลดเอกสาร'}</Button>
                    </div>
                    {!!received && !upload.isPending && <p className="biq-notice" role="status">{job.supports_accounting_setup && !job.sheet_exists
                      ? 'เก็บไฟล์ใน Drive แล้ว ระบบจะเริ่ม OCR เมื่อ Google Sheet พร้อม'
                      : job.sheet_sync_failed ? 'ซิงก์ Google Sheet ไม่สำเร็จ ตรวจสถานะงวดด้านบน'
                        : job.failed ? 'มีเอกสารที่อ่านไม่สำเร็จ เปิดรายการเพื่อตรวจหน้าและสาเหตุ'
                          : job.ocr_done < job.total ? (job.ocr_pages_expected
                            ? `OCR อ่านได้ ${job.ocr_pages_read ?? 0}/${job.ocr_pages_expected} หน้า`
                            : 'รับไฟล์แล้ว กำลังรอผล OCR')
                        : job.sheet_synced < job.total ? 'OCR อ่านครบแล้ว กำลังรอซิงก์ลง Google Sheet'
                          : 'ซิงก์ลงชีตแล้ว เปิดรายการเพื่อตรวจข้อมูลเทียบกับต้นฉบับ'}</p>}
                    {!!received && !upload.isPending && job.supports_review && job.sheet_exists && (
                      <a href="#billing-sheet-review-title">{uploadPurpose === 'training' ? 'ไปตรวจตัวอย่างและสร้างต้นแบบ' : 'ไปตรวจรายการ'}</a>
                    )}
                  </form>
                ) : <p>ยังอัปโหลดไม่ได้ ตรวจสถานะการเตรียม Drive ของงวดด้านบน</p>}
              </Card>
            )}

            {job.supports_review && (!job.supports_accounting_setup || job.sheet_exists) && (
              <>
                <BillingReviewCard jobId={String(job.id)} staff={staff} editable={!submitted && !trialWriteLocked} trainingMode={uploadPurpose === 'training'}
                  onChange={() => queryClient.invalidateQueries({ queryKey })} />
                {!submitted && !trialWriteLocked && (
                  <section className="biq-handoff" aria-label="ส่งงานให้ Billing">
                    <p>{job.can_submit ? 'รายการพร้อมส่งให้ Billing' : 'ตรวจรายการให้ครบและรอ Billing อ่านผลจากชีตก่อนส่งงาน'}</p>
                    <Button disabled={!job.can_submit || !!jobQuery.error} isLoading={handoff.isPending}
                      onClick={() => handoff.mutate()}>ส่งงานให้ Billing</Button>
                    {handoff.error && <p className="biq-error" role="alert">{handoff.error.message}</p>}
                  </section>
                )}
              </>
            )}
            {staff && job.sheet_exists && (
              <BillingLedgerCard jobId={String(job.id)} company={job.company} period={job.period} sheetUrl={job.sheet_url}
                onChange={async () => {
                  await Promise.all([
                    queryClient.invalidateQueries({ queryKey }),
                    queryClient.invalidateQueries({ queryKey: ['billing-review', staff, String(job.id)] }),
                  ])
                }} />
            )}
          </>
        )}
      </main>
    </div>
  )
}
