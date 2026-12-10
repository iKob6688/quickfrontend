import { useRef, useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'

type Job = {
  id: number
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
          <Card>
            <h2 className="text-lg font-semibold">อัปโหลดเอกสาร</h2>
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
                <label className="grid gap-1">
                  ไฟล์ PDF, JPG หรือ PNG
                  <input className="form-control" type="file" accept=".pdf,.jpg,.jpeg,.png"
                    ref={fileInput} disabled={upload.isPending} required
                    onChange={(event) => {
                      setFile(event.target.files?.[0] ?? null)
                      upload.reset()
                    }} />
                </label>
                <Button type="submit" disabled={!category || !file || !!jobQuery.error}
                  isLoading={upload.isPending}>
                  อัปโหลดเอกสาร
                </Button>
                {upload.error && <p role="alert">{upload.error.message}</p>}
                {upload.isSuccess && <p role="status">รับไฟล์แล้ว ติดตามการประมวลผลได้จากความคืบหน้าด้านบน</p>}
              </form>
            ) : <p>งานนี้ปิดรับเอกสารแล้ว</p>}
          </Card>
        </>
      )}
    </div>
  )
}
