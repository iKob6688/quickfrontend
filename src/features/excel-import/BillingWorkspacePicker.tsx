import { useState, type FormEvent } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { billingIntakeRequest, IntakeError } from './billingIntakeApi'

type Options = { companies: { id: number; name: string }[]; period: string }

export function BillingWorkspacePicker({ onOpen, selected }: {
  onOpen: (workspaceId: number) => void
  selected: boolean
}) {
  const [companyId, setCompanyId] = useState('')
  const [chosenPeriod, setChosenPeriod] = useState('')
  const options = useQuery({
    queryKey: ['billing-staff-workspaces'],
    queryFn: () => billingIntakeRequest<Options>('workspaces', {}, true),
    retry: false,
  })
  const activeCompany = companyId || String(options.data?.companies[0]?.id ?? '')
  const activePeriod = chosenPeriod || options.data?.period || ''
  const open = useMutation({
    mutationFn: () => billingIntakeRequest<{ id: number }>('workspaces', {
      method: 'POST',
      headers: { 'X-Intake-Request': 'workspace' },
      data: { company_id: Number(activeCompany), period: activePeriod },
    }, true),
    onSuccess: ({ id }) => onOpen(id),
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (activeCompany && activePeriod && !open.isPending) open.mutate()
  }

  if (options.error instanceof IntakeError && options.error.status === 401 && !selected) return null

  return (
    <Card header={<h2 className="mb-0 text-base font-semibold">งานเอกสารบัญชีรายเดือน</h2>}>
      {options.isPending && <p role="status">กำลังอ่านบริษัทที่คุณมีสิทธิ์จาก Odoo…</p>}
      {options.error && <p role="alert">{options.error.message}</p>}
      {options.data && (options.data.companies.length ? (
        <form className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,auto)_auto] sm:items-end" onSubmit={submit}>
          <label>
            บริษัท
            <select className="form-select" aria-label="บริษัทสำหรับงานบัญชี" value={activeCompany} required
              onChange={(event) => setCompanyId(event.target.value)} disabled={open.isPending}>
              {options.data.companies.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label>
            งวดบัญชี
            <input className="form-control" type="month" required value={activePeriod}
              onChange={(event) => setChosenPeriod(event.target.value)} disabled={open.isPending} />
          </label>
          <Button type="submit" isLoading={open.isPending}>เปิดหรือสร้างงวดงาน</Button>
          {open.error && <p className="sm:col-span-3" role="alert">{open.error.message}</p>}
        </form>
      ) : <p>ยังไม่มีบริษัทที่เปิดงานบัญชีได้ใน Odoo</p>)}
    </Card>
  )
}
