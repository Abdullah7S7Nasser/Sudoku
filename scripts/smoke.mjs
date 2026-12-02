import assert from 'node:assert/strict';
import { chromium, devices } from 'playwright';

const url = process.env.SUDOKU_TEST_URL ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({ executablePath: process.env.SUDOKU_CHROME_EXECUTABLE || undefined });
const puzzle = '034678912672195348198342567859761423426853791713924856961537284287419635345286179';

try {
  for (const [name, options] of [
    ['desktop keyboard', { viewport: { width: 1360, height: 900 }, acceptDownloads: true }],
    ['360px phone touch', { ...devices['Pixel 7'], viewport: { width: 360, height: 800 }, acceptDownloads: true }],
  ]) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    const failures = [];
    page.on('pageerror', error => failures.push(error.message));
    await page.goto(url);
    await page.getByRole('heading', { name: 'Classic Sudoku' }).waitFor();
    if (process.env.SUDOKU_SCREENSHOT_DIRECTORY) {
      await page.screenshot({ path: `${process.env.SUDOKU_SCREENSHOT_DIRECTORY}/${name.split(' ')[0]}.png`, fullPage: true });
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth), true);
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await page.getByLabel('Puzzle string or link').fill('123');
    await page.getByRole('button', { name: 'Load puzzle' }).click();
    await page.getByRole('alert').getByText(/81 digits/).waitFor();
    await page.getByLabel('Puzzle string or link').fill(puzzle);
    await page.getByRole('button', { name: 'Load puzzle' }).click();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    const cell = page.getByRole('gridcell', { name: /Row 1, column 1/ });
    if (options.hasTouch) {
      await cell.tap();
      await page.getByRole('button', { name: 'Center', exact: true }).tap();
      await page.getByRole('button', { name: 'Enter 5', exact: true }).tap();
    } else {
      await cell.focus();
      await cell.press('Space');
      await cell.press('5');
      await cell.press('Space');
      await cell.press('9');
      await page.getByRole('button', { name: 'Undo', exact: true }).click();
    }
    assert.match(await cell.getAttribute('aria-label'), /center notes 5/);
    await page.getByRole('button', { name: 'Get a hint' }).click();
    await page.getByText('Full house', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Show evidence' }).click();
    assert.match(await cell.getAttribute('aria-label'), /hint target/);
    await page.getByRole('button', { name: 'Explain the move' }).click();
    await page.getByText('row 1 is missing only 5. Place it in R1C1.').waitFor();
    await page.getByRole('button', { name: 'Open solver' }).click();
    await page.getByRole('heading', { name: 'Sudoku solver' }).waitFor();
    await page.getByText('row 1 is missing only 5. Place it in R1C1.').waitFor();
    await page.getByRole('button', { name: 'Next step' }).click();
    await page.getByText('The puzzle is complete.').waitFor();
    await page.getByRole('button', { name: 'Back to play' }).click();

    await page.getByRole('button', { name: 'Pause timer' }).click();
    await page.getByRole('heading', { name: 'Game paused' }).waitFor();
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.reload();
    await cell.waitFor();
    assert.match(await cell.getAttribute('aria-label'), /center notes 5/);
    await page.getByRole('button', { name: 'Undo', exact: true }).click();
    assert.doesNotMatch(await cell.getAttribute('aria-label'), /center notes/);
    await page.getByRole('button', { name: 'Redo', exact: true }).click();
    assert.match(await cell.getAttribute('aria-label'), /center notes 5/);

    await page.getByRole('button', { name: 'Get a hint' }).click();
    await page.getByRole('button', { name: 'Show evidence' }).click();
    await page.getByRole('button', { name: 'Explain the move' }).click();
    await page.getByRole('button', { name: 'Apply move' }).click();
    await page.getByText('Puzzle complete.', { exact: true }).waitFor();
    assert.match(await cell.getAttribute('aria-label'), /column 1, 5$/);

    await page.getByRole('button', { name: 'Share puzzle' }).click();
    const shareLink = await page.getByLabel('Puzzle link').inputValue();
    assert.equal(new URL(shareLink).searchParams.get('puzzle'), puzzle);
    await page.getByRole('button', { name: 'Close dialog' }).click();
    await page.getByRole('button', { name: 'Settings' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export progress' }).click();
    const file = await (await download).path();
    await page.getByRole('button', { name: 'Close dialog' }).click();
    await page.getByRole('button', { name: 'Import', exact: true }).click();
    await page.getByLabel('Restore a progress backup').setInputFiles(file);
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    await page.getByText('Puzzle complete.', { exact: true }).waitFor();

    assert.deepEqual(failures, []);
    console.log(`Passed ${name}: import, pencil marks, staged hint, Solver, reload, undo/redo, completion, sharing and backup.`);
    await context.close();
  }

  const context = await browser.newContext();
  const first = await context.newPage();
  await first.goto(url);
  await first.getByRole('heading', { name: 'Classic Sudoku' }).waitFor();
  await first.getByRole('button', { name: 'Saved games' }).click();
  await first.getByRole('button', { name: /Easy puzzle/ }).waitFor();
  await first.getByRole('button', { name: 'Close dialog' }).click();

  const second = await context.newPage();
  await second.goto(url);
  await second.getByRole('heading', { name: 'Classic Sudoku' }).waitFor();
  await first.getByRole('button', { name: 'Center', exact: true }).click();
  await first.getByRole('button', { name: 'Enter 3', exact: true }).click();
  await first.getByRole('button', { name: 'Saved games' }).click();
  await first.getByRole('button', { name: /Easy puzzle/ }).waitFor();
  await first.getByRole('button', { name: 'Close dialog' }).click();

  await second.getByRole('button', { name: 'Center', exact: true }).click();
  await second.getByRole('button', { name: 'Enter 4', exact: true }).click();
  await second.getByRole('alert').getByText(/changed in another tab/).waitFor();
  await second.getByRole('button', { name: 'Save as copy' }).click();
  await second.getByRole('button', { name: 'Saved games' }).click();
  await second.getByRole('button', { name: /Easy puzzle/ }).last().waitFor();
  assert.equal(await second.getByRole('button', { name: /Easy puzzle/ }).count(), 2);
  console.log('Passed cross-tab conflict recovery: both boards were retained.');
  await context.close();

  const recovery = await browser.newContext();
  await recovery.addInitScript(() => {
    const transaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (stores, mode, options) {
      if (window.failSudokuSave && stores === 'sessions' && mode === 'readwrite') {
        throw new DOMException('Simulated write failure', 'QuotaExceededError');
      }
      return transaction.call(this, stores, mode, options);
    };
  });
  const page = await recovery.newPage();
  await page.goto(url);
  await page.getByRole('heading', { name: 'Classic Sudoku' }).waitFor();
  await page.evaluate(() => { window.failSudokuSave = true; });
  await page.getByRole('button', { name: 'Center', exact: true }).click();
  await page.getByRole('button', { name: 'Enter 5', exact: true }).click();
  const failure = page.getByRole('alert').getByText('Progress could not be saved on this device.');
  await failure.waitFor();
  await page.evaluate(() => { window.failSudokuSave = false; });
  await page.getByRole('button', { name: 'Retry save' }).click();
  await failure.waitFor({ state: 'hidden' });
  await page.reload();
  await page.getByRole('gridcell', { name: /center notes 5/ }).waitFor();

  const workerScript = /engine\.worker[^/]*\.(?:ts|js)(?:\?|$)/;
  const requested = page.waitForRequest(workerScript, { timeout: 5000 });
  let allowRequest;
  const allowed = new Promise(resolve => { allowRequest = resolve; });
  await page.route(workerScript, async route => {
    await allowed;
    await route.continue().catch(() => {});
  });
  await page.getByRole('button', { name: 'Get a hint' }).click();
  await requested;
  await page.getByRole('button', { name: 'Enter 2', exact: true }).click();
  allowRequest();
  await page.getByRole('button', { name: 'Get a hint' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Show evidence' }).count(), 0);
  console.log('Passed save retry and cancellation of a stale hint request.');
  await recovery.close();
} finally {
  await browser.close();
}
