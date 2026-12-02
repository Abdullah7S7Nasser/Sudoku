import { writeFileSync } from 'node:fs';
import catalog from '../src/catalog.json';
import { box, CELLS, column, exactSolve, parsePuzzle, row } from '../src/engine';
import { readVariant, solveVariant, type Rule, type StudioPuzzle, type Variant } from '../src/variants';

const blank = CELLS.map(() => 0);
const classic = exactSolve(parsePuzzle(catalog.Easy[0]));
if (classic.status !== 'unique') throw new Error('Missing starter solution');
const solution = classic.solution;

function create(title: string, variant: Variant, seed: number, clues: number, filled?: number[]): StudioPuzzle {
  const board = filled ?? (() => {
    const result = solveVariant(blank, variant, 350_000, [], seed, true);
    if (result.status !== 'unique') throw new Error(`Could not build ${title}: ${result.status}`);
    return result.solution;
  })();
  const grid = board.slice();
  const order = CELLS.map(cell => ({ cell, weight: (Math.imul(cell + seed, 2654435761) >>> 0) })).sort((a, b) => a.weight - b.weight);
  let remaining = 81;
  for (const { cell } of order) {
    if (remaining <= clues) break;
    grid[cell] = 0;
    if (solveVariant(grid, variant, 18_000).status === 'unique') remaining--;
    else grid[cell] = board[cell];
  }
  if (solveVariant(grid, variant, 100_000).status !== 'unique') throw new Error(`Unverified ${title}`);
  return { givens: grid, title, setter: 'Sudoku Studio', variant: readVariant(variant) };
}

function jigsaw() {
  const regions = CELLS.map(box);
  for (const a of CELLS) {
    if (column(a) !== 2 && column(a) !== 5) continue;
    const opposite = CELLS.find(b => column(b) === column(a) + 1 && Math.floor(row(a) / 3) === Math.floor(row(b) / 3) && solution[b] === solution[a]);
    if (opposite === undefined) continue;
    [regions[a], regions[opposite]] = [regions[opposite], regions[a]];
    try {
      const variant = readVariant({ base: 'jigsaw', regions, rules: [] });
      return create('Patchwork', variant, 52, 34, solution);
    } catch {
      [regions[a], regions[opposite]] = [regions[opposite], regions[a]];
    }
  }
  throw new Error('No irregular region pattern found');
}

const cages: Rule[] = CELLS.filter(cell => column(cell) % 2 === 0 && column(cell) < 8 && (row(cell) + column(cell)) % 3 !== 2)
  .map(cell => ({ kind: 'cage', cells: [cell, cell + 1], value: solution[cell] + solution[cell + 1] }));
const consecutive: Rule[] = CELLS.filter(cell => column(cell) < 8 && Math.abs(solution[cell] - solution[cell + 1]) === 1)
  .map(cell => ({ kind: 'consecutive', cells: [cell, cell + 1] }));
const inequalities: Rule[] = CELLS.filter(cell => column(cell) < 8 && (row(cell) + column(cell)) % 2 === 0)
  .map(cell => ({ kind: 'less', cells: solution[cell] < solution[cell + 1] ? [cell, cell + 1] : [cell + 1, cell] }));

const entries = {
  diagonal: create('Crossing Paths', { base: 'classic', rules: [{ kind: 'diagonal', cells: [], value: 3 }] }, 42, 32),
  windoku: create('Open Windows', { base: 'classic', rules: [{ kind: 'windoku', cells: [] }] }, 12, 33),
  jigsaw: jigsaw(),
  killer: create('Add It Up', { base: 'classic', rules: cages }, 18, 29, solution),
  consecutive: create('Next Door', { base: 'classic', rules: consecutive }, 20, 34, solution),
  futoshiki: create('Higher and Lower', { base: 'latin', rules: inequalities }, 23, 37, solution),
  entropy: create('Low, Middle, High', { base: 'classic', rules: [{ kind: 'entropy', cells: [] }] }, 9, 38),
};
writeFileSync(new URL('../src/variant-catalog.json', import.meta.url), JSON.stringify(entries, null, 2) + '\n');
