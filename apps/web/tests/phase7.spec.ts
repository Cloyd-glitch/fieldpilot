import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('P7: create and send an invoice with a centavo total', async ({ page }) => {
  const suffix = Date.now() + '-' + Math.floor(Math.random() * 10000);
  const signup = await page.request.post('/api/auth/signup', { data: {
    businessName: 'Finance ' + suffix, timezone: 'Asia/Manila',
    email: 'finance-' + suffix + '@example.test', password: 'FieldPilotLearn9!',
  } });
  expect(signup.ok()).toBeTruthy();
  const customer = await page.request.post('/api/customers', {
    headers: { Origin: 'http://localhost:3000' }, data: { name: 'Test Customer' },
  });
  expect(customer.ok()).toBeTruthy();
  const { id } = await customer.json() as { id: string };
  await page.goto('/finance');
  await expect(page.getByRole('heading', { name: 'Quotes and invoices' })).toBeVisible();
  await page.getByLabel('Document type').selectOption('invoice');
  await page.getByLabel('Customer', { exact: true }).selectOption(id);
  await page.getByLabel('Description').fill('Cleaning');
  await page.getByLabel('Quantity').fill('2');
  await page.getByLabel('Price per unit (PHP)').fill('125.50');
  await page.getByLabel('Discount (%)').fill('10');
  await page.getByRole('button', { name: 'Create draft' }).click();
  await expect(page.getByText('Total · ₱225.90')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Mark sent' }).click();
  await expect(page.getByRole('button', { name: 'Create test payment' })).toBeVisible();
  const csv = await page.request.get('/api/exports/accounting.csv');
  expect(csv.ok()).toBeTruthy();
  expect(await csv.text()).toContain('225.90');
  const calendar = await page.request.get('/api/exports/calendar.ics');
  expect(await calendar.text()).toContain('BEGIN:VCALENDAR');
});
