/* Escape cancels a transition while its modal is open. Wait for the committed
   appearance before dismissing the picker and measuring the private screen. */
const assert = require('node:assert/strict');
const themes = { Dark: 'futuristic', Light: 'clean', 'Warm dark': 'classic', 'Fresh light': 'fresh', 'Warm light': 'summer-vibes' };

async function choosePrivateAppearance(page, label) {
  const theme = themes[label];
  assert.ok(theme, 'Unknown appearance ' + label);
  const trigger = page.getByRole('button', { name: 'Choose appearance', exact: true });
  await trigger.click();
  const choice = page.locator('#appearance-panel').getByRole('button', { name: label, exact: true });
  await choice.click();
  await page.waitForFunction(expected => document.body.dataset.theme === expected &&
    !document.body.classList.contains('theme-changing') && !document.querySelector('.appearance-transition'), theme);
  assert.equal(await choice.getAttribute('aria-pressed'), 'true');
  await choice.press('Escape');
  await page.locator('#appearance-panel').waitFor({ state: 'hidden' });
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.locator('body').getAttribute('data-theme'), theme);
}

module.exports = { choosePrivateAppearance };
