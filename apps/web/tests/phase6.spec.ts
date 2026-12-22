import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('P6: review, edit and approve a draft before creating a booking', async ({ page }) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const signup = await page.request.post('/api/auth/signup', { data: {
    businessName: `CoolAir ${suffix}`, timezone: 'Asia/Manila',
    email: `p6-browser-${suffix}@example.test`, password: 'FieldPilotLearn9!',
  } });
  expect(signup.ok()).toBeTruthy();
  const customer = await page.request.post('/api/customers', {
    headers: { Origin: 'http://localhost:3000' }, data: { name: 'Test Customer' },
  });
  expect(customer.ok()).toBeTruthy();
  const { id: customerId } = await customer.json() as { id: string };
  const prices = await page.request.put('/api/service-prices', {
    headers: { Origin: 'http://localhost:3000' },
    data: { prices: [{ serviceType: 'cleaning', priceCentavos: 12500 }] },
  });
  expect(prices.ok()).toBeTruthy();
  await page.goto('/assistant');
  await page.getByLabel('Original message').fill('Book cleaning for 2 units tomorrow 10am');
  await page.getByRole('button', { name: 'Review message' }).click();
  await expect(page.getByRole('heading', { name: 'AI draft' })).toBeVisible();
  await expect(page.getByText('Needs review')).toBeVisible();
  await expect(page.getByText('Estimate from price list · ₱250.00')).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const before = await page.request.get('/api/bookings');
  expect(await before.json()).toEqual([]);
  await page.getByRole('button', { name: 'Edit draft' }).click();
  await page.getByLabel('Service address').fill('12 Test Street');
  await page.getByLabel('Customer', { exact: true }).selectOption(customerId);
  await page.getByLabel('End time').fill('11:00');
  await page.getByRole('button', { name: 'Approve and save booking' }).click();
  await expect(page).toHaveURL(/\/bookings$/);
  const after = await page.request.get('/api/bookings');
  expect(await after.json()).toMatchObject([{ serviceType: 'cleaning', units: 2, serviceAddress: '12 Test Street' }]);
});

test('P6-3: an extraction failure leaves manual booking available', async ({ page }) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  await page.request.post('/api/auth/signup', { data: {
    businessName: `CoolAir ${suffix}`, timezone: 'Asia/Manila',
    email: `p6-fallback-${suffix}@example.test`, password: 'FieldPilotLearn9!',
  } });
  await page.route('**/api/ai/extract', (route) => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Invalid draft' }),
  }));
  await page.goto('/assistant');
  await page.getByLabel('Original message').fill('Book cleaning');
  await page.getByRole('button', { name: 'Review message' }).click();
  await expect(page.getByText('Could not read the message. Try again or use manual booking.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open manual booking' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'AI draft' })).toHaveCount(0);
});
