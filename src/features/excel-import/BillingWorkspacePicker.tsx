import { useState, type FormEvent } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { useAuthStore } from '@/features/auth/store'
import { billingIntakeRequest, IntakeError } from './billingIntakeApi'

type Options = { companies: { id: number; name: string }[]; period: string; current_company_id?: number | false; can_manage?: boolean }

export function BillingWorkspacePicker({ onOpen, selected, currentWorkspace }: {
  onOpen: (workspaceId: number) => void
  selected: boolean
  currentWorkspace?: string
}) {
  const queryClient = useQueryClient()
  const activeCompanyId = useAuthStore((state) => state.user?.companyId)
  const options = useQuery({
    queryKey: ['billing-staff-workspaces', 'options', currentWorkspace],
    queryFn: () => billingIntakeRequest<Options>(
      currentWorkspace ? `workspaces?workspace_id=${encodeURIComponent(currentWorkspace)}` : 'workspaces', {}, true,
    ),
    retry: false,
  })
  const [company, setCompany] = useState('')
  const [periodOverride, setPeriodOverride] = useState<string | null>(null)
  const period = periodOverride ?? options.data?.period ?? ''
  const allowedCompanies = options.data?.companies ?? []
  const linkedCompanyId = currentWorkspace ? options.data?.current_company_id : undefined
  const preferredCompanyId = company || String(
    linkedCompanyId || activeCompanyId || options.data?.current_company_id
      || (allowedCompanies.length === 1 ? allowedCompanies[0].id : ''),
  )
  const companyId = allowedCompanies.some(({ id }) => String(id) === preferredCompanyId)
    ? preferredCompanyId : ''
  const recent = useQuery({
    queryKey: ['billing-staff-workspaces', companyId],
    enabled: !!companyId,
    queryFn: () => billingIntakeRequest<{ workspaces: { id: number; period: string }[] }>(
      `workspaces?company_id=${encodeURIComponent(companyId)}`, {}, true,
    ),
    retry: false,
  })
  const matchingWorkspace = recent.data?.workspaces.find((workspace) => workspace.period === period)
  const validPeriod = /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(period)
  const checkingPeriod = !!companyId && recent.isPending
  const open = useMutation({
    mutationFn: (data: { company_id: number; period: string }) => billingIntakeRequest<{ id: number }>('workspaces', {
      method: 'POST',
      headers: { 'X-Intake-Request': 'workspace' },
      data,
    }, true),
    onSuccess: ({ id }) => {
      onOpen(id)
      void queryClient.invalidateQueries({ queryKey: ['billing-intake'] })
      void queryClient.invalidateQueries({ queryKey: ['billing-staff-workspaces', companyId] })
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (open.isPending || checkingPeriod || options.data?.can_manage === false) return
    const form = new FormData(event.currentTarget)
    const companyId = Number(form.get('company_id'))
    const period = String(form.get('period') ?? '')
    if (!allowedCompanies.some(({ id }) => id === companyId) || !validPeriod) return
    if (matchingWorkspace) {
      onOpen(matchingWorkspace.id)
      return
    }
    open.mutate({ company_id: companyId, period })
  }

  if (options.error instanceof IntakeError && [401, 403].includes(options.error.status) && !selected) return null

  return (
    <Card header={<h2 className="mb-0 text-base font-semibold">งานเอกสารบัญชีรายเดือน</h2>}>
      {options.isPending && <p role="status">กำลังอ่านบริษัทที่คุณมีสิทธิ์จาก Odoo…</p>}
      {options.error && <p role="alert">{options.error.message}</p>}
      {options.data && (options.data.companies.length ? (
        <form className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,auto)_auto] sm:items-end" onSubmit={submit}>
          <label>
            บริษัท
            <select className="form-select" aria-label="บริษัทสำหรับงานบัญชี" name="company_id" value={companyId} required disabled={open.isPending}
              onChange={(event) => setCompany(event.target.value)}>
              <option value="" disabled>เลือกบริษัท</option>
              {options.data.companies.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          {options.data.can_manage !== false && <label>
            งวดบัญชี
            <input className="form-control" type="month" name="period" required value={period}
              onChange={(event) => setPeriodOverride(event.target.value)} disabled={open.isPending} />
          </label>}
          {options.data.can_manage !== false &&
            <Button type="submit" isLoading={open.isPending} disabled={!companyId || !validPeriod || checkingPeriod}>
              {matchingWorkspace ? 'เปิดงวดงาน' : 'เตรียมพื้นที่งวดนี้'}
            </Button>}
          {options.data.can_manage !== false && !!companyId && validPeriod && !recent.error && (
            <p className="sm:col-span-3 mb-0" role="status">
              {open.isPending ? 'กำลังขอเตรียมพื้นที่งวดบัญชี…'
                : checkingPeriod ? 'กำลังตรวจว่างวดนี้มีพื้นที่อยู่แล้วหรือไม่…'
                  : matchingWorkspace ? 'งวดนี้มีพื้นที่แล้ว เปิดดูเอกสารเดิมได้เลย'
                    : 'เมื่อเตรียมพื้นที่แล้ว ให้ตรวจขาบัญชีและอัปโหลดเอกสารตัวอย่างเพื่อสร้างต้นแบบ OCR'}
            </p>
          )}
          {open.error && <p className="sm:col-span-3" role="alert">{open.error.message}</p>}
          {recent.error && <p role="alert" className="sm:col-span-3">{recent.error.message}</p>}
          {!!recent.data?.workspaces?.length && (
            <label className="sm:col-span-3">
              เปิดงวดที่มีอยู่
              <select className="form-select" value="" aria-label="เปิดงวดที่มีอยู่"
                disabled={open.isPending} onChange={(event) => {
                  const id = Number(event.target.value)
                  const workspace = recent.data.workspaces.find((item) => item.id === id)
                  if (workspace) onOpen(workspace.id)
                }}>
                <option value="">เลือกงวดเดิม</option>
                {recent.data.workspaces.map(({ id, period }) => <option key={id} value={id}>{period}</option>)}
              </select>
            </label>
          )}
        </form>
      ) : <p>ยังไม่มีบริษัทที่เปิดงานบัญชีได้ใน Odoo</p>)}
    </Card>
  )
}
