import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const origin = process.argv[2] ?? 'http://127.0.0.1:8087';
assert(['http://127.0.0.1:8087', 'https://atwash.ademartognasca.com.br'].includes(origin));
assert(process.env.ATWASH_DEMO_PASSWORD, 'Set ATWASH_DEMO_PASSWORD');
const browser = await chromium.launch({executablePath: process.env.ATWASH_TEST_CHROME});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  const loaded = new Set();
  page.on('response', response => {
    const path = new URL(response.url()).pathname;
    if (!path.startsWith('/api/')) return;
    if (response.ok()) loaded.add(path);
    else errors.push([path, response.status()]);
  });
  await page.goto(origin + '/entrar');
  assert.equal(new URL(page.url()).origin, origin);
  await page.fill('[type=email]', 'demo@atwash.com.br');
  await page.fill('[type=password]', process.env.ATWASH_DEMO_PASSWORD);
  await page.press('[type=password]', 'Enter');
  for (const screen of ['Início', 'Administração', 'Atendimento', 'Comandas']) {
    await page.locator('.aw-sidebar-nav').getByText(screen, {exact:true}).click();
    await page.locator('h1').getByText(screen === 'Comandas' ? 'Atendimento' : screen, {exact:true}).or(
      page.locator('h1').filter({hasText: screen === 'Comandas' ? 'Atendimento' : screen})
    ).first().waitFor();
    await page.waitForLoadState('networkidle');
  }
  await page.locator('.aw-orders-section').waitFor();
  assert.deepEqual(errors, []);
  for (const path of ['auth/login','customers','vehicles','services','products','orders']) {
    assert(loaded.has('/api/' + path), path);
  }
  console.log('PASS', origin, loaded.size, 'API routes');
} finally {
  await browser.close();
}
