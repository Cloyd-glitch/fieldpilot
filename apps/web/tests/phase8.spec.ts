import { expect, test } from '@playwright/test';

test('P8-5: paid invoice receipt shows the stored total', async ({ page }) => {
  const id = crypto.randomUUID();
  const signup = await page.request.post('/api/auth/signup', { data: {
    businessName: 'Receipt test', timezone: 'Asia/Manila',
    email: id + '@example.test', password: 'FieldPilotLearn9!',
  } });
  expect(signup.ok()).toBeTruthy();
  const headers = { Origin: 'http://localhost:3000' };
  const customer = await page.request.post('/api/customers', { headers, data: { name: 'Receipt customer' } });
  const doc = await page.request.post('/api/finance', { headers, data: {
    kind: 'invoice', customerId: (await customer.json()).id, discountBps: 10000,
    lines: [{ description: 'Cleaning', quantity: 2, unitCentavos: 12550 }],
  } });
  expect(doc.ok()).toBeTruthy();
  const invoice = await doc.json();
  for (const status of ['sent', 'paid']) {
    const response = await page.request.patch('/api/finance/' + invoice.id, { headers, data: { status } });
    expect(response.ok()).toBeTruthy();
  }
  await page.goto('/finance/receipt/' + invoice.id);
  await expect(page.getByText('Total paid · ₱0.00')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save receipt as PDF' })).toBeVisible();
});
