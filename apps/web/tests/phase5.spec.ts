import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test('P5-1, P5-3, P5-5: separate dashboards and expiring customer tracking', async ({ browser, request }) => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const password = 'FieldPilotLearn9!';
  const api = 'http://localhost:3001';
  async function signup(label: string) {
    const email = `p5-web-${label}-${suffix}@example.test`;
    const response = await request.post(`${api}/auth/signup`, {
      headers: { 'X-FieldPilot-Client': 'mobile' },
      data: { businessName: `CoolAir ${label}`, timezone: 'Asia/Manila', email, password },
    });
    expect(response.ok()).toBeTruthy();
    return { email, token: (await response.json() as { token: string }).token };
  }
  const a = await signup('A');
  const b = await signup('B');
  const headers = { Authorization: `Bearer ${a.token}` };
  const techEmail = `p5-web-tech-${suffix}@example.test`;
  const staff = await request.post(`${api}/staff`, { headers,
    data: { email: techEmail, password, role: 'technician' } });
  expect(staff.ok()).toBeTruthy();
  const { userId } = await staff.json() as { userId: string };
  const login = await request.post(`${api}/auth/login`, {
    headers: { 'X-FieldPilot-Client': 'mobile' }, data: { email: techEmail, password },
  });
  const techToken = (await login.json() as { token: string }).token;
  const customerName = `Private customer ${suffix}`;
  const customer = await request.post(`${api}/customers`, { headers, data: { name: customerName } });
  const { id: customerId } = await customer.json() as { id: string };
  const booking = await request.post(`${api}/bookings`, { headers, data: {
    customerId, technicianId: userId, startsAt: '2029-01-04T09:00:00+08:00',
    endsAt: '2029-01-04T10:00:00+08:00',
  } });
  const { id } = await booking.json() as { id: string };
  const link = await request.post(`${api}/bookings/${id}/tracking`, { headers });
  const { token } = await link.json() as { token: string };
  const contextA = await browser.newContext({ baseURL: 'http://localhost:3000' });
  const contextB = await browser.newContext({ baseURL: 'http://localhost:3000' });
  try {
    for (const [context, account] of [[contextA, a], [contextB, b]] as const) {
      const response = await context.request.post('/api/auth/login', {
        data: { email: account.email, password },
      });
      expect(response.ok()).toBeTruthy();
    }
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    const tracking = await contextB.newPage();
    await Promise.all([pageA.goto('/bookings'), pageB.goto('/bookings'), tracking.goto(`/track/${token}`)]);
    await expect(pageA.getByText('Live updates connected')).toBeVisible();
    await expect(pageB.getByText('Live updates connected')).toBeVisible();
    await expect(tracking.getByRole('heading', { name: 'Job tracking' })).toBeVisible();
    expect((await new AxeBuilder({ page: tracking }).analyze()).violations).toEqual([]);
    const status = await request.post(`${api}/bookings/${id}/status`, {
      headers: { Authorization: `Bearer ${techToken}` }, data: { status: 'en_route' },
    });
    expect(status.ok()).toBeTruthy();
    await expect(pageA.getByRole('table', { name: 'Schedule & Bookings' }).getByText('En route'))
      .toBeVisible({ timeout: 2000 });
    await expect(pageB.getByText(customerName)).toHaveCount(0);
    for (const status of ['in_progress', 'done']) {
      const response = await request.post(`${api}/bookings/${id}/status`, {
        headers: { Authorization: `Bearer ${techToken}` }, data: { status },
      });
      expect(response.ok()).toBeTruthy();
    }
    await expect(tracking.getByText('This tracking link has expired. The job has ended.')).toBeVisible();
    await expect(tracking.getByText('Last shared location')).toHaveCount(0);
  } finally {
    await contextA.close();
    await contextB.close();
  }
});
