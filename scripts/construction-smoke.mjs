import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const origin = process.env.SUDOKU_TEST_URL ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({ executablePath: process.env.SUDOKU_CHROME_EXECUTABLE || undefined });
const context = await browser.newContext({ viewport: { width: 1250, height: 920 }, acceptDownloads: true });
const page = await context.newPage();
const variants = JSON.parse(await readFile(new URL('../src/variant-catalog.json', import.meta.url), 'utf8'));
const classic = '530070000600195000098000060800060003400803001700020006060000280000419005000080079';
const errors = [];
page.on('pageerror', error => errors.push(error.message));
page.setDefaultTimeout(10_000);
const button = name => page.getByRole('button', { name, exact: true });

try {
  await page.goto(origin);
  await button('Construct').click();
  await page.getByRole('heading', { name: 'Construct a puzzle' }).waitFor();
  await page.locator('summary').getByText('Templates and import', { exact: true }).click();
  await page.getByLabel('Variant template').selectOption('diagonal');
  await page.getByRole('status').getByText('Unique solution', { exact: true }).waitFor();
  const oddCell = variants.diagonal.givens.findIndex(value => value % 2 === 1);
  await page.getByRole('gridcell', { name: new RegExp(`^Row ${Math.floor(oddCell / 9) + 1}, column ${oddCell % 9 + 1},`) }).click();
  await page.getByLabel('Puzzle title', { exact: true }).fill('Studio diagonal test');
  await page.getByLabel('Setter name', { exact: true }).fill('Test Setter');
  await button('Rules').click();
  await page.getByLabel('Rule type').selectOption('odd');
  await button('Add rule').click();
  await page.getByRole('status').getByText('Unique solution', { exact: true }).waitFor();
  await button('Copy link').click();
  const link = await page.getByLabel('Share link', { exact: true }).inputValue();
  assert.ok(new URL(link).searchParams.has('studio'));
  const independent = await browser.newPage();
  try {
    await independent.goto(link);
    await independent.getByRole('heading', { name: 'Studio diagonal test' }).waitFor();
    await independent.getByText('By Test Setter', { exact: true }).waitFor();
    await independent.getByRole('button', { name: 'Puzzle rules', exact: true }).click();
    await independent.getByText('The marked diagonals use each digit once.', { exact: true }).waitFor();
    await independent.getByText(/contains an odd digit/).waitFor();
  } finally { await independent.close(); }

  await button('Edit diagram').click();
  await page.getByLabel('Cell label', { exact: true }).fill('A');
  await button('Apply label').click();
  await page.locator('.variant-label').getByText('A', { exact: true }).waitFor();
  await page.reload();
  await page.locator('.variant-label').getByText('A', { exact: true }).waitFor();

  await button('Variants').click();
  await button('Play Jigsaw').click();
  await page.getByRole('heading', { name: 'Patchwork', exact: true }).waitFor();
  await button('Open solver').click();
  await page.getByText('Unique solution', { exact: true }).waitFor();
  await page.getByText(/full rule set/).waitFor();

  await button('Print').click();
  await page.getByLabel('Puzzle selection').selectOption('mixed');
  await page.getByLabel('Puzzles per page').selectOption('6');
  await page.getByLabel('Pages').selectOption('2');
  await page.getByLabel('Paper').selectOption('Letter');
  assert.equal(await page.locator('.print-sheet').count(), 2);
  assert.equal(await page.locator('.print-puzzle').count(), 12);
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length, 2);
  await page.getByLabel('Puzzle selection').selectOption('custom');
  await page.getByLabel('Puzzles', { exact: true }).fill(link);
  await button('Load custom puzzles').click();
  await page.locator('.print-puzzle').getByText('Studio diagonal test', { exact: true }).waitFor();
  assert.ok(await page.locator('.print-puzzle .variant-line').count() > 0);

  await button('Play').click();
  await button('Import').click();
  await page.getByLabel('Puzzle string or link').fill(classic);
  await button('Load puzzle').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  const download = page.waitForEvent('download');
  await button('Save PNG').click();
  const path = await (await download).path();
  const image = await readFile(path);
  await button('Import').click();
  await button('Image').click();
  await page.getByLabel('Image file').setInputFiles({ name: 'test-sudoku.png', mimeType: 'image/png', buffer: image });
  await button('Read digits').click();
  await page.getByText(/Review detected givens/).waitFor();
  const read = await page.getByRole('grid', { name: 'Import givens' }).locator('.cell').evaluateAll(cells =>
    cells.map(cell => Number(cell.textContent) || 0).join(''));
  assert.equal(read, classic, 'The image reader should recognize the exported classic grid.');
  const reviewCell = page.getByRole('grid', { name: 'Import givens' }).getByRole('gridcell', { name: /^Row 1, column 1,/ });
  await reviewCell.press('4');
  assert.match(await reviewCell.getAttribute('aria-label'), /column 1, 4/);
  await reviewCell.press('5');
  await button('Load puzzle').click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });

  const batch = await browser.newPage();
  try {
    await batch.goto(origin + '/#construct');
    await batch.locator('summary').getByText('Generate a batch', { exact: true }).click();
    await batch.getByLabel('Givens', { exact: true }).fill('40');
    await batch.getByRole('button', { name: 'Generate', exact: true }).click();
    await batch.getByRole('status').getByText(/1 of 1 puzzles found/).waitFor();
    await batch.getByRole('button', { name: 'Use puzzle 1', exact: true }).click();
    await batch.getByText('40 givens', { exact: true }).waitFor();
  } finally { await batch.close(); }
  assert.deepEqual(errors, []);
  console.log('Passed R4 browser flow: edited variant share round-trip, saved diagram, Jigsaw validation, two-page print, custom print, PNG image import, and batch generation.');
} finally {
  await browser.close();
}
