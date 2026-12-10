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
  options: { method?: 'GET' | 'POST'; headers?: Record<string, string>; data?: FormData | object; signal?: AbortSignal },
  staff = false,
): Promise<T> {
  const { method = 'GET', headers, data, signal } = options
  if (staff) {
    try {
      const response = await apiClient.request<T>({
        url: `${PATH}/${endpoint}`, method, data, signal,
        headers: { ...headers, 'X-Intake-Mode': 'staff' },
      })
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
