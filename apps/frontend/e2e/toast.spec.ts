import { test, expect } from '@playwright/test';

test.describe('DSA Cockpit Frontend - Toasts', () => {
  test('shows the "online" toast, styled by styles.css, once the hero socket connects', async ({ page }) => {
    await page.goto('/player/heroes');

    const toast = page.locator('#toast-container .ngx-toastr.toast-success', { hasText: 'Du bist online.' });
    await expect(toast).toBeVisible({ timeout: 15000 });

    // Container is fixed to the bottom right, toast keeps the green success style
    const container = page.locator('#toast-container');
    await expect(container).toHaveClass(/toast-bottom-right/);
    await expect(container).toHaveCSS('position', 'fixed');
    await expect(toast).toHaveCSS('background-color', 'rgb(81, 163, 81)');
  });
});
