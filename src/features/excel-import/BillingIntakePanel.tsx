import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { AppLogo } from '@/components/icons/AppLogo'
import { ExcelFileDropzone } from './ExcelFileDropzone'
import { BillingReviewCard } from './BillingReviewCard'
import { BillingAccountingCard } from './BillingAccountingCard'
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
}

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
  const [file, setFile] = useState<File | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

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
    mutationFn: async (body: FormData) => {
      return billingIntakeRequest<Job>('upload', {
        method: 'POST',
        headers: { 'X-Intake-Request': 'upload', 'X-Intake-Job': jobId.current },
        data: body,
      }, staff)
    },
    onSuccess: async () => {
      setFile(null)
      if (fileInput.current) fileInput.current.value = ''
      await Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({ queryKey: ['billing-accounting', staff, jobId.current] }),
      ])
    },
    onError: (error) => {
      if (error instanceof IntakeError && [401, 409].includes(error.status)) {
        void queryClient.invalidateQueries({ queryKey })
      }
    },
  })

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
    if (!file || !category || upload.isPending) return
    const body = new FormData()
    body.append('category', category)
    body.append('document', file)
    upload.mutate(body)
  }

  const job = jobQuery.data
  const accessLost = jobQuery.error instanceof IntakeError && [401, 403].includes(jobQuery.error.status)

  const submitted = Boolean(job?.submitted_at)
  const sheetSyncTime = job?.sheet_synced_at
    ? new Date(job.sheet_synced_at.replace(' ', 'T') + 'Z').toLocaleString('th-TH', {
      dateStyle: 'medium', timeStyle: 'short', calendar: 'gregory',
    })
    : null
  const metrics = job ? [
    { label: 'เอกสารทั้งหมด', value: job.total, icon: 'bi-files' },
    { label: 'เก็บไฟล์แล้ว', value: job.stored, total: job.total, icon: 'bi-cloud-check' },
    { label: 'OCR เสร็จแล้ว', value: job.ocr_done, total: job.total, icon: 'bi-file-earmark-text' },
    { label: 'ซิงก์ชีตแล้ว', value: job.sheet_synced, total: job.total, icon: 'bi-table' },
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

            {job.supports_accounting_setup && (
              <BillingAccountingCard jobId={String(job.id)} staff={staff} sheetExists={Boolean(job.sheet_exists)}
                onChange={() => queryClient.invalidateQueries({ queryKey })} />
            )}
            {!submitted && (
              <Card className="biq-card" header={<h2>อัปโหลดเอกสาร</h2>}>
                {job.can_upload ? (
                  <form className="biq-upload" onSubmit={submit}>
                    <label>
                      ประเภทเอกสาร
                      <select className="form-select" value={category} disabled={upload.isPending}
                        onChange={(event) => setCategory(event.target.value)} required>
                        <option value="">เลือกประเภทเอกสาร</option>
                        <option value="purchase">ซื้อ</option>
                        <option value="sale">ขาย</option>
                        <option value="expense">ค่าใช้จ่าย</option>
                      </select>
                    </label>
                    <ExcelFileDropzone accept=".pdf,.jpg,.jpeg,.png" help="PDF, JPG หรือ PNG"
                      label="เลือกไฟล์เอกสาร" inputRef={fileInput} disabled={upload.isPending}
                      onSelect={(selected) => { setFile(selected); upload.reset() }} />
                    <div className="biq-upload-actions">
                      {file && <p className="biq-filename"><i className="bi bi-paperclip" aria-hidden="true" /> {file.name}</p>}
                      <Button type="submit" disabled={!category || !file || !!jobQuery.error}
                        isLoading={upload.isPending}>อัปโหลดเอกสาร</Button>
                    </div>
                    {upload.error && <p className="biq-notice biq-error" role="alert">{upload.error.message}</p>}
                    {upload.isSuccess && <p className="biq-notice" role="status">{job.supports_accounting_setup && !job.sheet_exists
                      ? 'เก็บไฟล์ใน Drive แล้ว ยืนยันขาบัญชีและสร้าง Google Sheet เพื่อเริ่ม OCR'
                      : 'รับไฟล์แล้ว ติดตามผล OCR ได้จากความคืบหน้าด้านบน'}</p>}
                  </form>
                ) : <p>ยังอัปโหลดไม่ได้ ตรวจสถานะการเตรียม Drive ของงวดด้านบน</p>}
              </Card>
            )}

            {job.supports_review && (!job.supports_accounting_setup || job.sheet_exists) && (
              <>
                <BillingReviewCard jobId={String(job.id)} staff={staff} editable={!submitted}
                  onChange={() => queryClient.invalidateQueries({ queryKey })} />
                {!submitted && (
                  <section className="biq-handoff" aria-label="ส่งงานให้ Billing">
                    <p>{job.can_submit ? 'รายการพร้อมส่งให้ Billing' : 'ตรวจรายการให้ครบและรอ Billing อ่านผลจากชีตก่อนส่งงาน'}</p>
                    <Button disabled={!job.can_submit || !!jobQuery.error} isLoading={handoff.isPending}
                      onClick={() => handoff.mutate()}>ส่งงานให้ Billing</Button>
                    {handoff.error && <p className="biq-error" role="alert">{handoff.error.message}</p>}
                  </section>
                )}
              </>
            )}
          </>
        )}
      </main>
    </div>
  )
}
