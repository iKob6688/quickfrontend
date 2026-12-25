import { isAxiosError } from 'axios'
import { apiClient } from '@/api/client'

const PATH = '/th/v1/billing-intake'

export class IntakeError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function billingIntakeRequest<T>(
  endpoint: string,
  options: { method?: 'GET' | 'POST'; headers?: Record<string, string>; data?: FormData | object; signal?: AbortSignal; timeout?: number },
  staff = false,
): Promise<T> {
  const { method = 'GET', headers, data, signal, timeout } = options
  if (staff) {
    try {
      const response = await apiClient.request<T>({
        url: `${PATH}/${endpoint}`, method, data, signal, ...(timeout === undefined ? {} : { timeout }),
        baseURL: import.meta.env.VITE_BILLING_WEB_SESSION === 'true' ? '/web/adt' : undefined,
        // A denied company/workspace is local to this feature, not a global logout.
        validateStatus: (status) => status >= 200 && status < 300 || status === 401 || status === 403,
        headers: { ...headers, 'X-Intake-Mode': 'staff' },
      })
      if (response.status === 401 || response.status === 403) {
        const denied = response.data as { error?: string } | null
        throw new IntakeError(denied?.error ?? 'บัญชีนี้ไม่มีสิทธิ์เปิดงาน', response.status)
      }
      return response.data
    } catch (error) {
      if (!isAxiosError(error)) throw error
      throw new IntakeError(
        error.response?.data?.error ?? 'เชื่อมต่อระบบ Billing ไม่ได้',
        error.response?.status ?? 0,
      )
    }
  }
  const isForm = data instanceof FormData
  const response = await fetch(`/api${PATH}/${endpoint}`, {
    method, signal,
    headers: data && !isForm ? { ...headers, 'Content-Type': 'application/json' } : headers,
    body: isForm ? data : data ? JSON.stringify(data) : undefined,
  })
  const responseData = await response.json().catch(() => null)
  if (!response.ok || !responseData) {
    throw new IntakeError(responseData?.error ?? 'เชื่อมต่อระบบ Billing ไม่ได้', response.status)
  }
  return responseData
}

export type TrainingAccountRule = {
  description: string
  side: 'item' | 'debit' | 'credit'
  account_id: number
}

export type TrainingOptions = {
  templates: {
    id: number; name: string; category: 'purchase' | 'sale'; partner_tax_id: string; partner_name: string
    number_guidance: string; extraction_guidance: string; journal_code: string
    account_id: number; offset_account_id: number; entry_kind: string; detail_account_rules?: TrainingAccountRule[]
  }[]
  journals: { code: string; label: string; type: 'sale' | 'purchase' }[]
  accounts: { id: number; code: string; label: string }[]
}

export function saveBillingTrainingTemplate(jobId: string, data: Record<string, unknown>, staff = false) {
  return billingIntakeRequest<{ template: TrainingOptions['templates'][number] }>('training', {
    method: 'POST',
    headers: { 'X-Intake-Job': jobId, 'X-Intake-Request': 'training' },
    data,
  }, staff)
}
