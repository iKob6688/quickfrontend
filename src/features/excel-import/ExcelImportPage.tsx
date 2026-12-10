import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { PageHeader } from '@/components/ui/PageHeader'
import { ProtectedRoute } from '@/features/auth/ProtectedRoute'
import { BillingIntakePanel } from './BillingIntakePanel'
import { ExcelUploadCard } from './ExcelUploadCard'
import { BillingWorkspacePicker } from './BillingWorkspacePicker'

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
  const [searchParams, setSearchParams] = useSearchParams()
  const workspace = searchParams.get('workspace') ?? ''
  const staffWorkspace = /^[1-9][0-9]{0,8}$/.test(workspace) ? `workspace:${workspace}` : null

  if (isBillingIntake) return <BillingIntakePanel />

  return (
    <div>
      <PageHeader
        title="นำเข้าข้อมูลจาก Excel"
        subtitle="อัปโหลดไฟล์ .xlsx เพื่อสร้างลูกค้า สินค้า รายจ่าย หรือใบแจ้งหนี้ใน CHONLATEE PRO"
        breadcrumb="Tools · Excel Import"
      />
      <div className="grid gap-4">
        <BillingWorkspacePicker selected={!!staffWorkspace} onOpen={(id) => {
          setSearchParams({ workspace: String(id) })
        }} />
        {staffWorkspace ? (
          <BillingIntakePanel key={staffWorkspace} staffWorkspace={staffWorkspace} />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <ExcelUploadCard importType="invoices" />
            <ExcelUploadCard importType="customers" />
          </div>
        )}
      </div>
    </div>
  )
}
