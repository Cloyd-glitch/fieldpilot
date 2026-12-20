import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const PASSWORD = 'FieldPilotLearn9!';

async function expectNoA11yViolations(page: Page, contextLabel: string) {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations,
    `Axe accessibility violations on ${contextLabel}: ${JSON.stringify(results.violations, null, 2)}`,
  ).toEqual([]);
}

async function signupViaApi(page: Page, prefix: string, timezone = 'Asia/Manila') {
  const id = `${prefix}-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const email = `${id}@example.test`;
  const res = await page.request.post('/api/auth/signup', {
    data: {
      businessName: `CoolAir ${id}`,
      timezone,
      email,
      password: PASSWORD,
    },
  });
  expect(res.ok()).toBe(true);
  return { email, id, body: await res.json() };
}

test.describe('Phase 3 Web App & Calm Control UI', () => {
  test('styleguide renders all tokens and components with zero axe violations', async ({
    page,
  }) => {
    await page.goto('/styleguide');
    await expect(page).toHaveTitle('Design system — FieldPilot');
    await expect(
      page.getByRole('heading', { name: 'FieldPilot Design System' }),
    ).toBeVisible();
    await expectNoA11yViolations(page, '/styleguide');

    // Interactive Toast & Dialog checks
    await page.getByRole('button', { name: 'Show sample toast' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Saved offline change' })).toBeVisible();

    await page.getByRole('button', { name: 'Open sample dialog' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  });

  test('P3-1: log in, add a customer, book a job, reload, and see the job', async ({
    page,
  }) => {
    const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const email = `p3-1-${suffix}@example.test`;
    const customerName = `Ana Reyes ${suffix}`;

    // Create workspace via /login signup toggle, sign out, then log back in
    await page.goto('/login');
    await expect(page).toHaveTitle('Sign in — FieldPilot');
    await expectNoA11yViolations(page, '/login');

    await page.getByRole('button', { name: 'Need an account? Sign up' }).click();
    await page.getByLabel('Business name').fill(`CoolAir ${suffix}`);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page).toHaveURL(/\/bookings$/);
    await expect(page.getByText('No bookings scheduled yet')).toBeVisible();
    await expectNoA11yViolations(page, '/bookings (empty)');

    // Sign out and log back in to verify the login flow
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/bookings$/);

    // Add a customer on /customers
    await page.getByRole('link', { name: 'Customers' }).click();
    await expect(page).toHaveURL(/\/customers$/);
    await expect(page).toHaveTitle('Customers — FieldPilot');
    await expect(page.getByText('No customers yet')).toBeVisible();
    await expectNoA11yViolations(page, '/customers (empty)');

    await page.getByRole('button', { name: 'Add customer' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expectNoA11yViolations(page, '/customers (dialog)');

    await page.getByLabel('Full name').fill(customerName);
    await page.getByLabel('Phone number').fill('0917 000 1234');
    await page.getByLabel('Service address').fill('12 Sampaguita St., Quezon City');
    await page.getByRole('dialog').getByRole('button', { name: 'Add customer' }).click();

    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(page.getByRole('table').getByText(customerName)).toBeVisible();
    await expectNoA11yViolations(page, '/customers (populated)');

    // Book a job on /bookings/new
    await page.getByRole('link', { name: 'New booking' }).click();
    await expect(page).toHaveURL(/\/bookings\/new$/);
    await expect(page).toHaveTitle('New booking — FieldPilot');
    await expectNoA11yViolations(page, '/bookings/new');

    await page.getByLabel('Customer').selectOption({ label: customerName });
    await page.getByLabel('Service date').fill('2027-04-10');
    await page.getByLabel('Start time').fill('09:00');
    await page.getByLabel('End time').fill('11:00');
    await page.getByRole('button', { name: 'Save booking' }).click();

    await expect(page).toHaveURL(/\/bookings$/);
    await expect(page.getByRole('table', { name: 'Schedule & Bookings' }).getByText(customerName)).toBeVisible();
    await expectNoA11yViolations(page, '/bookings (populated)');

    // Reload and verify the job persists
    await page.reload();
    await expect(page.getByRole('table', { name: 'Schedule & Bookings' }).getByText(customerName)).toBeVisible();
  });

  test('dialog keeps keyboard focus while its fields update', async ({ page }) => {
    await signupViaApi(page, 'dialog-focus');
    await page.goto('/customers');
    await page.getByRole('button', { name: 'Add customer' }).click();
    const dialog = page.getByRole('dialog');
    const name = dialog.getByLabel('Full name');
    await name.focus();
    await name.pressSequentially('Lina Cruz');
    await expect(name).toBeFocused();
    await expect(name).toHaveValue('Lina Cruz');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: 'Add customer' })).toBeFocused();
  });

  test('schedule board separates dates and shows hourly columns', async ({ page }) => {
    await signupViaApi(page, 'board');
    const headers = { Origin: 'http://localhost:3000' };
    for (const [name, date] of [['First customer', '2027-04-17'], ['Second customer', '2027-04-18']]) {
      const customer = await page.request.post('/api/customers', { headers, data: { name } });
      expect(customer.ok()).toBe(true);
      const { id } = await customer.json();
      const booking = await page.request.post('/api/bookings', {
        headers,
        data: { customerId: id, startsAt: `${date}T09:00:00+08:00`, endsAt: `${date}T10:00:00+08:00` },
      });
      expect(booking.ok()).toBe(true);
    }
    await page.goto('/bookings');
    const board = page.getByRole('region', { name: 'Technician schedule' });
    await expect(board.getByText('First customer')).toBeVisible();
    await expect(board.getByText('Second customer')).toHaveCount(0);
    await expect(board.getByRole('columnheader', { name: /9:00\s*AM/ })).toBeVisible();
    await page.getByLabel('Board date').fill('2027-04-18');
    await expect(board.getByText('Second customer')).toBeVisible();
    await expect(board.getByText('First customer')).toHaveCount(0);
  });

  test('P3-2: shows job times in business time zone even when viewer TZ differs', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      timezoneId: 'America/New_York',
    });
    const page = await context.newPage();

    const { body } = await signupViaApi(page, 'p3-2', 'Asia/Manila');
    expect(body.business.timezone).toBe('Asia/Manila');

    const custRes = await page.request.post('/api/customers', {
      headers: { Origin: 'http://localhost:3000' },
      data: { name: 'Mateo Cruz' },
    });
    expect(custRes.ok()).toBe(true);
    const customer = await custRes.json();

    // 09:00-11:00 Asia/Manila (+08:00) is 01:00-03:00 UTC (8 PM-10 PM prev day in New York)
    const bookRes = await page.request.post('/api/bookings', {
      headers: { Origin: 'http://localhost:3000' },
      data: {
        customerId: customer.id,
        startsAt: '2027-04-12T09:00:00+08:00',
        endsAt: '2027-04-12T11:00:00+08:00',
      },
    });
    expect(bookRes.ok()).toBe(true);

    await page.goto('/bookings');
    await expect(page.getByText('Times shown in Asia/Manila')).toBeVisible();
    await expect(
      page.getByRole('table', { name: 'Schedule & Bookings' }).getByText(/9:00\s*AM\s*–\s*11:00\s*AM/),
    ).toBeVisible();

    await context.close();
  });

  test('P3-3: shows a clear error and Retry button when the API fails, and recovers on retry', async ({
    page,
  }) => {
    await signupViaApi(page, 'p3-3');
    await page.goto('/bookings');
    await expect(page.getByText('No bookings scheduled yet')).toBeVisible();

    // Simulate API unreachable / stopped on reload
    let blockApi: 'server' | 'network' | null = 'server';
    await page.route('**/api/**', (route) => {
      if (blockApi === 'network') return route.abort('failed');
      if (blockApi === 'server') {
        return route.fulfill({
          status: 500,
          contentType: 'text/plain',
          body: 'Internal Server Error',
        });
      }
      return route.continue();
    });

    await page.reload();
    const alert = page
      .getByRole('alert')
      .filter({ hasText: 'Cannot reach the FieldPilot API' });
    await expect(alert).toBeVisible();
    await expectNoA11yViolations(page, '/bookings (error state)');

    const retryBtn = page.getByRole('button', { name: 'Retry' });
    await expect(retryBtn).toBeVisible();

    // Check a connection failure as well as a server error.
    blockApi = 'network';
    await retryBtn.click();
    await expect(alert).toBeVisible();

    // Restore API and click Retry
    blockApi = null;
    await retryBtn.click();
    await expect(page.getByText('No bookings scheduled yet')).toBeVisible();
  });

  test('P3-4: double-clicking Save creates only one booking', async ({ page }) => {
    await signupViaApi(page, 'p3-4');

    const custRes = await page.request.post('/api/customers', {
      headers: { Origin: 'http://localhost:3000' },
      data: { name: 'Liza Bautista' },
    });
    expect(custRes.ok()).toBe(true);

    let postCount = 0;
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.url().endsWith('/api/bookings')) {
        postCount += 1;
      }
    });

    await page.goto('/bookings/new');
    await page.getByLabel('Service date').fill('2027-04-15');
    await page.getByLabel('Start time').fill('13:00');
    await page.getByLabel('End time').fill('15:00');

    const saveBtn = page.getByRole('button', { name: 'Save booking' });
    await saveBtn.dblclick();

    await expect(page).toHaveURL(/\/bookings$/);
    expect(postCount).toBe(1);

    const rows = page.getByRole('table', { name: 'Schedule & Bookings' }).getByText('Liza Bautista');
    await expect(rows).toHaveCount(1);
  });

  test('P3-5: usable at 360px width using keyboard only with visible focus', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await signupViaApi(page, 'p3-5');

    const custRes = await page.request.post('/api/customers', {
      headers: { Origin: 'http://localhost:3000' },
      data: { name: 'Carlo Mendoza', address: '88 Mabini St.' },
    });
    const customer = await custRes.json();

    await page.request.post('/api/bookings', {
      headers: { Origin: 'http://localhost:3000' },
      data: {
        customerId: customer.id,
        startsAt: '2027-04-16T09:00:00+08:00',
        endsAt: '2027-04-16T11:00:00+08:00',
      },
    });

    for (const routePath of ['/bookings', '/bookings/new', '/customers', '/styleguide']) {
      await page.goto(routePath);
      const scrollWidth = await page.evaluate(
        () => document.documentElement.scrollWidth,
      );
      expect(
        scrollWidth,
        `Horizontal overflow at 360px on ${routePath} (scrollWidth=${scrollWidth})`,
      ).toBeLessThanOrEqual(360);
      await expectNoA11yViolations(page, `${routePath} (360px)`);
    }

    // Keyboard navigation and visible focus on /bookings at 360px
    await page.goto('/bookings');
    await page.keyboard.press('Tab');
    const firstFocusedTag = await page.evaluate(() => ({
      tag: document.activeElement?.tagName,
      outlineStyle: document.activeElement
        ? getComputedStyle(document.activeElement).outlineStyle
        : 'none',
    }));
    expect(firstFocusedTag.tag).toBe('A');
    expect(firstFocusedTag.outlineStyle).not.toBe('none');

    // Navigate via keyboard to Cancel job -> Enter -> Dialog -> Escape closes cleanly
    const cancelBtn = page.getByRole('button', { name: 'Cancel job' });
    for (let i = 0; i < 40; i++) {
      if (await cancelBtn.evaluate((element) => element === document.activeElement)) break;
      await page.keyboard.press('Tab');
    }
    await expect(cancelBtn).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  });
});
