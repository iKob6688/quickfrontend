import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { PageHeader } from '@/components/ui/PageHeader'
import { PageContainer } from '@/components/layout/PageContainer'
import { AppLogo } from '@/components/icons/AppLogo'
import { ExcelIcon } from '@/components/icons/ExcelIcon'
import { ExcelFileDropzone } from './ExcelFileDropzone'
import { BillingReviewCard } from './BillingReviewCard'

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
  can_submit?: boolean
  submitted_at?: string | false
}

class IntakeError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function intake(path: string, options?: RequestInit): Promise<Job> {
  const response = await fetch(`/api/th/v1/billing-intake/${path}`, options)
  const result = await response.json().catch(() => null)
  if (!response.ok || !result || typeof result.total !== 'number') {
    throw new IntakeError(
      result?.error ?? 'เชื่อมต่อระบบรับเอกสารไม่ได้ กรุณาลองอีกครั้ง',
      response.status,
    )
  }
  return result
}

export function BillingIntakePanel() {
  const location = useLocation()
  const navigate = useNavigate()
  const token = useRef(location.hash.slice(1))
  const jobId = useRef(window.sessionStorage.getItem('billing-intake-job') ?? '')
  const queryClient = useQueryClient()
  const [queryKey] = useState(() => ['billing-intake', crypto.randomUUID()])
  const [category, setCategory] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const jobQuery = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      if (!token.current) return intake('job', {
        headers: { 'X-Intake-Job': jobId.current },
        signal,
      })
      const job = await intake('session', {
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
      return intake('upload', {
        method: 'POST',
        headers: { 'X-Intake-Request': 'upload', 'X-Intake-Job': jobId.current },
        body,
      })
    },
    onSuccess: async () => {
      setFile(null)
      if (fileInput.current) fileInput.current.value = ''
      await queryClient.invalidateQueries({ queryKey })
    },
    onError: (error) => {
      if (error instanceof IntakeError && [401, 409].includes(error.status)) {
        void queryClient.invalidateQueries({ queryKey })
      }
    },
  })

  const handoff = useMutation({
    mutationFn: () => intake('submit', {
      method: 'POST',
      headers: { 'X-Intake-Request': 'submit', 'X-Intake-Job': jobId.current },
    }),
    onSuccess: (snapshot) => {
      queryClient.setQueryData(queryKey, snapshot)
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
  const accessLost = jobQuery.error instanceof IntakeError && jobQuery.error.status === 401

  return (
    <div className="min-h-screen">
      <header className="sticky-top qf-shell-header">
        <div className="container-fluid qf-header__inner flex items-center gap-3 px-4 py-3">
          <AppLogo size="sm" tone="light" />
          {job && !accessLost && <span className="truncate font-semibold">{job.company}</span>}
        </div>
      </header>
      <PageContainer fluid>
        <PageHeader
          title="นำเข้าข้อมูลจาก Excel"
          subtitle="อัปโหลดและตรวจเอกสารบัญชีประจำงวด"
          breadcrumb="Tools · Excel Import"
        />
        <div className="grid gap-4">
      {jobQuery.isPending && <p role="status">กำลังโหลดข้อมูลงาน…</p>}
      {jobQuery.error && (
        <div role="alert">
          <p>{jobQuery.error.message}</p>
          {!accessLost && <Button onClick={() => void jobQuery.refetch()}>ลองใหม่</Button>}
        </div>
      )}
      {job && !accessLost && (
        <>
          <Card>
            <h2 className="text-lg font-semibold">{job.name}</h2>
            <p>{job.company} · งวด {job.period}</p>
            <p>สถานะงาน {job.status}</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div><dt>เอกสารทั้งหมด</dt><dd>{job.total}</dd></div>
              <div><dt>เก็บไฟล์แล้ว</dt><dd>{job.stored} / {job.total}</dd></div>
              <div><dt>OCR เสร็จแล้ว</dt><dd>{job.ocr_done} / {job.total}</dd></div>
              <div><dt>ซิงก์ชีตแล้ว</dt><dd>{job.sheet_synced} / {job.total}</dd></div>
            </dl>
            {job.failed > 0 && <p className="mt-2">พบ {job.failed} ไฟล์ที่ประมวลผลไม่สำเร็จ</p>}
          </Card>
          <Card header={
            <div className="flex items-center gap-2">
              <ExcelIcon size={20} />
              <div>
                <h2 className="mb-0 text-sm font-medium">อัปโหลดเอกสาร</h2>
                <p className="mb-0 text-xs">PDF, JPG หรือ PNG</p>
              </div>
            </div>
          }>
            {job.can_upload ? (
              <form className="mt-3 grid gap-3" onSubmit={submit}>
                <label className="grid gap-1">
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
                {file && <p className="mb-0 text-sm">{file.name}</p>}
                <Button type="submit" disabled={!category || !file || !!jobQuery.error}
                  isLoading={upload.isPending}>
                  อัปโหลดเอกสาร
                </Button>
                {upload.error && <p role="alert">{upload.error.message}</p>}
                {upload.isSuccess && <p role="status">รับไฟล์แล้ว ติดตามการประมวลผลได้จากความคืบหน้าด้านบน</p>}
              </form>
            ) : <p>งานนี้ปิดรับเอกสารแล้ว</p>}
          </Card>
          {job.supports_review && (
            <>
              <BillingReviewCard jobId={String(job.id)} editable={!job.submitted_at}
                onChange={() => queryClient.invalidateQueries({ queryKey })} />
              <Card>
                {!job.can_submit && !job.submitted_at && (
                  <p>ตรวจรายการให้ครบและรอให้ Billing อ่านผลจากชีตก่อนส่งงาน</p>
                )}
                {job.submitted_at ? <p role="status">ส่งงานให้ Billing แล้ว</p> : (
                  <Button disabled={!job.can_submit} isLoading={handoff.isPending}
                    onClick={() => handoff.mutate()}>ส่งงานให้ Billing</Button>
                )}
                {handoff.error && <p role="alert">{handoff.error.message}</p>}
              </Card>
            </>
          )}
        </>
      )}
        </div>
      </PageContainer>
    </div>
  )
}
