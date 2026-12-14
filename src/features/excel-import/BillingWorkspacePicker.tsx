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
    if (open.isPending) return
    const form = new FormData(event.currentTarget)
    const companyId = Number(form.get('company_id'))
    const period = String(form.get('period') ?? '')
    if (companyId > 0 && /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(period)) {
      open.mutate({ company_id: companyId, period })
    }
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
            <input className="form-control" type="month" name="period" required defaultValue={options.data.period}
              disabled={open.isPending} />
          </label>}
          {options.data.can_manage !== false &&
            <Button type="submit" isLoading={open.isPending} disabled={!companyId}>เปิดหรือสร้างงวดงาน</Button>}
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
