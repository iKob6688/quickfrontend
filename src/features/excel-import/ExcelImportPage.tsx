import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { PageHeader } from '@/components/ui/PageHeader'
import { ProtectedRoute } from '@/features/auth/ProtectedRoute'
import { BillingIntakePanel } from './BillingIntakePanel'
import { ExcelUploadCard } from './ExcelUploadCard'

export function LegacyExcelIntakeLink() {
  const { hash, state } = useLocation()
  return <Navigate to={{ pathname: '/excel-import', hash }} state={state} replace />
}

function useBillingIntake() {
  const { hash, state } = useLocation()
  return !!hash || state?.billingIntake === true
}

export function ExcelImportAccess() {
  return useBillingIntake() ? <Outlet /> : <ProtectedRoute><AppLayout /></ProtectedRoute>
}

export function ExcelImportPage() {
  const isBillingIntake = useBillingIntake()

  const content = (
    <div>
      <PageHeader
        title={isBillingIntake ? 'ส่งเอกสารบัญชีรายเดือน' : 'นำเข้าข้อมูลจาก Excel'}
        subtitle={isBillingIntake
          ? 'อัปโหลดเอกสารและติดตามความคืบหน้าของงาน'
          : 'อัปโหลดไฟล์ .xlsx เพื่อสร้างลูกค้า สินค้า รายจ่าย หรือใบแจ้งหนี้ใน CHONLATEE PRO'}
        breadcrumb={isBillingIntake ? undefined : 'Tools · Excel Import'}
      />
      {isBillingIntake ? <BillingIntakePanel /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <ExcelUploadCard importType="invoices" />
          <ExcelUploadCard importType="customers" />
        </div>
      )}
    </div>
  )

  if (isBillingIntake) {
    return <main className="mx-auto max-w-3xl px-4 py-8">{content}</main>
  }

  return content
}
