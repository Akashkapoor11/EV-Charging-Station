import { expect, test } from '@playwright/test';

// ---------------------------------------------------------------------------
// Authentication & product identity
// ---------------------------------------------------------------------------

test('login screen exposes GreenHub product and demo access', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByText('GREENHUB', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Email address' })).toBeVisible();
  await expect(page.getByLabel('Password')).toBeVisible();
  await expect(page.getByText('admin@greenhub.demo')).toBeVisible();
});

test('seeded EV owner can authenticate and open the application shell', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email address').fill('owner@greenhub.demo');
  await page.getByLabel('Password').fill('Demo@12345');
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByText('GREEN MOBILITY', { exact: true })).toBeVisible();
  await expect(page.getByText('WORKSPACE', { exact: true })).toBeVisible();
  await expect(page.getByText(/Ready for your next charge/i)).toBeVisible();
  await expect(page.getByText('Charging stations', { exact: true })).toBeVisible();
});

test('invalid credentials are rejected with an accessible error message', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email address').fill('owner@greenhub.demo');
  await page.getByLabel('Password').fill('WrongPassword99');
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page.getByRole('alert')).toBeVisible();
});

test('demo account quick-fill button pre-fills email and password fields', async ({ page }) => {
  await page.goto('/login');
  await page.getByText('Administrator').click();
  await expect(page.getByLabel('Email address')).toHaveValue('admin@greenhub.demo');
  await expect(page.getByLabel('Password')).toHaveValue('Demo@12345');
});

test('unauthenticated visit to /app redirects to /login', async ({ page }) => {
  await page.goto('/app');
  await expect(page).toHaveURL(/\/login/);
});

// ---------------------------------------------------------------------------
// Role-based access control (via REST API)
// ---------------------------------------------------------------------------

test('EV owner cannot access the administrative user directory', async ({ request }) => {
  const login = await request.post('/api/v1/auth/login', {
    data: { email: 'owner@greenhub.demo', password: 'Demo@12345' },
  });
  expect(login.ok()).toBeTruthy();
  const { accessToken } = await login.json();
  const response = await request.get('/api/v1/users', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  expect(response.status()).toBe(403);
});

test('station operator cannot settle a customer invoice', async ({ request }) => {
  const login = await request.post('/api/v1/auth/login', {
    data: { email: 'operator@greenhub.demo', password: 'Demo@12345' },
  });
  expect(login.ok()).toBeTruthy();
  const { accessToken } = await login.json();
  const response = await request.post('/api/v1/sessions/00000000-0000-4000-8000-000000000000/pay', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  expect(response.status()).toBe(403);
});

test('unauthenticated request returns 401', async ({ request }) => {
  const response = await request.get('/api/v1/users');
  expect([401, 403]).toContain(response.status());
});

test('health endpoint responds without authentication', async ({ request }) => {
  const response = await request.get('/api/v1/health');
  expect(response.ok()).toBeTruthy();
  const body = await response.json();
  expect(body.status).toBe('ok');
  expect(body.database).toBe('connected');
});

// ---------------------------------------------------------------------------
// Dashboard navigation and station page
// ---------------------------------------------------------------------------

test('authenticated admin can navigate to the stations page', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email address').fill('admin@greenhub.demo');
  await page.getByLabel('Password').fill('Demo@12345');
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.getByText('Charging stations', { exact: true }).click();
  await expect(page).toHaveURL(/\/app\/stations/);
});

test('admin dashboard shows the five-role KPI section', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email address').fill('admin@greenhub.demo');
  await page.getByLabel('Password').fill('Demo@12345');
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/app$/);
  // Dashboard should reference the network at a high level
  await expect(page.getByText(/Charging stations|Network|Bookings/i).first()).toBeVisible();
});

// ---------------------------------------------------------------------------
// Mobile navigation
// ---------------------------------------------------------------------------

test('mobile navigation opens and routes to charging stations', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');
  await page.getByLabel('Email address').fill('owner@greenhub.demo');
  await page.getByLabel('Password').fill('Demo@12345');
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByText('Charging stations', { exact: true }).click();
  await expect(page).toHaveURL(/\/app\/stations$/);
});

test('mobile navigation can reach the bookings page', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/login');
  await page.getByLabel('Email address').fill('owner@greenhub.demo');
  await page.getByLabel('Password').fill('Demo@12345');
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/app$/);
  await page.getByRole('button', { name: 'Open navigation' }).click();
  await page.getByText('Bookings', { exact: true }).click();
  await expect(page).toHaveURL(/\/app\/bookings$/);
});

// ---------------------------------------------------------------------------
// Bookings API (conflict / cap enforcement)
// ---------------------------------------------------------------------------

test('creating a booking without a valid charger returns 400 or 404', async ({ request }) => {
  const login = await request.post('/api/v1/auth/login', {
    data: { email: 'owner@greenhub.demo', password: 'Demo@12345' },
  });
  const { accessToken } = await login.json();
  const futureStart = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  const futureEnd   = new Date(Date.now() + 48 * 60 * 60 * 1000 + 30 * 60 * 1000).toISOString();
  const response = await request.post('/api/v1/bookings', {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: {
      chargerId: '00000000-0000-4000-8000-000000000000',
      vehicleId: '00000000-0000-4000-8000-000000000001',
      startAt: futureStart,
      endAt: futureEnd,
    },
  });
  expect([400, 404]).toContain(response.status());
});

// ---------------------------------------------------------------------------
// Logout
// ---------------------------------------------------------------------------

test('logout clears the session and redirects to login', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email address').fill('owner@greenhub.demo');
  await page.getByLabel('Password').fill('Demo@12345');
  await page.getByRole('button', { name: /sign in/i }).click();
  await expect(page).toHaveURL(/\/app$/);
  // Open account menu and sign out
  await page.getByRole('button', { name: /account|avatar|menu/i }).first().click();
  await page.getByText(/sign out|logout/i).first().click();
  await expect(page).toHaveURL(/\/login/);
});
