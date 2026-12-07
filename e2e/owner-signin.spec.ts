import { test, expect } from './fixtures/auth.fixture.js';

test('signs in as the provisioned owner and stays signed in after reload', async ({
  authedPage: page,
}) => {
  const userMenu = page.getByRole('button', {
    name: `User menu for ${process.env['E2E_OWNER_EMAIL']}`,
    exact: true,
  });
  await expect(userMenu).toBeVisible();
  await page.reload();
  await expect(userMenu).toBeVisible();
});
