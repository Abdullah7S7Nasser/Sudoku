import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, devices } from 'playwright';

const fixtures = JSON.parse(readFileSync(new URL('../src/practice-fixtures.json', import.meta.url), 'utf8'));
const catalog = JSON.parse(readFileSync(new URL('../src/catalog.json', import.meta.url), 'utf8'));
const url = process.env.SUDOKU_TEST_URL ?? 'http://127.0.0.1:5173';
const browser = await chromium.launch({ executablePath: process.env.SUDOKU_CHROME_EXECUTABLE || undefined });
const context = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 360, height: 800 } });
const page = await context.newPage();
const failures = [];
page.on('pageerror', error => failures.push(error.message));
const button = name => page.getByRole('button', { name, exact: true });
const heading = name => page.getByRole('heading', { name, exact: true });
const cellAt = index => page.getByRole('gridcell', { name: new RegExp(`^Row ${Math.floor(index / 9) + 1}, column ${index % 9 + 1},`) });

async function answer(technique) {
  const { step } = fixtures[technique][0];
  const { cell, digit } = (step.placements.length ? step.placements : step.eliminations)[0];
  await cellAt(cell).tap();
  await button(`Choose ${digit}`).tap();
  await button('Check move').tap();
  await page.getByRole('status').getByText(/^Correct\./).waitFor();
}

function solve(puzzle) {
  const grid = [...puzzle].map(Number);
  const row = index => Math.floor(index / 9);
  const col = index => index % 9;
  const box = index => Math.floor(row(index) / 3) * 3 + Math.floor(col(index) / 3);
  function search() {
    const cell = grid.indexOf(0);
    if (cell === -1) return true;
    for (let digit = 1; digit < 10; digit++) {
      if (grid.some((value, index) => value === digit && (row(index) === row(cell) || col(index) === col(cell) || box(index) === box(cell)))) continue;
      grid[cell] = digit;
      if (search()) return true;
      grid[cell] = 0;
    }
    return false;
  }
  assert.equal(search(), true);
  return grid;
}

try {
  await page.goto(url);
  await button('Learn').tap();
  await heading('Learn Sudoku').waitFor();
  assert.equal(await page.evaluate(() => innerWidth === document.documentElement.scrollWidth), true);
  await page.getByRole('searchbox').fill('X-Wing');
  await button('X-Wing').tap();
  await heading('X-Wing').waitFor();
  await button('Show evidence').tap();
  assert.ok(await page.getByRole('gridcell', { name: /hint evidence/ }).count() > 0);
  await button('Explain the move').tap();
  await button('Show result').tap();
  await button('Practice this technique').tap();
  await heading('X-Wing practice').waitFor();
  await button('Highlight pattern').tap();
  await button('Reveal solution').tap();
  assert.equal(await page.getByText('Exercise completed', { exact: true }).count(), 0);
  await button('Retry').tap();
  await answer('x-wing');
  await page.reload();
  await heading('X-Wing practice').waitFor();
  await page.getByText('Exercise completed', { exact: true }).waitFor();
  await page.getByLabel('Difficulty').selectOption('1');
  await page.getByText('Exercise 2 of 3', { exact: true }).waitFor();

  await button('Campaign').tap();
  await heading('Sudoku campaign').waitFor();
  assert.equal(await page.getByRole('button', { name: /Place the last digit/ }).isDisabled(), true);
  await button('Start campaign').tap();
  await heading('Classic Sudoku rules').waitFor();
  await button('Finish lesson').tap();
  await button('Resume campaign').tap();
  await heading('Full house practice').waitFor();
  await answer('full-house');
  await button('Continue campaign').tap();
  await button('Resume campaign').tap();
  await heading('Hidden single in a box').waitFor();
  await button('Finish lesson').tap();
  await button('Resume campaign').tap();
  await answer('hidden-single-box');
  await button('Continue campaign').tap();
  await page.getByRole('button', { name: /Solve a classic puzzle/ }).tap();
  await button('Open puzzle').tap();
  await heading('Classic Sudoku').waitFor();
  const puzzle = catalog.Easy[0];
  const solution = solve(puzzle);
  for (const [index, given] of [...puzzle].entries()) {
    if (given === '0') await cellAt(index).press(String(solution[index]));
  }
  await page.getByText('Puzzle complete.', { exact: true }).waitFor();
  await button('Back to campaign').tap();
  await page.getByText('Completed', { exact: true }).waitFor();
  await page.reload();
  await page.getByText('Completed', { exact: true }).waitFor();

  await button('Solver').tap();
  await heading('Sudoku solver').waitFor();
  await page.getByLabel('Analyze', { exact: true }).selectOption('original');
  await button('Summary').waitFor();
  await button('Move list').tap();
  await page.getByRole('button', { name: /^1\./ }).waitFor();
  await button('Available').tap();
  await page.getByRole('status').getByText(/deductions found/).waitFor();
  await page.locator('summary').getByText('Analysis options', { exact: true }).tap();
  await button('Clear all').tap();
  await page.getByText('Enable at least one technique to continue.', { exact: true }).waitFor();
  assert.deepEqual(failures, []);
  console.log('Passed coaching: interactive lesson, practice reveal/retry, persisted exercise, campaign prerequisites and full-puzzle completion, Solver lists and technique filters.');
} finally {
  await browser.close();
}
