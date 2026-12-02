// From the repository root: npm run catalog
import { writeFileSync } from 'node:fs';
import { analyze, exactSolve } from '../src/engine';

const bands = { Easy: new Set<string>(), Medium: new Set<string>(), Hard: new Set<string>() };
let seed = 287136501;

function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}

function shuffled<T>(items: T[]) {
  const copy = items.slice();
  for (let index = copy.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

const groups = [0, 1, 2];
const order = () => shuffled(groups).flatMap(group => shuffled(groups).map(offset => group * 3 + offset));
const cells = Array.from({ length: 81 }, (_, index) => index);

for (let attempt = 0; attempt < 2000 && Object.values(bands).some(band => band.size < 30); attempt++) {
  const values = shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const columns = order();
  const board = order().flatMap(row => columns.map(column => values[(row * 3 + Math.floor(row / 3) + column) % 9]));
  const targetClues = { Easy: 36 + Math.floor(random() * 7), Medium: 30, Hard: 26 };
  const best: Partial<Record<keyof typeof bands, { grid: string; distance: number }>> = {};
  let clues = 81;
  for (const [index, cell] of shuffled(cells).entries()) {
    const previous = board[cell];
    board[cell] = 0;
    if (exactSolve(board).status !== 'unique') board[cell] = previous;
    else clues--;
    if (clues > 42 || index % 2) continue;
    const { difficulty } = analyze(board, [], { advanced: false });
    if ((difficulty === 'Easy' || difficulty === 'Medium' || difficulty === 'Hard') && bands[difficulty].size < 30) {
      const distance = Math.abs(clues - targetClues[difficulty]);
      if (!best[difficulty] || distance < best[difficulty].distance) {
        best[difficulty] = { grid: board.join(''), distance };
      }
    }
  }
  for (const band of Object.keys(bands) as (keyof typeof bands)[]) {
    if (best[band]) bands[band].add(best[band].grid);
  }
}

if (Object.values(bands).some(band => band.size !== 30)) throw new Error('The generated catalog is incomplete.');
const catalog = Object.fromEntries(Object.entries(bands).map(([band, grids]) => [band, [...grids]]));
writeFileSync(new URL('../src/catalog.json', import.meta.url), JSON.stringify(catalog, null, 2) + '\n');
