import { expect, test, type Page } from '@playwright/test';
import { fakeAdminApi, fakeToken } from './fake-api';

const live = Boolean(process.env.CONSOLE_URL);
const token = live ? (process.env.ADMIN_TOKEN ?? '') : fakeToken;

/** Opens the console at path with the admin token. */
async function useAdminToken(page: Page, path = './') {
  await page.goto(path);
  await page.getByRole('button', { name: 'Use the admin token' }).click();
  await page.getByLabel('Admin token').fill(token);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test.beforeEach(async ({ page }) => {
  if (!live) await fakeAdminApi(page);
});

test('admin creates a team, issues a key and revokes it', async ({ page }) => {
  const slug = `e2e-${Date.now().toString(36)}`;
  await page.goto('./');

  await page.getByRole('button', { name: 'Use the admin token' }).click();
  await page.getByLabel('Admin token').fill('wrong-token');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText('That token was not accepted.');
  await page.getByLabel('Admin token').fill(token);
  await page.getByRole('button', { name: 'Sign in' }).click();

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Teams' }).click();
  await page.getByRole('button', { name: 'New team' }).click();
  const form = page.getByRole('form', { name: 'New team' });
  await form.getByLabel('Slug').fill(slug);
  await form.getByLabel('Name').fill('E2E team');
  await form.getByLabel('Monthly budget (USD)').fill('25');
  await form.getByRole('button', { name: 'Create team' }).click();

  const row = page.getByRole('row').filter({ hasText: slug });
  await expect(row).toContainText('$25.00');
  await row.getByRole('link', { name: 'E2E team' }).click();
  await expect(page.getByRole('heading', { name: 'E2E team' })).toBeVisible();

  const issue = page.getByRole('form', { name: 'Issue key' });
  await issue.getByLabel('Key name').fill('laptop');
  await issue.getByRole('button', { name: 'Issue key' }).click();
  const shown = page.getByRole('status');
  await expect(shown).toContainText('shown only once');
  const plaintext = (await shown.locator('code').textContent()) ?? '';
  expect(plaintext).toMatch(/^sk-sy-/);
  await shown.getByRole('button', { name: 'I have saved it' }).click();
  await expect(page.getByText(plaintext)).toHaveCount(0);

  const keyRow = page.getByRole('row').filter({ hasText: 'laptop' });
  await expect(keyRow).toContainText('Active');
  await keyRow.getByRole('button', { name: 'Revoke' }).click();
  await keyRow.getByRole('button', { name: 'Confirm' }).click();
  await expect(keyRow).toContainText('Revoked');

  // A reload keeps the session (this tab) and the page (the edge serves index.html).
  await page.reload();
  await expect(page.getByRole('heading', { name: 'E2E team' })).toBeVisible();
});

test('admin sees why a file is refused and has it checked again', async ({ page }) => {
  test.skip(live, 'Needs known files; the switchyard-platform repo tests the file list on a stack.');
  await useAdminToken(page, './files');

  await page.getByLabel('Status').selectOption('Refused');
  const row = page.getByRole('row').filter({ hasText: 'pay.docx' });
  await expect(row).toContainText('a pay column');
  await expect(page.getByText('leave.md')).toHaveCount(0);
  await page.getByLabel('Status').selectOption('All');
  await row.getByRole('button', { name: 'Check again' }).click();
  await expect(row).toContainText('Ready');
});

test('a colleague signs up, is let in, and gets a new password', async ({ page }) => {
  const colleague = `omar-${Date.now().toString(36)}@example.com`;
  const signIn = async (password: string) => {
    await page.getByLabel('Email').fill(colleague);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
  };
  const menu = page.getByRole('navigation', { name: 'Main' });

  await page.goto('./');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Email').fill(colleague);
  await page.getByLabel('New password').fill('four words in a row');
  await page.getByLabel('The same password again').fill('four words in a row');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('status')).toContainText('An admin has to let you in');
  await page.getByRole('button', { name: 'I have an account' }).click();
  await signIn('four words in a row');
  await expect(page.getByRole('alert')).toContainText('An admin has to let you in');

  await useAdminToken(page);
  await menu.getByRole('link', { name: 'People' }).click();
  const waiting = page.getByRole('listitem').filter({ hasText: colleague });
  await waiting.getByRole('button', { name: 'Let in' }).click();
  await expect(page.getByRole('row').filter({ hasText: colleague })).toContainText('Can sign in');
  await menu.getByRole('button', { name: 'Sign out' }).click();

  await signIn('four words in a row');
  await expect(menu).toContainText(colleague);
  await menu.getByRole('link', { name: 'Teams' }).click();
  await expect(page.getByRole('heading', { name: 'Teams' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'New team' })).toHaveCount(0);
  await menu.getByRole('button', { name: 'Sign out' }).click();

  await useAdminToken(page);
  await menu.getByRole('link', { name: 'People' }).click();
  const row = page.getByRole('row').filter({ hasText: colleague });
  await row.getByRole('button', { name: 'Password link' }).click();
  const link = (await page.getByRole('status').locator('code').textContent()) ?? '';
  await menu.getByRole('button', { name: 'Sign out' }).click();
  await page.goto(link);
  await page.getByLabel('New password').fill('another good one');
  await page.getByLabel('The same password again').fill('another good one');
  await page.getByRole('button', { name: 'Set password' }).click();
  await expect(page.getByRole('status')).toContainText('Your password is set');
  await signIn('another good one');
  await expect(menu).toContainText(colleague);
});

test('an approver approves a ticket an agent drafted', async ({ page }) => {
  test.skip(live, 'Needs a drafted ticket; the switchyard-platform repo tests approvals on a stack.');
  const menu = page.getByRole('navigation', { name: 'Main' });
  await page.goto('./');
  await page.getByRole('button', { name: 'Create an account' }).click();
  await page.getByLabel('Email').fill('sara@example.com');
  await page.getByLabel('New password').fill('four words in a row');
  await page.getByLabel('The same password again').fill('four words in a row');
  await page.getByRole('button', { name: 'Create account' }).click();
  await useAdminToken(page, './people');
  // The admin token names nobody, so it may let the approver in but not approve.
  await expect(menu.getByRole('link', { name: 'Approvals' })).toHaveCount(0);
  await page.getByLabel('Role for sara@example.com').selectOption('approver');
  await page.getByRole('button', { name: 'Let in' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'sara@example.com' })).toContainText('Can sign in');
  await menu.getByRole('button', { name: 'Sign out' }).click();
  await page.getByLabel('Email').fill('sara@example.com');
  await page.getByLabel('Password').fill('four words in a row');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await menu.getByRole('link', { name: 'Approvals' }).click();
  const ticket = page.getByRole('article', { name: 'Speed up refunds' });
  await expect(ticket).toContainText('Refunds take ten days [1].');
  await ticket.getByRole('button', { name: 'Approve' }).click();
  await ticket.getByRole('button', { name: 'Confirm' }).click();
  await expect(page.getByRole('status')).toContainText('is being created');
  await expect(page.getByText('No ticket waits for a decision.')).toBeVisible();

  await menu.getByRole('link', { name: 'Agent runs' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Find out why refunds are slow' })).toContainText(
    'approved by sara@example.com',
  );
});

test('swagger ui lists the gateway API', async ({ page, baseURL }) => {
  test.skip(!live, 'Swagger UI is served by the service; run against a stack (CONSOLE_URL).');
  await page.goto(new URL('/docs', baseURL).toString());
  await expect(page.getByText('/v1/chat/completions').first()).toBeVisible();
});
