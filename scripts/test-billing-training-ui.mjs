import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ executablePath: process.env.IACC_CHROMIUM_PATH })
const baseURL = process.env.IACC_UI_BASE_URL ?? 'http://127.0.0.1:4175'
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  const job = { id: 90, company: 'บริษัทตัวอย่าง', period: '2026-03', status: 'เปิดใช้งาน', can_upload: true, supports_review: true, sheet_exists: true, stored: 1, total: 1, ocr_done: 1, sheet_synced: 1, failed: 0 }
  const rows = [{ id: 1, filename: 'purchase.pdf', label: 'PUR-01', category: 'purchase', reviewed: false }]
  let detail = { revision: 'v1', reviewed: false, issue: '', source_text: 'PUR-01',
    fields: [{ key: 'date', label: 'วันที่เอกสาร', kind: 'date' }, { key: 'counterparty_name', label: 'คู่ค้า', kind: 'text' }],
    values: { date: '', counterparty_name: 'คู่ค้าตัวอย่าง', journal_code: 'BILL', account_code: '5100', offset_code: '2100' } }
  const calls = []
  await page.route('**/api/th/v1/billing-intake/**', async route => {
    const method = route.request().method()
    const path = new URL(route.request().url()).pathname.split('/billing-intake/')[1]
    let json = job
    if (path === 'review') json = { rows, next: null }
    if (path === 'review/1') {
      if (method === 'POST') {
        calls.push('review')
        detail = { ...detail, revision: 'v2', values: { ...detail.values, ...route.request().postDataJSON().changes } }
      }
      json = detail
    }
    if (path === 'review-preview/1') json = { preview_url: '/fake-preview', source_url: '/fake-original', filename: 'purchase.pdf', page_start: 1, page_end: 1 }
    if (path === 'training' && method === 'GET') json = { templates: [], journals: [{ type: 'purchase', code: 'BILL', label: 'Vendor Bills' }], accounts: [{ id: 10, code: '5100', label: 'ซื้อ' }, { id: 20, code: '2100', label: 'เจ้าหนี้' }] }
    if (path === 'training' && method === 'POST') {
      calls.push('training')
      assert.equal(route.request().postDataJSON().field_examples.document_date, '2026-03-05')
      json = { template: { id: 1 } }
    }
    await route.fulfill({ json })
  })
  await page.route('**/fake-preview', route => route.fulfill({ contentType: 'text/html', body: '<main style="padding:2rem;font:20px sans-serif">PUR-01<br>2026-03-05</main>' }))
  await page.goto(`${baseURL}/excel-import#ui-test`)
  await page.getByRole('radio', { name: /สร้างต้นแบบ OCR/ }).check()
  await page.getByLabel('ประเภทเอกสารสำหรับไฟล์ที่ส่ง').selectOption('purchase')
  await page.getByLabel('เลือกไฟล์เอกสาร', { exact: true }).setInputFiles({name:'purchase.pdf',mimeType:'application/pdf',buffer:Buffer.from('fixture')})
  await page.getByRole('button', { name: 'อัปโหลดตัวอย่างฝึก 1 ไฟล์' }).click()
  await page.getByText('รับไฟล์แล้ว', { exact: true }).waitFor()
  await page.getByRole('button', { name: /PUR-01/ }).click()
  await page.getByRole('heading', { name: 'กฎการอ่านและลงบัญชี' }).waitFor()
  await page.getByLabel('วันที่เอกสาร', { exact: true }).fill('2026-03-05')
  await page.getByRole('button', { name: 'ยืนยันต้นแบบและบันทึกลงชีต' }).click()
  await page.getByText(/บันทึกต้นแบบแล้ว ใช้กับเอกสารใหม่/).waitFor()
  assert.deepEqual(calls, ['review', 'training'])
  const original = await page.locator('.biq-review-original').boundingBox()
  const fields = await page.locator('.biq-review-data').boundingBox()
  assert.ok(original.x < fields.x)
  await page.setViewportSize({ width: 390, height: 850 })
  const mobileOriginal = await page.locator('.biq-review-original').boundingBox()
  const mobileFields = await page.locator('.biq-review-data').boundingBox()
  assert.ok(mobileOriginal.y < mobileFields.y)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
  console.log('PASS portal upload and training, Review saved before template, desktop split and mobile stack')
} finally { await browser.close() }
