import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright';

const browser = await chromium.launch({ executablePath: process.env.SUDOKU_CHROME_EXECUTABLE || undefined });
const url = process.env.SUDOKU_TEST_URL ?? 'http://127.0.0.1:4173';
const context = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 360, height: 800 } });
const page = await context.newPage();
const failures = [];
page.on('pageerror', error => failures.push(error.message));
const failedRequests = [];
page.on('requestfailed', request => failedRequests.push(`${request.url()} ${request.failure()?.errorText}`));
const button = name => page.getByRole('button', { name, exact: true });

async function solvePublished() {
  const preview = page.getByRole('grid', { name: 'Puzzle preview', exact: true });
  await preview.waitFor();
  const givens = await preview.locator('.cell').evaluateAll(cells =>
    cells.map(cell => Number(cell.textContent) || 0));
  assert.equal(givens.length, 81, 'A published preview must have 81 cells.');
  const grid = givens.slice();
  const row = index => Math.floor(index / 9);
  const col = index => index % 9;
  const box = index => Math.floor(row(index) / 3) * 3 + Math.floor(col(index) / 3);
  function solve() {
    const cell = grid.indexOf(0);
    if (cell === -1) return true;
    for (let digit = 1; digit < 10; digit++) {
      if (grid.some((value, index) => value === digit && (row(index) === row(cell) || col(index) === col(cell) || box(index) === box(cell)))) continue;
      grid[cell] = digit;
      if (solve()) return true;
      grid[cell] = 0;
    }
    return false;
  }
  assert.equal(solve(), true, `Published preview has no solution: ${givens.join('')}`);
  await button('Play puzzle').tap();
  const board = page.getByRole('grid', { name: 'Sudoku board' });
  await board.waitFor();
  for (const [index, given] of givens.entries()) {
    if (!given) await board.getByRole('gridcell', { name: new RegExp(`^Row ${row(index) + 1}, column ${col(index) + 1},`) }).press(String(grid[index]));
  }
  await page.getByText('Puzzle complete.', { exact: true }).waitFor();
}

try {
  await page.goto(url);
  await button('Daily').tap();
  await page.getByRole('heading', { name: 'Daily archive' }).waitFor();
  assert.equal(await page.evaluate(() => innerWidth === document.documentElement.scrollWidth), true);
  const date = new Date().toISOString().slice(0, 10);
  await solvePublished();
  await button('Share puzzle').tap();
  assert.equal(new URL(await page.getByLabel('Puzzle link').inputValue()).hash, `#daily/${date}`);
  await button('Close dialog').tap();
  await button('Back to daily archive').tap();
  await button('Open solved puzzle').waitFor();
  await page.reload();
  await button('Open solved puzzle').waitFor();
  assert.ok((await page.getByText('Solved', { exact: true }).count()) >= 2);

  await button('Collections').tap();
  await page.getByRole('button', { name: /Morning Light/ }).tap();
  await page.getByRole('button', { name: /First Light/ }).tap();
  await solvePublished();
  await button('Back to collection').tap();
  await page.getByText('1 of 6 solved', { exact: true }).waitFor();
  await page.reload();
  await page.getByText('1 of 6 solved', { exact: true }).waitFor();

  await button('Account').tap();
  await page.getByText('15 points', { exact: true }).waitFor();
  const badge = page.getByRole('listitem').filter({ hasText: 'Daily debut' });
  assert.match(await badge.textContent(), /Earned/);

  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), undefined, { timeout: 10000 });
  await context.setOffline(true);
  await page.goto(url + '/#daily/' + date);
  await page.reload();
  try {
    await button('Open solved puzzle').waitFor({ timeout: 8000 });
  } catch (error) {
    console.error('Offline page URL', page.url(), 'errors', failures, 'failed requests', failedRequests);
    console.error('Offline page text', (await page.locator('body').innerText()).slice(0, 300));
    throw error;
  }
  await button('Open solved puzzle').tap();
  await page.getByText('Puzzle complete.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Open solver', exact: true }).tap();
  await page.getByText('Unique solution', { exact: true }).waitFor();
  assert.deepEqual(failures, []);
  console.log('Passed catalog: dated links, Daily and collection completion, persisted achievement points, and offline reload with Solver.');
} finally {
  await browser.close();
}
