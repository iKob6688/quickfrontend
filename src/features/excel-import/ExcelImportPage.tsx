import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router-dom'
import { AppLayout } from '@/components/layout/AppLayout'
import { PageHeader } from '@/components/ui/PageHeader'
import { useAuthStore } from '@/features/auth/store'
import { LoginPage } from '@/features/auth/LoginPage'
import { Button } from '@/components/ui/Button'
import { AppLogo } from '@/components/icons/AppLogo'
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
  const legacy = useBillingIntake()
  const [params] = useSearchParams()
  const signedIn = useAuthStore((state) => state.isAuthenticated)
  if (legacy) return <Outlet />
  if (params.has('job')) {
    return signedIn ? <ProtectedRoute /> : <LoginPage compact />
  }
  return <ProtectedRoute><AppLayout /></ProtectedRoute>
}

export function ExcelImportPage() {
  const isBillingIntake = useBillingIntake()
  const [searchParams, setSearchParams] = useSearchParams()
  const compact = searchParams.has('job')
  const workspace = searchParams.get('job') ?? searchParams.get('workspace') ?? ''
  const logout = useAuthStore((state) => state.logout)
  const staffWorkspace = /^[1-9][0-9]{0,8}$/.test(workspace) ? `workspace:${workspace}` : null

  if (isBillingIntake) return <BillingIntakePanel />

  const pickWorkspace = (id: number) => setSearchParams({ [compact ? 'job' : 'workspace']: String(id) })
  if (compact) {
    return (
      <div className="billing-intake">
        <header className="biq-brand">
          <div className="biq-frame biq-brand-inner justify-between">
            <div className="flex items-center gap-2"><AppLogo size="sm" />งานเอกสารบัญชี</div>
            <Button variant="ghost" size="sm" onClick={() => void logout()}>ออกจากระบบ</Button>
          </div>
        </header>
        <div className="biq-frame pt-4">
          <BillingWorkspacePicker key={workspace} selected currentWorkspace={staffWorkspace ? workspace : undefined} onOpen={pickWorkspace} />
          {!staffWorkspace && <p className="mt-3" role="alert">ลิงก์งานไม่ถูกต้อง เลือกบริษัทและงวดเพื่อเปิดงานได้ด้านบน</p>}
        </div>
        {staffWorkspace && <BillingIntakePanel key={staffWorkspace} staffWorkspace={staffWorkspace} />}
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title="นำเข้าข้อมูลจาก Excel"
        subtitle="อัปโหลดไฟล์ .xlsx เพื่อสร้างลูกค้า สินค้า รายจ่าย หรือใบแจ้งหนี้ใน CHONLATEE PRO"
        breadcrumb="Tools · Excel Import"
      />
      <div className="grid gap-4">
        <BillingWorkspacePicker key={workspace} selected={!!staffWorkspace}
          currentWorkspace={staffWorkspace ? workspace : undefined} onOpen={pickWorkspace} />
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
